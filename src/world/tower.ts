import * as THREE from 'three';
import { noiseGLSL, skyGLSL } from './glsl';
import { FLOOR_Y, ROOM } from './room';

/* The one building the camera gets close to. Unlike the rest of the city its fins and floor
   edges are real geometry, and its offices are ray-traced boxes with ceilings and furniture. */

const STOREY = 3.6;
const WIDE = 36;
const BAY = 2;
const SIDE_BAYS = 7;
const OPENING = 6; // half-width of the gap left for the room, on a bay line
const ROOF = FLOOR_Y + ROOM.height + 0.45 + 46.8;
const CROWN = ROOF + 11;

const instancedVertex = /* glsl */ `
  varying vec3 vWorld, vFace;
  void main() {
    vec4 world = instanceMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vFace = normal;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

/** Warm light spilling from the open floor and from the crown. */
const spillGLSL = /* glsl */ `
  vec3 spill(vec3 p) {
    vec2 away = max(abs(p.xy - vec2(0.0, ${(FLOOR_Y + ROOM.height / 2).toFixed(2)})) - vec2(${OPENING.toFixed(1)}, ${(ROOM.height / 2).toFixed(2)}), 0.0);
    float room = exp(-length(away) / 2.6) * step(0.0, p.z);
    float crown = step(${ROOF.toFixed(2)}, p.y) * exp(-(p.y - ${ROOF.toFixed(2)}) / 5.0);
    return vec3(1.0, 0.60, 0.30) * (room * 0.55 + crown * 1.1);
  }
  // Thinner than the haze over the rest of the city, so this tower always leads
  vec3 air(vec3 color, vec3 p) {
    vec3 ray = p - cameraPosition;
    float dist = length(ray);
    return mix(color, cityAir(ray / dist, uSun), 1.0 - exp(-dist * 0.00024));
  }
