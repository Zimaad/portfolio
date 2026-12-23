import * as THREE from 'three';
import { DUSK_SUN } from './clouds';
import { noiseGLSL, skyGLSL } from './glsl';
import { smoothstep, track } from './journey';
import { FLOOR_Y, createRoom } from './room';
import type { Painted } from './surfaces';
import { TOWER_TIP, createTower } from './tower';

const BLOCK = 80;
const STOREY = 3.6;

/* Facades are drawn entirely in the shader: every window is a cell with its own light, and up
   close each lit cell is ray-traced as a small furnished box, so offices have real depth. */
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

const facadeFragment = /* glsl */ `
  uniform vec3 uSun;
  varying vec3 vLocal, vNormalDir, vWorld, vSize;
  varying vec4 vLook;
  ${noiseGLSL}
  ${skyGLSL}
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
    vec3 color;
    if (abs(n.y) > 0.5) {
      float plant = step(0.62, noise(vec3(floor(vWorld.xz / 3.0), vLook.x * 30.0)));
      color = vec3(0.010, 0.012, 0.018) * (0.7 + plant * 0.8);
      vec2 rim = min(vLocal.xz, vSize.xz - vLocal.xz);
      color += vec3(0.05, 0.04, 0.035) * (1.0 - smoothstep(0.0, 0.7, min(rim.x, rim.y)));
    } else {
      bool side = abs(n.x) > 0.5;
      vec2 p = side ? vec2(vLocal.z, vLocal.y) : vec2(vLocal.x, vLocal.y);
      float width = side ? vSize.z : vSize.x;
      float columns = max(1.0, floor(width / mix(2.6, 5.2, vLook.w)));
      vec2 size = vec2(width / columns, ${STOREY.toFixed(1)});
      vec2 cell = floor(p / size);
      vec2 f = fract(p / size);
      vec2 blur = fwidth(p / size);
      float far = clamp(max(blur.x, blur.y) * 2.4 - 0.35, 0.0, 1.0);

      float id = vLook.x * 91.0 + (side ? 17.0 : 0.0) + n.x * 3.0 + n.z * 5.0;
      float glassy = step(0.45, vLook.z);
      vec2 frame = mix(vec2(0.20, 0.26), vec2(0.045, 0.10), glassy);
      vec2 edge = smoothstep(frame - blur, frame + blur, f) * smoothstep(frame - blur, frame + blur, 1.0 - f);
      float window = mix(edge.x * edge.y, (1.0 - 2.0 * frame.x) * (1.0 - 2.0 * frame.y), far);

      float floorMood = hash(vec2(cell.y, id));
      float chance = vLook.y * (0.35 + 1.3 * floorMood * floorMood);
      float wing = noise(vec3(cell * vec2(0.23, 0.6), id));
      float roll = hash(cell + id * 7.3);
      float on = step(roll, chance * smoothstep(0.28, 0.7, wing) * 1.7);
      float tone = hash(cell.yx + id * 3.1);
      vec3 lamp = mix(vec3(1.0, 0.56, 0.24), vec3(1.0, 0.76, 0.48), tone);
      lamp = mix(lamp, vec3(0.60, 0.78, 1.0), step(0.86, hash(vec2(cell.y * 0.7, id + 2.0))));
      float power = 0.30 + 0.75 * tone * tone;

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

      vec3 bounce = duskSky(reflect(rd, n), uSun, 1.0);
      float fresnel = 0.13 + 0.87 * pow(1.0 - max(dot(-rd, n), 0.0), 5.0);
      vec3 skin = mix(vec3(0.030, 0.027, 0.027), vec3(0.010, 0.014, 0.021), glassy);
      float facing = 0.55 + 0.45 * max(dot(n, normalize(vec3(uSun.x, 0.0, uSun.z))), 0.0);
      vec3 wallColor = skin * facing + skin * exp(-vWorld.y / 34.0) * vec3(5.0, 3.0, 1.5);
      vec3 glass = vec3(0.004, 0.006, 0.010) + bounce * fresnel * 0.9;
      color = mix(wallColor, glass + lamp * power * inside * on * 1.9, window);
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
        if (height > 95) {
          const shoulder = height * (0.42 + random() * 0.3);
          const neck = shoulder + (height - shoulder) * (0.5 + random() * 0.3);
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
  return { boxes, beacons };
}

export function createCity(renderer: THREE.WebGLRenderer, noise: THREE.Texture, day: THREE.Texture, small: boolean, painted: Painted) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 1, 16000);
  const uniforms = { uNoise: { value: noise }, uSun: { value: DUSK_SUN }, uTime: { value: 0 }, uScale: { value: 1 } };

  const { boxes, beacons } = planCity(small ? 17 : 22);
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const looks = new Float32Array(boxes.length * 4);
  const towers = new THREE.InstancedMesh(geometry, new THREE.ShaderMaterial({ uniforms, vertexShader: facadeVertex, fragmentShader: facadeFragment }), boxes.length);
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
      uniform float uTime;
      varying vec3 vWorld;
      ${noiseGLSL}
      ${skyGLSL}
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
        vec3 color = vec3(0.007, 0.008, 0.012);
        vec2 lamps = 0.5 + 0.5 * cos(p / 20.0 * 6.28318);
        lamps = mix(lamps * lamps, vec2(0.375), far);
        vec2 kerb = exp(-pow((abs(across) - 8.5) / 5.0, vec2(2.0)));
        color += vec3(1.0, 0.50, 0.17) * (kerb.x * (0.10 + 0.42 * lamps.y) + kerb.y * (0.10 + 0.42 * lamps.x)) * 0.85;
        color += traffic(across.x, p.y, road.x, far) * on.x * (1.0 - on.y);
        color += traffic(across.y, p.x, road.y + 40.0, far) * on.y * (1.0 - on.x);
        float dist = length(vWorld - cameraPosition);
        vec3 rd = (vWorld - cameraPosition) / dist;
        gl_FragColor = vec4(mix(color, cityAir(rd, uSun), 1.0 - exp(-dist * 0.00044 - pow(dist / 2600.0, 4.0))), 1.0);
      }
    `,
  }));

  /* ── Sky with a low cloud ceiling catching the city's glow ── */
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
      uniform float uTime;
      varying vec3 vDir;
      ${noiseGLSL}
      ${skyGLSL}
      void main() {
        vec3 rd = normalize(vDir);
        vec3 color = duskSky(rd, uSun, 1.0);
        color = mix(cityAir(rd, uSun), color, smoothstep(-0.005, 0.10, rd.y));
        float up = max(rd.y, 0.0);
        vec2 q = rd.xz / (up + 0.10);
        float cover = fbm(vec3(q * 1.5 + uTime * 0.006, 2.0));
        cover = smoothstep(0.44, 0.78, cover) * smoothstep(0.015, 0.20, up);
        vec3 lit = vec3(0.018, 0.021, 0.034) + vec3(0.075, 0.034, 0.022) * exp(-up * 6.0);
        gl_FragColor = vec4(mix(color, lit, cover * 0.72), 1.0);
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

  const room = createRoom(renderer, day, small, painted);

  const tower = createTower(uniforms);
  scene.add(sky, streets, towers, tower, lights, room.group);

  const eye = FLOOR_Y + 1.75;
  const path = {
    x: track([4.6, -330], [5, -270], [6, -90], [7, 14], [7.45, 1.2], [7.75, 0], [8, 0], [9, 0.35]),
    y: track([4.6, 1250], [5, 760], [6, 410], [7, FLOOR_Y + 17], [7.45, eye + 2], [7.75, eye], [8, eye], [9, eye - 0.1]),
    z: track([4.6, 1900], [5, 1380], [6, 760], [7, 215], [7.45, 46], [7.75, 9.5], [8, 5.2], [9, 3.2]),
    lookX: track([4.6, 60], [5, 40], [6, 0], [7, 0], [9, 0]),
    lookY: track([4.6, -200], [5, 80], [6, 205], [7, FLOOR_Y + 3], [7.45, FLOOR_Y + 2], [8, FLOOR_Y + 1.85], [9, FLOOR_Y + 1.8]),
    lookZ: track([4.6, -300], [5, -300], [6, -120], [7, 0], [7.6, -6], [9, -6]),
    fov: track([4.6, 58], [5, 50], [7, 42], [7.5, 56], [8, 54], [9, 50]),
    roll: track([4.6, 0], [5, 3], [6, -2.5], [7, 0]),
  };
  const look = new THREE.Vector3();

  return {
    scene,
    camera,
    room,
    update(t: number, time: number, pointer: THREE.Vector2, dpr: number) {
      const portrait = camera.aspect < 1;
      const inside = smoothstep(7.3, 7.9, t);
      const reach = (1 - inside) * 7 + 0.16;
      camera.position.set(path.x(t) + pointer.x * reach, path.y(t) + pointer.y * reach * 0.6, path.z(t) + (portrait ? inside * 1.2 : 0));
      look.set(path.lookX(t) + (portrait ? inside * 1.3 : 0), path.lookY(t), path.lookZ(t));
      camera.up.set(0, 1, 0);
      camera.lookAt(look);
      camera.rotateZ(path.roll(t) * Math.PI / 180);
      camera.fov = path.fov(t) * (portrait ? 1 + 0.32 * inside : 1);
      camera.near = 1 - 0.95 * smoothstep(7, 7.4, t);
      camera.updateProjectionMatrix();
      uniforms.uTime.value = time;
      uniforms.uScale.value = dpr;
      room.group.visible = t > 5.6;
      room.arrange(portrait);
      room.update(time, inside);
    },
  };
}
