import * as THREE from 'three';

/* Ray tracing for the city. Every building is written into a small table, so any shader can fire a
   ray, step from block to block, and find exactly which facade it lands on. */

export const BLOCK = 80;
export const STOREY = 3.6;

/** One building: its footprint, where it steps in, and how its facade looks. */
export interface Lot { x: number; z: number; w: number; d: number; shoulder: number; neck: number; height: number; look: [number, number, number, number] }

export function createPlan(lots: Map<string, Lot[]>, radius: number) {
  const across = radius * 2 + 1;
  const data = new Float32Array(across * 3 * across * 4 * 4);
  for (const [key, block] of lots) {
    const [i, j] = key.split(',').map(Number);
    block.forEach((lot, k) => {
      const at = (((j + radius) * 4 + k) * across * 3 + (i + radius) * 3) * 4;
      data.set([lot.x, lot.z, lot.w / 2, lot.d / 2, lot.shoulder, lot.neck, lot.height, 0, ...lot.look], at);
    });
  }
  const texture = new THREE.DataTexture(data, across * 3, across * 4, THREE.RGBAFormat, THREE.FloatType);
  texture.needsUpdate = true;
  return texture;
}

/** The window grid, shared by the facades themselves and by their reflections, so the two always match. */
export const windowsGLSL = /* glsl */ `
  float facadeId(vec4 look, vec3 n) { return look.x * 91.0 + (abs(n.x) > 0.5 ? 17.0 : 0.0) + n.x * 3.0 + n.z * 5.0; }
  vec2 facadeCell(vec4 look, float width) { return vec2(width / max(1.0, floor(width / mix(2.6, 5.2, look.w))), ${STOREY.toFixed(1)}); }
  vec3 windowLight(vec2 cell, float id, vec4 look, out float roll) {
    float mood = hash(vec2(cell.y, id));
    float chance = look.y * (0.35 + 1.3 * mood * mood);
    float wing = noise(vec3(cell * vec2(0.23, 0.6), id));
    roll = hash(cell + id * 7.3);
    float on = step(roll, chance * smoothstep(0.28, 0.7, wing) * 1.7);
    float tone = hash(cell.yx + id * 3.1);
    vec3 lamp = mix(vec3(1.0, 0.56, 0.24), vec3(1.0, 0.76, 0.48), tone);
    lamp = mix(lamp, vec3(0.60, 0.78, 1.0), step(0.86, hash(vec2(cell.y * 0.7, id + 2.0))));
    return lamp * (0.30 + 0.75 * tone * tone) * on;
  }
`;

/** Needs noiseGLSL, skyGLSL, hdrSkyGLSL and windowsGLSL first. */
export const cityTraceGLSL = (radius: number) => /* glsl */ `
  uniform highp sampler2D uPlan;
  const int REACH = ${radius};

  struct Hit { float t; vec3 n; vec3 lo; vec3 size; vec4 look; };

  bool slab(vec3 ro, vec3 inv, vec3 lo, vec3 hi, out float t, out vec3 n) {
    vec3 a = (lo - ro) * inv, b = (hi - ro) * inv;
    vec3 near = min(a, b), far = max(a, b);
    t = max(max(near.x, near.y), near.z);
    n = step(vec3(t), near) * -sign(inv);
    return t > 0.05 && t < min(min(far.x, far.y), far.z);
  }

  Hit traceBlocks(vec3 ro, vec3 rd, float limit, int steps) {
    Hit best = Hit(1e5, vec3(0.0), vec3(0.0), vec3(1.0), vec4(0.0));
    vec3 inv = 1.0 / (rd + vec3(1e-5) * (step(0.0, rd) * 2.0 - 1.0));
    vec2 cell = floor(ro.xz / ${BLOCK.toFixed(1)} + 0.5);
    vec2 way = sign(inv.xz);
    vec2 next = ((cell + way * 0.5) * ${BLOCK.toFixed(1)} - ro.xz) * inv.xz;
    vec2 stride = abs(${BLOCK.toFixed(1)} * inv.xz);
    float enter = 0.0;
    for (int i = 0; i < 9; i++) {
      if (i >= steps || enter > min(limit, best.t) || ro.y + rd.y * enter > 470.0 && rd.y > 0.0) break;
      ivec2 at = ivec2(cell) + REACH;
      if (all(greaterThanEqual(at, ivec2(0))) && all(lessThan(at, ivec2(REACH * 2 + 1)))) {
        for (int k = 0; k < 4; k++) {
          ivec2 texel = at * ivec2(3, 4) + ivec2(0, k);
          vec4 foot = texelFetch(uPlan, texel, 0);
          if (foot.z <= 0.0) continue;
          vec4 tall = texelFetch(uPlan, texel + ivec2(1, 0), 0);
          float t; vec3 n;
          if (!slab(ro, inv, vec3(foot.x - foot.z, 0.0, foot.y - foot.w), vec3(foot.x + foot.z, tall.z, foot.y + foot.w), t, n) || t > best.t) continue;
          // Tall buildings step in twice on the way up
          float from = 0.0;
          for (int tier = 0; tier < 3; tier++) {
            float to = tier == 0 ? tall.x : tier == 1 ? tall.y : tall.z;
            if (to <= from) break;
            vec2 half2 = foot.zw * (tier == 0 ? 1.0 : tier == 1 ? 0.78 : 0.56);
            vec3 lo = vec3(foot.x - half2.x, from, foot.y - half2.y), hi = vec3(foot.x + half2.x, to, foot.y + half2.y);
            if (slab(ro, inv, lo, hi, t, n) && t < best.t) best = Hit(t, n, lo, hi - lo, texelFetch(uPlan, texel + ivec2(2, 0), 0));
            from = to;
          }
        }
      }
      if (next.x < next.y) { enter = next.x; next.x += stride.x; cell.x += way.x; }
      else { enter = next.y; next.y += stride.y; cell.y += way.y; }
    }
    return best;
  }

  /** Lamp light pooled along the streets, as seen from above or in a reflection. */
  vec3 streetGlow(vec2 p) {
    vec2 across = abs(fract(p / ${BLOCK.toFixed(1)}) - 0.5) * ${BLOCK.toFixed(1)};
    vec2 kerb = exp(-pow((across - 8.5) / 6.0, vec2(2.0)));
    return vec3(1.0, 0.50, 0.17) * (kerb.x + kerb.y) * 0.22;
  }

  /** What a reflected ray sees: another building with its own lit windows, the street, or the HDR sky. */
  vec3 traceCity(vec3 ro, vec3 rd, float limit, int steps, float blur) {
    Hit hit = traceBlocks(ro, rd, limit, steps);
    float ground = rd.y < 0.0 ? -ro.y / rd.y : 1e5;
    float t = min(hit.t, ground);
    vec3 sky = textureLod(uSky, vec3(rd.x, abs(rd.y), rd.z), blur).rgb;
    if (t > 9e4) return sky;
    vec3 at = ro + rd * t;
    vec3 color;
    if (ground < hit.t) color = vec3(0.008, 0.008, 0.011) + streetGlow(at.xz);
    else {
      vec3 local = at - hit.lo;
      color = skyLight(hit.n) * 0.16;
      if (abs(hit.n.y) < 0.5) {
        bool side = abs(hit.n.x) > 0.5;
        vec2 p = side ? local.zy : local.xy;
        vec2 size = facadeCell(hit.look, side ? hit.size.z : hit.size.x);
        vec2 f = abs(fract(p / size) - 0.5);
        float roll;
        // Windows blur into each other the further the ray has travelled
        float soft = clamp(t / 700.0 + blur * 0.12, 0.03, 0.5);
        float pane = smoothstep(0.42 + soft * 0.3, 0.42 - soft, f.x) * smoothstep(0.38 + soft * 0.3, 0.38 - soft, f.y);
        color += windowLight(floor(p / size), facadeId(hit.look, hit.n), hit.look, roll) * pane * 1.15;
        color += vec3(0.30, 0.15, 0.06) * exp(-at.y / 16.0) * 0.5;
      }
    }
    return mix(color, cityAir(rd, uSun), 1.0 - exp(-t * 0.0007));
  }
`;

