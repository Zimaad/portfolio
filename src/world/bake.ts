import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { noiseGLSL } from './glsl';
import { hdrSkyGLSL, type HdrSky } from './sky';

/* The penthouse is lit by path tracing. While the page loads, the GPU fires rays from every point on
   the floor, walls and ceiling to the room's planar lights (and off its surfaces for one bounce),
   which gives true soft shadows, corner darkening and colour bleeding. The result is kept in one
   image, so showing it costs almost nothing. The floor then traces its reflections live. */

const X = 5.7;
const TOP = 4.66;
const BACK = -6.75;
const FRONT = 7.3;

export const FLOOR = 0;
export const CEILING = 1;
export const RIGHT = 2;
export const LEFT = 3;
export const REAR = 4;

type V3 = [number, number, number];
/** Furniture as the rays see it: centre, half size, colour. */
const BLOCKERS: [V3, V3, V3][] = [
  [[0, 0.76, -4.7], [1.55, 0.03, 0.525], [0.12, 0.06, 0.03]],
  [[1.08, 0.36, -4.7], [0.22, 0.36, 0.36], [0.06, 0.04, 0.03]],
  [[-0.12, 1.29, -4.9], [0.68, 0.3, 0.02], [0.01, 0.01, 0.01]],
  [[0.62, 0.5, -3.45], [0.26, 0.05, 0.26], [0.01, 0.01, 0.012]],
  [[0.80, 0.95, -3.27], [0.2, 0.3, 0.14], [0.01, 0.01, 0.012]],
  [[-5.36, 0.41, -3.4], [0.25, 0.34, 2.1], [0.12, 0.06, 0.03]],
  [[-5.44, 2.15, -3.4], [0.15, 0.13, 2.1], [0.13, 0.08, 0.05]],
  [[-5.44, 2.99, -3.4], [0.15, 0.06, 2.1], [0.12, 0.06, 0.03]],
  [[-3.72, 0.34, -1.75], [0.51, 0.19, 1.45], [0.03, 0.10, 0.06]],
  [[-4.13, 0.62, -1.75], [0.12, 0.28, 1.45], [0.03, 0.10, 0.06]],
  [[-3.72, 0.46, -3.11], [0.51, 0.21, 0.12], [0.03, 0.10, 0.06]],
  [[-3.72, 0.46, -0.39], [0.51, 0.21, 0.12], [0.03, 0.10, 0.06]],
  [[-2.0, 0.385, -1.75], [0.5, 0.025, 0.5], [0.02, 0.02, 0.02]],
  [[-1.48, 0.495, -1.25], [0.3, 0.02, 0.3], [0.12, 0.06, 0.03]],
  [[4.12, 0.7, -6.5], [1.4, 0.7, 0.25], [0.02, 0.02, 0.02]],
  [[4.35, 0.42, -2.9], [0.5, 0.15, 0.5], [0.13, 0.15, 0.19]],
  [[4.76, 0.8, -2.83], [0.13, 0.36, 0.46], [0.13, 0.15, 0.19]],
  [[3.02, 0.24, -2.6], [0.28, 0.16, 0.28], [0.18, 0.05, 0.02]],
  [[4.2, 0.47, -3.95], [0.2, 0.03, 0.2], [0.12, 0.06, 0.03]],
  [[-4.15, 0.22, -6.05], [0.2, 0.22, 0.2], [0.6, 0.5, 0.4]],
  [[-4.45, 0.21, 0.35], [0.24, 0.21, 0.24], [0.5, 0.32, 0.14]],
];

const n = (value: number) => value.toFixed(4);

/** Where each surface lives in the shared light image: x, y, width, height (0–1). */
const RECTS = [[0, 0, 0.5, 0.625], [0.5, 0, 0.5, 0.625], [0, 0.625, 0.625, 0.1875], [0, 0.8125, 0.625, 0.1875], [0.625, 0.625, 0.375, 0.1875]];

