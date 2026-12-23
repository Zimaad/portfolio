import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Joins every still, opaque mesh that shares a material into one, so hundreds of small props
    cost a handful of draw calls. Anything under an object in `keep` stays separate, and
    `last` materials (walls, floor) are drawn after the rest so hidden parts are never shaded. */
export function fuse(root: THREE.Object3D, keep: THREE.Object3D[], last: THREE.Material[]) {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const skip = new Set(keep);
  const batches = new Map<string, THREE.Mesh[]>();
  const visit = (object: THREE.Object3D) => {
    if (skip.has(object)) return;
    if (object instanceof THREE.Mesh && !(object instanceof THREE.InstancedMesh) && !Array.isArray(object.material) && !object.material.transparent) {
      const key = `${object.material.uuid}:${object.castShadow}`;
      batches.set(key, [...(batches.get(key) ?? []), object]);
    }
    object.children.forEach(visit);
  };
  visit(root);
  for (const meshes of batches.values()) {
    if (last.includes(meshes[0].material as THREE.Material)) meshes.forEach(mesh => { mesh.renderOrder = 0.5; });
    if (meshes.length < 2) continue;
    const parts = meshes.map(mesh => {
      const part = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      for (const name of Object.keys(part.attributes)) if (!['position', 'normal', 'uv'].includes(name)) part.deleteAttribute(name);
      return part.applyMatrix4(toRoot.clone().multiply(mesh.matrixWorld));
    });
    const joined = new THREE.Mesh(mergeGeometries(parts), meshes[0].material);
    joined.castShadow = meshes[0].castShadow;
    joined.receiveShadow = meshes[0].receiveShadow;
    joined.renderOrder = meshes[0].renderOrder;
    meshes.forEach(mesh => mesh.removeFromParent());
    root.add(joined);
  }
}