`;

const glassFragment = /* glsl */ `
  uniform vec3 uSun;
  varying vec3 vWorld, vFace;
  ${noiseGLSL}
  ${skyGLSL}
  ${spillGLSL}

  // What the glass mirrors: dusk sky above a dark skyline, with street glow welling up from below
  vec3 mirrored(vec3 r) {
    vec3 sky = duskSky(vec3(r.x, abs(r.y), r.z), uSun, 1.0) * 1.25;
    float turn = atan(r.x, r.z) * 26.0;
    float roof = 0.015 + 0.13 * pow(hash(vec2(floor(turn), 3.0)), 2.0);
    float block = 0.6 + 0.8 * hash(vec2(floor(turn * 0.7), 8.0));
    vec3 blocks = vec3(0.012, 0.015, 0.026) * block + vec3(0.17, 0.085, 0.035) * smoothstep(0.0, -0.55, r.y);
    return mix(blocks, sky, smoothstep(roof - 0.004, roof + 0.004, r.y));
  }

  void main() {
    vec3 n = normalize(vFace);
    vec3 rd = normalize(vWorld - cameraPosition);
    if (abs(n.y) > 0.5) {
      gl_FragColor = vec4(vec3(0.012, 0.013, 0.018) + spill(vWorld) * 0.2, 1.0);
      return;
    }
    bool side = abs(n.x) > 0.5;
    float bay = side ? ${(ROOM.depth / SIDE_BAYS).toFixed(4)} : ${BAY.toFixed(1)};
    float along = side ? vWorld.z + ${(ROOM.depth / 2).toFixed(2)} : vWorld.x + ${(WIDE / 2).toFixed(1)};
    vec2 p = vec2(along / bay, vWorld.y / ${STOREY.toFixed(1)});
    vec2 cell = floor(p);
    vec2 f = fract(p);
    vec2 blur = fwidth(p);
    float far = smoothstep(0.35, 0.9, max(blur.x, blur.y));
    float face = side ? n.x * 11.0 : n.z * 5.0;

    // Every pane is hung a fraction of a degree off true, which is what makes real glass towers shimmer
    vec2 tilt = (vec2(hash(cell + face), hash(cell.yx + face + 9.0)) - 0.5) * 0.030;
    vec3 across = side ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
    vec3 pane = normalize(n + across * tilt.x + vec3(0.0, tilt.y, 0.0));
    float fresnel = 0.10 + 0.90 * pow(1.0 - clamp(dot(-rd, pane), 0.0, 1.0), 5.0);
    vec3 color = vec3(0.003, 0.004, 0.007) + mirrored(reflect(rd, pane)) * fresnel;

    // Offices are two bays wide
    float office = floor(p.x / 2.0);
    vec2 id = vec2(office + face, cell.y);
    float floorMood = hash(vec2(cell.y, face + 2.0));
    float on = step(hash(id * 1.31 + 4.0), floorMood > 0.80 ? 0.92 : 0.17);
    vec3 lamp = mix(vec3(1.0, 0.64, 0.34), vec3(1.0, 0.80, 0.58), hash(id + 7.0));
    if (floorMood > 0.80 && fract(floorMood * 37.0) > 0.6) lamp = vec3(0.74, 0.86, 1.0);
    float power = 0.30 + 0.55 * hash(id + 1.0);

    if (on > 0.5) {
      vec3 inside = vec3(0.42);
      if (far < 0.95) {
        vec3 room = vec3(bay * 2.0, ${STOREY.toFixed(1)}, 7.0);
        vec3 from = vec3(fract(p.x / 2.0) * room.x, f.y * room.y, 0.0);
        vec3 dir = side ? vec3(rd.z, rd.y, abs(rd.x)) : vec3(rd.x, rd.y, abs(rd.z));
        vec3 wall = (step(0.0, dir) * room - from) / (dir + sign(dir) * 1e-4);
        float t = min(wall.x, min(wall.y, wall.z));
        vec3 hit = from + dir * t;
        float depth = 1.0 - 0.55 * hit.z / room.z;
        vec3 paint = mix(vec3(0.58, 0.52, 0.46), vec3(0.34, 0.37, 0.42), hash(id + 21.0));
        vec3 surface = paint * 0.62;
        if (t == wall.y && dir.y > 0.0) {
          vec2 grid = abs(fract(hit.xz / vec2(2.0, 1.75)) - 0.5);
          surface = vec3(0.42) + vec3(2.6) * step(grid.x, 0.30) * step(grid.y, 0.11);
        } else if (t == wall.y) {
          surface = vec3(0.17, 0.14, 0.12) * (0.8 + 0.4 * step(0.5, fract(hit.x * 1.5)));
        } else if (t == wall.z) {
          float kind = hash(id + 33.0);
          if (kind > 0.5) {
            float shelf = step(0.12, fract(hit.y * 2.2));
            float books = step(0.35, hash(floor(vec2(hit.x * 13.0, hit.y * 2.2)) + id));
            surface = mix(vec3(0.20, 0.13, 0.08), mix(vec3(0.5, 0.2, 0.13), vec3(0.20, 0.27, 0.34), hash(floor(vec2(hit.x * 13.0, hit.y * 2.2)))), shelf * books);
          } else {
            vec2 art = abs(hit.xy - vec2(room.x * (0.3 + 0.4 * kind), 1.9));
            surface = mix(surface, vec3(0.13, 0.14, 0.17), step(max(art.x - 0.62, art.y - 0.42), 0.0));
          }
        }
        // Desks, screens and chairs standing part-way in
        for (int i = 0; i < 2; i++) {
          float z = 1.6 + float(i) * 2.1;
          float at = z / max(dir.z, 1e-3);
          if (at > t) continue;
          vec3 q = from + dir * at;
          float seat = hash(id + float(i) * 5.0);
          float x = q.x - room.x * (0.28 + 0.44 * seat);
          float shape = step(abs(x), 0.92) * step(abs(q.y - 0.92), 0.035);
          shape = max(shape, step(abs(abs(x) - 0.84), 0.03) * step(q.y, 0.92));
          float screen = step(abs(x + 0.25), 0.36) * step(abs(q.y - 1.33), 0.23);
          float chair = step(length(vec2(x - 0.45, (q.y - 1.0) * 0.7)), 0.25) * step(0.5, seat);
          if (screen > 0.5) { surface = vec3(0.30, 0.42, 0.60) * (0.5 + 0.5 * step(0.4, fract(q.y * 21.0))); depth = 1.0; break; }
          if (max(shape, chair) > 0.5) { surface = vec3(0.045, 0.038, 0.035); break; }
        }
        // Some rooms have a curtain part-drawn
        float drawn = hash(id + 55.0);
        if (drawn > 0.68 && fract(p.x / 2.0) < (drawn - 0.55) * 1.6) {
          surface = vec3(0.52, 0.45, 0.38) * (0.72 + 0.28 * sin(from.x * 34.0 + sin(from.y * 1.7)));
          depth = 0.9;
        }
        inside = mix(surface * depth, vec3(0.42), far);
      }
      color += lamp * power * inside * (1.0 - fresnel) * 1.7;
    }

    // Opaque panel hiding each floor plate, with a fine metal transom above it
    float panel = 1.0 - smoothstep(0.17 - blur.y, 0.17 + blur.y, f.y);
    color = mix(color, vec3(0.010, 0.011, 0.015) + mirrored(reflect(rd, n)) * fresnel * 0.5, panel * (1.0 - far));
    float transom = 1.0 - smoothstep(0.010, 0.010 + blur.y * 1.5, abs(f.y - 0.175));
    color = mix(color, vec3(0.040, 0.034, 0.030), transom * (1.0 - far));
    color += spill(vWorld) * 0.035;
    gl_FragColor = vec4(air(color, vWorld), 1.0);
  }