const atlasGLSL = /* glsl */ `
  const vec4 RECTS[5] = vec4[5](${RECTS.map(r => `vec4(${r.map(n).join(', ')})`).join(', ')});
  vec2 lightUv(int side, vec3 p) {
    vec2 at = side < 2 ? vec2((p.x + 5.8) / 11.6, (p.z + 7.3) / 14.6)
      : side < 4 ? vec2((p.z + 7.3) / 14.6, p.y / 5.0) : vec2((p.x + 5.8) / 11.6, p.y / 5.0);
    vec4 r = RECTS[side];
    // Half a texel in from the edge, so neighbours in the image never bleed together
    return r.xy + clamp(at, 0.0, 1.0) * (r.zw - 0.006) + 0.003;
  }
`;

const boxesGLSL = /* glsl */ `
  const int BOXES = ${BLOCKERS.length};
  uniform vec3 uBoxAt[BOXES];
  uniform vec3 uBoxHalf[BOXES];
  uniform vec3 uBoxTint[BOXES];
  float hitBoxes(vec3 ro, vec3 rd, float limit, out int which, out vec3 n) {
    vec3 inv = 1.0 / (rd + vec3(1e-6) * (step(0.0, rd) * 2.0 - 1.0));
    float best = limit;
    which = -1;
    n = vec3(0.0);
    for (int i = 0; i < BOXES; i++) {
      vec3 m = inv * (ro - uBoxAt[i]), k = abs(inv) * uBoxHalf[i];
      vec3 a = -m - k, b = -m + k;
      float near = max(max(a.x, a.y), a.z);
      if (near > 0.0 && near < best && near < min(min(b.x, b.y), b.z)) { best = near; which = i; n = step(vec3(near), a) * -sign(rd); }
    }
    return best;
  }
`;

const shellGLSL = /* glsl */ `
  /** Which wall, floor or ceiling a ray inside the room lands on. 5 is the glass front. */
  float hitShell(vec3 ro, vec3 rd, out int side, out vec3 n) {
    vec3 d = rd + vec3(1e-6) * (step(0.0, rd) * 2.0 - 1.0);
    vec3 t = (vec3(d.x > 0.0 ? ${n(X)} : ${n(-X)}, d.y > 0.0 ? ${n(TOP)} : 0.0, d.z > 0.0 ? ${n(FRONT)} : ${n(BACK)}) - ro) / d;
    t = mix(t, vec3(1e5), step(t, vec3(1e-4)));
    if (t.y < t.x && t.y < t.z) { side = d.y > 0.0 ? ${CEILING} : ${FLOOR}; n = vec3(0.0, -sign(d.y), 0.0); return t.y; }
    if (t.x < t.z) { side = d.x > 0.0 ? ${RIGHT} : ${LEFT}; n = vec3(-sign(d.x), 0.0, 0.0); return t.x; }
    side = d.z > 0.0 ? 5 : ${REAR}; n = vec3(0.0, 0.0, -sign(d.z)); return t.z;
  }
  const vec3 PAINT[5] = vec3[5](vec3(0.17, 0.085, 0.045), vec3(0.30, 0.26, 0.22), vec3(0.32, 0.27, 0.22), vec3(0.20, 0.11, 0.055), vec3(0.24, 0.21, 0.19));
`;

