import * as THREE from 'three';
import { DUSK_SUN } from './clouds';
import { noiseGLSL, skyGLSL } from './glsl';

export interface HdrSky { texture: THREE.Texture; /** Mip level at which the sky has blurred into soft light. */ soft: number }

/** Reads the HDR sky: sharp for reflections, very blurred for the light it casts on a surface. */
export const hdrSkyGLSL = /* glsl */ `
  uniform samplerCube uSky;
  uniform float uSoft;
  vec3 skyLight(vec3 n) { return textureLod(uSky, normalize(n + vec3(0.0, 0.35, 0.0)), uSoft).rgb; }
`;

/** The evening sky as a high dynamic range image: two decks of cloud lit from beneath by a sun that
    is almost gone. Painted once on the GPU, then used as the backdrop, as the light source for the
    whole city, and by every reflection. */
export function createSky(renderer: THREE.WebGLRenderer, noise: THREE.Texture, small: boolean): HdrSky {
  const size = small ? 512 : 1024;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(5, 48, 24), new THREE.ShaderMaterial({
    uniforms: { uNoise: { value: noise }, uSun: { value: DUSK_SUN } },
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun;
      varying vec3 vDir;
      ${noiseGLSL}
      ${skyGLSL}
      float deck(vec2 q, float seed, float cover) {
        vec2 bend = vec2(noise(vec3(q * 0.7, seed)), noise(vec3(q * 0.7 + 9.0, seed))) - 0.5;
        float d = fbm(vec3(q * vec2(1.0, 1.5) + bend * 1.3, seed)) * 0.72 + fbm(vec3(q * 4.7 + bend * 2.0, seed + 3.0)) * 0.28;
        return smoothstep(cover, cover + 0.24, d);
      }
      void main() {
        vec3 rd = normalize(vDir);
        float up = max(rd.y, 0.0);
        vec3 color = duskSky(rd, uSun, 1.0);
        float toSun = max(dot(rd, uSun), 0.0);
        // The last band of sun on the horizon, far brighter than a screen can show
        float band = (rd.y - 0.045) / 0.035;
        color += vec3(3.4, 1.10, 0.32) * exp(-band * band) * pow(toSun, 34.0);
        color += vec3(0.42, 0.13, 0.055) * pow(toSun, 9.0) * exp(-up * 5.0);
        if (up > 0.004) {
          vec2 lean = normalize(uSun.xz);
          // Stars, only where the clouds leave room for them
          vec3 grid = rd * 230.0;
          float star = step(0.9965, hash(floor(grid.xy) + floor(grid.z) * 17.0)) * smoothstep(0.5, 0.1, length(fract(grid) - 0.5));
          color += vec3(0.75, 0.85, 1.0) * star * 0.30 * smoothstep(0.18, 0.6, up);
          for (int i = 0; i < 2; i++) {
            bool high = i == 0;
            vec2 q = rd.xz / (up + (high ? 0.16 : 0.09)) * (high ? 1.25 : 0.62);
            float seed = high ? 2.0 : 11.0;
            float cover = high ? 0.47 : 0.50;
            float d = deck(q, seed, cover);
            if (d < 0.005) continue;
            // March a few steps towards the sun: thin edges glow, thick middles stay dark
            float block = 0.0;
            for (int j = 1; j <= 4; j++) block += deck(q + lean * float(j) * 0.11, seed, cover);
            float lit = exp(-block * 0.75);
            float warm = pow(max(dot(normalize(vec3(rd.x, 0.12, rd.z)), uSun), 0.0), 2.5);
            vec3 body = mix(vec3(0.012, 0.016, 0.034), vec3(0.085, 0.040, 0.046), warm) * (0.55 + 0.45 * exp(-up * 3.0));
            vec3 glow = mix(vec3(0.030, 0.034, 0.075), vec3(1.05, 0.30, 0.13), warm) * exp(-up * 2.2);
            vec3 cloud = body + glow * lit * (0.35 + 0.65 * (1.0 - d));
            color = mix(color, cloud, d * (high ? 0.62 : 0.80) * smoothstep(0.004, 0.10, up));
          }
        }
        // Below the horizon: the city's own glow, so undersides are lit from the streets
        color = mix(color, vec3(0.062, 0.036, 0.024), smoothstep(0.0, -0.12, rd.y));
        gl_FragColor = vec4(max(color, vec3(0.0)), 1.0);
      }
    `,
  }));
  const target = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  new THREE.CubeCamera(0.1, 10, target).update(renderer, new THREE.Scene().add(dome));
  dome.geometry.dispose();
  dome.material.dispose();
  return { texture: target.texture, soft: Math.log2(size) - 2 };
}
