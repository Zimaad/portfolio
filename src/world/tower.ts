import * as THREE from 'three';
import { noiseGLSL, skyGLSL } from './glsl';
import { lampMaterial, roundNormals } from './lamp';
import { FLOOR_Y, ROOM, TERRACE } from './room';
import { hdrSkyGLSL } from './sky';
import { cityTraceGLSL, moonGLSL, windowsGLSL } from './trace';

/* The one building the camera gets close to. Unlike the rest of the city its fins and floor
   edges are real geometry, and its offices are ray-traced boxes with ceilings and furniture.
   The room sits on its roof, as the middle of a penthouse with a glass wing on either side. */

const STOREY = 3.6;
export const WIDE = 36;
const BAY = 2;
const SIDE_BAYS = 11;
const BACK = -ROOM.depth / 2;
const FRONT = ROOM.depth / 2 + TERRACE;
const DEEP = FRONT - BACK;
const DECK = FLOOR_Y - 0.1;
/** The wings run from the room's walls out to here, and are one storey tall. */
const WING = 14;
const WING_FRONT = 5.5;

const instancedVertex = /* glsl */ `
  varying vec3 vWorld, vFace;
  void main() {
    vec4 world = instanceMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vFace = normal;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

/** Warm light from the penthouse, washing down over the top floors. */
const spillGLSL = /* glsl */ `
  vec3 spill(vec3 p) {
    float below = ${DECK.toFixed(2)} - p.y;
    return vec3(1.0, 0.60, 0.30) * (below > 0.0 ? 0.34 * exp(-below / 3.6) : 0.13);
  }
  // Thinner than the haze over the rest of the city, so this tower always leads
  vec3 air(vec3 color, vec3 p) {
    vec3 ray = p - cameraPosition;
    float dist = length(ray);
    return mix(color, cityAir(ray / dist, uSun), 1.0 - exp(-dist * 0.00024));
  }
