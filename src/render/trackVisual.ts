import * as THREE from 'three';
import type { CompiledTrack } from '../sim/types';

export function createTrackGeometry(track: CompiledTrack): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(track.vertices.slice(), 3));
  geometry.setIndex(new THREE.BufferAttribute(track.indices.slice(), 1));
  geometry.computeVertexNormals();
  return geometry;
}

export function createTrackMesh(track: CompiledTrack): THREE.Mesh {
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xf05a12,
    roughness: 0.34,
    metalness: 0.02,
    clearcoat: 0.55,
    clearcoatRoughness: 0.28,
    envMapIntensity: 0.65,
    side: THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(createTrackGeometry(track), material);
  mesh.name = 'welded-flagship-track';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
