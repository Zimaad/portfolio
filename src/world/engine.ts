import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { createCity } from './city';
import { createClouds } from './clouds';
import { createNoiseTexture } from './glsl';
import { paintSurfaces } from './surfaces';
import { loadProgress, revealed, smoothstep, track } from './journey';
import { createSpace } from './space';

/* How bright the world is behind the page. It drops while there is text to read
   and comes back up for the stretches that are only about the flight. */
const brightness = track(
  [0, 1], [0.85, 0.8], [1.12, 0.2], [2, 0.14], [2.9, 0.14], [3.08, 0.26], [3.9, 0.28], [4.08, 1],
  [4.93, 1], [5.06, 0.24], [6, 0.2], [6.9, 0.2], [7.06, 1], [7.94, 1], [8.22, 0.27], [9, 0.24],
);
const bloomAmount = track([0, 0.22], [1, 0.3], [4, 0.34], [4.4, 0.22], [4.9, 0.55], [7, 0.55], [7.8, 0.2], [9, 0.2]);
const rush = track([4, 0], [4.35, 0.75], [4.62, 1], [4.95, 0], [7.05, 0], [7.35, 0.6], [7.7, 0]);

export interface WorldOptions { still: boolean; onReady: () => void }

export async function createWorld(container: HTMLElement, options: WorldOptions, signal: AbortSignal) {
  // The page may have moved on while this file was downloading
  if (signal.aborted) return null;
  const small = Math.min(window.innerWidth, window.innerHeight) < 700 || matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 1);
  // Reading every shader's log back is slow, and only useful while developing
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const canvas = renderer.domElement;
  container.append(canvas);

  const textures: { dispose(): void }[] = [];
  const cleanup: (() => void)[] = [];
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    cleanup.forEach(run => run());
    textures.forEach(texture => texture.dispose());
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  };
  signal.addEventListener('abort', dispose);

  /* ── Load ── */
  // Decoded off the main thread, already flipped the way WebGL wants
  const loader = new THREE.ImageBitmapLoader();
  loader.setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const fine = !small && renderer.capabilities.maxTextureSize >= 8192;
  let loaded = 0;
  const load = async (name: string, width: number, kind: 'color' | 'data' | 'single') => {
    const texture = new THREE.Texture(await loader.loadAsync(`/world/${name}-${width}.webp`));
    // One channel costs a quarter of the memory, which pays for the extra sharpness
    if (kind === 'single') texture.format = THREE.RedFormat;
    texture.flipY = false;
    texture.needsUpdate = true;
    texture.colorSpace = kind === 'color' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.anisotropy = Math.min(small ? 4 : 12, renderer.capabilities.getMaxAnisotropy());
    textures.push(texture);
    loaded += 1;
    if (!disposed) loadProgress.set(loaded * 0.165);
    return texture;
  };
  const maps = Promise.all([
    load('day', fine ? 6144 : 3072, 'color'),
    load('lights', fine ? 8192 : 4096, 'single'),
    load('relief', fine ? 4096 : 2048, 'data'),
    load('clouds', fine ? 6144 : 3072, 'single'),
  ]);
  // The room's surfaces are painted while the maps download
  await new Promise(resolve => setTimeout(resolve));
  const painted = disposed ? null : paintSurfaces();
  const [day, lights, relief, clouded] = await maps;
  if (disposed || !painted) { textures.forEach(texture => texture.dispose()); return null; }

  const noise = createNoiseTexture();
  textures.push(noise);
  const space = createSpace(renderer, { day, lights, relief, clouds: clouded }, noise, small);
  textures.push(...space.textures);
  const clouds = createClouds(noise, small);
  const city = createCity(renderer, noise, day, small, painted);

  /* ── Render targets and the final grade ── */
  const buffer = (samples: number, depthBuffer: boolean) => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples, depthBuffer });
  // Only the city and the room have hard geometric edges worth multisampling
  const main = buffer(4, true);
  const orbit = buffer(0, true);
  const cloudBuffer = buffer(0, false);
  const mixed = buffer(0, false);
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.72, 0.85);

  const fullVertex = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const mixer = new THREE.ShaderMaterial({
    uniforms: { uMain: { value: main.texture }, uClouds: { value: cloudBuffer.texture }, uMix: { value: 0 } },
    depthTest: false,
    depthWrite: false,
    vertexShader: fullVertex,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMain, uClouds;
      uniform float uMix;
      varying vec2 vUv;
      void main() {
        vec3 a = uMix < 0.999 ? texture2D(uMain, vUv).rgb : vec3(0.0);
        vec3 b = vec3(0.0);
        if (uMix > 0.001) {
          // The clouds are drawn small and dithered; a soft upscale hides both
          vec2 px = 1.0 / vec2(textureSize(uClouds, 0));
          b = 0.25 * (texture2D(uClouds, vUv + px * vec2(-1.0, -0.5)).rgb + texture2D(uClouds, vUv + px * vec2(0.5, -1.0)).rgb
            + texture2D(uClouds, vUv + px * vec2(1.0, 0.5)).rgb + texture2D(uClouds, vUv + px * vec2(-0.5, 1.0)).rgb);
        }
        gl_FragColor = vec4(min(mix(a, b, uMix), vec3(40.0)), 1.0);
      }
    `,
  });
  const grade = new THREE.ShaderMaterial({
    uniforms: { uImage: { value: mixed.texture }, uBright: { value: 1 }, uRush: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1 }, uSharp: { value: 0 }, uOrbit: { value: 0 } },
    depthTest: false,
    depthWrite: false,
    vertexShader: fullVertex,
    fragmentShader: /* glsl */ `
      uniform sampler2D uImage;
      uniform float uBright, uRush, uTime, uAspect, uSharp, uOrbit;
      varying vec2 vUv;
      vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      float luma(vec3 c) { c = min(c, vec3(1.0)); return sqrt(dot(c, vec3(0.299, 0.587, 0.114))); }
      // Neighbours are averaged in a compressed range, or very bright lamps would keep stair-stepped edges
      vec3 tap(vec2 uv) { vec3 c = texture2D(uImage, uv).rgb; return c / (1.0 + max(c.r, max(c.g, c.b))); }
      vec3 expand(vec3 c) { return c / max(0.02, 1.0 - max(c.r, max(c.g, c.b))); }
      // Compact FXAA: blend along an edge when neighbouring brightness differs
      vec3 smoothed(vec2 uv) {
        vec2 px = 1.0 / vec2(textureSize(uImage, 0));
        vec3 mid = tap(uv);
        vec3 a = tap(uv + px * vec2(-0.5, 0.5));
        vec3 b = tap(uv + px * vec2(0.5, 0.5));
        vec3 c = tap(uv + px * vec2(-0.5, -0.5));
        vec3 d = tap(uv + px * vec2(0.5, -0.5));
        float nw = luma(a), ne = luma(b), sw = luma(c), se = luma(d);
        // Win back some bite when the picture is being scaled up
        vec3 bite = clamp((mid - 0.25 * (a + b + c + d)) * uSharp * 1.6, -0.12 * mid, 0.25 * mid);
        float m = luma(mid);
        float low = min(m, min(min(nw, ne), min(sw, se)));
        float high = max(m, max(max(nw, ne), max(sw, se)));
        if (high - low < max(0.04, high * 0.12)) return expand(mid + bite);
        vec2 dir = vec2((sw + se) - (nw + ne), (nw + sw) - (ne + se));
        dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + 0.02), -6.0, 6.0) * px;
        vec3 near = 0.5 * (tap(uv - dir * 0.1667) + tap(uv + dir * 0.1667));
        vec3 wide = near * 0.5 + 0.25 * (tap(uv - dir * 0.5) + tap(uv + dir * 0.5));
        float l = luma(wide);
        return expand(l < low || l > high ? near : wide);
      }
      // Space has no hard edges to smooth, only pinpoint lights, so it gets a crisp cubic upscale instead
      vec3 crisp(vec2 uv) {
        vec2 size = vec2(textureSize(uImage, 0));
        vec2 at = uv * size;
        vec2 mid = floor(at - 0.5) + 0.5;
        vec2 f = at - mid;
        vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
        vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
        vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
        vec2 w3 = f * f * (-0.5 + 0.5 * f);
        vec2 w = w1 + w2;
        vec2 a = (mid - 1.0) / size, b = (mid + w2 / w) / size, c = (mid + 2.0) / size;
        vec3 sum = tap(b) * w.x * w.y + tap(vec2(b.x, a.y)) * w.x * w0.y + tap(vec2(a.x, b.y)) * w0.x * w.y
          + tap(vec2(c.x, b.y)) * w3.x * w.y + tap(vec2(b.x, c.y)) * w.x * w3.y;
        float total = w.x * w.y + w.x * w0.y + w0.x * w.y + w3.x * w.y + w.x * w3.y;
        return expand(max(sum / total, vec3(0.0)));
      }
      float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main() {
        vec2 out2 = vUv - 0.5;
        float noise = grain(gl_FragCoord.xy + fract(uTime * 7.0) * 113.0);
        vec3 color;
        if (uRush > 0.004) {
          color = vec3(0.0);
          for (int i = 0; i < 9; i++) color += texture2D(uImage, 0.5 + out2 * (1.0 - uRush * 0.085 * (float(i) + noise) / 9.0)).rgb;
          color /= 9.0;
        } else {
          vec2 fringe = out2 * dot(out2, out2) * mix(0.0045, 0.0012, uOrbit);
          if (uOrbit > 0.5) color = crisp(vUv);
          else color = smoothed(vUv);
          color.r += texture2D(uImage, vUv + fringe).r - texture2D(uImage, vUv).r;
          color.b += texture2D(uImage, vUv - fringe).b - texture2D(uImage, vUv).b;
          color = max(color, vec3(0.0));
        }
        float edge = dot(out2 * vec2(mix(1.0, uAspect, 0.25), 1.0), out2);
        color *= 1.0 - smoothstep(0.10, 0.62, edge) * 0.55;
        color = aces(color * uBright);
        color = pow(color, vec3(1.0 / 2.2));
        color += (noise - 0.5) * 0.020;
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
  const quad = new FullScreenQuad(mixer);

  /* ── Resolution, lowered if the device cannot keep up. The planet is lighter to draw than
     the city and the room, so each side of the clouds keeps its own. ── */
  const quality = { orbit: 1, city: 1 };
  let side: keyof typeof quality = 'orbit';
  let weak = false;
  let ratio = 1;
  const resize = () => {
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const cap = small ? 1.5 : Math.min(1.75, 2300 / width);
    ratio = Math.min(window.devicePixelRatio || 1, Math.max(1, cap)) * quality[side];
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    const w = Math.round(width * ratio);
    const h = Math.round(height * ratio);
    main.setSize(w, h);
    orbit.setSize(w, h);
    mixed.setSize(w, h);
    cloudBuffer.setSize(Math.round(w * 0.5), Math.round(h * 0.5));
    const soft = weak ? 0.34 : 0.5;
    bloom.setSize(Math.round(w * soft), Math.round(h * soft));
    grade.uniforms.uSharp.value = Math.min(0.8, Math.max(0, 1.25 - ratio / Math.min(window.devicePixelRatio || 1, 1.5)));
    space.camera.aspect = city.camera.aspect = width / height;
    grade.uniforms.uAspect.value = width / height;
  };
  resize();

  /* ── Frame ── */
  const pointer = new THREE.Vector2();
  const pointerGoal = new THREE.Vector2();
  let goal = 0;
  let stage = 0;
  let clock = 0;
  let speed = 0;
  let approach = options.still ? 0 : 1;

  const draw = (t: number, time: number) => {
    const intoClouds = smoothstep(4.24, 4.44, t);
    const outOfClouds = smoothstep(4.74, 4.93, t);
    const cloudShare = intoClouds * (1 - outOfClouds);
    const overCity = t > 4.6;
    // Swapped deep inside the clouds, where nothing sharp is on screen
    if (overCity !== (side === 'city')) { side = overCity ? 'city' : 'orbit'; resize(); }
    // With no clouds to blend in, the planet goes straight to the final pass
    const direct = !overCity && cloudShare <= 0.001;
    const image = direct ? orbit : mixed;

    if (cloudShare < 0.999) {
      if (overCity) city.update(t, time, pointer, ratio);
      else space.update(t, time, pointer, ratio, approach ** 3);
      const target = overCity ? main : orbit;
      mixer.uniforms.uMain.value = target.texture;
      renderer.setRenderTarget(target);
      renderer.clear();
      if (overCity) renderer.render(city.scene, city.camera);
      else renderer.render(space.scene, space.camera);
    }
    if (cloudShare > 0.001) {
      clouds.update(t, time, space.camera.aspect, pointer);
      renderer.setRenderTarget(cloudBuffer);
      renderer.render(clouds.scene, space.camera);
    }

    if (!direct) {
      mixer.uniforms.uMix.value = cloudShare;
      quad.material = mixer;
      renderer.setRenderTarget(mixed);
      quad.render(renderer);
    }

    // The glow is measured in pixels, so it spreads much further across a narrow screen
    bloom.strength = bloomAmount(t) * (space.camera.aspect < 1 ? 0.4 : 1);
    bloom.render(renderer, image, image, 0, false);
    grade.uniforms.uImage.value = image.texture;

    // Text covers the whole width of a phone, so the view behind it is held back
    grade.uniforms.uBright.value = brightness(t) * (space.camera.aspect < 1 ? 1 - 0.32 * smoothstep(0.9, 1.3, t) * (1 - smoothstep(3.9, 4.3, t)) : 1);
    grade.uniforms.uRush.value = rush(t) * Math.min(1, speed * 2.2);
    grade.uniforms.uTime.value = time;
    grade.uniforms.uOrbit.value = direct ? 1 : 0;
    quad.material = grade;
    renderer.setRenderTarget(null);
    quad.render(renderer);
  };

  /* ── Compile everything up front so nothing hitches mid-flight ── */
  // Shaders are specialised per target, so compile against the ones they will really draw into
  renderer.setRenderTarget(main);
  await Promise.all([
    renderer.compileAsync(space.scene, space.camera),
    renderer.compileAsync(clouds.scene, space.camera),
    renderer.compileAsync(city.scene, city.camera),
  ]);
  if (disposed) return null;
  loadProgress.set(0.9);
  draw(8, 0);
  // Nothing in the room that casts a shadow ever moves
  renderer.shadowMap.autoUpdate = false;
  for (const t of [4.6, 0]) draw(t, 0);

  /* ── Quick benchmark: start at a resolution this GPU can actually hold ── */
  const gl = renderer.getContext();
  const pixel = new Uint8Array(4);
  const finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  const cost = (t: number) => {
    draw(t, 0);
    finish();
    // The best of three, so one hiccup while the page loads does not cost sharpness for good
    let best = Infinity;
    for (let i = 1; i < 4; i++) {
      const from = performance.now();
      draw(t, i * 0.02);
      finish();
      best = Math.min(best, performance.now() - from);
    }
    return best;
  };
  if (cost(7) > 11) {
    weak = true;
    main.dispose();
    main.samples = 2;
    // Set on the GPU directly: flagging the maps for update would upload them all over again
    const filter = gl.getExtension('EXT_texture_filter_anisotropic');
    if (filter) [day, lights, relief, clouded].forEach(texture => {
      renderer.state.bindTexture(gl.TEXTURE_2D, (renderer.properties.get(texture) as { __webglTexture: WebGLTexture }).__webglTexture);
      gl.texParameterf(gl.TEXTURE_2D, filter.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    });
    resize();
  }
  const share = (t: number) => Math.min(1, Math.max(0.75, Math.sqrt(25 / cost(t))));
  const [forOrbit, forCity] = [share(1.6), share(8)];
  quality.orbit = forOrbit;
  quality.city = forCity;
  resize();
  draw(0, 0);
  let frame = 0;
  let last = performance.now();
  let slow = 0;
  let counted = 0;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    const elapsed = now - last;
    last = now;
    const delta = Math.min(elapsed, 100) / 1000;
    clock += delta;
    const before = stage;
    stage += (goal - stage) * (1 - Math.exp(-delta * 9));
    // The speed blur follows how fast you scroll, so the picture is sharp whenever you stop
    speed += (Math.abs(stage - before) / Math.max(delta, 0.001) - speed) * (1 - Math.exp(-delta * 8));
    if (Math.abs(goal - stage) < 0.0002) stage = goal;
    if (approach > 0 && revealed.get()) approach = Math.max(0, approach - delta / 3.4);
    pointer.lerp(pointerGoal, 1 - Math.exp(-delta * 2.5));
    draw(stage, clock);
    // Judge speed over a second or so, ignoring tab switches
    if (elapsed < 200) {
      counted += 1;
      slow += elapsed;
      if (counted === 60) {
        const average = slow / counted;
        if (average > 28 && quality[side] > 0.65) {
          quality[side] = Math.max(0.65, quality[side] * 0.88);
          resize();
        }
        counted = slow = 0;
      }
    }
  };
  const start = () => {
    cancelAnimationFrame(frame);
    if (options.still) { draw(goal, 0); return; }
    last = performance.now();
    frame = requestAnimationFrame(loop);
  };
  const onVisibility = () => { if (document.hidden) cancelAnimationFrame(frame); else start(); };
  const onPointer = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    pointerGoal.set((event.clientX / window.innerWidth) * 2 - 1, 1 - (event.clientY / window.innerHeight) * 2);
  };
  const observer = new ResizeObserver(() => { resize(); draw(options.still ? goal : stage, clock); });
  observer.observe(container);
  document.addEventListener('visibilitychange', onVisibility);
  if (!options.still) window.addEventListener('pointermove', onPointer, { passive: true });
  cleanup.push(() => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pointermove', onPointer);
    for (const scene of [space.scene, clouds.scene, city.scene]) {
      scene.traverse(object => {
        const mesh = object as THREE.Mesh;
        mesh.geometry?.dispose();
        for (const material of [mesh.material].flat()) material?.dispose();
      });
    }
    [main, orbit, cloudBuffer, mixed].forEach(target => target.dispose());
    bloom.dispose();
    quad.dispose();
    mixer.dispose();
    grade.dispose();
  });

  start();
  loadProgress.set(1);
  options.onReady();

  return {
    /** Tell the world where the page is. `jump` skips the easing. */
    setStage(next: number, jump = false) {
      goal = next;
      if (jump) stage = next;
      if (options.still) draw(goal, 0);
    },
    renderer,
  };
}

export type World = NonNullable<Awaited<ReturnType<typeof createWorld>>>;
