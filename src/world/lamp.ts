import * as THREE from 'three';

/** Height of the city's render target in pixels, kept up to date by the engine. */
export const targetHeight = { value: 900 };

/** A material for things that shine: LED strips, bulbs, lanterns.
    From across the city these are far thinner than a pixel and much brighter than white, so they would break
    into crawling dots. With distance each lamp therefore grows to stay just over a pixel wide,
    and eases down to a brightness that edge smoothing can still blend. Up close nothing changes. */
export function lampMaterial(color: THREE.ColorRepresentation, power: number) {
  const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) });
  material.userData.lamp = true;
  material.onBeforeCompile = shader => {
    shader.uniforms.uTargetHeight = targetHeight;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTargetHeight;\nvarying float vAway;')
      .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
        vAway = -mvPosition.z;
        float onePixel = 2.0 * vAway / (projectionMatrix[1][1] * uTargetHeight);
        mvPosition.xyz += normalize(normalMatrix * normal) * onePixel * 1.1 * smoothstep(6.0, 24.0, vAway);
        gl_Position = projectionMatrix * mvPosition;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vAway;')
      .replace('#include <opaque_fragment>', /* glsl */ `
        float peak = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
        outgoingLight *= mix(1.0, min(1.0, 1.35 / peak), smoothstep(6.0, 24.0, vAway));
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'lamp';
  return material;
}

/** Points a box's normals out through its corners, so `lampMaterial` can grow it in every direction. */
export function roundNormals(box: THREE.BufferGeometry) {
  const { position, normal } = box.attributes;
  for (let i = 0; i < position.count; i++) {
    normal.setXYZ(i, ...new THREE.Vector3(Math.sign(position.getX(i)), Math.sign(position.getY(i)), Math.sign(position.getZ(i))).normalize().toArray());
  }
  return box;
}
