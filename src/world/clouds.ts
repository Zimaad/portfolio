import * as THREE from 'three';
import { noiseGLSL, skyGLSL } from './glsl';
import { track } from './journey';

/** Direction of the last light on the horizon. The camera flies straight at it. */
export const DUSK_SUN = new THREE.Vector3(0.16, 0.05, -1).normalize();

/** A full-screen volume of clouds. The camera starts above it, sinks in and comes out underneath. */
export function createClouds(noise: THREE.Texture, small: boolean) {
  const uniforms = {
    uNoise: { value: noise },
    uSun: { value: DUSK_SUN },
    uCamera: { value: new THREE.Vector3() },
    uView: { value: new THREE.Matrix3() },
    uLens: { value: new THREE.Vector2() },
    uNight: { value: 0 },
    uTime: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vNdc;
      void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vNdc;
      uniform vec3 uSun, uCamera;
      uniform mat3 uView;
      uniform vec2 uLens;
      uniform float uNight, uTime;
      ${noiseGLSL}
      ${skyGLSL}
      const float TOP = 1.0;

      float density(vec3 p, bool fine) {
        vec3 q = p + vec3(uTime * 0.012, 0.0, uTime * 0.02);
        // Billows: folded noise gives round tops with sharp creases between them
        float hills = noise(vec3(q.xz * 0.62, 3.0));
        float shape = 0.52 * (1.0 - abs(noise(q * 1.9) * 2.0 - 1.0)) + 0.26 * (1.0 - abs(noise(q * 4.1 + 5.0) * 2.0 - 1.0));
        if (fine) shape += 0.13 * noise(q * 9.3 + 1.7) + 0.07 * noise(q * 19.7) + 0.035 * noise(q * 41.0);
        else shape += 0.117;
        float ceiling = 0.30 + 0.72 * hills;
        float body = smoothstep(-0.02, 0.14, p.y) * (1.0 - smoothstep(ceiling * 0.55, ceiling, p.y));
        return clamp((shape - 1.02 + body * 0.62) * 4.5, 0.0, 1.0) * step(0.0, p.y);
      }
      void main() {
        vec3 rd = normalize(uView * vec3(vNdc * uLens, -1.0));
        vec3 sky = duskSky(rd, uSun, uNight);
        float toSun = max(dot(rd, uSun), 0.0);
        sky += mix(vec3(2.4, 1.05, 0.38), vec3(0.0), uNight) * pow(toSun, 90.0);

        // Only march the part of the ray inside the layer
        float near = 0.0, far = 26.0;
        if (abs(rd.y) > 1e-4) {
          float a = (0.0 - uCamera.y) / rd.y;
          float b = (TOP - uCamera.y) / rd.y;
          near = max(near, min(a, b));
          far = min(far, max(a, b));
        } else if (uCamera.y > TOP || uCamera.y < 0.0) far = -1.0;

        vec3 color = vec3(0.0);
        float through = 1.0;
        if (far > near) {
          vec3 warm = mix(vec3(1.9, 0.86, 0.42), vec3(0.085, 0.06, 0.065), uNight);
          vec3 cool = mix(vec3(0.12, 0.155, 0.32), vec3(0.012, 0.019, 0.042), uNight);
          vec3 light = normalize(uSun + vec3(0.0, 0.32, 0.0));
          float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          float t = near + jitter * 0.05;
          for (int i = 0; i < ${small ? 44 : 72}; i++) {
            if (t > far || through < 0.02) break;
            float stride = max(0.036, t * 0.026);
            vec3 p = uCamera + rd * t;
            float d = density(p, t < 9.0);
            if (d > 0.01) {
              float block = density(p + light * 0.09, false) + density(p + light * 0.24, false) * 1.6;
              float lit = exp(-block * 1.7);
              float height = clamp(p.y / 0.8, 0.0, 1.0);
              vec3 c = cool * (0.22 + 0.75 * height) + warm * lit * (0.10 + 0.62 * height);
              c += warm * pow(toSun, 8.0) * (1.0 - d) * lit * 0.5;
              c = mix(c, duskSky(vec3(rd.x, 0.02, rd.z), uSun, uNight), 1.0 - exp(-t * t * mix(0.016, 0.06, uNight)));
              float a = 1.0 - exp(-d * stride * 15.0);
              color += c * a * through;
              through *= 1.0 - a;
            }
            t += d > 0.01 ? stride : stride * 1.5;
          }
        }
        gl_FragColor = vec4(color + sky * through, 1.0);
      }
    `,
  });
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  scene.add(quad);

  const height = track([2.12, 2.7], [2.4, 1.65], [2.64, 0.92], [2.8, 0.46], [2.95, 0.2]);
  const pitch = track([2.12, -14], [2.42, -12], [2.64, -13], [2.82, -20], [2.95, -20]);
  const travel = track([2.12, 0], [2.95, 6.4]);
  const fov = track([2.12, 62], [2.95, 58]);
  const night = track([2.5, 0], [2.8, 0.42], [2.94, 0.6]);
  const pose = new THREE.Object3D();
  const matrix = new THREE.Matrix4();

  return {
    scene,
    update(t: number, time: number, aspect: number, pointer: THREE.Vector2) {
      uniforms.uCamera.value.set(1.7 + travel(t) * 0.16, height(t), -travel(t));
      pose.rotation.set((pitch(t) + pointer.y * 1.2) * Math.PI / 180, (-9 - pointer.x * 1.6) * Math.PI / 180, 0, 'YXZ');
      pose.updateMatrix();
      uniforms.uView.value.setFromMatrix4(matrix.extractRotation(pose.matrix));
      const lens = Math.tan(fov(t) * Math.PI / 360);
      uniforms.uLens.value.set(lens * aspect, lens);
      uniforms.uNight.value = night(t);
      uniforms.uTime.value = time;
    },
  };
}