`;

const glassFragment = (radius: number) => /* glsl */ `
  uniform vec3 uSun;
  uniform float uReach;
  uniform int uSteps;
  varying vec3 vWorld, vFace;
  ${noiseGLSL}
  ${skyGLSL}
  ${spillGLSL}
  ${hdrSkyGLSL}
  ${windowsGLSL}
  ${cityTraceGLSL(radius)}

  void main() {
    vec3 n = normalize(vFace);
    vec3 rd = normalize(vWorld - cameraPosition);
    if (abs(n.y) > 0.5) {
      gl_FragColor = vec4(vec3(0.012, 0.013, 0.018) + spill(vWorld) * 0.2, 1.0);
      return;
    }
    bool side = abs(n.x) > 0.5;
    float bay = side ? ${(DEEP / SIDE_BAYS).toFixed(4)} : ${BAY.toFixed(1)};
    float along = side ? vWorld.z + ${(-BACK).toFixed(2)} : vWorld.x + ${(WIDE / 2).toFixed(1)};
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
    // The real city behind the camera, ray-traced in every pane
    vec3 mirrored = traceCity(vWorld + n * 0.6, reflect(rd, pane), uReach * 1.6, uSteps + 1, 0.5) * 1.3;
    vec3 color = vec3(0.003, 0.004, 0.007) + mirrored * fresnel;

    // Offices are two bays wide
    float office = floor(p.x / 2.0);
    vec2 id = vec2(office + face, cell.y);
    float floorMood = hash(vec2(cell.y, face + 2.0));
    float on = step(hash(id * 1.31 + 4.0), floorMood > 0.80 ? 0.92 : 0.17);
    vec3 lamp = mix(vec3(1.0, 0.64, 0.34), vec3(1.0, 0.80, 0.58), hash(id + 7.0));
    if (floorMood > 0.80 && fract(floorMood * 37.0) > 0.6) lamp = vec3(0.74, 0.86, 1.0);
    float power = 0.30 + 0.55 * hash(id + 1.0);
    // The penthouse wings: every room lit, warm and furnished
    float home = step(${FLOOR_Y.toFixed(2)}, vWorld.y);
    if (home > 0.5) { on = 1.0; power = 0.95; lamp = vec3(1.0, 0.68, 0.40); }

    if (on > 0.5) {
      vec3 inside = vec3(0.42);
      if (far < 0.95) {
        vec3 room = vec3(bay * 2.0, ${STOREY.toFixed(1)}, 7.0);
        vec3 from = vec3(fract(p.x / 2.0) * room.x, f.y * room.y, 0.0);
        if (home > 0.5 && !side) {
          // Each wing is one wide living space
          room.x = ${(WING - 6).toFixed(1)};
          from.x = vWorld.x > 0.0 ? vWorld.x - 6.0 : vWorld.x + ${WING.toFixed(1)};
        }
        float mid = room.x * 0.5;
        vec3 dir = side ? vec3(rd.z, rd.y, abs(rd.x)) : vec3(rd.x, rd.y, abs(rd.z));
        vec3 wall = (step(0.0, dir) * room - from) / (dir + sign(dir) * 1e-4);
        float t = min(wall.x, min(wall.y, wall.z));
        vec3 hit = from + dir * t;
        float depth = 1.0 - 0.55 * hit.z / room.z;
        vec3 paint = mix(vec3(0.58, 0.52, 0.46), vec3(0.34, 0.37, 0.42), hash(id + 21.0));
        vec3 surface = home > 0.5 ? vec3(0.24, 0.165, 0.115) : paint * 0.62;
        if (t == wall.y && dir.y > 0.0) {
          vec2 grid = abs(fract(hit.xz / vec2(2.0, 1.75)) - 0.5);
          surface = home > 0.5 ? vec3(0.30, 0.25, 0.20) + vec3(1.6) * smoothstep(0.5, 0.0, min(hit.z, room.z - hit.z)) : vec3(0.42) + vec3(2.6) * step(grid.x, 0.30) * step(grid.y, 0.11);
        } else if (t == wall.y) {
          surface = (home > 0.5 ? vec3(0.34, 0.21, 0.13) : vec3(0.17, 0.14, 0.12)) * (0.8 + 0.4 * step(0.5, fract(hit.x * 1.5)));
        } else if (t == wall.z) {
          float kind = hash(id + 33.0);
          if (home > 0.5) {
            // Walnut panelling with one large painting, washed from above
            surface = vec3(0.30, 0.17, 0.095) * (0.75 + 0.25 * step(0.05, fract(hit.x * 1.6))) * (0.55 + 0.75 * smoothstep(0.6, 3.6, hit.y));
            vec2 art = abs(hit.xy - vec2(mid, 1.95));
            if (max(art.x - 0.95, art.y - 0.6) < 0.0) surface = mix(vec3(0.62, 0.47, 0.33), vec3(0.16, 0.20, 0.24), smoothstep(-0.25, 0.25, hit.y - 1.95 + 0.22 * sin(hit.x * 3.0 + kind * 9.0)));
          } else if (kind > 0.5) {
            float shelf = step(0.12, fract(hit.y * 2.2));
            float books = step(0.35, hash(floor(vec2(hit.x * 13.0, hit.y * 2.2)) + id));
            surface = mix(vec3(0.20, 0.13, 0.08), mix(vec3(0.5, 0.2, 0.13), vec3(0.20, 0.27, 0.34), hash(floor(vec2(hit.x * 13.0, hit.y * 2.2)))), shelf * books);
          } else {
            vec2 art = abs(hit.xy - vec2(room.x * (0.3 + 0.4 * kind), 1.9));
            surface = mix(surface, vec3(0.13, 0.14, 0.17), step(max(art.x - 0.62, art.y - 0.42), 0.0));
          }
        }
        // Desks, screens and chairs standing part-way in
        if (home > 0.5) {
          // A sofa under a hanging lamp, with a tall lamp beside it
          vec3 q = from + dir * (3.4 / max(dir.z, 1e-3));
          vec2 s = q.xy - vec2(mid, 0.0);
          float sofa = step(max(abs(s.x) - 1.25, s.y - 0.70), 0.0);
          float cushions = step(length(vec2(abs(abs(s.x) - 0.7) * 1.1, s.y - 0.62)), 0.2);
          // Lamps fade out over at least a pixel and a half: a hard edge this bright would sparkle as the camera moves
          float soft = max(0.012, 1.5 * max(blur.x * bay, blur.y * ${STOREY.toFixed(1)}));
          float hang = length(q.xy - vec2(mid, 2.35));
          float globe = 1.0 - smoothstep(0.26 - soft, 0.26 + soft, hang);
          float shade = (1.0 - smoothstep(-soft, soft, abs(q.x - mid + 1.8) - 0.24 + 0.12 * (q.y - 1.35))) * (1.0 - smoothstep(0.2 - soft, 0.2 + soft, abs(q.y - 1.6)));
          float stick = max(step(abs(q.x - mid + 1.8), 0.02) * step(q.y, 1.4), step(abs(q.x - mid), 0.012) * step(2.4, q.y));
          if (cushions > 0.5) surface = vec3(0.72, 0.52, 0.36);
          else if (sofa > 0.5) surface = vec3(0.34, 0.29, 0.24) * (0.6 + 0.6 * smoothstep(0.0, 0.7, s.y));
          else if (stick > 0.5) surface = vec3(0.10, 0.07, 0.04);
          float lampLit = max(globe, shade);
          surface = mix(surface, vec3(1.5), lampLit) + vec3(0.30, 0.24, 0.18) * exp(-hang * 2.2);
          depth = mix(depth, 1.0, lampLit);
        } else for (int i = 0; i < 2; i++) {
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
          if (screen > 0.5) { surface = vec3(0.30, 0.42, 0.60) * mix(0.5 + 0.5 * step(0.4, fract(q.y * 21.0)), 0.8, smoothstep(0.006, 0.02, blur.y * ${STOREY.toFixed(1)})); depth = 1.0; break; }
          if (max(shape, chair) > 0.5) { surface = vec3(0.045, 0.038, 0.035); break; }
        }
        // Some rooms have a curtain part-drawn
        float drawn = hash(id + 55.0);
        if (home > 0.5 ? abs(from.x / room.x - 0.5) > 0.445 : drawn > 0.68 && fract(p.x / 2.0) < (drawn - 0.55) * 1.6) {
          surface = vec3(0.52, 0.45, 0.38) * (0.72 + 0.28 * sin(from.x * 34.0 + sin(from.y * 1.7)) * (1.0 - smoothstep(0.03, 0.09, blur.x * bay)));
          depth = 0.9;
        }
        inside = mix(surface * depth, vec3(0.42), far);
      }
      color += lamp * power * inside * (1.0 - fresnel) * 1.7;
    }

    // Opaque panel hiding each floor plate, with a fine metal transom above it
    float panel = 1.0 - smoothstep(0.17 - blur.y, 0.17 + blur.y, f.y);
    color = mix(color, vec3(0.010, 0.011, 0.015) + mirrored * fresnel * 0.5, panel * (1.0 - far) * (1.0 - home));
    float transom = 1.0 - smoothstep(0.010, 0.010 + blur.y * 1.5, abs(f.y - 0.175));
    color = mix(color, vec3(0.040, 0.034, 0.030), transom * (1.0 - far) * (1.0 - home));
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
  ${hdrSkyGLSL}
  ${moonGLSL}
  void main() {
    vec3 n = normalize(vFace);
    vec3 rd = normalize(vWorld - cameraPosition);
    float streak = vWorld.x * 7.0 + vWorld.z * 7.0;
    // Fades to its average before the streaks get finer than the pixels
    float brushed = mix(0.82 + 0.36 * noise(vec3(streak, vWorld.y * 0.6, 1.0)), 1.0, smoothstep(0.2, 0.7, fwidth(streak)));
    float joint = smoothstep(0.0, 0.03, abs(fract(vWorld.y / ${STOREY.toFixed(1)} + 0.5) - 0.5));
    vec3 bronze = vec3(0.30, 0.215, 0.155) * brushed;
    vec3 r = reflect(rd, n);
    float fresnel = 0.35 + 0.65 * pow(1.0 - clamp(dot(-rd, n), 0.0, 1.0), 4.0);
    vec3 ambient = duskSky(vec3(n.x, abs(n.y) + 0.12, n.z), uSun, 1.0) * 0.9 + vec3(0.050, 0.030, 0.018) * exp(-vWorld.y / 60.0);
    vec3 color = bronze * ambient + bronze * textureLod(uSky, vec3(r.x, abs(r.y), r.z), 3.5).rgb * fresnel * 1.7;
    float facingMoon = max(dot(n, uMoon), 0.0);
    if (facingMoon > 0.0) color += bronze * MOONLIGHT * facingMoon * moonShadow(vWorld, n) * 2.2;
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

/** Top of the mast, where the red beacon sits. */
export const TOWER_TIP = new THREE.Vector3(10, FLOOR_Y + 41, -4.6);

export function createTower(uniforms: Record<string, THREE.IUniform>, radius: number) {
  const group = new THREE.Group();
  const { width, height } = ROOM;
  const middle = (FRONT + BACK) / 2;
  const wingDepth = WING_FRONT - BACK;

  /* ── Glass volumes: the office tower, then the two wings of the penthouse ── */
  const glass: Box[] = [[WIDE, DECK, DEEP, 0, DECK / 2, middle]];
  for (const s of [-1, 1]) glass.push([WING - 6, STOREY, wingDepth, s * (WING + 6) / 2, FLOOR_Y + STOREY / 2, (WING_FRONT + BACK) / 2]);
  const body = instances(glass, new THREE.ShaderMaterial({ uniforms, vertexShader: instancedVertex, fragmentShader: glassFragment(radius) }));
  group.add(body);

  /* ── Bronze fins and floor edges ── */
  const metal: Box[] = [];
  const upright = (w: number, d: number, x: number, z: number, from: number, to: number) => metal.push([w, to - from, d, x, (from + to) / 2, z]);
  for (let i = 0; i <= WIDE / BAY; i++) {
    const strong = i % 3 === 0;
    const reach = strong ? 0.62 : 0.34;
    for (const z of [FRONT + reach / 2, BACK - reach / 2]) upright(strong ? 0.2 : 0.09, reach, i * BAY - WIDE / 2, z, 0, DECK);
  }
  for (let i = 1; i < SIDE_BAYS; i++) for (const s of [-1, 1]) upright(0.34, 0.09, s * (WIDE / 2 + 0.17), BACK + i * DEEP / SIDE_BAYS, 0, DECK);
  for (let y = STOREY; y < DECK - 1; y += STOREY) {
    metal.push([WIDE, 0.2, 0.22, 0, y, FRONT + 0.11], [WIDE, 0.2, 0.22, 0, y, BACK - 0.11]);
    for (const s of [-1, 1]) metal.push([0.22, 0.2, DEEP, s * (WIDE / 2 + 0.11), y, middle]);
  }
  // Deep band around the edge of the terrace
  for (const z of [FRONT + 0.35, BACK - 0.35]) metal.push([WIDE + 1.4, 0.55, 0.7, 0, DECK - 0.2, z]);
  for (const s of [-1, 1]) metal.push([0.7, 0.55, DEEP, s * (WIDE / 2 + 0.35), DECK - 0.2, middle]);

  /* ── The penthouse: walls either side of the room, and thin roofs that float past the glass ── */
  for (const s of [-1, 1]) {
    metal.push([6 - width / 2, height, ROOM.depth, s * (6 + width / 2) / 2, FLOOR_Y + height / 2, 0]);
    metal.push([WING - 6 + 1.6, 0.3, wingDepth + 2.4, s * ((WING + 6) / 2 + 0.8), FLOOR_Y + STOREY + 0.15, (WING_FRONT + BACK) / 2 + 1.2]);
    for (let x = 8; x <= WING; x += 2) upright(0.08, 0.14, s * x, WING_FRONT + 0.05, FLOOR_Y, FLOOR_Y + STOREY);
    upright(0.24, 0.24, s * 7.6, ROOM.depth / 2 + 2.7, FLOOR_Y, FLOOR_Y + height);
  }
  const roof = FLOOR_Y + height + 0.28;
  metal.push([16.8, 0.36, ROOM.depth + 4, 0, roof, 1.7]);
  metal.push([5, 0.5, 6.4, 0, roof + 0.4, -1.5], [3.2, 1.5, 3.4, -5.4, roof + 0.9, -4.6]);
  // Mast on the shoulder of the roof
  const { x, y, z } = TOWER_TIP;
  metal.push([0.8, 14, 0.8, x, FLOOR_Y + 9, z], [0.42, 14, 0.42, x, FLOOR_Y + 22, z], [0.18, y - FLOOR_Y - 28, 0.18, x, (y + FLOOR_Y + 28) / 2, z]);
  const frame = instances(metal, new THREE.ShaderMaterial({ uniforms, vertexShader: instancedVertex, fragmentShader: metalFragment }));
  group.add(frame);

  /* ── Light lines ── */
  const glow = (power: number) => lampMaterial(new THREE.Color(1, 0.64, 0.34), power);
  const lines: Box[] = [
    [WIDE + 1.2, 0.07, 0.1, 0, DECK - 0.52, FRONT + 0.6],
    [WIDE + 1.2, 0.07, 0.1, 0, DECK - 0.52, BACK - 0.6],
    [16.4, 0.06, 0.08, 0, roof - 0.2, ROOM.depth / 2 + 3.5],
  ];
  for (const s of [-1, 1]) {
    lines.push([0.1, 0.07, DEEP + 1.2, s * (WIDE / 2 + 0.6), DECK - 0.52, middle]);
    lines.push([WING - 6 + 1.2, 0.05, 0.07, s * ((WING + 6) / 2 + 0.8), FLOOR_Y + STOREY - 0.02, WING_FRONT + 2.2]);
  }
  const lit = [instances(lines, glow(3.2)), instances([[4.6, 0.04, 6, 0, roof + 0.67, -1.5]], glow(0.9))];
  lit.forEach(mesh => roundNormals(mesh.geometry));
  group.add(...lit);
  return { group, solids: [body, frame] };
}
