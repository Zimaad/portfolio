import * as THREE from 'three';
import { DUSK_SUN } from './clouds';
import { noiseGLSL, skyGLSL } from './glsl';
import { smoothstep, track } from './journey';
import { FLOOR_Y, createRoom } from './room';
import { createSky, hdrSkyGLSL } from './sky';
import type { Painted } from './surfaces';
import { TOWER_TIP, WIDE, createTower } from './tower';
import { BLOCK, MOON, STOREY, cityTraceGLSL, createMoonShade, createPlan, moonGLSL, windowsGLSL, type Lot } from './trace';

/* Facades are drawn entirely in the shader: every window is a cell with its own light, and up
   close each lit cell is ray-traced as a small furnished box, so offices have real depth. The
   glass fires a second ray back out into the city and mirrors whatever building it lands on. */
const facadeVertex = /* glsl */ `
  attribute vec4 aLook;
  varying vec3 vLocal, vNormalDir, vWorld, vSize;
  varying vec4 vLook;
  void main() {
    vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
    vLocal = (position + vec3(0.5, 0.5, 0.5)) * vSize;
    vNormalDir = normal;
    vLook = aLook;
    vec4 world = instanceMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const facadeFragment = (radius: number) => /* glsl */ `
  uniform vec3 uSun;
  uniform float uReach;
  uniform int uSteps;
  uniform sampler2D uMasonry, uPanel, uRoofing;
  varying vec3 vLocal, vNormalDir, vWorld, vSize;
  varying vec4 vLook;
  ${noiseGLSL}
  ${skyGLSL}
  ${hdrSkyGLSL}
  ${windowsGLSL}
  ${cityTraceGLSL(radius)}
  ${moonGLSL}
  vec3 haze(vec3 color, vec3 world) {
    vec3 ray = world - cameraPosition;
    float dist = length(ray);
    vec3 rd = ray / dist;
    float low = exp(-max(world.y, 0.0) / 260.0);
    float amount = 1.0 - exp(-dist * (0.00022 + 0.00030 * low) - pow(dist / 2700.0, 4.0));
    return mix(color, cityAir(rd, uSun), amount);
  }
  void main() {
    vec3 n = normalize(vNormalDir);
    vec3 rd = normalize(vWorld - cameraPosition);
    float dist = length(vWorld - cameraPosition);
    // Light falling on this face: moon with a soft shadow, sky from the HDR image (less of it deep
    // in a street, where the buildings opposite hide it), and lamps bouncing up from below
    float facingMoon = max(dot(n, uMoon), 0.0);
    float moon = facingMoon > 0.0 ? facingMoon * moonShadow(vWorld, n) : 0.0;
    float open = mix(0.35, 1.0, smoothstep(0.0, 85.0, vWorld.y));
    vec3 light = MOONLIGHT * moon * 4.0 + skyLight(n) * open * 1.8;
    vec3 color;
    if (abs(n.y) > 0.5) {
      vec3 roof = texture2D(uRoofing, vWorld.xz / 24.0 + vLook.xw * 7.0).rgb;
      color = roof * roof * light * 0.75;
      // Parapet: a lit edge with a dark gutter inside it
      vec2 rim = min(vLocal.xz, vSize.xz - vLocal.xz);
      float edge = min(rim.x, rim.y);
      color *= mix(1.0, 0.45, smoothstep(0.4, 0.6, edge) * smoothstep(2.6, 0.7, edge));
      color += light * 0.30 * (1.0 - smoothstep(0.35, 0.5, edge));
    } else {
      bool side = abs(n.x) > 0.5;
      vec2 p = side ? vLocal.zy : vLocal.xy;
      vec2 size = facadeCell(vLook, side ? vSize.z : vSize.x);
      vec2 cell = floor(p / size);
      vec2 f = fract(p / size);
      vec2 blur = fwidth(p / size);
      float far = clamp(max(blur.x, blur.y) * 2.4 - 0.35, 0.0, 1.0);

      float id = facadeId(vLook, n);
      float glassy = step(0.45, vLook.z);
      vec2 frame = mix(vec2(0.20, 0.26), vec2(0.045, 0.10), glassy);
      vec2 edge = smoothstep(frame - blur, frame + blur, f) * smoothstep(frame - blur, frame + blur, 1.0 - f);
      float window = mix(edge.x * edge.y, (1.0 - 2.0 * frame.x) * (1.0 - 2.0 * frame.y), far);
      float roll;
      vec3 lamp = windowLight(cell, id, vLook, roll);

      // Interior of the room behind this window
      vec3 inside = vec3(0.62);
      if (far < 0.6) {
        vec3 dir = side ? vec3(rd.z, rd.y, abs(rd.x)) : vec3(rd.x, rd.y, abs(rd.z));
        vec3 room = vec3(size, 4.5);
        vec3 from = vec3(f * size, 0.0);
        vec3 wall = (step(0.0, dir) * room - from) / (dir + sign(dir) * 1e-4);
        float t = min(wall.x, min(wall.y, wall.z));
        vec3 hit = (from + dir * t) / room;
        float falloff = 1.0 - 0.45 * hit.z;
        float shade = 0.55;
        if (t == wall.y) shade = dir.y > 0.0 ? 1.5 - smoothstep(0.1, 0.35, abs(hit.x - 0.5)) * 0.8 : 0.24;
        else if (t == wall.z) {
          shade = 0.80;
          float desk = step(hit.y, 0.18 + 0.32 * hash(vec2(floor(hit.x * 5.0), roll * 40.0)));
          shade *= mix(1.0, 0.24, desk);
        }
        inside = vec3(shade * falloff);
        float blind = step(1.0 - 0.7 * hash(cell + id), f.y) * step(0.6, hash(cell * 1.7 + id));
        inside = mix(inside, vec3(0.72 + 0.12 * sin(f.y * 90.0)), blind);
        inside = mix(inside, vec3(0.62), smoothstep(0.2, 0.6, far));
      }

      // Brick or board-marked concrete on older buildings, dark metal on the glass ones
      vec2 at = vec2(p.x + vLook.x * 37.0, p.y) / ${STOREY.toFixed(1)};
      vec3 stone = vLook.w > 0.5 ? texture2D(uMasonry, at).rgb : texture2D(uPanel, at * 0.7).rgb * vec3(0.80, 0.78, 0.76);
      stone *= stone * mix(vec3(1.0), vec3(1.05, 0.86, 0.72), hash(vLook.xy));
      vec3 skin = mix(stone * 0.85, vec3(0.055, 0.058, 0.066), glassy);
      light += vec3(0.80, 0.42, 0.17) * exp(-vWorld.y / 15.0) * 0.34 + vec3(0.30, 0.16, 0.08) * exp(-vWorld.y / 70.0) * 0.12;
      // Windows are set back, so each opening shades itself at the top
      float reveal = mix(1.0 - 0.45 * smoothstep(0.10, 0.0, abs(f.y - (1.0 - frame.y))) * (1.0 - far), 1.0, glassy);
      vec3 wallColor = skin * light * reveal;

      float fresnel = 0.07 + 0.93 * pow(1.0 - max(dot(-rd, n), 0.0), 5.0);
      vec3 bent = normalize(n + (vec3(hash(cell + id), hash(cell.yx + id), hash(cell + id + 5.0)) - 0.5) * 0.035);
      vec3 r = reflect(rd, bent);
      vec3 bounce;
      float near = 1.0 - smoothstep(uReach * 0.75, uReach, dist);
      vec3 plain = mix(vec3(0.016, 0.015, 0.021), textureLod(uSky, vec3(r.x, abs(r.y), r.z), 2.5).rgb, smoothstep(-0.02, 0.22, r.y));
      if (near > 0.0 && window > 0.02) bounce = mix(plain, traceCity(vWorld + n * 0.1, r, 520.0, uSteps, 0.8), near);
      else bounce = plain;
      vec3 glass = vec3(0.003, 0.004, 0.007) + bounce * fresnel * mix(0.8, 1.25, glassy);
      color = mix(wallColor, glass + lamp * inside * 1.9 * (1.0 - fresnel), window);
    }
    gl_FragColor = vec4(haze(color, vWorld), 1.0);
  }
