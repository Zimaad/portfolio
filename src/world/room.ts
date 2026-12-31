import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { CEILING, FLOOR, LEFT, REAR, RIGHT, createBake, softenShadows } from './bake';
import { createChair } from './chair';
import { createComforts, globeSpots } from './comforts';
import { fuse } from './fuse';
import { lampMaterial, roundNormals } from './lamp';
import * as surfaces from './surfaces';
import type { HdrSky } from './sky';
import { createTerrace } from './terrace';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/** Inside dimensions in metres. The city builds the tower around this box. */
export const ROOM = { width: 11.6, depth: 14.6, height: 5 };
/** The penthouse floor: the top of seventy storeys. */
export const FLOOR_Y = 252;
/** How far the roof terrace reaches out in front of the room. */
export const TERRACE = 8;

export type Kit = ReturnType<typeof createKit>;

const WARM = 0xffb070;

/** Bat emblem outline, two units from wingtip to wingtip. */
function batShape() {
  const half = new THREE.Path();
  half.moveTo(0, 0.27);
  half.lineTo(0.05, 0.27);
  half.lineTo(0.085, 0.43);
  half.lineTo(0.125, 0.25);
  half.quadraticCurveTo(0.15, 0.15, 0.24, 0.155);
  half.quadraticCurveTo(0.37, 0.17, 0.37, 0.43);
  half.bezierCurveTo(0.68, 0.38, 0.93, 0.17, 1, -0.14);
  half.quadraticCurveTo(0.84, 0.03, 0.64, -0.17);
  half.quadraticCurveTo(0.46, -0.04, 0.30, -0.25);
  half.quadraticCurveTo(0.10, -0.20, 0, -0.52);
  const right = half.getPoints(18);
  const left = right.slice(1, -1).reverse().map(p => new THREE.Vector2(-p.x, p.y));
  return new THREE.Shape([...right, ...left]);
}

const screen = () => surfaces.canvasTexture(1536, 640, c => {
  c.fillStyle = '#0a0c11';
  c.fillRect(0, 0, 1536, 640);
  c.fillStyle = '#0e1118';
  c.fillRect(0, 0, 250, 640);
  c.font = '500 21px "Geist Mono", monospace';
  ['idea.ts', 'design.ts', 'build.ts', 'launch.ts'].forEach((name, i) => {
    c.fillStyle = i === 0 ? '#e9e4dc' : '#596070';
    c.fillText(name, 34, 72 + i * 42);
  });
  const lines: [string, string][][] = [
    [['const ', '#c792a0'], ['idea', '#f0ece4'], [' = await ', '#c792a0'], ['listen', '#ffc48a'], ['(you);', '#8a91a3']],
    [],
    [['const ', '#c792a0'], ['shape', '#f0ece4'], [' = ', '#8a91a3'], ['design', '#ffc48a'], ['(idea);', '#8a91a3']],
    [['const ', '#c792a0'], ['product', '#f0ece4'], [' = ', '#8a91a3'], ['build', '#ffc48a'], ['(shape, {', '#8a91a3']],
    [['  fast', '#9fc3e8'], [': true,', '#8a91a3']],
    [['  built_to_last', '#9fc3e8'], [': true,', '#8a91a3']],
    [['});', '#8a91a3']],
    [],
    [['await ', '#c792a0'], ['launch', '#ffc48a'], ['(product);', '#8a91a3']],
  ];
  c.font = '500 31px "Geist Mono", monospace';
  lines.forEach((line, i) => {
    let x = 372;
    const y = 88 + i * 58;
    c.fillStyle = '#383e4b';
    c.fillText(String(i + 1), 300, y);
    for (const [text, color] of line) {
      c.fillStyle = color;
      c.fillText(text, x, y);
      x += c.measureText(text).width;
    }
  });
});

