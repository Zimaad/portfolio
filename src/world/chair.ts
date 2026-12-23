import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture } from './surfaces';

/** Black ergonomic task chair: mesh back in a curved frame, headrest, adjustable arms, five-star base.
    It faces -z, with its feet at y = 0. */
export function createChair(environment: THREE.Texture, weave: { map: THREE.Texture; bumpMap: THREE.Texture }) {
  const chair = new THREE.Group();
  const frame = new THREE.MeshStandardMaterial({ color: 0x040508, roughness: 0.34, metalness: 0.7, envMap: environment, envMapIntensity: 0.55 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.28, metalness: 0.9, envMap: environment, envMapIntensity: 1 });
  const cushion = new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 0.92, metalness: 0.7, envMap: environment, envMapIntensity: 0.25, ...weave, bumpScale: 1.2 });
  const pad = new THREE.MeshStandardMaterial({ color: 0x06070a, roughness: 0.6, metalness: 0.7, envMap: environment, envMapIntensity: 0.4 });

  // Knitted mesh: tiny see-through cells
  const knit = canvasTexture(64, 64, c => {
    c.clearRect(0, 0, 64, 64);
    c.strokeStyle = '#ffffff';
    c.lineWidth = 8;
    for (let i = 0; i <= 4; i++) {
      c.beginPath(); c.moveTo(0, i * 16); c.lineTo(64, i * 16); c.stroke();
      c.beginPath(); c.moveTo(i * 16, 0); c.lineTo(i * 16, 64); c.stroke();
    }
  });
  knit.repeat.set(14, 17);
  const net = new THREE.MeshStandardMaterial({ map: knit, color: 0x07080b, roughness: 0.8, metalness: 0.7, envMap: environment, envMapIntensity: 0.3, transparent: true, side: THREE.DoubleSide, depthWrite: false });

  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    chair.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number, r: number, material: THREE.Material, x: number, y: number, z: number) =>
    add(new RoundedBoxGeometry(w, h, d, 4, r), material, x, y, z);
  const tube = (points: THREE.Vector3[], r: number, material: THREE.Material, closed = false) =>
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, closed), points.length * 8, r, 10, closed), material);

  /* ── Backrest: hugs the sides, presses in at the lumbar, leans back at the shoulders ── */
  const back = (u: number, v: number, out = new THREE.Vector3()) => {
    const half = 0.205 + 0.055 * Math.sin(Math.PI * Math.min(1, v * 0.85 + 0.05));
    return out.set(u * half, 0.6 + v * 0.58, 0.245 + 0.13 * v * v - 0.04 * Math.sin(Math.PI * Math.min(1, v * 1.7)) - 0.065 * u * u);
  };
  const sheet = new THREE.PlaneGeometry(1, 1, 16, 24);
  const spots = sheet.attributes.position;
  const p = new THREE.Vector3();
  for (let i = 0; i < spots.count; i++) {
    back(spots.getX(i) * 2, spots.getY(i) + 0.5, p);
    spots.setXYZ(i, p.x, p.y, p.z);
  }
  sheet.computeVertexNormals();
  add(sheet, net).renderOrder = 1;
  const rim: THREE.Vector3[] = [];
  for (let i = 0; i < 8; i++) rim.push(back(1, 0.04 + (i / 7) * 0.92));
  for (let i = 1; i < 6; i++) rim.push(back(0.92 - (i / 6) * 1.84, 1));
  for (let i = 7; i >= 0; i--) rim.push(back(-1, 0.04 + (i / 7) * 0.92));
  for (let i = 1; i < 6; i++) rim.push(back(-0.92 + (i / 6) * 1.84, 0));
  tube(rim, 0.015, frame, true);

  // Lumbar support and the Y-shaped spine that carries the back
  tube([-0.8, -0.4, 0, 0.4, 0.8].map(u => back(u, 0.3).add(new THREE.Vector3(0, 0, 0.03))), 0.021, pad).scale.y = 1;
  const hub = new THREE.Vector3(0, 0.78, 0.315);
  tube([new THREE.Vector3(0, 0.44, 0.12), new THREE.Vector3(0, 0.47, 0.29), new THREE.Vector3(0, 0.62, 0.335), hub], 0.024, frame);
  for (const s of [-1, 1]) tube([hub, new THREE.Vector3(s * 0.09, 0.93, 0.355), back(s * 0.97, 0.8).add(new THREE.Vector3(0, 0, 0.012))], 0.016, frame);
  tube([hub, new THREE.Vector3(0, 1.0, 0.385), new THREE.Vector3(0, 1.2, 0.415), new THREE.Vector3(0, 1.3, 0.39)], 0.014, steel);

  // Headrest
  const head = add(new THREE.CapsuleGeometry(0.052, 0.17, 6, 18).rotateZ(Math.PI / 2), pad, 0, 1.315, 0.35);
  head.scale.set(1, 1.05, 0.55);
  head.rotation.x = 0.12;

  /* ── Seat with a rolled front edge ── */
  box(0.52, 0.075, 0.5, 0.036, cushion, 0, 0.5, 0);
  add(new THREE.CapsuleGeometry(0.036, 0.43, 6, 16).rotateZ(Math.PI / 2), cushion, 0, 0.494, -0.235);
  box(0.47, 0.025, 0.46, 0.012, frame, 0, 0.455, 0.01);
  box(0.2, 0.06, 0.26, 0.02, frame, 0, 0.415, 0.03);
  tube([new THREE.Vector3(0.08, 0.42, 0), new THREE.Vector3(0.24, 0.415, -0.02)], 0.007, steel);

  /* ── Adjustable arms ── */
  for (const s of [-1, 1]) {
    tube([new THREE.Vector3(s * 0.12, 0.43, 0.05), new THREE.Vector3(s * 0.28, 0.435, 0.05), new THREE.Vector3(s * 0.315, 0.5, 0.05), new THREE.Vector3(s * 0.315, 0.6, 0.05)], 0.018, frame);
    box(0.032, 0.15, 0.062, 0.012, steel, s * 0.315, 0.635, 0.05);
    box(0.092, 0.03, 0.27, 0.014, pad, s * 0.312, 0.725, 0.01);
  }

  /* ── Gas lift, star base, twin castors ── */
  add(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 20), steel, 0, 0.33, 0);
  add(new THREE.CylinderGeometry(0.029, 0.033, 0.17, 20), frame, 0, 0.2, 0);
  add(new THREE.CylinderGeometry(0.045, 0.055, 0.055, 24), frame, 0, 0.115, 0);
  const castor = new THREE.CylinderGeometry(0.03, 0.03, 0.019, 18).rotateZ(Math.PI / 2);
  for (let i = 0; i < 5; i++) {
    const turn = i * Math.PI * 0.4 + 0.3;
    const out = new THREE.Vector3(Math.cos(turn), 0, Math.sin(turn));
    const spoke = add(new THREE.CylinderGeometry(0.014, 0.027, 0.29, 12).rotateZ(-Math.PI / 2 - 0.1), frame, out.x * 0.17, 0.095, out.z * 0.17);
    spoke.rotation.y = -turn;
    for (const s of [-1, 1]) {
      const wheel = add(castor, pad, out.x * 0.315 - out.z * s * 0.014, 0.03, out.z * 0.315 + out.x * s * 0.014);
      wheel.rotation.y = -turn + Math.PI / 2;
    }
  }
  return chair;
}