`;

const metalFragment = /* glsl */ `
  uniform vec3 uSun;
  varying vec3 vWorld, vFace;
  ${noiseGLSL}
  ${skyGLSL}
  ${spillGLSL}
  void main() {
    vec3 n = normalize(vFace);
    vec3 rd = normalize(vWorld - cameraPosition);
    float brushed = 0.82 + 0.36 * noise(vec3(vWorld.x * 7.0 + vWorld.z * 7.0, vWorld.y * 0.6, 1.0));
    float joint = smoothstep(0.0, 0.03, abs(fract(vWorld.y / ${STOREY.toFixed(1)} + 0.5) - 0.5));
    vec3 bronze = vec3(0.30, 0.215, 0.155) * brushed;
    vec3 r = reflect(rd, n);
    float fresnel = 0.35 + 0.65 * pow(1.0 - clamp(dot(-rd, n), 0.0, 1.0), 4.0);
    vec3 ambient = duskSky(vec3(n.x, abs(n.y) + 0.12, n.z), uSun, 1.0) * 0.9 + vec3(0.050, 0.030, 0.018) * exp(-vWorld.y / 60.0);
    vec3 color = bronze * ambient + bronze * duskSky(vec3(r.x, abs(r.y), r.z), uSun, 1.0) * fresnel * 1.5;
    color += bronze * vec3(0.10, 0.062, 0.034);
    color += bronze * spill(vWorld) * 2.4;
    gl_FragColor = vec4(air(color * (0.55 + 0.45 * joint), vWorld), 1.0);
  }