/** Materials and shorthand for building things, shared by the room, its furnishings and the terrace. */
function createKit(renderer: THREE.WebGLRenderer, painted: surfaces.Painted, sky: HdrSky, small: boolean) {
  const group = new THREE.Group();
  group.position.y = FLOOR_Y;

  /* ── Soft reflections: a tiny lit box baked into an environment map ── */
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0x05060a);
  const panel = (color: number, power: number, x: number, y: number, z: number, w: number, h: number) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    studio.add(mesh);
  };
  panel(WARM, 5, 0, 5, 1, 7, 1.2);
  panel(WARM, 3, 6, 1, -2, 1.5, 3);
  panel(0x6f82ab, 1.1, 0, 0.4, -7, 5, 4);
  panel(0x6b5f58, 0.7, 0, 0, 7, 12, 4);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(studio, 0.04).texture;
  pmrem.dispose();

  const material = (color: number, roughness: number, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, envMap: environment, envMapIntensity: 0.55, ...extra });
  const glow = lampMaterial;

  const { timber, limewash, boards, hide, weave } = painted;
  const bake = createBake(sky, globeSpots(), FLOOR_Y, small);
  const plaster = bake.wear(material(0x8d857c, 0.95, 0, { ...surfaces.scaled(limewash, 4.2, 1.7), bumpScale: 1.6 }), RIGHT);
  const ceiling = bake.wear(material(0x7d766e, 0.95, 0, { ...surfaces.scaled(limewash, 3, 4), bumpScale: 0.15 }), CEILING);
  const concrete = material(0x85807b, 0.86, 0, { ...surfaces.scaled(boards, 1 / 2.6, 1 / 2.6), bumpScale: 3 });
  const walnut = material(0x6b4830, 0.5, 0, { ...timber, bumpScale: 0.8 });
  const oak = material(0xa58260, 0.6, 0, { ...surfaces.scaled(timber, 0.12, 2), bumpScale: 1 });
  const black = material(0x111113, 0.42, 0.6);
  const brass = material(0xb98a4e, 0.3, 1);
  const leather = material(0x7e4024, 0.45, 0, { ...surfaces.scaled(hide, 1.5, 1.5), bumpScale: 1.4 });
  const fabric = material(0x6a707c, 0.96, 0, { ...surfaces.scaled(weave, 2, 2), bumpScale: 1.6 });
  const cream = material(0xd2c0a8, 0.92, 0, { ...weave, bumpScale: 1.2 });

  const add = (geometry: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = group, shadow = true) => {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(x, y, z);
    const lit = shadow && mat instanceof THREE.MeshStandardMaterial;
    mesh.castShadow = lit;
    mesh.receiveShadow = lit;
    parent.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent?: THREE.Object3D, radius = 0) =>
    add(radius ? new RoundedBoxGeometry(w, h, d, 3, radius) : mat.userData.lamp ? roundNormals(new THREE.BoxGeometry(w, h, d)) : new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent);
  const rod = (r: number, h: number, mat: THREE.Material, x: number, y: number, z: number, parent?: THREE.Object3D, r2 = r) =>
    add(new THREE.CylinderGeometry(r2, r, h, 24), mat, x, y, z, parent);

  let pick = 3;
  const random = () => { pick = (pick * 16807) % 2147483647; return pick / 2147483647; };

  const blade = new THREE.Shape();
  blade.moveTo(0, 0);
  blade.bezierCurveTo(0.17, 0.22, 0.15, 0.55, 0, 0.82);
  blade.bezierCurveTo(-0.15, 0.55, -0.17, 0.22, 0, 0);
  const leafGeometry = new THREE.ShapeGeometry(blade, 5);
  const vertices = leafGeometry.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const y = vertices.getY(i);
    vertices.setZ(i, -0.42 * y * y + Math.abs(vertices.getX(i)) * 0.35);
  }
  leafGeometry.computeVertexNormals();

  const mats = {
    plaster, ceiling, concrete, walnut, oak, black, brass, leather, fabric, cream,
    marble: material(0xffffff, 0.24, 0, { ...painted.marble, bumpScale: 0, envMapIntensity: 0.35 }),
    stone: material(0xb9ab98, 0.8, 0, { ...surfaces.scaled(limewash, 0.6, 0.6), bumpScale: 1 }),
    velvet: material(0x2c5a47, 0.7, 0, { ...surfaces.scaled(weave, 2, 2), bumpScale: 0.5, envMapIntensity: 0.9 }),
    rust: material(0xb4572c, 0.95, 0, { ...weave, bumpScale: 1.4 }),
    linen: material(0xa89a88, 0.95, 0, { ...surfaces.scaled(weave, 2, 1), bumpScale: 1.4 }),
    knit: material(0xe0cfb4, 1, 0, { ...surfaces.scaled(weave, 0.35, 0.35), bumpScale: 5 }),
    shag: material(0xb8a78f, 1, 0, { ...surfaces.scaled(weave, 5, 5), bumpScale: 6 }),
    // The same surfaces indoors, lit by the path tracer
    roundRug: bake.wear(material(0xb8a78f, 1, 0, { ...surfaces.scaled(weave, 5, 5), bumpScale: 6 }), FLOOR),
    castWall: bake.wear(material(0x85807b, 0.86, 0, { ...surfaces.scaled(boards, 1 / 2.6, 1 / 2.6), bumpScale: 3 }), REAR),
    panelling: bake.wear(material(0x6b4830, 0.5, 0, { ...timber, bumpScale: 0.8 }), LEFT),
    slats: bake.wear(material(0xa58260, 0.6, 0, { ...surfaces.scaled(timber, 0.12, 2), bumpScale: 1 }), LEFT),
    drape: material(0x8a6a50, 0.95, 0, { ...surfaces.scaled(weave, 3, 9), bumpScale: 1, side: THREE.DoubleSide }),
    wheat: material(0xc49a62, 0.95, 0, { ...surfaces.scaled(weave, 1.5, 0.6), bumpScale: 4 }),
    bark: material(0x4a3323, 0.95, 0, { ...timber, bumpScale: 5 }),
    decking: material(0x8a6446, 0.7, 0, { ...surfaces.scaled(timber, 14, 1), bumpScale: 1 }),
  };
  return { group, environment, material, glow, add, box, rod, random, leafGeometry, mats, bake, shine: surfaces.shine() };
}