const traceFragment = /* glsl */ `
  precision highp float;
  layout(location = 0) out vec4 outLight;
  layout(location = 1) out vec4 outToward;
  uniform int uFrame, uBounce;
  uniform sampler2D uDirect, uDirectToward;
  uniform highp sampler2D uKeyDepth;
  uniform mat4 uKeyMatrix;
  in vec2 vUv;
  ${atlasGLSL}
  ${boxesGLSL}
  ${shellGLSL}
  uint state;
  float random() {
    state = state * 747796405u + 2891336453u;
    uint w = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
    return float((w >> 22u) ^ w) / 4294967296.0;
  }
  /** Evenly spread over the frames for each lamp, offset per point: far less grain than plain chance. */
  vec2 spread(int id) { return fract(vec2(random(), random()) + float(uFrame) * vec2(0.7548777, 0.5698403)); }
  bool blocked(vec3 p, vec3 dir, float dist) { int which; vec3 n; return hitBoxes(p, dir, dist - 0.02, which, n) < dist - 0.021; }

  const vec3 FIRE = vec3(1.0, 0.40, 0.13);
  const int LIGHTS = 8;
  /** Light arriving at p from a random point on one lamp. dir is where it came from. */
  vec3 lampAt(int id, vec3 p, vec3 n, out vec3 dir, bool shadows) {
    vec3 at, facing = vec3(0.0), color;
    vec2 at2 = spread(id);
    float a = at2.x, b = at2.y, area = 1.0;
    // Planar lights: two long cove panels, a soft ceiling panel, the round window, the hearth
    if (id < 2) { at = vec3((id == 0 ? -1.0 : 1.0) * (4.78 + a * 0.85), 4.64, -6.2 + b * 12.0); facing = vec3(0.0, -1.0, 0.0); color = vec3(1.0, 0.72, 0.46) * 3.1; area = 10.2; }
    else if (id == 2) { at = vec3(0.5 + a * 2.4, 4.62, 2.2 + b * 2.4); facing = vec3(0.0, -1.0, 0.0); color = vec3(1.0, 0.78, 0.56) * 5.0; area = 5.76; }
    else if (id == 3) { float r = sqrt(a) * 1.9, t = b * 6.28318; at = vec3(cos(t) * r, 2.36 + sin(t) * r, ${n(BACK + 0.03)}); facing = vec3(0.0, 0.0, 1.0); color = vec3(1.0, 0.60, 0.50) * 0.85; area = 11.3; }
    else if (id == 4) { at = vec3(3.28 + a * 1.68, 0.40 + b * 0.5, ${n(BACK + 0.56)}); facing = vec3(0.0, 0.0, 1.0); color = FIRE * 21.0; area = 0.84; }
    // Round lamps: chandelier, reading lamp
    else if (id == 5) { at = vec3(0.0, 4.0, -1.7) + (vec3(a, random(), b) - 0.5) * vec3(1.3, 0.5, 1.1); color = vec3(1.0, 0.68, 0.38) * 20.0; }
    else if (id == 6) { at = vec3(5.2, 1.86, -4.0) + (vec3(a, random(), b) - 0.5) * vec3(0.4, 0.3, 0.4); color = vec3(1.0, 0.56, 0.27) * 10.0; }
    // Strips under the bookshelves
    else { float upper = step(0.5, a); at = vec3(-5.52, 2.02 + upper * 0.9, -5.4 + b * 4.0); color = vec3(1.0, 0.60, 0.32) * 2.6; }
    vec3 to = at - p;
    float d2 = max(dot(to, to), 0.12), d = sqrt(d2);
    dir = to / d;
    float power = max(dot(n, dir), 0.0) / d2;
    if (dot(facing, facing) > 0.0) power *= max(dot(-facing, dir), 0.0) * area;
    if (power < 1e-5) return vec3(0.0);
    if (shadows && blocked(p + n * 0.012, dir, d)) return vec3(0.0);
    return color * power;
  }
  /** The key light, using the real geometry's depth from the lamp, so leaves and chair legs cast too. */
  vec3 keyLight(vec3 p, vec3 n, out vec3 dir) {
    vec3 to = vec3(2.4, 4.6, 0.6) - p;
    float d = length(to);
    dir = to / d;
    float cone = smoothstep(0.582, 0.990, dot(-dir, normalize(vec3(-2.5, -4.2, -4.8))));
    float power = max(dot(n, dir), 0.0) * cone * 190.0 / (d * d) * pow(clamp(1.0 - pow(d / 15.0, 4.0), 0.0, 1.0), 2.0);
    if (power < 1e-4) return vec3(0.0);
    vec4 q = uKeyMatrix * vec4(p + n * 0.025, 1.0);
    vec3 s = q.xyz / q.w;
    float z = s.z - 0.0004, wide = 0.0, count = 0.0;
    for (int i = 0; i < 8; i++) {
      float r = sqrt(random()) * 0.018, t = random() * 6.28318;
      float seen = textureLod(uKeyDepth, s.xy + vec2(cos(t), sin(t)) * r, 0.0).r;
      if (seen < z) { wide += seen; count += 1.0; }
    }
    if (count > 0.0) {
      // Depth is not linear, so compare real distances: blocker close to the lamp means a wide shadow
      float near = 0.5, far = 15.0;
      float there = near * far / (far - (wide / count) * (far - near));
      float here = near * far / (far - z * (far - near));
      float r = clamp((here - there) / there * 0.045, 0.0006, 0.018) * sqrt(random()), t = random() * 6.28318;
      power *= step(z, textureLod(uKeyDepth, s.xy + vec2(cos(t), sin(t)) * r, 0.0).r);
    }
    return vec3(1.0, 0.70, 0.435) * power;
  }

  void main() {
    // The same start for every frame while sampling lamps, so their points stay evenly spread
    state = uint(gl_FragCoord.x) * 1973u + uint(gl_FragCoord.y) * 9277u * 131u + uint(uBounce * (uFrame + 1)) * 26699u + 1u;
    random();
    int side = -1;
    vec2 at;
    for (int i = 0; i < 5; i++) {
      vec2 q = (vUv - RECTS[i].xy - 0.003) / (RECTS[i].zw - 0.006);
      if (all(greaterThan(q, vec2(-0.012))) && all(lessThan(q, vec2(1.012)))) { side = i; at = clamp(q, 0.0, 1.0); }
    }
    outLight = outToward = vec4(0.0);
    if (side < 0) return;
    vec3 p, n;
    vec2 flat2 = vec2(at.x * 11.6 - 5.8, at.y * 14.6 - 7.3);
    if (side == ${FLOOR}) { p = vec3(flat2.x, 0.0, flat2.y); n = vec3(0.0, 1.0, 0.0); }
    else if (side == ${CEILING}) { p = vec3(flat2.x, abs(flat2.x) > 4.7 ? 4.99 : 4.65, flat2.y); n = vec3(0.0, -1.0, 0.0); }
    else if (side == ${REAR}) { p = vec3(at.x * 11.6 - 5.8, at.y * 5.0, ${n(BACK)}); n = vec3(0.0, 0.0, 1.0); }
    else { float s = side == ${RIGHT} ? 1.0 : -1.0; p = vec3(s * ${n(X)}, at.y * 5.0, at.x * 14.6 - 7.3); n = vec3(-s, 0.0, 0.0); }
    p += n * 0.002;

    vec3 dir, sum = vec3(0.0), toward = vec3(0.0);
    float fire = 0.0;
    if (uBounce == 0) {
    for (int i = 0; i < LIGHTS; i++) {
      vec3 e = lampAt(i, p, n, dir, true);
      if (i == 4) fire += e.r; else { sum += e; toward += dir * dot(e, vec3(0.3333)); }
    }
    state += uint(uFrame) * 26699u;
    random();
    vec3 key = keyLight(p, n, dir);
    sum += key;
    toward += dir * dot(key, vec3(0.3333));

    // The panels light the ceiling they hang from, and the ring light grazes the concrete
    if (side == ${CEILING}) sum += vec3(1.0, 0.64, 0.36) * (abs(flat2.x) > 4.7 ? 7.0 : 1.6 * exp(-(4.7 - abs(flat2.x)) / 0.5));
    if (side == ${REAR}) sum += vec3(1.0, 0.62, 0.32) * 5.0 * exp(-abs(length(vec2(p.x, p.y - 2.36)) - 2.18) / 0.22);

      outLight = vec4(min(sum, vec3(60.0)), min(fire, 60.0));
      outToward = vec4(toward, dot(sum, vec3(0.3333)));
      return;
    }

    // The bounce: look in a random direction and read how brightly that spot was lit
    vec4 direct = texelFetch(uDirect, ivec2(gl_FragCoord.xy), 0);
    sum = direct.rgb;
    fire = direct.a;
    toward = texelFetch(uDirectToward, ivec2(gl_FragCoord.xy), 0).xyz;
    float a = random() * 6.28318, r = sqrt(random());
    vec3 tangent = abs(n.y) > 0.5 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
    vec3 bitangent = cross(n, tangent);
    vec3 ray = normalize(tangent * cos(a) * r + bitangent * sin(a) * r + n * sqrt(1.0 - r * r));
    int wall, which;
    vec3 wn, bn;
    float t = hitShell(p, ray, wall, wn);
    float tb = hitBoxes(p + n * 0.012, ray, t, which, bn);
    vec3 bounce = vec3(0.0);
    float bounceFire = 0.0;
    if (which >= 0 || wall < 5) {
      vec3 q = p + ray * (which >= 0 ? tb : t);
      vec3 qn = which >= 0 ? bn : wn;
      vec3 paint = which >= 0 ? uBoxTint[which] : PAINT[wall];
      vec4 e = which >= 0 ? vec4(vec3(1.0, 0.72, 0.5) * (0.4 + 2.2 * max(qn.y, 0.0)), 0.4) : min(texture(uDirect, lightUv(wall, q)), vec4(16.0));
      bounce = e.rgb * paint * 1.5;
      bounceFire = e.a * paint.r * 1.5;
      // Later bounces, softened by how open the spot is
      bounce += vec3(0.66, 0.46, 0.33) * paint * 4.2 * smoothstep(0.0, 1.6, which >= 0 ? tb : t);
    } else bounce = vec3(0.06, 0.07, 0.14);
    sum += bounce;
    fire += bounceFire;
    toward += ray * dot(bounce, vec3(0.3333));
    outLight = vec4(min(sum, vec3(60.0)), min(fire, 60.0));
    outToward = vec4(toward, dot(sum, vec3(0.3333)));
  }
`;