/* ── Moonlight with soft shadows ─────────────────────── */

/** A high moon behind the camera's left shoulder, so every tower has a lit side and a dark one. */
export const MOON = new THREE.Vector3(-0.62, 0.62, 0.48).normalize();

export const moonGLSL = /* glsl */ `
  uniform highp sampler2D uShade;
  uniform mat4 uShadeMatrix;
  uniform vec3 uMoon;
  const vec3 MOONLIGHT = vec3(0.17, 0.25, 0.44);
  /** Contact-hardening shadow: sharp where a building meets the ground, softer the further it falls. */
  float moonShadow(vec3 p, vec3 n) {
    vec3 at = (uShadeMatrix * vec4(p + n * 2.2, 1.0)).xyz;
    if (any(greaterThan(abs(at.xy - 0.5), vec2(0.499)))) return 1.0;
    float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.28318;
    float sum = 0.0, count = 0.0;
    for (int i = 0; i < 6; i++) {
      float r = sqrt((float(i) + 0.5) / 6.0), a = float(i) * 2.39996 + turn;
      float z = textureLod(uShade, at.xy + vec2(cos(a), sin(a)) * r * 0.0052, 0.0).r;
      if (z < at.z - 0.0008) { sum += z; count += 1.0; }
    }
    if (count < 0.5) return 1.0;
    float wide = clamp((at.z - sum / count) * 0.085, 0.0005, 0.0052);
    float lit = 0.0;
    for (int i = 0; i < 10; i++) {
      float r = sqrt((float(i) + 0.5) / 10.0), a = float(i) * 2.39996 + turn;
      lit += step(at.z - 0.0008, textureLod(uShade, at.xy + vec2(cos(a), sin(a)) * r * wide, 0.0).r);
    }
    return lit / 10.0;
  }
`;

/** Draws the city's depth as seen from the moon. Nothing in it moves, so once is enough. */
export function createMoonShade(renderer: THREE.WebGLRenderer, solids: THREE.InstancedMesh[], small: boolean) {
  const size = small ? 1024 : 2048;
  const span = 1000;
  const camera = new THREE.OrthographicCamera(-span, span, span, -span, 10, 3600);
  camera.position.copy(MOON).multiplyScalar(1700);
  camera.position.y += 60;
  camera.lookAt(0, 60, 0);
  camera.updateMatrixWorld();
  const target = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat });
  target.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
  const material = new THREE.ShaderMaterial({
    vertexShader: 'void main() { gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
    side: THREE.DoubleSide,
  });
  const scene = new THREE.Scene();
  for (const solid of solids) {
    const copy = new THREE.InstancedMesh(solid.geometry, material, solid.count);
    copy.instanceMatrix = solid.instanceMatrix;
    copy.frustumCulled = false;
    scene.add(copy);
  }
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.clear();
  renderer.render(scene, camera);
  renderer.setRenderTarget(before);
  material.dispose();
  const matrix = new THREE.Matrix4().makeScale(0.5, 0.5, 0.5).setPosition(0.5, 0.5, 0.5)
    .multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
  return { target, matrix };
}
