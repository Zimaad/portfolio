import * as THREE from 'three';
import { createFlames } from './flames';
import { ROOM, TERRACE, type Kit } from './room';

const HALF = 17.9;

/** The roof terrace: decking, a lit pool, a fire lounge, planting and a glass balustrade.
    The middle is kept clear because the camera flies straight through it. */
export function createTerrace(kit: Kit) {
  const { add, box, rod, glow, material, random, mats, leafGeometry } = kit;
  const group = new THREE.Group();
  kit.group.add(group);
  const start = ROOM.depth / 2;
  const edge = start + TERRACE;
  const matrix = new THREE.Matrix4();

  const many = (geometry: THREE.BufferGeometry, mat: THREE.Material, places: THREE.Matrix4[]) => {
    const mesh = new THREE.InstancedMesh(geometry, mat, places.length);
    places.forEach((place, i) => mesh.setMatrixAt(i, place));
    group.add(mesh);
    return mesh;
  };

  /* ── Decking ── */
  const planks: THREE.Matrix4[] = [];
  for (let z = start + 0.08; z < edge; z += 0.16) planks.push(matrix.clone().makeTranslation(0, -0.025, z));
  // From a distance the planks close up: gaps finer than a pixel would crawl as dots
  const boards = mats.decking.clone();
  boards.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
      transformed.z += sign(position.z) * 0.0065 * smoothstep(10.0, 26.0, -(modelViewMatrix * instanceMatrix * vec4(position, 1.0)).z);`);
  };
  many(new THREE.BoxGeometry(HALF * 2, 0.04, 0.147), boards, planks);
  box(HALF * 2, 0.02, TERRACE, mats.decking, 0, -0.026, start + TERRACE / 2, group);
  for (const s of [-1, 1]) box(HALF - 6, 0.03, ROOM.depth, mats.decking, s * (HALF + 6) / 2, -0.03, 0, group);

  /* ── Glass balustrade with a brass rail ── */
  const railGlass = new THREE.MeshStandardMaterial({ color: 0x9fb4c4, roughness: 0.05, metalness: 0.2, envMap: kit.environment, transparent: true, opacity: 0.1, depthWrite: false });
  box(HALF * 2, 1, 0.02, railGlass, 0, 0.5, edge - 0.1, group).castShadow = false;
  box(HALF * 2, 0.04, 0.06, mats.brass, 0, 1.02, edge - 0.1, group);
  for (const s of [-1, 1]) {
    box(0.02, 1, edge + start, railGlass, s * HALF, 0.5, TERRACE / 2, group).castShadow = false;
    box(0.06, 0.04, edge + start, mats.brass, s * HALF, 1.02, TERRACE / 2, group);
  }

  /* ── Roof overhang: timber underside with small lights ── */
  box(16.4, 0.05, 3.5, mats.walnut, 0, ROOM.height + 0.06, start + 1.75, group);
  for (const x of [-6.4, -3.8, -1.3, 1.3, 3.8, 6.4]) add(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 16), glow(0xffd2a0, 6), x, ROOM.height + 0.03, start + 1.9, group, false);

  /* ── Pool ── */
  const pool = new THREE.Group();
  pool.position.set(9.9, 0, start + 5.1);
  group.add(pool);
  const [long, across] = [11.6, 3.7];
  for (const s of [-1, 1]) {
    box(long + 0.8, 0.34, 0.4, mats.stone, 0, 0.15, s * (across / 2 + 0.2), pool, 0.02);
    box(0.4, 0.34, across, mats.stone, s * (long / 2 + 0.2), 0.15, 0, pool, 0.02);
  }
  const clock = { value: 0 };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(long, across).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { uTime: clock, uSky: kit.bake.uniforms.uSky },
    vertexShader: 'varying vec2 vAt; varying vec3 vWorld; void main() { vAt = position.xz; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform samplerCube uSky;
      varying vec2 vAt;
      varying vec3 vWorld;
      void main() {
        vec2 p = vAt * 2.4;
        float t = uTime * 0.7;
        float web = 0.0;
        for (int i = 0; i < 3; i++) {
          p += vec2(sin(p.y * 1.3 + t), cos(p.x * 1.2 - t * 0.8)) * 0.55;
          web += abs(sin(p.x * 1.1) * cos(p.y * 1.2));
        }
        // Ripples too fine to see from here settle to their average, instead of glittering
        float fine = 1.0 - smoothstep(0.05, 0.22, max(fwidth(vAt.x), fwidth(vAt.y)));
        web = mix(0.12, pow(1.0 - web / 3.0, 3.0), fine);
        float lamp = exp(-pow(abs(abs(vAt.y) - 1.8) * 1.3, 2.0));
        vec3 color = mix(vec3(0.010, 0.10, 0.13), vec3(0.03, 0.42, 0.46), 0.35 + 0.45 * lamp) + vec3(0.25, 0.75, 0.72) * web * 0.7;
        vec3 view = normalize(vWorld - cameraPosition);
        vec3 ripple = normalize(vec3(sin(p.x * 1.7 + t) * 0.045 * fine, 1.0, cos(p.y * 1.9 - t) * 0.045 * fine));
        float graze = 0.03 + 0.97 * pow(1.0 - abs(view.y), 5.0);
        gl_FragColor = vec4(mix(color, min(textureLod(uSky, reflect(view, ripple), 2.5).rgb * 1.3, vec3(0.9)), graze), 1.0);
      }
    `,
  }));
  water.position.y = 0.25;
  pool.add(water);

  /* ── Sun loungers beside it ── */
  for (const x of [8.6, 11, 13.4]) {
    const bed = new THREE.Group();
    bed.position.set(x, 0, start + 1.5);
    bed.rotation.y = 0.16;
    group.add(bed);
    box(0.74, 0.07, 1.35, mats.walnut, 0, 0.26, 0.3, bed, 0.02);
    box(0.68, 0.11, 1.32, mats.cream, 0, 0.35, 0.3, bed, 0.05);
    box(0.68, 0.11, 0.78, mats.cream, 0, 0.55, -0.62, bed, 0.05).rotation.x = 0.68;
    box(0.4, 0.09, 0.2, mats.rust, 0, 0.8, -0.76, bed, 0.04).rotation.x = 0.68;
    for (const lx of [-0.3, 0.3]) for (const lz of [-0.3, 0.85]) rod(0.02, 0.24, mats.brass, lx, 0.12, lz, bed);
  }

  /* ── Fire lounge ── */
  const lounge = new THREE.Group();
  lounge.position.set(-9.6, 0, start + 4.5);
  group.add(lounge);
  box(7.4, 0.02, 5.2, mats.shag, 0, 0.005, 0, lounge);
  const seat = (w: number, x: number, z: number, turn: number) => {
    const sofa = new THREE.Group();
    sofa.position.set(x, 0, z);
    sofa.rotation.y = turn;
    lounge.add(sofa);
    box(w, 0.26, 0.95, mats.walnut, 0, 0.17, 0, sofa, 0.03);
    box(w, 0.4, 0.24, mats.linen, 0, 0.62, -0.38, sofa, 0.1);
    const count = Math.round(w / 0.95);
    for (let i = 0; i < count; i++) {
      const cx = (i - (count - 1) / 2) * (w / count);
      box(w / count - 0.03, 0.18, 0.86, mats.linen, cx, 0.39, 0.03, sofa, 0.07);
      if (i % 2 === 0) box(0.42, 0.38, 0.14, i % 4 ? mats.rust : mats.velvet, cx - 0.12, 0.66, -0.14, sofa, 0.06).rotation.set(-0.3, 0, 0.14);
    }
  };
  seat(3.9, 0, -1.95, 0);
  seat(2.9, -2.9, 0.1, Math.PI / 2);
  seat(2.9, 2.9, 0.1, -Math.PI / 2);
  box(2, 0.36, 0.95, mats.marble, 0, 0.18, 0.2, lounge, 0.03);
  box(1.6, 0.03, 0.46, mats.black, 0, 0.365, 0.2, lounge);
  const fire = createFlames(1.5, 0.62, 3, 0.26);
  fire.group.position.set(0, 0.37, 0.2);
  lounge.add(fire.group);
  const pools = new THREE.MeshBasicMaterial({ map: kit.shine, color: new THREE.Color(1, 0.42, 0.13).multiplyScalar(0.34), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const shine = (x: number, z: number, w: number, d: number) => add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), pools, x, 0.03, z, group, false);
  shine(-9.6, start + 4.7, 9, 7);

  /* ── Planting ── */
  const blades: THREE.Matrix4[] = [];
  const pose = new THREE.Object3D();
  const plantAt = (x: number, y: number, z: number, scale: number, lean: number) => {
    pose.position.set(x, y, z);
    pose.rotation.set(-lean, random() * 6.28, 0, 'YXZ');
    pose.scale.setScalar(scale);
    pose.updateMatrix();
    blades.push(pose.matrix.clone());
  };
  const trough = (x: number, z: number, w: number, d: number) => {
    box(w, 0.5, d, mats.concrete, x, 0.25, z, group, 0.02);
    for (let i = 0; i < (w + d) * 9; i++) plantAt(x + (random() - 0.5) * (w - 0.2), 0.46, z + (random() - 0.5) * (d - 0.2), 0.42 + random() * 0.42, 0.25 + random() * 0.65);
  };
  for (const s of [-1, 1]) {
    trough(s * 4.2, edge - 0.5, 2.6, 0.5);
    trough(s * 16.6, edge - 0.5, 2.2, 0.5);
    trough(s * 17.2, start - 1, 0.6, 5);
  }
  trough(-9.6, edge - 0.5, 4.4, 0.5);
  // Olive trees in clay pots either side of the glass
  for (const [x, z, size] of [[-6.9, start + 1.1, 1], [6.9, start + 1.1, 1], [-15.9, start + 0.6, 1.25], [16.2, start + 0.6, 1.25], [-4.6, start + 5.6, 0.85]]) {
    rod(0.34 * size, 0.62 * size, mats.stone, x, 0.31 * size, z, group, 0.44 * size);
    rod(0.055 * size, 1.5 * size, mats.bark, x, 1.3 * size, z, group, 0.035 * size).rotation.z = 0.07;
    for (let i = 0; i < 340; i++) {
      const a = random() * 6.28;
      const h = random() * 2 - 1;
      const r = Math.sqrt(1 - h * h) * (0.55 + 0.45 * random()) * 0.82 * size;
      plantAt(x + Math.cos(a) * r, (2.35 + h * 0.62) * size, z + Math.sin(a) * r, (0.2 + random() * 0.14) * size, random() * 3);
    }
    shine(x, z, 2.6 * size, 2.6 * size);
  }
  many(leafGeometry, material(0x7d9a68, 0.6, 0, { side: THREE.DoubleSide }), blades);

  /* ── Lanterns lighting the way in ── */
  for (const s of [-1, 1]) for (const z of [start + 2.6, start + 4.7, start + 6.8]) {
    const x = s * (2.5 + (z - start) * 0.06);
    const tall = 0.34 + 0.16 * ((Math.round(z * 10) % 3) / 2);
    box(0.13, tall * 0.62, 0.13, glow(0xffb266, 3), x, tall * 0.42, z, group);
    for (const [px, pz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) box(0.014, tall, 0.014, mats.black, x + px * 0.11, tall / 2, z + pz * 0.11, group);
    box(0.25, 0.02, 0.25, mats.black, x, tall, z, group);
    shine(x, z, 1.8, 1.8);
  }

  return { group, update(time: number) { clock.value = time; fire.update(time); } };
}