/** Averages the samples and wipes away what grain is left, without softening shadow edges. */
const cleanFragment = /* glsl */ `
  precision highp float;
  layout(location = 0) out vec4 outLight;
  layout(location = 1) out vec4 outToward;
  uniform sampler2D uLight, uToward;
  uniform float uScale, uStep;
  in vec2 vUv;
  ${atlasGLSL}
  int sideAt(vec2 uv) { for (int i = 0; i < 5; i++) { vec2 q = (uv - RECTS[i].xy) / RECTS[i].zw; if (all(greaterThan(q, vec2(0.0))) && all(lessThan(q, vec2(1.0)))) return i; } return -1; }
  void main() {
    ivec2 at = ivec2(gl_FragCoord.xy), size = textureSize(uLight, 0);
    int side = sideAt(vUv);
    vec4 mid = texelFetch(uLight, at, 0) * uScale;
    float m = log2(dot(mid, vec4(0.33, 0.33, 0.33, 0.5)) + 0.05);
    vec4 light = vec4(0.0), toward = vec4(0.0);
    float total = 0.0;
    for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) {
      ivec2 q = at + ivec2(x, y) * int(uStep);
      if (any(lessThan(q, ivec2(0))) || any(greaterThanEqual(q, size)) || sideAt((vec2(q) + 0.5) / vec2(size)) != side) continue;
      vec4 c = texelFetch(uLight, q, 0) * uScale;
      float gap = (log2(dot(c, vec4(0.33, 0.33, 0.33, 0.5)) + 0.05) - m) / 0.34;
      float w = exp(-float(x * x + y * y) * 0.32 - gap * gap);
      light += c * w;
      toward += texelFetch(uToward, q, 0) * uScale * w;
      total += w;
    }
    outLight = light / total;
    outToward = toward / total;
  }
`;

