import * as THREE from 'three';
import { noiseGLSL } from './glsl';
import { smoothstep, track } from './journey';

const RAD = Math.PI / 180;

/** Unit vector for a longitude/latitude, matching the UV layout of SphereGeometry. */
function direction(lon: number, lat: number, out = new THREE.Vector3()) {
  const phi = (lon + 180) * RAD;
  const ring = Math.cos(lat * RAD);
  return out.set(-Math.cos(phi) * ring, Math.sin(lat * RAD), Math.sin(phi) * ring);
}

// The sun sits over the Gulf of Guinea, so it is setting over India where the dive happens.
const SUN = direction(-8, -9);

/* Single scattering. The air is about four times thicker than the real thing so it reads at this scale. */
const HR = 0.0052;
const HM = 0.0018;
const RAYLEIGH = [0.046 / HR, 0.108 / HR, 0.265 / HR];
const MIE = 0.018 / HM;
const AIR_TOP = 0.036;

/** How much sunlight survives the trip to a point in the air, by height and sun angle.
    Worked out once (Chapman optical depth) so the shaders only need a texture read. */
function createSunlightTable() {
  const width = 512;
  const height = 64;
  const depth = (r: number, mu: number, H: number) => {
    const c = Math.sqrt((1.5708 * r) / H);
    const dens = Math.exp(-(r - 1) / H);
    if (mu >= 0) return (H * dens * c) / ((c - 1) * mu + 1);
    const s = Math.sqrt(Math.max(0, 1 - mu * mu));
    return H * (2 * c * Math.exp(Math.min(30, (1 - r * s) / H)) - (dens * c) / ((c - 1) * -mu + 1));
  };
  const data = new Uint16Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const r = 1 + (y / (height - 1)) ** 2 * AIR_TOP;
    for (let x = 0; x < width; x++) {
      // Finest around the horizon, where the light changes fastest
      const u = (x / (width - 1)) * 2 - 1;
      const mu = Math.sign(u) * u * u;
      const dR = depth(r, mu, HR);
      const dM = depth(r, mu, HM) * MIE * 1.1;
      for (let i = 0; i < 3; i++) data[(y * width + x) * 4 + i] = THREE.DataUtils.toHalfFloat(Math.exp(-(RAYLEIGH[i] * dR + dM)));
      data[(y * width + x) * 4 + 3] = THREE.DataUtils.toHalfFloat(1);
    }
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const airGLSL = /* glsl */ `
  uniform sampler2D uSunlight;
  const float HR = ${HR};
  const float HM = ${HM};
  const vec3 RAYLEIGH = vec3(${RAYLEIGH.map(v => v.toFixed(4)).join(', ')});
  const float MIE = ${MIE.toFixed(4)};
  vec3 sunThrough(vec3 p, vec3 sun) {
    float r = max(length(p), 1.0);
    float mu = dot(p, sun) / r;
    vec2 at = vec2(sign(mu) * sqrt(abs(mu)) * 0.5 + 0.5, sqrt(clamp((r - 1.0) / ${AIR_TOP}, 0.0, 1.0)));
    return texture2D(uSunlight, at * vec2(511.0 / 512.0, 63.0 / 64.0) + vec2(0.5 / 512.0, 0.5 / 64.0)).rgb;
  }
`;

const globeVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vPos;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vPos = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const tangentGLSL = /* glsl */ `
  // Moves a UV by an angular step (radians) in a world direction.
  vec2 uvStep(vec3 n, vec3 dir) {
    vec3 east = normalize(vec3(n.z, 0.0, -n.x) + 1e-6);
    vec3 north = cross(n, east);
    float ring = max(0.08, sqrt(1.0 - n.y * n.y));
    return vec2(dot(dir, east) / (6.28318 * ring), dot(dir, north) / 3.14159);
  }
`;

export interface SpaceTextures { day: THREE.Texture; night: THREE.Texture; relief: THREE.Texture }

export function createSpace(textures: SpaceTextures, noise: THREE.Texture, small: boolean) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.004, 200);
  const sunlight = createSunlightTable();
  const shared = {
    uDay: { value: textures.day },
    uNight: { value: textures.night },
    uRelief: { value: textures.relief },
    uNoise: { value: noise },
    uSunlight: { value: sunlight },
    uSun: { value: SUN },
    uTime: { value: 0 },
    uNear: { value: 0 },
  };
  const sphere = new THREE.SphereGeometry(1, small ? 128 : 256, small ? 64 : 128);

  /* ── Ground, oceans, city lights ── */
  const ground = new THREE.Mesh(sphere, new THREE.ShaderMaterial({
    uniforms: shared,
    vertexShader: globeVertex,
    fragmentShader: /* glsl */ `
      uniform sampler2D uDay, uNight, uRelief;
      uniform vec3 uSun;
      uniform float uTime, uNear;
      varying vec2 vUv;
      varying vec3 vPos;
      ${noiseGLSL}
      ${airGLSL}
      ${tangentGLSL}
      void main() {
        vec3 n = normalize(vPos);
        vec3 view = normalize(cameraPosition - vPos);
        vec2 texel = vec2(1.0 / 4096.0, 1.0 / 2048.0) * 1.5;
        vec3 relief = texture2D(uRelief, vUv).rgb;
        float water = 1.0 - smoothstep(0.08, 0.35, relief.g);

        // Mountains
        float hx = texture2D(uRelief, vUv + vec2(texel.x, 0.0)).r - texture2D(uRelief, vUv - vec2(texel.x, 0.0)).r;
        float hy = texture2D(uRelief, vUv + vec2(0.0, texel.y)).r - texture2D(uRelief, vUv - vec2(0.0, texel.y)).r;
        vec3 east = normalize(vec3(n.z, 0.0, -n.x) + 1e-6);
        vec3 north = cross(n, east);
        vec3 bumped = normalize(n - (east * hx + north * hy) * 1.6 * (1.0 - water));

        float sunUp = dot(n, uSun);
        vec3 light = sunThrough(n * 1.0004, uSun);
        float shade = max(dot(bumped, uSun), 0.0);

        // Cloud shadows, pushed away from the sun
        vec2 drift = vec2(uTime * 0.00022, 0.0);
        vec3 slide = normalize(uSun - n * sunUp + 1e-5);
        float shadow = texture2D(uRelief, vUv - drift + uvStep(n, slide) * 0.005 / max(0.18, sunUp + 0.15)).b;
        shade *= 1.0 - 0.72 * smoothstep(0.22, 0.85, shadow);

        vec3 albedo = texture2D(uDay, vUv).rgb;
        albedo = mix(albedo * 1.12, albedo * vec3(0.55, 0.78, 1.0), water);
        vec3 color = albedo * light * shade * 2.0;

        // Sun glint on water
        vec3 halfway = normalize(view + uSun);
        float spec = pow(max(dot(n, halfway), 0.0), 190.0) * 0.30 + pow(max(dot(n, halfway), 0.0), 28.0) * 0.05;
        color += light * spec * water * max(sunUp, 0.0) * (1.0 - 0.8 * smoothstep(0.2, 0.7, shadow)) * 3.0;

        // City lights: the grain keeps them crisp when the camera drops below the texture's resolution
        vec3 lights = texture2D(uNight, vUv).rgb;
        float glow = max(max(lights.r, lights.g) - lights.b * 0.62, 0.0);
        float grain = uNear < 0.01 ? 1.0 : mix(1.0, 0.35 + 1.5 * pow(noise(n * 1900.0), 2.0) + 0.9 * pow(noise(n * 4300.0), 3.0), uNear);
        float dark = smoothstep(0.10, -0.10, sunUp);
        color += vec3(1.0, 0.60, 0.26) * pow(glow, 1.25) * 5.5 * grain * dark;
        color += texture2D(uDay, vUv).rgb * vec3(0.10, 0.16, 0.34) * 0.045 * dark;

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  }));

  /* ── Cloud shell ── */
  const clouds = new THREE.Mesh(sphere, new THREE.ShaderMaterial({
    uniforms: shared,
    transparent: true,
    depthWrite: false,
    vertexShader: globeVertex,
    fragmentShader: /* glsl */ `
      uniform sampler2D uRelief;
      uniform vec3 uSun;
      uniform float uTime, uNear;
      varying vec2 vUv;
      varying vec3 vPos;
      ${noiseGLSL}
      ${airGLSL}
      ${tangentGLSL}
      void main() {
        vec3 n = normalize(vPos);
        vec2 uv = vUv - vec2(uTime * 0.00022, 0.0);
        float base = texture2D(uRelief, uv).b;
        if (base < 0.04) discard;
        float detail = fbm(n * 210.0 + uTime * 0.004) - 0.5;
        float fine = uNear > 0.01 ? fbm(n * 900.0 - uTime * 0.006) - 0.5 : 0.0;
        float edge = base * (1.0 - base) * 4.0;
        float cover = base + edge * (detail * 0.34 + fine * 0.42 * uNear);
        float alpha = smoothstep(0.16, 0.86, cover);

        float sunUp = dot(n, uSun);
        vec3 slide = normalize(uSun - n * sunUp + 1e-5);
        float towards = texture2D(uRelief, uv + uvStep(n, slide) * 0.0045).b;
        float relief = clamp(0.72 + (base - towards) * 2.6 + detail * 0.45 + fine * 0.7 * uNear, 0.12, 1.7);

        vec3 light = sunThrough(n * 1.0035, uSun);
        float wrap = max(0.0, (sunUp + 0.10) / 1.10);
        vec3 color = light * pow(wrap, 0.8) * relief * 1.7;
        color += vec3(0.10, 0.17, 0.34) * 0.030;
        gl_FragColor = vec4(color, alpha * mix(0.42, 0.96, smoothstep(-0.12, 0.06, sunUp)));
      }
    `,
  }));
  // Drawn first so the sky behind the planet is never shaded
  ground.renderOrder = -4;
  clouds.scale.setScalar(1.0036);
  clouds.renderOrder = 1;

  /* ── Atmosphere ── */
  const STEPS = small ? 8 : 11;
  const air = new THREE.Mesh(sphere, new THREE.ShaderMaterial({
    uniforms: shared,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: THREE.BackSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: globeVertex,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun;
      varying vec3 vPos;
      ${airGLSL}
      vec2 hit(vec3 ro, vec3 rd, float radius) {
        float b = dot(ro, rd);
        float h = b * b - dot(ro, ro) + radius * radius;
        if (h < 0.0) return vec2(1e5, -1e5);
        h = sqrt(h);
        return vec2(-b - h, -b + h);
      }
      void main() {
        vec3 rd = normalize(vPos - cameraPosition);
        vec2 shell = hit(cameraPosition, rd, 1.036);
        vec2 globe = hit(cameraPosition, rd, 1.0);
        float from = max(shell.x, 0.0);
        float to = globe.x > 0.0 && globe.x < 1e4 ? min(shell.y, globe.x) : shell.y;
        if (to <= from) discard;
        float span = (to - from) / float(${STEPS});
        float odR = 0.0, odM = 0.0;
        vec3 sumR = vec3(0.0), sumM = vec3(0.0);
        for (int i = 0; i < ${STEPS}; i++) {
          vec3 p = cameraPosition + rd * (from + (float(i) + 0.5) * span);
          float h = max(length(p) - 1.0, 0.0);
          float dR = exp(-h / HR) * span;
          float dM = exp(-h / HM) * span;
          odR += dR * 0.5;
          odM += dM * 0.5;
          vec3 seen = sunThrough(p, uSun) * exp(-(RAYLEIGH * odR + MIE * 1.1 * odM));
          sumR += dR * seen;
          sumM += dM * seen;
          odR += dR * 0.5;
          odM += dM * 0.5;
        }
        float mu = dot(rd, uSun);
        float g = 0.78;
        float phaseR = 0.0597 * (1.0 + mu * mu);
        float phaseM = 0.1194 * (1.0 - g * g) * (1.0 + mu * mu) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
        vec3 color = 15.0 * (sumR * RAYLEIGH * phaseR + sumM * MIE * phaseM);
        vec3 through = exp(-(RAYLEIGH * odR + MIE * 1.1 * odM));
        gl_FragColor = vec4(color, (1.0 - dot(through, vec3(0.3333))) * 0.75);
      }
    `,
  }));
  air.scale.setScalar(1.036);
  air.renderOrder = 2;

  /* ── Sun ── */
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        float d = length(vUv);
        float core = smoothstep(0.030, 0.022, d) * 60.0;
        float halo = 0.020 / (d * d + 0.004) * smoothstep(1.0, 0.1, d);
        gl_FragColor = vec4(vec3(1.0, 0.90, 0.76) * (core + halo * 0.55), 1.0);
      }
    `,
  }));
  sun.position.copy(SUN).multiplyScalar(80);
  sun.scale.setScalar(46);
  sun.renderOrder = -1;

  /* ── Stars, thicker along a galactic band ── */
  const count = small ? 3500 : 8000;
  const positions = new Float32Array(count * 3);
  const looks = new Float32Array(count * 2);
  const pole = new THREE.Vector3(0.48, 0.62, -0.62).normalize();
  const point = new THREE.Vector3();
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < count; i++) {
    do point.set(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1); while (point.lengthSq() > 1 || point.lengthSq() < 0.01);
    point.normalize();
    if (random() < 0.55) point.addScaledVector(pole, -point.dot(pole) * (0.72 + random() * 0.28)).normalize();
    point.multiplyScalar(120).toArray(positions, i * 3);
    looks[i * 2] = Math.pow(random(), 7);
    looks[i * 2 + 1] = random();
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  starGeometry.setAttribute('aLook', new THREE.BufferAttribute(looks, 2));
  const stars = new THREE.Points(starGeometry, new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec2 aLook;
      uniform float uScale;
      varying vec3 vColor;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = (1.5 + aLook.x * 2.6) * uScale;
        vColor = mix(vec3(1.0, 0.80, 0.62), vec3(0.66, 0.80, 1.0), aLook.y) * (0.13 + aLook.x * 2.8);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vColor * smoothstep(1.0, 0.1, d), 1.0);
      }
    `,
  }));
  stars.renderOrder = -2;

  const haze = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), new THREE.ShaderMaterial({
    uniforms: { uNoise: shared.uNoise, uPole: { value: pole } },
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uPole;
      varying vec3 vDir;
      ${noiseGLSL}
      void main() {
        vec3 d = normalize(vDir);
        float band = exp(-pow(dot(d, uPole) * 3.4, 2.0));
        gl_FragColor = vec4(0.0012, 0.0016, 0.0032, 1.0);
        if (band < 0.03) return;
        float dust = fbm(d * 5.0) * fbm(d * 11.0 + 4.0);
        vec3 color = mix(vec3(0.020, 0.026, 0.050), vec3(0.062, 0.048, 0.050), fbm(d * 3.0 + 9.0));
        gl_FragColor = vec4(vec3(0.0012, 0.0016, 0.0032) + color * (band - 0.03) * dust * 1.55, 1.0);
      }
    `,
  }));
  haze.renderOrder = -3;
  scene.add(haze, stars, sun, ground, clouds, air);

  /* ── Flight path: one full lap of the planet, westwards, ending over India at sunset ── */
  const path = {
    lon: track([0, 142], [1, 78], [1.6, 28], [2.4, -48], [3.1, -214], [4, -277], [4.5, -290]),
    lat: track([0, 20], [1, 12], [2, 16], [3, 26], [4, 22], [4.5, 20]),
    distance: track([0, 1.95], [1, 2.3], [1.6, 2.75], [2.4, 2.5], [3.1, 1.75], [4, 1.15], [4.5, 1.045]),
    // Angle away from straight down, compass heading of "up", and a sideways turn that frames the globe
    pitch: track([0, 21], [1, 5], [1.6, 0], [2.4, 4], [3.1, 18], [4, 62], [4.5, 74]),
    heading: track([0, -84], [1, -40], [1.6, 0], [2.4, 0], [3.1, -60], [4, -96], [4.5, -98]),
    yaw: track([0, 0], [1, 10], [1.3, 14], [1.66, -15], [2.4, -13], [3.1, 0], [4, 0]),
    fov: track([0, 38], [1, 40], [3.2, 42], [4, 48], [4.5, 62]),
  };

  const radial = new THREE.Vector3();
  const north = new THREE.Vector3();
  const east = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const target = new THREE.Vector3();

  return {
    scene,
    camera,
    textures: [sunlight],
    update(t: number, time: number, pointer: THREE.Vector2, dpr: number, arriving: number) {
      const approach = arriving * (1 - smoothstep(0, 1, t));
      const portrait = camera.aspect < 1;
      const sway = Math.sin(time * 0.09) * (1 - smoothstep(3.2, 4.2, t));
      const height = path.distance(t) + approach * 1.5;
      const distance = portrait ? 1 + (height - 1) * (1 + 0.42 * (1 - smoothstep(3, 4, t))) : height;
      direction(path.lon(t) + approach * 26 + sway * 1.6 - pointer.x * 1.5, path.lat(t) + pointer.y * 1.2, radial);
      east.set(radial.z, 0, -radial.x).normalize();
      north.crossVectors(radial, east);
      const heading = path.heading(t) * RAD;
      ahead.copy(north).multiplyScalar(Math.cos(heading)).addScaledVector(east, Math.sin(heading));
      const pitch = path.pitch(t) * RAD;
      forward.copy(radial).multiplyScalar(-Math.cos(pitch)).addScaledVector(ahead, Math.sin(pitch));
      camera.position.copy(radial).multiplyScalar(distance);
      camera.up.copy(ahead).multiplyScalar(Math.cos(pitch)).addScaledVector(radial, Math.sin(pitch));
      camera.lookAt(target.copy(camera.position).add(forward));
      camera.rotateY(path.yaw(t) * RAD * (portrait ? 0.15 : 1));
      camera.fov = path.fov(t);
      camera.updateProjectionMatrix();
      sun.quaternion.copy(camera.quaternion);
      sun.scale.setScalar(portrait ? 25 : 46);
      shared.uTime.value = time;
      shared.uNear.value = 1 - smoothstep(1.1, 1.7, distance);
      stars.material.uniforms.uScale.value = dpr;
    },
  };
}
