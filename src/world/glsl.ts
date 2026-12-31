import * as THREE from 'three';

/** Tileable random volume. Smoothly sampled, it is the noise source for every shader here. */
export function createNoiseTexture() {
  const size = 32;
  const data = new Uint16Array(size ** 3);
  let seed = 1337;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    data[i] = THREE.DataUtils.toHalfFloat(seed / 4294967296);
  }
  const texture = new THREE.Data3DTexture(data, size, size, size);
  texture.format = THREE.RedFormat;
  texture.type = THREE.HalfFloatType;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

export const noiseGLSL = /* glsl */ `
  uniform highp sampler3D uNoise;
  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return textureLod(uNoise, (i + f + 0.5) / 32.0, 0.0).r;
  }
  float fbm(vec3 p) {
    float sum = 0.5 * noise(p);
    sum += 0.25 * noise(p * 2.03 + 7.1);
    sum += 0.125 * noise(p * 4.09 + 3.7);
    sum += 0.0625 * noise(p * 8.17 + 1.3);
    return sum / 0.9375;
  }
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
`;

/** Dusk sky shared by the cloudscape and the city, so one hands over to the other. */
export const skyGLSL = /* glsl */ `
  vec3 duskSky(vec3 rd, vec3 sun, float night) {
    float up = max(rd.y, 0.0);
    float toSun = max(dot(normalize(vec3(rd.x, 0.0, rd.z) + 1e-5), normalize(vec3(sun.x, 0.0, sun.z))), 0.0);
    vec3 zenith = mix(vec3(0.022, 0.045, 0.13), vec3(0.0028, 0.007, 0.021), night);
    vec3 middle = mix(vec3(0.16, 0.15, 0.30), vec3(0.009, 0.021, 0.055), night);
    vec3 low = mix(vec3(0.62, 0.30, 0.24), vec3(0.022, 0.036, 0.074), night);
    vec3 glow = mix(vec3(1.9, 0.72, 0.20), vec3(0.36, 0.135, 0.075), night);
    vec3 color = mix(middle, zenith, smoothstep(0.05, 0.6, up));
    color = mix(low, color, smoothstep(0.0, 0.26, up));
    color += glow * pow(toSun, mix(3.0, 7.0, night)) * exp(-up * mix(7.0, 11.0, night));
    return color;
  }
  /** What distant parts of the city fade into. */
  vec3 cityAir(vec3 rd, vec3 sun) {
    vec3 across = normalize(vec3(rd.x, 0.05, rd.z));
    return duskSky(vec3(rd.x, 0.085, rd.z), sun, 1.0) * 0.72 + vec3(0.008, 0.009, 0.014) + vec3(0.21, 0.068, 0.028) * pow(max(dot(across, sun), 0.0), 14.0) * smoothstep(0.15, 1.0, length(rd.xz));
  }
`;