const vertex = 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** Reads the traced light in a surface's own shader, and follows reflections off polished floors. */
const surfaceGLSL = (side: number) => /* glsl */ `
  uniform sampler2D uBaked, uToward;
  uniform float uBoost, uFlicker;
  varying vec3 vRoom;
  ${atlasGLSL}
  vec3 bakedAt(int side, vec3 p) {
    vec4 e = texture2D(uBaked, lightUv(side, p));
    return e.rgb * uBoost + vec3(1.0, 0.40, 0.13) * e.a * uFlicker;
  }
  /** Bumps lean towards or away from where the light mostly comes from. */
  vec3 bakedLight(vec3 n) {
    vec4 toward = texture2D(uToward, lightUv(${side}, vRoom));
    vec3 lean = toward.xyz / max(toward.w, 1e-4);
    vec3 flat3 = ${['vec3(0.0, 1.0, 0.0)', 'vec3(0.0, -1.0, 0.0)', 'vec3(-1.0, 0.0, 0.0)', 'vec3(1.0, 0.0, 0.0)', 'vec3(0.0, 0.0, 1.0)'][side]};
    float shape = (0.35 + max(dot(n, lean), 0.0)) / (0.35 + max(dot(flat3, lean), 0.0));
    return bakedAt(${side}, vRoom) * clamp(shape, 0.0, 2.2);
  }
`;