`;

type Box = [w: number, h: number, d: number, x: number, y: number, z: number];

function instances(boxes: Box[], material: THREE.Material) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, boxes.length);
  const matrix = new THREE.Matrix4();
  boxes.forEach(([w, h, d, x, y, z], i) => mesh.setMatrixAt(i, matrix.makeScale(w, h, d).setPosition(x, y, z)));
  mesh.frustumCulled = false;
  return mesh;
}

export const TOWER_TIP = CROWN + 44;

export function createTower(uniforms: Record<string, THREE.IUniform>) {
  const group = new THREE.Group();
  const { width, depth, height } = ROOM;
  const slab = 0.45;
  const roomTop = FLOOR_Y + height + slab;
  const front = depth / 2;
  const wing = (WIDE - width) / 2;

  /* ── Glass volumes, leaving the room's floor open ── */
  const glass: Box[] = [
    [WIDE, FLOOR_Y - slab, depth, 0, (FLOOR_Y - slab) / 2, 0],
    [WIDE, ROOF - roomTop, depth, 0, (ROOF + roomTop) / 2, 0],
    [WIDE - 7, 15, depth - 4, 0, ROOF + 7.5, 0],
  ];
  for (const s of [-1, 1]) glass.push([wing, height + slab * 2, depth, s * (width + wing) / 2, FLOOR_Y + height / 2, 0]);
  group.add(instances(glass, new THREE.ShaderMaterial({ uniforms, vertexShader: instancedVertex, fragmentShader: glassFragment })));

  /* ── Bronze fins and floor edges ── */
  const metal: Box[] = [];
  const upright = (w: number, d: number, x: number, z: number, from: number, to: number) => metal.push([w, to - from, d, x, (from + to) / 2, z]);
  for (let i = 0; i <= WIDE / BAY; i++) {
    const x = i * BAY - WIDE / 2;
    const strong = i % 3 === 0;
    for (const s of [-1, 1]) {
      const reach = strong ? 0.62 : 0.34;
      const z = s * (front + reach / 2);
      const w = strong ? 0.2 : 0.09;
      if (Math.abs(x) < OPENING - 0.1) {
        upright(w, reach, x, z, 0, FLOOR_Y - slab);
        upright(w, reach, x, z, roomTop, CROWN);
      } else upright(w, reach, x, z, 0, CROWN);
    }
  }
  for (let i = 1; i < SIDE_BAYS; i++) for (const s of [-1, 1]) upright(0.34, 0.09, s * (WIDE / 2 + 0.17), i * depth / SIDE_BAYS - front, 0, CROWN);
  for (let y = STOREY; y < ROOF; y += STOREY) {
    const open = y > FLOOR_Y - 0.6 && y < roomTop + 0.1;
    for (const s of [-1, 1]) {
      const z = s * (front + 0.11);
      if (open) for (const e of [-1, 1]) metal.push([WIDE / 2 - OPENING, 0.2, 0.22, e * (WIDE / 2 + OPENING) / 2, y, z]);
      else metal.push([WIDE, 0.2, 0.22, 0, y, z]);
      metal.push([0.22, 0.2, depth, s * (WIDE / 2 + 0.11), y, 0]);
    }
  }
  // Rails tying the crown together, then the mast
  for (const y of [ROOF + 5.4, CROWN]) for (const s of [-1, 1]) {
    metal.push([WIDE + 0.4, 0.26, 0.3, 0, y, s * (front + 0.2)]);
    metal.push([0.3, 0.26, depth + 0.4, s * (WIDE / 2 + 0.17), y, 0]);
  }
  metal.push([1.5, 14, 1.5, 0, CROWN + 9, 0], [0.8, 16, 0.8, 0, CROWN + 22, 0], [0.32, 16, 0.32, 0, CROWN + 36, 0]);
  group.add(instances(metal, new THREE.ShaderMaterial({ uniforms, vertexShader: instancedVertex, fragmentShader: metalFragment })));

  /* ── Light lines ── */
  const glow = (power: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.64, 0.34).multiplyScalar(power) });
  const crown: Box[] = [[WIDE, 0.16, 0.16, 0, ROOF + 0.1, front + 0.05], [WIDE, 0.16, 0.16, 0, ROOF + 0.1, -front - 0.05]];
  const frame: Box[] = [
    [OPENING * 2, 0.07, 0.12, 0, roomTop - 0.12, front + 0.24],
    [OPENING * 2 + 0.5, 0.07, 0.12, 0, FLOOR_Y - 0.62, front + 2.62],
  ];
  for (const s of [-1, 1]) frame.push([0.07, height + 0.4, 0.12, s * (OPENING - 0.08), FLOOR_Y + height / 2, front + 0.24]);
  group.add(instances(crown, glow(3)), instances(frame, glow(3.4)));
  return group;
}
