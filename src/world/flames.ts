import * as THREE from 'three';

const fragment = /* glsl */ `
  uniform float uTime, uSeed, uWide;
  varying vec2 vUv;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
  }
  void main() {
    vec2 p = vec2(vUv.x * uWide, vUv.y);
    float t = uTime * 1.5 + uSeed * 17.0;
    float sway = (noise(vec2(p.x * 1.7, p.y * 2.0 - t)) - 0.5) * 0.5 * p.y;
    float licks = noise(vec2((p.x + sway) * 3.4 + uSeed * 9.0, p.y * 1.1 - t * 1.1)) * 0.62 + noise(vec2((p.x + sway) * 8.0, p.y * 2.6 - t * 1.9)) * 0.38;
    float ends = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
    float tall = (0.25 + licks * 0.95) * ends;
    float body = smoothstep(tall, tall * 0.25, p.y) * smoothstep(0.0, 0.06, p.y);
    float heart = smoothstep(tall * 0.62, 0.0, p.y);
    vec3 color = mix(vec3(1.0, 0.20, 0.025), vec3(1.0, 0.62, 0.20), heart) * body * (0.7 + 2.0 * heart);
    gl_FragColor = vec4(color, 1.0);
  }
`;

/** Layered sheets of fire. Call update with the clock. */
export function createFlames(width: number, height: number, sheets: number, spread: number) {
  const group = new THREE.Group();
  const clock = { value: 0 };
  const geometry = new THREE.PlaneGeometry(width, height).translate(0, height / 2, 0);
  for (let i = 0; i < sheets; i++) {
    const sheet = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      uniforms: { uTime: clock, uSeed: { value: i * 0.37 + 0.1 }, uWide: { value: width / height } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }));
    sheet.position.z = (i / Math.max(1, sheets - 1) - 0.5) * spread;
    sheet.renderOrder = 2;
    group.add(sheet);
  }
  return { group, update(time: number) { clock.value = time; } };
}