export function createRoom(renderer: THREE.WebGLRenderer, day: THREE.Texture, small: boolean, painted: surfaces.Painted, sky: HdrSky) {
  RectAreaLightUniformsLib.init();
  softenShadows();
  const kit = createKit(renderer, painted, sky, small);
  const { group, environment, material, glow, add, box, rod, random, leafGeometry } = kit;
  const { bake } = kit;
  const { plaster, ceiling, castWall, panelling, walnut, oak, black, brass, leather, fabric, cream } = kit.mats;
  const { weave } = painted;
  const { width, depth, height } = ROOM;
  const backZ = -depth / 2;
  const frontZ = depth / 2;

  /* ── Shell ── */
  const planks = surfaces.scaled(painted.parquet, width / 2.9, depth / 2.9);
  const boardsFloor = add(new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2), bake.wear(material(0xffffff, 0.27, 0, { ...planks, bumpScale: 1.6 }), FLOOR, true), 0, 0, 0);
  box(width, 0.1, depth, ceiling, 0, height + 0.05, 0);
  box(0.1, height, depth, plaster, width / 2 - 0.05, height / 2, 0);
  box(0.1, height, depth, panelling, -width / 2 + 0.05, height / 2, 0);

  // Timber slats along the left wall
  const slats = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, height, 0.055), kit.mats.slats, 104);
  const at = new THREE.Matrix4();
  for (let i = 0; i < 104; i++) slats.setMatrixAt(i, at.makeTranslation(-width / 2 + 0.135, height / 2, backZ + 0.12 + i * 0.139));
  slats.receiveShadow = true;
  group.add(slats);

  // Dropped ceiling with light spilling from its edges
  box(width - 2.2, 0.16, depth - 2, ceiling, 0, height - 0.26, -0.2);
  for (const side of [-1, 1]) box(0.05, 0.05, depth - 2.2, glow(WARM, 5.5), side * (width / 2 - 1.06), height - 0.14, -0.2);
  for (const x of [-2.6, 0, 2.6]) for (const z of [-3.6, 0.2, 4]) add(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 20), glow(0xffd2a0, 7), x, height - 0.345, z);

  // Skirting, and a slim shadow gap where the walls meet the ceiling
  box(0.035, 0.16, depth - 0.6, black, width / 2 - 0.115, 0.08, 0.2);
  for (const s of [-1, 1]) box(width / 2 - 1.7, 0.16, 0.035, black, s * (width / 4 + 0.85), 0.08, backZ + 0.568);

  // Wall with the round window
  const radius = 1.98;
  const centre = 2.36;
  const wall = new THREE.Shape([new THREE.Vector2(-width / 2, 0), new THREE.Vector2(width / 2, 0), new THREE.Vector2(width / 2, height), new THREE.Vector2(-width / 2, height)]);
  const hole = new THREE.Path();
  hole.absarc(0, centre, radius, 0, Math.PI * 2, true);
  wall.holes.push(hole);
  add(new THREE.ExtrudeGeometry(wall, { depth: 0.55, bevelEnabled: false, curveSegments: 96 }), castWall, 0, 0, backZ);
  add(new THREE.TorusGeometry(radius + 0.02, 0.07, 20, 128), brass, 0, centre, backZ + 0.55);
  add(new THREE.TorusGeometry(radius + 0.2, 0.014, 10, 128), glow(WARM, 4.5), 0, centre, backZ + 0.565);

  // Glazing on the side the camera arrives from
  for (const x of [-width / 2, -2.7, 2.7, width / 2]) box(0.12, height, 0.16, black, x, height / 2, frontZ - 0.08);
  box(width, 0.14, 0.16, black, 0, 0.07, frontZ - 0.08);
  box(width, 0.3, 0.16, black, 0, height - 0.15, frontZ - 0.08);
  const pane = new THREE.MeshStandardMaterial({ color: 0x0a0f16, roughness: 0.04, metalness: 1, envMap: environment, envMapIntensity: 0.9, transparent: true, opacity: 0.16, depthWrite: false });
  const glass = add(new THREE.PlaneGeometry(width, height), pane, 0, height / 2, frontZ, group, false);

  /* ── Desk ── */
  const desk = new THREE.Group();
  desk.position.set(0, 0, -4.7);
  group.add(desk);
  box(3.1, 0.06, 1.05, walnut, 0, 0.76, 0, desk, 0.02);
  for (const x of [-1.36, 1.36]) {
    box(0.05, 0.73, 0.05, black, x, 0.365, 0.42, desk);
    box(0.05, 0.73, 0.05, black, x, 0.365, -0.42, desk);
    box(0.05, 0.05, 0.84, black, x, 0.03, 0, desk);
  }
  box(0.62, 0.16, 0.8, walnut, 0.98, 0.64, 0, desk);

  const monitor = new THREE.Group();
  monitor.position.set(-0.12, 0.79, -0.2);
  desk.add(monitor);
  box(1.36, 0.6, 0.035, black, 0, 0.5, 0, monitor, 0.015);
  const display = add(new THREE.PlaneGeometry(1.32, 0.55), new THREE.MeshBasicMaterial({ map: screen(), color: new THREE.Color(1.5, 1.5, 1.5) }), 0, 0.5, 0.0185, monitor, false);
  rod(0.022, 0.3, black, 0, 0.15, -0.05, monitor);
  box(0.34, 0.014, 0.22, black, 0, 0.007, -0.03, monitor, 0.005);

  box(0.46, 0.022, 0.15, black, -0.12, 0.802, 0.22, desk, 0.008);
  box(0.064, 0.026, 0.105, cream, 0.26, 0.803, 0.22, desk, 0.012);
  box(0.26, 0.026, 0.34, leather, -0.72, 0.803, 0.2, desk, 0.006).rotation.y = 0.16;
  rod(0.042, 0.095, cream, 0.58, 0.838, 0.26, desk, 0.046);

  // The planet you just flew around, now small enough to sit on a desk
  const globe = new THREE.Group();
  globe.position.set(1.02, 0.79, -0.02);
  desk.add(globe);
  rod(0.085, 0.022, brass, 0, 0.011, 0, globe);
  rod(0.009, 0.08, brass, 0, 0.06, 0, globe);
  const ring = add(new THREE.TorusGeometry(0.187, 0.007, 10, 72), brass, 0, 0.27, 0, globe);
  ring.rotation.z = 0.41;
  const earth = add(new THREE.SphereGeometry(0.168, 48, 32), material(0xffffff, 0.42, 0, { map: day, emissiveMap: day, emissive: 0x6f8fc0, emissiveIntensity: 0.55 }), 0, 0.27, 0, globe);
  earth.rotation.z = -0.41;

  // Desk lamp
  const lamp = new THREE.Group();
  lamp.position.set(-1.26, 0.79, -0.18);
  desk.add(lamp);
  rod(0.09, 0.02, black, 0, 0.01, 0, lamp);
  rod(0.009, 0.52, brass, 0, 0.27, 0, lamp).rotation.z = 0.14;
  rod(0.009, 0.36, brass, 0.13, 0.55, 0, lamp).rotation.z = -1.25;
  add(new THREE.ConeGeometry(0.1, 0.13, 28, 1, true), material(0x15120f, 0.5, 0.4, { side: THREE.DoubleSide }), 0.3, 0.57, 0, lamp);
  add(new THREE.SphereGeometry(0.036, 16, 12), glow(0xffc890, 12), 0.3, 0.535, 0, lamp);

  /* ── Chair, pushed back as if someone just got up ── */
  const chair = createChair(environment, surfaces.scaled(weave, 2, 2));
  chair.position.set(0.62, 0.025, -3.45);
  chair.rotation.y = -0.75;
  group.add(chair);

  /* ── Rug ── */
  box(5.4, 0.025, 3.7, bake.wear(material(0xffffff, 1, 0, { ...painted.rug, bumpScale: 5 }), FLOOR), 0, 0.0125, -3.2);

  /* ── Left: low shelf, books, a record leaning on the wall ── */
  const shelf = new THREE.Group();
  shelf.position.set(-width / 2 + 0.44, 0, -3.4);
  group.add(shelf);
  box(0.5, 0.05, 4.2, walnut, 0, 0.72, 0, shelf);
  box(0.5, 0.05, 4.2, walnut, 0, 0.1, 0, shelf);
  for (const z of [-2.08, -0.7, 0.7, 2.08]) box(0.5, 0.66, 0.04, walnut, 0, 0.4, z, shelf);
  box(0.02, 0.02, 4, glow(WARM, 3.2), 0.2, 0.685, 0, shelf);
  for (const y of [2.05, 2.95]) {
    box(0.3, 0.045, 4.2, walnut, -0.08, y, 0, shelf);
    box(0.015, 0.015, 4, glow(WARM, 3.6), -0.18, y - 0.035, 0, shelf);
  }
  const covers = [0x7d2f22, 0x26364a, 0xa08a68, 0x2f4238, 0x16161a, 0xb5633a, 0x5b5148].map(color => material(color, 0.8));
  for (const [y, from, to] of [[0.125, -2.0, -0.8], [0.125, 0.78, 1.9], [2.073, -1.9, -0.3], [2.073, 0.9, 1.9], [2.973, -0.8, 1.2]]) {
    let z = from;
    while (z < to) {
      const thick = 0.022 + random() * 0.04;
      const tall = 0.2 + random() * 0.13;
      box(0.17 + random() * 0.05, tall, thick, covers[Math.floor(random() * covers.length)], y < 1 ? 0.02 : -0.06, y + tall / 2, z + thick / 2, shelf);
      z += thick + 0.003;
    }
  }
  add(new THREE.SphereGeometry(0.13, 28, 20), cream, -0.05, 2.2, 0.35, shelf);
  rod(0.07, 0.3, brass, 0, 0.895, -1.5, shelf, 0.035);
  box(0.03, 0.5, 0.5, black, -0.12, 0.99, 1.3, shelf).rotation.z = 0.14;

  /* ── Right: lounge chair, floor lamp, side table, prints ── */
  const lounge = new THREE.Group();
  lounge.position.set(4.35, 0.03, -2.9);
  lounge.rotation.y = -1.75;
  group.add(lounge);
  box(0.92, 0.2, 0.88, fabric, 0, 0.4, 0, lounge, 0.08);
  box(0.92, 0.78, 0.2, fabric, 0, 0.76, -0.42, lounge, 0.09).rotation.x = -0.24;
  for (const side of [-1, 1]) box(0.16, 0.36, 0.86, fabric, side * 0.5, 0.5, 0, lounge, 0.07);
  box(0.46, 0.4, 0.14, cream, 0.05, 0.68, -0.24, lounge, 0.065).rotation.x = -0.34;
  for (const x of [-0.38, 0.38]) for (const z of [-0.34, 0.34]) rod(0.018, 0.3, oak, x, 0.15, z, lounge);

  rod(0.17, 0.025, black, 5.2, 0.0125, -4.0);
  rod(0.012, 1.75, brass, 5.2, 0.9, -4.0);
  add(new THREE.CylinderGeometry(0.19, 0.27, 0.34, 36, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.56, 0.27).multiplyScalar(2.6), side: THREE.DoubleSide }), 5.2, 1.86, -4.0);

  rod(0.25, 0.03, walnut, 4.2, 0.47, -3.95);
  rod(0.018, 0.46, black, 4.2, 0.23, -3.95);
  rod(0.15, 0.02, black, 4.2, 0.01, -3.95);
  box(0.17, 0.03, 0.23, covers[5], 4.2, 0.5, -3.95).rotation.y = 0.4;

  // Prints: a planet rising and a moon phase
  const print = (paint: (c: CanvasRenderingContext2D) => void) => new THREE.MeshStandardMaterial({ map: surfaces.canvasTexture(384, 512, paint), roughness: 0.75 });
  const prints = [
    print(c => {
      c.fillStyle = '#15161c'; c.fillRect(0, 0, 384, 512);
      const g = c.createLinearGradient(0, 230, 0, 512); g.addColorStop(0, '#e8a468'); g.addColorStop(0.35, '#7d4031'); g.addColorStop(1, '#1b1417');
      c.fillStyle = g; c.beginPath(); c.arc(192, 560, 330, 0, 7); c.fill();
    }),
    print(c => {
      c.fillStyle = '#d7c8b2'; c.fillRect(0, 0, 384, 512);
      c.fillStyle = '#23252c'; c.beginPath(); c.arc(192, 230, 112, 0, 7); c.fill();
      c.fillStyle = '#d7c8b2'; c.beginPath(); c.arc(236, 206, 100, 0, 7); c.fill();
    }),
  ];
  prints.forEach((art, i) => {
    const z = -2.6 + i * 1.75;
    box(0.04, 1.72, 1.32, black, width / 2 - 0.12, 2.4, z);
    add(new THREE.PlaneGeometry(1.24, 1.64), art, width / 2 - 0.145, 2.4, z, group, false).rotation.y = -Math.PI / 2;
  });

  const leaf = material(0x3f6a42, 0.5, 0, { side: THREE.DoubleSide });

  /* ── Batman emblem: matte black steel, floating off the wall in its own light ── */
  const bat = new THREE.Group();
  bat.position.set(4.12, 3.16, backZ + 0.55);
  bat.scale.setScalar(0.98);
  group.add(bat);
  const outline = batShape();
  const steel = material(0x050506, 0.42, 0.3, { envMapIntensity: 0.6 });
  add(new THREE.ExtrudeGeometry(outline, { depth: 0.045, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 3 }), steel, 0, 0, 0.085, bat);
  const rim = add(new THREE.ShapeGeometry(outline), glow(0xffb04a, 5), 0, -0.004, 0.05, bat, false);
  rim.scale.set(1.022, 1.05, 1);
  const halo = surfaces.canvasTexture(512, 320, c => {
    c.translate(256, 150);
    c.scale(190, -190);
    c.filter = 'blur(26px)';
    c.fillStyle = '#ffffff';
    c.beginPath();
    outline.getPoints().forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.fill();
  });
  const wash = add(new THREE.PlaneGeometry(512 / 190, 320 / 190), new THREE.MeshBasicMaterial({ map: halo, color: new THREE.Color(1, 0.60, 0.22).multiplyScalar(0.85), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 0, -10 / 190, 0.02, bat, false);
  wash.renderOrder = 1;

  /* ── The small things that make a room lived in ── */
  // Keycaps
  const caps = new THREE.InstancedMesh(new RoundedBoxGeometry(0.0225, 0.009, 0.0225, 1, 0.003), material(0x2b2c31, 0.7), 85);
  for (let i = 0; i < 85; i++) caps.setMatrixAt(i, at.makeTranslation(-0.12 + ((i % 17) - 8) * 0.0262, 0.817, 0.22 + (Math.floor(i / 17) - 2) * 0.0265));
  desk.add(caps);
  // Headphones on a stand
  rod(0.05, 0.012, black, -0.96, 0.796, -0.12, desk);
  rod(0.007, 0.25, black, -0.96, 0.92, -0.12, desk);
  add(new THREE.TorusGeometry(0.082, 0.009, 10, 32, Math.PI), black, -0.96, 0.975, -0.12, desk);
  for (const s of [-1, 1]) rod(0.036, 0.034, leather, -0.96 + s * 0.082, 0.955, -0.12, desk).rotation.z = Math.PI / 2;
  // Pages, a pen and drawer fronts
  for (let i = 0; i < 3; i++) box(0.21, 0.003, 0.297, material(0xd9d2c4, 0.9), 0.6 + i * 0.006, 0.792 + i * 0.003, 0.02, desk).rotation.y = 0.12 - i * 0.07;
  rod(0.0045, 0.14, brass, 0.6, 0.805, 0.05, desk).rotation.set(Math.PI / 2, 0, 0.7);
  for (const y of [0.605, 0.68]) { box(0.6, 0.066, 0.012, walnut, 0.98, y, 0.405, desk); box(0.14, 0.008, 0.016, brass, 0.98, y, 0.418, desk); }
  // Desktop tower with a lit side
  box(0.2, 0.44, 0.44, black, 1.12, 0.25, 0.02, desk, 0.01);
  for (const y of [0.17, 0.32]) add(new THREE.TorusGeometry(0.062, 0.006, 8, 36), glow(0xffa24a, 3), 1.12, y, 0.243, desk, false);
  // Speakers either side of the screen
  for (const x of [-1.02, 0.74]) {
    box(0.15, 0.25, 0.17, walnut, x + (x < 0 ? 0.08 : 0), 0.915, -0.3, desk, 0.008);
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.008, 28).rotateX(Math.PI / 2), black, x + (x < 0 ? 0.08 : 0), 0.885, -0.212, desk);
    add(new THREE.CylinderGeometry(0.022, 0.022, 0.008, 20).rotateX(Math.PI / 2), black, x + (x < 0 ? 0.08 : 0), 0.98, -0.212, desk);
  }
  // Seams on the lounge chair and a folded throw
  for (const x of [-0.15, 0.15]) box(0.008, 0.012, 0.7, black, x, 0.503, 0.04, lounge);
  box(0.24, 0.03, 0.92, cream, -0.52, 0.69, 0, lounge, 0.012);
  // Track lights
  box(5.4, 0.03, 0.04, black, 0, height - 0.36, -5.1);
  for (const x of [-2.4, -0.8, 0.8, 2.4]) {
    const can = rod(0.045, 0.15, black, x, height - 0.47, -5.1);
    can.rotation.x = 0.5;
  }

  // Plant
  const plant = new THREE.Group();
  plant.position.set(-4.15, 0, -6.05);
  group.add(plant);
  rod(0.2, 0.44, cream, 0, 0.22, 0, plant, 0.26);
  for (let i = 0; i < 26; i++) {
    const tall = 0.55 + random() * 1.05;
    const turn = i * 2.4;
    const lean = 0.22 + (1.6 - tall) * 0.32;
    const stem = new THREE.Group();
    stem.position.y = 0.42;
    stem.rotation.set(0, turn, 0);
    plant.add(stem);
    const branch = rod(0.011, tall, leaf, 0, (tall / 2) * Math.cos(lean), -(tall / 2) * Math.sin(lean), stem, 0.006);
    branch.rotation.x = -lean;
    const blades = add(leafGeometry, leaf, 0, tall * Math.cos(lean), -tall * Math.sin(lean), stem);
    blades.rotation.x = -lean - 0.45;
    blades.scale.setScalar(0.85 + random() * 0.5);
  }

  /* ── Light ── */
  const key = new THREE.SpotLight(0xffd9b0, 190, 15, 0.95, 0.85, 2);
  key.position.set(2.4, 4.6, 0.6);
  key.target.position.set(-0.1, 0.4, -4.2);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(small ? 1024 : 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 5;
  const reading = new THREE.PointLight(0xffa35c, 11, 8, 2);
  reading.position.set(5.0, 1.86, -4.0);
  // Planar lights for the furniture. The walls, floor and ceiling get theirs from the path tracer.
  const planar = (color: number, power: number, w: number, h: number, from: [number, number, number], to: [number, number, number]) => {
    const light = new THREE.RectAreaLight(color, power, w, h);
    light.position.set(...from);
    light.lookAt(...to);
    return light;
  };
  const cove = planar(0xffd2a4, 3.4, 2.2, 10, [-4.2, 4.6, -1.4], [-4.0, 0, -1.4]);
  const window = planar(0xffc4b4, 0.9, 3.4, 3.4, [0, 2.36, backZ + 0.6], [0, 2.1, 0]);
  const front = new THREE.PointLight(0xffcb9c, 30, 13, 1.8);
  front.position.set(1.7, 3.7, 3.4);
  const fireLight = planar(0xff7a30, 21, 1.7, 0.5, [4.12, 0.66, backZ + 1.07], [4.05, 0.62, 0]);
  const lights = [key, reading, cove].map(light => ({ light, power: light.intensity }));
  group.add(key, key.target, reading, cove, window, front, fireLight, new THREE.HemisphereLight(0x68707f, 0x33241a, 0.55));

  const comforts = createComforts(kit);
  const terrace = createTerrace(kit);
  fuse(group, [display, globe, bat, glass], [boardsFloor.material as THREE.Material, plaster, ceiling, castWall]);
  slats.renderOrder = 0.4;
  let captured: THREE.WebGLRenderTarget | null = null;

  return {
    group,
    /** Path-traces the light on the shell, then lets every shiny thing mirror the finished room. */
    async bake(scene: THREE.Scene, stopped: () => boolean) {
      await bake.trace(renderer, key, stopped);
      if (stopped()) return;
      const pmrem = new THREE.PMREMGenerator(renderer);
      const seen = pmrem.fromScene(scene, 0.01, 0.1, 9000, { position: new THREE.Vector3(0.4, FLOOR_Y + 1.7, -0.6) });
      pmrem.dispose();
      group.traverse(object => {
        for (const mat of [(object as THREE.Mesh).material].flat()) {
          if (mat instanceof THREE.MeshStandardMaterial && mat.envMap === environment) mat.envMap = seen.texture;
        }
      });
      captured = seen;
    },
    dispose() { captured?.dispose(); bake.target.dispose(); },
    /** Tall screens see less of the back wall, so the emblem hangs closer to the window. */
    arrange(portrait: boolean) {
      bat.position.x = portrait ? 3.12 : 4.12;
      bat.scale.setScalar(portrait ? 0.8 : 0.98);
    },
    glass,
    display,
    update(time: number, inside: number) {
      earth.rotation.y = time * 0.12;
      pane.opacity = 0.16 * (1 - inside);
      // Lit up like a beacon from across the city, then settling to a normal evening indoors
      lights.forEach(({ light, power }) => { light.intensity = power * (1 + 5 * (1 - inside)); });
      // One lamp does two jobs: it lights the terrace on the way in, then follows the camera indoors
      front.position.set(1.7 * inside, 3.1 + 0.6 * inside, 12.5 - 9.1 * inside);
      front.intensity = 30 * (1 + 2.6 * (1 - inside));
      front.distance = 26 - 13 * inside;
      terrace.group.visible = inside < 0.999;
      if (inside < 0.999) terrace.update(time);
      // The fire dances indoors, but seen from outside its light holds steady, or the whole penthouse would pulse
      const flicker = 1 + (comforts.update(time) - 1) * inside;
      fireLight.intensity = 21 * flicker * (1 + 2 * (1 - inside));
      bake.uniforms.uFlicker.value = flicker;
      bake.uniforms.uBoost.value = 1.15 + 2.4 * (1 - inside);
    },
  };
}