`;

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

interface Tower { x: number; z: number; w: number; d: number; from: number; to: number; look: [number, number, number, number] }

function planCity(radius: number) {
  const random = seeded(20);
  const boxes: Tower[] = [];
  // The same buildings, listed by block for the ray tracer
  const lotsByBlock = new Map<string, Lot[]>();
  lotsByBlock.set('0,0', [{ x: 0, z: 4, w: WIDE, d: 22.6, shoulder: FLOOR_Y, neck: FLOOR_Y, height: FLOOR_Y, look: [0.31, 0.16, 0.9, 0.2] }]);
  const beacons: number[] = [];
  const hubs = [[-520, -820, 330, 300], [430, -980, 300, 340], [40, -1500, 420, 300], [-620, 260, 280, 210], [560, 180, 260, 220], [-260, 900, 240, 150], [900, -300, 300, 200]];
  const add = (x: number, z: number, w: number, d: number, from: number, to: number, look: Tower['look']) => boxes.push({ x, z, w, d, from, to, look });

  for (let i = -radius; i <= radius; i++) {
    for (let j = -radius; j <= radius; j++) {
      if (i === 0 && j === 0) continue;
      if (Math.hypot(i, j) > radius + 0.5) continue;
      const cx = i * BLOCK;
      const cz = j * BLOCK;
      const pull = hubs.reduce((sum, [x, z, reach, tall]) => sum + tall * Math.exp(-((cx - x) ** 2 + (cz - z) ** 2) / (reach * reach)), 0);
      // Keep the flight corridor in front, and the view behind, below the room
      const corridor = Math.abs(cx) < 130 && cz > 0 && cz < 1300 ? 62 : Infinity;
      const view = Math.abs(cx) < 230 && cz < 0 && cz > -430 ? 105 : Infinity;
      const limit = Math.min(corridor, view);
      const split = random() < (pull > 110 ? 0.7 : 0.3) ? 1 : random() < 0.75 ? 2 : 4;
      const lots = split === 1 ? [[0, 0, 50, 50]] : split === 2 ? [[-15.5, 0, 28, 58], [15.5, 0, 28, 58]] : [[-15.5, -15.5, 28, 28], [15.5, -15.5, 28, 28], [-15.5, 15.5, 28, 28], [15.5, 15.5, 28, 28]];
      for (const [lx, lz, lw, ld] of lots) {
        if (random() < 0.3) continue;
        const height = Math.min(limit * (0.45 + random() * 0.55), 12 + random() * 30 + pull * (0.28 + random() * 0.85));
        const look: Tower['look'] = [random(), 0.05 + random() * 0.17, random(), random()];
        const w = lw * (0.78 + random() * 0.2);
        const d = ld * (0.78 + random() * 0.2);
        const x = cx + lx;
        const z = cz + lz;
        const stepped = height > 95;
        const shoulder = stepped ? height * (0.42 + random() * 0.3) : height;
        const neck = stepped ? shoulder + (height - shoulder) * (0.5 + random() * 0.3) : height;
        const key = `${i},${j}`;
        lotsByBlock.set(key, [...(lotsByBlock.get(key) ?? []), { x, z, w, d, shoulder, neck, height, look }]);
        if (stepped) {
          add(x, z, w, d, 0, shoulder, look);
          add(x, z, w * 0.78, d * 0.78, shoulder, neck, look);
          add(x, z, w * 0.56, d * 0.56, neck, height, look);
          if (height > 170) {
            const mast = height + 14 + random() * 40;
            add(x, z, 1.1, 1.1, height, mast, [0, 0, 0, 0]);
            beacons.push(x, mast + 0.5, z, random());
          }
        } else {
          add(x, z, w, d, 0, height, look);
          if (random() < 0.6) add(x + (random() - 0.5) * w * 0.4, z + (random() - 0.5) * d * 0.4, 5, 4, height, height + 3, [0, 0, 0, 0]);
        }
      }
    }
  }

  beacons.push(TOWER_TIP.x, TOWER_TIP.y + 0.5, TOWER_TIP.z, 0.1);
  boxes.sort((a, b) => b.z - a.z);
  return { boxes, beacons, plan: createPlan(lotsByBlock, radius) };
}

export function createCity(renderer: THREE.WebGLRenderer, noise: THREE.Texture, day: THREE.Texture, small: boolean, painted: Painted) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 1, 16000);
  const radius = small ? 17 : 22;
  const { boxes, beacons, plan } = planCity(radius);
  const hdr = createSky(renderer, noise, small);
  const uniforms = {
    uNoise: { value: noise }, uSun: { value: DUSK_SUN }, uTime: { value: 0 }, uScale: { value: 1 },
    uSky: { value: hdr.texture }, uSoft: { value: hdr.soft },
    uPlan: { value: plan }, uReach: { value: 620 }, uSteps: { value: 8 },
    uMoon: { value: MOON }, uShade: { value: null as THREE.Texture | null }, uShadeMatrix: { value: new THREE.Matrix4() },
    uMasonry: { value: painted.masonry.map }, uPanel: { value: painted.boards.map }, uAsphalt: { value: painted.asphalt.map }, uRoofing: { value: painted.roofing.map },
  };
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const looks = new Float32Array(boxes.length * 4);
  const towers = new THREE.InstancedMesh(geometry, new THREE.ShaderMaterial({ uniforms, vertexShader: facadeVertex, fragmentShader: facadeFragment(radius) }), boxes.length);
  const matrix = new THREE.Matrix4();
  boxes.forEach((box, i) => {
    matrix.makeScale(box.w, box.to - box.from, box.d).setPosition(box.x, (box.from + box.to) / 2, box.z);
    towers.setMatrixAt(i, matrix);
    looks.set(box.look, i * 4);
  });
  geometry.setAttribute('aLook', new THREE.InstancedBufferAttribute(looks, 4));
  towers.frustumCulled = false;

  /* ── Streets: lamps, headlights and tail lights ── */
  const streets = new THREE.Mesh(new THREE.PlaneGeometry(30000, 30000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun;
      uniform float uTime, uReach;
      uniform int uSteps;
      uniform sampler2D uAsphalt;
      varying vec3 vWorld;
      ${noiseGLSL}
      ${skyGLSL}
      ${hdrSkyGLSL}
      ${windowsGLSL}
      ${cityTraceGLSL(radius)}
      ${moonGLSL}
      vec3 traffic(float across, float along, float road, float far) {
        vec3 sum = vec3(0.0);
        for (int i = 0; i < 4; i++) {
          float lane = float(i);
          float side = lane < 2.0 ? -1.0 : 1.0;
          float offset = side * (1.9 + 3.1 * mod(lane, 2.0));
          float s = along / 17.0 - side * uTime * (0.55 + 0.16 * mod(lane, 2.0)) + road * 3.7 + lane * 0.37;
          float there = step(0.62, hash(vec2(floor(s), road * 13.0 + lane)));
          float shape = smoothstep(0.17, 0.05, abs(fract(s) - 0.5)) * smoothstep(1.5, 0.5, abs(across - offset));
          vec3 tint = side < 0.0 ? vec3(1.0, 0.13, 0.05) * 1.5 : vec3(1.0, 0.86, 0.66) * 2.1;
          sum += tint * mix(shape * there, 0.03, far);
        }
        return sum;
      }
      void main() {
        vec2 p = vWorld.xz;
        vec2 grid = p / ${BLOCK.toFixed(1)};
        vec2 road = floor(grid) ;
        vec2 across = (fract(grid) - 0.5) * ${BLOCK.toFixed(1)};
        float blur = max(fwidth(p.x), fwidth(p.y));
        float far = smoothstep(1.2, 5.0, blur);
        vec2 on = 1.0 - smoothstep(vec2(7.6), vec2(8.6) + blur, abs(across));
        vec2 lamps = 0.5 + 0.5 * cos(p / 20.0 * 6.28318);
        lamps = mix(lamps * lamps, vec2(0.375), far);
        vec2 kerb = exp(-pow((abs(across) - 8.5) / 5.0, vec2(2.0)));
        vec3 lampLight = vec3(1.0, 0.50, 0.17) * (kerb.x * (0.10 + 0.42 * lamps.y) + kerb.y * (0.10 + 0.42 * lamps.x)) * 30.0;
        vec3 n = vec3(0.0, 1.0, 0.0);
        vec3 light = lampLight + skyLight(n) * 0.6 + MOONLIGHT * uMoon.y * moonShadow(vWorld, n) * 2.6;

        // Asphalt on the carriageway, slabs on the pavement, both worn
        vec3 worn = texture2D(uAsphalt, p / 12.0).rgb;
        worn *= worn;
        float carriage = max(on.x, on.y);
        vec2 slab = abs(fract(p / 1.8) - 0.5);
        float joints = 1.0 - 0.35 * step(0.475, max(slab.x, slab.y)) * (1.0 - smoothstep(0.1, 0.5, blur));
        vec3 albedo = mix(vec3(0.42, 0.40, 0.38) * (0.5 + worn) * joints, worn * 0.62, carriage);
        // Lane dashes and zebra crossings, wherever they are big enough to see
        float crisp = 1.0 - smoothstep(0.25, 1.4, blur);
        vec2 dash = step(abs(across), vec2(0.14 + blur * 0.5)) * step(0.5, fract(p.yx / 7.0));
        float junction = on.x * on.y;
        vec2 stripe = step(0.5, fract(p.yx / 1.3)) * step(9.4, abs(across)) * step(abs(across), vec2(12.4)) * on.yx;
        albedo = mix(albedo, vec3(0.78, 0.76, 0.70), crisp * max((dash.x * on.x + dash.y * on.y) * (1.0 - junction), max(stripe.x, stripe.y)) * 0.8);
        vec3 color = albedo * light * 0.32;

        // Rain left standing on the road: puddles mirror the buildings and the sky by ray tracing
        vec3 toRoad = vWorld - cameraPosition;
        float away = length(toRoad);
        float damp = smoothstep(0.42, 0.70, noise(vec3(p * 0.11, 4.0)) * 0.65 + noise(vec3(p * 0.45, 7.0)) * 0.35);
        float wet = mix(0.22, 1.0, damp) * mix(0.35, 1.0, carriage);
        vec3 incoming = toRoad / away;
        float grazing = 0.04 + 0.96 * pow(1.0 - clamp(-incoming.y, 0.0, 1.0), 5.0);
        float near = 1.0 - smoothstep(uReach * 1.1, uReach * 1.5, away);
        if (near > 0.0) {
          vec3 ripple = normalize(vec3((noise(vec3(p * 1.7, 1.0)) - 0.5) * 0.05, 1.0, (noise(vec3(p * 1.7, 5.0)) - 0.5) * 0.05));
          color += traceCity(vWorld + vec3(0.0, 0.05, 0.0), reflect(incoming, ripple), 420.0, uSteps, 2.0 - damp) * (grazing + 0.10) * wet * near * 1.6;
        }
        color += traffic(across.x, p.y, road.x, far) * on.x * (1.0 - on.y);
        color += traffic(across.y, p.x, road.y + 40.0, far) * on.y * (1.0 - on.x);
        float dist = length(vWorld - cameraPosition);
        vec3 rd = (vWorld - cameraPosition) / dist;
        gl_FragColor = vec4(mix(color, cityAir(rd, uSun), 1.0 - exp(-dist * 0.00044 - pow(dist / 2600.0, 4.0))), 1.0);
      }
    `,
  }));

  /* ── The HDR sky ── */
  const sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 32, 24), new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() { vDir = position; gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww; }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun;
      varying vec3 vDir;
      ${skyGLSL}
      ${hdrSkyGLSL}
      void main() {
        vec3 rd = normalize(vDir);
        gl_FragColor = vec4(mix(cityAir(rd, uSun), textureLod(uSky, rd, 0.0).rgb, smoothstep(-0.02, 0.10, rd.y)), 1.0);
      }
    `,
  }));
  sky.frustumCulled = false;
  // Nearest buildings first and sky last, so hidden pixels are never shaded
  towers.renderOrder = 1;
  streets.renderOrder = 2;
  sky.renderOrder = 3;

  /* ── Red aircraft beacons ── */
  const beaconGeometry = new THREE.BufferGeometry();
  const spots = new Float32Array((beacons.length / 4) * 3);
  const phases = new Float32Array(beacons.length / 4);
  for (let i = 0; i < phases.length; i++) {
    spots.set(beacons.slice(i * 4, i * 4 + 3), i * 3);
    phases[i] = beacons[i * 4 + 3];
  }
  beaconGeometry.setAttribute('position', new THREE.BufferAttribute(spots, 3));
  beaconGeometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  const lights = new THREE.Points(beaconGeometry, new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aPhase;
      uniform float uTime, uScale;
      varying float vOn;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(1400.0 / -view.z, 2.5, 12.0) * uScale;
        vOn = 0.25 + 0.75 * smoothstep(0.55, 1.0, sin(uTime * 2.4 + aPhase * 6.28318));
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vOn;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vec3(1.0, 0.10, 0.05) * 5.0 * vOn * smoothstep(1.0, 0.0, d), 1.0);
      }
    `,
  }));
  lights.frustumCulled = false;

  const room = createRoom(renderer, day, small, painted, hdr);

  const tower = createTower(uniforms, radius);
  scene.add(sky, streets, towers, tower.group, lights, room.group);

  const shade = createMoonShade(renderer, [towers, ...tower.solids], small);
  uniforms.uShade.value = shade.target.depthTexture;
  uniforms.uShadeMatrix.value.copy(shade.matrix);

  const eye = FLOOR_Y + 1.75;
  const path = {
    x: track([2.6, -330], [3, -270], [3.5, -90], [4, 14], [4.25, 30], [4.55, 3], [4.78, 0], [9, 0]),
    y: track([2.6, 1250], [3, 760], [3.5, 410], [4, FLOOR_Y + 17], [4.3, FLOOR_Y + 12], [4.6, eye + 2], [4.8, eye], [9, eye]),
    z: track([2.6, 1900], [3, 1380], [3.5, 760], [4, 215], [4.32, 110], [4.6, 42], [4.8, 10], [4.94, 5.0], [9, 5.0]),
    lookX: track([2.6, 60], [3, 40], [3.5, 0], [4, 0], [9, 0]),
    lookY: track([2.6, -200], [3, 80], [3.5, 205], [4, FLOOR_Y + 3], [4.6, FLOOR_Y + 2], [4.94, FLOOR_Y + 1.85], [9, FLOOR_Y + 1.85]),
    lookZ: track([2.6, -300], [3, -300], [3.5, -120], [4, 0], [4.7, -6], [9, -6]),
    fov: track([2.6, 58], [3, 50], [4, 42], [4.62, 54], [9, 54]),
    roll: track([2.6, 0], [3, 3], [3.5, -2.5], [4, 0]),
  };
  const look = new THREE.Vector3();

  return {
    scene,
    camera,
    room,
    textures: [hdr.texture, plan, shade.target, ...Object.values(painted).flatMap(({ map, bumpMap }) => [map, bumpMap])],
    /** Slower graphics chips trace shorter rays. */
    simplify() { uniforms.uReach.value = 420; uniforms.uSteps.value = 5; },
    update(t: number, time: number, pointer: THREE.Vector2, dpr: number) {
      const portrait = camera.aspect < 1;
      const inside = smoothstep(4.55, 4.88, t);
      const reach = (1 - inside) * 7 + 0.16;
      camera.position.set(path.x(t) + pointer.x * reach, path.y(t) + pointer.y * reach * 0.6, path.z(t) + (portrait ? inside * 1.2 : 0));
      look.set(path.lookX(t) + (portrait ? inside * 1.3 : 0), path.lookY(t), path.lookZ(t));
      camera.up.set(0, 1, 0);
      camera.lookAt(look);
      camera.rotateZ(path.roll(t) * Math.PI / 180);
      camera.fov = path.fov(t) * (portrait ? 1 + 0.32 * inside : 1);
      camera.near = 1 - 0.95 * smoothstep(4.3, 4.6, t);
      camera.updateProjectionMatrix();
      uniforms.uTime.value = time;
      uniforms.uScale.value = dpr;
      room.group.visible = t > 3.3;
      room.arrange(portrait);
      room.update(time, inside);
    },
  };
}