const reflectGLSL = /* glsl */ `
  ${boxesGLSL}
  ${shellGLSL}
  uniform vec3 uGlobes[13];
  /** Follows one reflected ray through the room. */
  vec3 traceRoom(vec3 ro, vec3 rd, float rough, out float t) {
    int side, which;
    vec3 n, bn;
    t = hitShell(ro, rd, side, n);
    float tb = hitBoxes(ro, rd, t, which, bn);
    vec3 color = vec3(0.0), thing = vec3(0.0);
    float cover = 0.0, wall = t;
    if (which >= 0) {
      // How far inside the box's outline the ray passes, in metres: reflections fade in over a few centimetres
      vec3 inv = 1.0 / (rd + vec3(1e-5));
      vec3 mid = (uBoxAt[which] - ro) * inv, half3 = uBoxHalf[which] * abs(inv);
      vec3 enter = mid - half3, leave = (mid + half3 - max(enter.x, max(enter.y, enter.z))) * abs(rd);
      cover = smoothstep(0.0, 0.10 + tb * 0.05, min(leave.x, min(leave.y, leave.z)));
    }
    float soft = 0.02 + t * rough * 0.10;
    if (cover > 0.0) {
      t = tb;
      vec3 p = ro + rd * t;
      // Furniture is traced as plain boxes, so it is kept as a soft dark shape rather than a hard one
      color = mix(uBoxTint[which], vec3(0.10, 0.062, 0.036), 0.55) * (0.6 + 0.7 * max(bn.y, 0.0) + 0.3 * max(bn.z, 0.0)) * uBoost;
      if (which == 14 && bn.z > 0.5) {
        // The hearth, burning
        vec2 q = abs(p.xy - vec2(4.12, 0.66)) - vec2(0.86, 0.30);
        color += vec3(1.0, 0.36, 0.09) * 2.6 * uFlicker * smoothstep(soft + 0.05, -soft - 0.05, max(q.x, q.y));
      }
      if (which == 2 && bn.z > 0.5) color += vec3(0.05, 0.06, 0.09);
      thing = color;
    }
    if (cover < 1.0) {
      vec3 p = ro + rd * wall;
      if (side == 5) color = textureLod(uSky, vec3(rd.x, abs(rd.y), rd.z), 4.0).rgb;
      else {
        color = PAINT[side] * bakedAt(side, p) * 0.318;
        if (side == ${REAR}) {
          float r = length(p.xy - vec2(0.0, 2.36));
          float open = smoothstep(1.98 + soft, 1.98 - soft, r);
          vec3 view = textureLod(uSky, vec3(rd.x, max(rd.y, 0.02), rd.z), 3.0).rgb * 1.1;
          color = mix(color, view, open);
          color += vec3(1.0, 0.62, 0.32) * 4.5 * (0.03 / (0.03 + soft)) * exp(-pow((r - 2.18) / (0.03 + soft), 2.0));
        } else if (side == ${CEILING}) color += vec3(1.0, 0.60, 0.32) * 5.5 * (0.05 / (0.05 + soft)) * exp(-pow((abs(p.x) - 4.74) / (0.05 + soft), 2.0));
      }
    }
    color = mix(color, thing, cover);
    // Chandelier globes: how close does the ray pass?
    for (int i = 0; i < 13; i++) {
      vec3 to = uGlobes[i] - ro;
      float along = dot(to, rd);
      if (along < 0.0 || along > t) continue;
      float miss = length(to - rd * along), r = 0.085, blur = along * rough * 0.05;
      color += vec3(1.0, 0.62, 0.30) * 3.0 * smoothstep(r + blur, max(r - blur, 0.0), miss) * (r * r) / ((r + blur) * (r + blur));
    }
    return color;
  }
`;

/** three.js's own lighting step with every lamp loop taken out: these surfaces read traced light instead. */
const lightSetup = (() => {
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  return chunk.slice(0, chunk.indexOf('IncidentLight directLight;'));
})();

