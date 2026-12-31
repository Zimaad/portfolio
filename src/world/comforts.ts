import * as THREE from 'three';
import { createFlames } from './flames';
import { ROOM, type Kit } from './room';

/** The chandelier's globes: size, and position below its ceiling plate. */
const GLOBES = Array.from({ length: 13 }, (_, i) => {
  const out = 0.13 + 0.62 * Math.sqrt(i / 13);
  return { size: 0.062 + ((i * 3) % 4) * 0.012, x: Math.cos(i * 2.4) * out, drop: 0.34 + ((i * 5) % 7) * 0.085, z: Math.sin(i * 2.4) * out * 0.8 };
});
const plate = () => new THREE.Vector3(0, ROOM.height - 0.34, -1.7);
/** Where the globes hang in the room, so the floor can mirror them. */
export const globeSpots = () => GLOBES.map(({ size, x, drop, z }) => new THREE.Vector3(x, -drop - size, z).add(plate()));

/** What turns the room into a home: a marble fireplace, a velvet sofa, a chandelier,
    candles, a telescope and heavy curtains. */
export function createComforts(kit: Kit) {
  const { add, box, rod, glow, material, mats, group } = kit;
  const backZ = -ROOM.depth / 2 + 0.55;
  const half = ROOM.width / 2;
  const clear = new THREE.MeshStandardMaterial({ color: 0xe8e2d8, roughness: 0.05, metalness: 0.1, envMap: kit.environment, envMapIntensity: 1.6, transparent: true, opacity: 0.26, depthWrite: false });
  const set = (x: number, y: number, z: number, turn = 0, parent: THREE.Object3D = group) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = turn;
    parent.add(g);
    return g;
  };
  const candle = (x: number, y: number, z: number, tall: number, parent: THREE.Object3D) => {
    rod(0.033, tall, mats.cream, x, y + tall / 2, z, parent);
    const flame = add(new THREE.SphereGeometry(0.011, 10, 8), glow(0xffb45c, 9), x, y + tall + 0.022, z, parent, false);
    flame.scale.y = 2;
  };
  const lathe = (points: [number, number][], mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D) =>
    add(new THREE.LatheGeometry(points.map(([r, h]) => new THREE.Vector2(r, h)), 28), mat, x, y, z, parent);

  /* ── Fireplace, under the emblem ── */
  const hearth = set(4.12, 0, backZ);
  const { marble } = mats;
  box(2.74, 0.34, 0.5, marble, 0, 0.17, 0.25, hearth);
  box(2.74, 0.34, 0.5, marble, 0, 1.17, 0.25, hearth);
  for (const s of [-1, 1]) box(0.42, 0.66, 0.5, marble, s * 1.16, 0.67, 0.25, hearth);
  box(2.94, 0.075, 0.62, marble, 0, 1.377, 0.29, hearth, 0.012);
  box(2.94, 0.05, 1.05, marble, 0, 0.025, 0.52, hearth, 0.012);
  box(1.9, 0.66, 0.03, material(0x14100e, 0.95), 0, 0.67, 0.03, hearth);
  for (const y of [0.34, 1.0]) box(1.94, 0.022, 0.025, mats.brass, 0, y, 0.505, hearth);
  for (const s of [-1, 1]) box(0.022, 0.68, 0.025, mats.brass, s * 0.96, 0.67, 0.505, hearth);
  for (const [x, z, turn, tilt] of [[-0.34, 0.24, 0.25, 0], [0.3, 0.2, -0.3, 0], [0.02, 0.3, 0.1, 0.16], [0.55, 0.3, 0.5, 0.1], [-0.6, 0.28, -0.4, 0.08]]) {
    const log = rod(0.05, 0.62, mats.bark, x, 0.4 + tilt * 0.6, z, hearth);
    log.rotation.set(0, turn, Math.PI / 2 + tilt);
  }
  box(1.5, 0.02, 0.26, glow(0xff4a12, 1.7), 0, 0.352, 0.24, hearth);
  const fire = createFlames(1.72, 0.6, 3, 0.2);
  fire.group.position.set(0, 0.36, 0.25);
  hearth.add(fire.group);
  const ember = new THREE.MeshBasicMaterial({ map: kit.shine, color: new THREE.Color(1, 0.36, 0.09), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  add(new THREE.PlaneGeometry(4.4, 3.4).rotateX(-Math.PI / 2), ember, 0, 0.056, 1.5, hearth, false).renderOrder = 1;
  // On the mantel
  candle(-1.22, 1.415, 0.3, 0.2, hearth);
  candle(-1.08, 1.415, 0.36, 0.12, hearth);
  candle(1.24, 1.415, 0.3, 0.16, hearth);
  lathe([[0.03, 0], [0.09, 0.03], [0.1, 0.12], [0.045, 0.22], [0.05, 0.27]], mats.brass, 1.0, 1.415, 0.28, hearth);
  for (let i = 0; i < 9; i++) {
    const stem = rod(0.004, 0.42, mats.wheat, 1.0 + (i - 4) * 0.018, 1.86, 0.28 + ((i * 7) % 5 - 2) * 0.014, hearth);
    stem.rotation.z = -(i - 4) * 0.09;
    const head = add(new THREE.CapsuleGeometry(0.017, 0.11, 4, 8), mats.wheat, 1.0 + (i - 4) * 0.037, 2.07 - Math.abs(i - 4) * 0.012, 0.28 + ((i * 7) % 5 - 2) * 0.014, hearth);
    head.rotation.z = -(i - 4) * 0.09;
  }
  box(0.2, 0.27, 0.02, mats.brass, -0.72, 1.55, 0.2, hearth).rotation.x = -0.12;
  box(0.16, 0.23, 0.022, mats.cream, -0.72, 1.55, 0.203, hearth).rotation.x = -0.12;

  /* ── Velvet sofa, facing the fire across the room ── */
  const sofa = set(-3.72, 0, -1.75, Math.PI / 2);
  box(2.9, 0.22, 1.02, mats.velvet, 0, 0.26, 0, sofa, 0.08);
  box(2.9, 0.5, 0.24, mats.velvet, 0, 0.6, -0.41, sofa, 0.1);
  for (const s of [-1, 1]) box(0.24, 0.42, 1.02, mats.velvet, s * 1.36, 0.46, 0, sofa, 0.1);
  for (const i of [-1, 0, 1]) {
    box(0.8, 0.18, 0.82, mats.velvet, i * 0.82, 0.44, 0.09, sofa, 0.075);
    box(0.8, 0.46, 0.2, mats.velvet, i * 0.82, 0.72, -0.25, sofa, 0.09).rotation.x = -0.2;
  }
  for (const x of [-1.3, 1.3]) for (const z of [-0.42, 0.42]) rod(0.022, 0.16, mats.brass, x, 0.08, z, sofa);
  for (const [x, z, mat, tilt] of [[-1.02, -0.06, mats.cream, 0.2], [-0.78, 0.06, mats.rust, -0.12], [1.04, -0.05, mats.rust, -0.2]] as const) box(0.46, 0.44, 0.15, mat, x, 0.74, z, sofa, 0.065).rotation.set(-0.34, tilt, tilt);
  // Knitted throw, over the seat and down the front
  box(0.62, 0.035, 0.9, mats.knit, 0.62, 0.55, 0.1, sofa, 0.015);
  box(0.62, 0.42, 0.035, mats.knit, 0.62, 0.36, 0.53, sofa, 0.015);
  for (let i = 0; i < 14; i++) box(0.012, 0.09, 0.012, mats.knit, 0.34 + i * 0.043, 0.11, 0.53, sofa);
  // Basket of blankets at its foot
  const basket = set(-4.45, 0, 0.35);
  rod(0.24, 0.42, mats.wheat, 0, 0.21, 0, basket, 0.29);
  for (const [x, z, mat] of [[-0.08, 0.05, mats.cream], [0.1, -0.03, mats.rust]] as const) add(new THREE.CapsuleGeometry(0.11, 0.24, 6, 14).rotateZ(Math.PI / 2 - 0.4), mat, x, 0.46, z, basket);

  /* ── Coffee tables ── */
  const table = set(-2.0, 0.025, -1.75);
  rod(0.58, 0.045, marble, 0, 0.36, 0, table);
  add(new THREE.TorusGeometry(0.58, 0.012, 8, 56).rotateX(Math.PI / 2), mats.brass, 0, 0.342, 0, table);
  for (let i = 0; i < 3; i++) rod(0.017, 0.34, mats.brass, Math.cos(i * 2.1) * 0.4, 0.17, Math.sin(i * 2.1) * 0.4, table);
  rod(0.34, 0.035, mats.walnut, 0.52, 0.47, 0.5, table);
  rod(0.03, 0.45, mats.brass, 0.52, 0.225, 0.5, table);
  rod(0.2, 0.015, mats.brass, 0.52, 0.01, 0.5, table);
  box(0.34, 0.035, 0.25, mats.rust, -0.2, 0.4, -0.18, table).rotation.y = 0.3;
  box(0.3, 0.03, 0.22, mats.cream, -0.2, 0.433, -0.18, table).rotation.y = 0.12;
  box(0.42, 0.018, 0.28, mats.brass, 0.18, 0.392, 0.12, table, 0.008).rotation.y = -0.2;
  candle(-0.02, 0.383, 0.34, 0.11, table);
  candle(-0.13, 0.383, 0.27, 0.07, table);
  candle(-0.32, 0.383, 0.18, 0.15, table);
  // Decanter and tumblers
  lathe([[0.001, 0.004], [0.062, 0.004], [0.066, 0.09], [0.024, 0.13], [0.02, 0.18], [0.028, 0.19]], clear, 0.14, 0.4, 0.08, table);
  rod(0.057, 0.06, new THREE.MeshStandardMaterial({ color: 0x9a4a12, emissive: 0x6b2c06, emissiveIntensity: 0.8, roughness: 0.15 }), 0.14, 0.437, 0.08, table);
  add(new THREE.SphereGeometry(0.024, 14, 10), clear, 0.14, 0.61, 0.08, table);
  for (const [x, z] of [[0.26, 0.17], [0.3, 0.06]]) lathe([[0.001, 0.004], [0.03, 0.004], [0.034, 0.08]], clear, x, 0.4, z, table);
  lathe([[0.02, 0], [0.09, 0.03], [0.13, 0.085]], mats.cream, 0.52, 0.488, 0.5, table);

  /* ── By the armchair: round rug, footstool, small table ── */
  add(new THREE.CylinderGeometry(1.55, 1.55, 0.03, 72), mats.roundRug, 4.0, 0.015, -2.75);
  rod(0.33, 0.3, mats.leather, 3.02, 0.24, -2.6, group, 0.33);
  for (const y of [0.11, 0.37]) add(new THREE.TorusGeometry(0.325, 0.02, 10, 40).rotateX(Math.PI / 2), mats.leather, 3.02, y, -2.6);
  box(0.5, 0.03, 0.36, mats.knit, 3.02, 0.405, -2.6, group, 0.014).rotation.y = 0.3;

  /* ── Chandelier: blown-glass globes on brass stems ── */
  const light = set(...plate().toArray());
  rod(0.24, 0.03, mats.brass, 0, -0.015, 0, light);
  const bulb = glow(0xffbe7c, 2.7);
  for (const { size, x, drop, z } of GLOBES) {
    const stem = new THREE.Vector3(x, -drop, z);
    const from = new THREE.Vector3(x * 0.25, -0.02, z * 0.25);
    const mesh = rod(0.0055, stem.distanceTo(from), mats.brass, 0, 0, 0, light);
    mesh.position.copy(stem).add(from).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), from.clone().sub(stem).normalize());
    rod(0.02, 0.04, mats.brass, x, -drop, z, light);
    add(new THREE.SphereGeometry(size, 24, 18), bulb, x, -drop - size, z, light, false);
  }

  /* ── Brass telescope at the round window ── */
  const scope = set(-2.5, 0, -5.15);
  const top = new THREE.Vector3(0, 1.12, 0);
  for (let i = 0; i < 3; i++) {
    const foot = new THREE.Vector3(Math.cos(i * 2.094 + 0.4) * 0.38, 0, Math.sin(i * 2.094 + 0.4) * 0.38);
    const leg = rod(0.017, foot.distanceTo(top), mats.walnut, 0, 0, 0, scope);
    leg.position.copy(foot).add(top).multiplyScalar(0.5);
    leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(foot).normalize());
  }
  add(new THREE.SphereGeometry(0.045, 18, 14), mats.brass, 0, 1.13, 0, scope);
  const tube = set(0, 1.22, 0, 0, scope);
  tube.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.52, 0.42, -0.74).normalize());
  rod(0.055, 0.78, mats.black, 0, 0.1, 0, tube);
  for (const y of [-0.28, 0.06, 0.48]) rod(0.061, 0.035, mats.brass, 0, y, 0, tube);
  rod(0.07, 0.12, mats.brass, 0, 0.53, 0, tube);
  rod(0.024, 0.2, mats.brass, 0, -0.38, 0, tube);

  /* ── Heavy curtains framing the terrace doors ── */
  for (const s of [-1, 1]) {
    const cloth = new THREE.PlaneGeometry(1.35, ROOM.height - 0.5, 90, 1);
    const p = cloth.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.075 * Math.sin(p.getX(i) * 34) + 0.02 * Math.sin(p.getX(i) * 13));
    cloth.computeVertexNormals();
    add(cloth, mats.drape, s * (half - 0.85), (ROOM.height - 0.5) / 2, ROOM.depth / 2 - 0.42);
  }
  rod(0.018, ROOM.width - 0.3, mats.brass, 0, ROOM.height - 0.42, ROOM.depth / 2 - 0.42).rotation.z = Math.PI / 2;

  /* ── Right wall: panel mouldings and picture lights ── */
  for (const [z, w] of [[-2.6, 1.6], [-0.85, 1.6], [1.4, 2.4], [4.3, 2.8]]) {
    const x = half - 0.105;
    for (const y of [0.95, 3.85]) box(0.014, 0.035, w, mats.plaster, x, y, z);
    for (const s of [-1, 1]) box(0.014, 2.94, 0.035, mats.plaster, x, 2.4, z + s * w / 2);
    box(0.014, 0.035, w, mats.plaster, x, 0.78, z);
  }
  for (const z of [-2.6, -0.85]) {
    box(0.16, 0.012, 0.012, mats.brass, half - 0.2, 3.42, z);
    rod(0.02, 0.6, mats.brass, half - 0.29, 3.42, z).rotation.x = Math.PI / 2;
    box(0.012, 0.012, 0.54, glow(0xffc27e, 6), half - 0.285, 3.397, z);
  }

  return {
    /** How brightly the fire burns this instant, around 1. */
    update(time: number) {
      fire.update(time);
      const flicker = 1 + 0.10 * Math.sin(time * 7.1) + 0.07 * Math.sin(time * 12.7 + 1) + 0.05 * Math.sin(time * 23.3 + 2);
      ember.color.setRGB(1, 0.36, 0.09).multiplyScalar(0.5 * flicker);
      return flicker;
    },
  };
}