export function createBake(sky: HdrSky, globes: THREE.Vector3[], floorY: number, small: boolean) {
  const boxes = {
    uBoxAt: { value: BLOCKERS.map(([at]) => new THREE.Vector3(...at)) },
    uBoxHalf: { value: BLOCKERS.map(([, half]) => new THREE.Vector3(...half)) },
    uBoxTint: { value: BLOCKERS.map(([, , tint]) => new THREE.Vector3(...tint)) },
  };
  const size = small ? 384 : 640;
  const target = () => new THREE.WebGLRenderTarget(size, size, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter });
  const [first, second, third] = [target(), target(), target()];
  const uniforms = {
    ...boxes,
    uBaked: { value: first.textures[0] }, uToward: { value: first.textures[1] },
    uBoost: { value: 1 }, uFlicker: { value: 1 },
    uGlobes: { value: globes }, uSky: { value: sky.texture }, uSoft: { value: sky.soft },
  };

  return {
    uniforms,
    /** Switches a material from lamps to traced light. */
    wear<T extends THREE.MeshStandardMaterial>(material: T, side: number, polished = false): T {
      material.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vRoom;')
          .replace('#include <project_vertex>', `#include <project_vertex>
            vec4 roomAt = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              roomAt = instanceMatrix * roomAt;
            #endif
            vRoom = (modelMatrix * roomAt).xyz - vec3(0.0, uFloor, 0.0);`)
          .replace('varying vec3 vRoom;', 'varying vec3 vRoom;\nuniform float uFloor;');
        shader.uniforms.uFloor = { value: floorY };
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>\n${polished ? `${noiseGLSL}\n${hdrSkyGLSL}` : ''}\n${surfaceGLSL(side)}\n${polished ? reflectGLSL : ''}`)
          .replace('#include <lights_fragment_begin>', `${lightSetup}
            vec3 worldBump = inverseTransformDirection(geometryNormal, viewMatrix);
            vec3 irradiance = bakedLight(worldBump);
            vec3 radiance = vec3(0.0), clearcoatRadiance = vec3(0.0);`)
          .replace('#include <lights_fragment_maps>', polished ? `
            vec3 blurred = getIBLRadiance(geometryViewDir, geometryNormal, material.roughness);
            vec3 incoming = inverseTransformDirection(-geometryViewDir, viewMatrix);
            // Varnish is flatter than the timber beneath it
            vec3 varnish = normalize(mix(vec3(0.0, 1.0, 0.0), worldBump, 0.10));
            float gone;
            vec3 mirrored = traceRoom(vRoom + vec3(0.0, 0.004, 0.0), reflect(incoming, varnish), material.roughness, gone);
            radiance += mix(mirrored, blurred, 0.35 * smoothstep(0.5, 5.0, gone));` : 'radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness);');
      };
      material.customProgramCacheKey = () => `baked-${side}-${polished}`;
      return material;
    },
    async trace(renderer: THREE.WebGLRenderer, key: THREE.SpotLight, stopped: () => boolean) {
      const material = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms: { ...boxes, uFrame: { value: 0 }, uKeyDepth: { value: key.shadow.map!.depthTexture }, uKeyMatrix: { value: new THREE.Matrix4() }, uBounce: { value: 0 }, uDirect: { value: null as THREE.Texture | null }, uDirectToward: { value: null as THREE.Texture | null } },
        vertexShader: vertex, fragmentShader: traceFragment,
        depthTest: false, depthWrite: false, transparent: true,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
      });
      // Rays work in room coordinates; the shadow map was drawn in world ones
      material.uniforms.uKeyMatrix.value.copy(key.shadow.matrix).multiply(new THREE.Matrix4().makeTranslation(0, floorY, 0));
      const clean = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms: { uLight: { value: null }, uToward: { value: null }, uScale: { value: 1 }, uStep: { value: 1 } },
        vertexShader: vertex, fragmentShader: cleanFragment, depthTest: false, depthWrite: false,
      });
      const quad = new FullScreenQuad(material);
      const color = renderer.getClearColor(new THREE.Color());
      const alpha = renderer.getClearAlpha();
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      /* Work goes to the GPU in strips that each take a few hundredths of a second, sized from how long
         the last one took. A slow chip never stalls (Windows resets the driver if it does), and the
         loading screen keeps moving. Fast chips simply gather more samples in the time allowed. */
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const done = async () => {
        const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const from = performance.now();
        while (fence && !stopped() && !gl.isContextLost() && performance.now() - from < 3000) {
          await new Promise(resolve => setTimeout(resolve));
          if (gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.SIGNALED) break;
        }
        if (fence) gl.deleteSync(fence);
      };
      let rows = 48;
      const gather = async (least: number, most: number, budget: number) => {
      renderer.setRenderTarget(first);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      const started = performance.now();
      let samples = 0;
      first.scissorTest = true;
      while (!stopped() && samples < most && (samples < least || performance.now() - started < budget)) {
        for (let left = rows, from = 0; from < size && !stopped(); from += left) {
          left = Math.min(rows, size - from);
          first.scissor.set(0, from, size, left);
          material.uniforms.uFrame.value = samples;
          renderer.setRenderTarget(first);
          const before = performance.now();
          quad.render(renderer);
          await done();
          // The first strip also waits for the shader to compile, so it says nothing about speed
          if (samples + from > 0) rows = Math.max(16, Math.min(size, Math.round(left * Math.min(2, 40 / Math.max(2, performance.now() - before)))));
        }
        samples += 1;
      }
      first.scissorTest = false;
      first.scissor.set(0, 0, size, size);
      return samples;
      };
      const smooth = (passes: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget, number, number][]) => {
        quad.material = clean;
        for (const [from, to, scale, step] of passes) {
          clean.uniforms.uLight.value = from.textures[0];
          clean.uniforms.uToward.value = from.textures[1];
          clean.uniforms.uScale.value = scale;
          clean.uniforms.uStep.value = step;
          renderer.setRenderTarget(to);
          quad.render(renderer);
        }
        quad.material = material;
      };
      const direct = await gather(16, 64, small ? 700 : 1200);
      if (!stopped()) {
        smooth([[first, second, 1 / direct, 1], [second, third, 1, 2]]);
        material.uniforms.uBounce.value = 1;
        material.uniforms.uDirect.value = third.textures[0];
        material.uniforms.uDirectToward.value = third.textures[1];
        const bounced = await gather(24, 160, small ? 400 : 700);
        if (!stopped()) smooth([[first, second, 1 / bounced, 1], [second, first, 1, 2], [first, second, 1, 3], [second, first, 1, 1]]);
      }
      renderer.setRenderTarget(null);
      renderer.setClearColor(color, alpha);
      renderer.autoClear = auto;
      second.dispose();
      third.dispose();
      material.dispose();
      clean.dispose();
      quad.dispose();
    },
    target: first,
  };
}

/** Contact-hardening shadows for everything lit by the key lamp: crisp at the foot of a chair,
    soft at the far end. Replaces three.js's single hard lookup, for every material at once. */
export function softenShadows() {
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  const hard = 'float depth = textureLod( shadowMap, shadowCoord.xy, 0.0 ).r;';
  if (!chunk.includes(hard)) return;
  const from = chunk.indexOf(hard);
  const to = chunk.indexOf('#endif', from) + '#endif'.length;
  THREE.ShaderChunk.shadowmap_pars_fragment = `${chunk.slice(0, from)}
    float turn = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.28318;
    float blockers = 0.0, found = 0.0;
    for ( int i = 0; i < 5; i ++ ) {
      float r = sqrt( ( float( i ) + 0.5 ) / 5.0 ) * 0.014, a = float( i ) * 2.39996 + turn;
      float z = textureLod( shadowMap, shadowCoord.xy + vec2( cos( a ), sin( a ) ) * r, 0.0 ).r;
      if ( z < shadowCoord.z ) { blockers += z; found += 1.0; }
    }
    if ( found > 0.5 ) {
      float there = 7.5 / ( 15.0 - blockers / found * 14.5 ), here = 7.5 / ( 15.0 - shadowCoord.z * 14.5 );
      float wide = clamp( ( here - there ) / there * 0.045, 0.0008, 0.014 );
      shadow = 0.0;
      for ( int i = 0; i < 9; i ++ ) {
        float r = sqrt( ( float( i ) + 0.5 ) / 9.0 ) * wide, a = float( i ) * 2.39996 + turn;
        shadow += step( shadowCoord.z, textureLod( shadowMap, shadowCoord.xy + vec2( cos( a ), sin( a ) ) * r, 0.0 ).r );
      }
      shadow /= 9.0;
    }${chunk.slice(to)}`;
}
