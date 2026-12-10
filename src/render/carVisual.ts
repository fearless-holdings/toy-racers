import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { getPart } from '../sim/parts';
import type { CarBuild, CarState } from '../sim/types';

export interface CarVisual {
  root: THREE.Group;
  buildKey: string;
  wheels: THREE.Mesh[];
  spin: number;
}

function physical(color: number, roughness: number, metalness: number, clearcoat = 0.75) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness,
    clearcoat,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.15
  });
}

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number], cast = true) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(...position);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}

export function createCarVisual(build: CarBuild): CarVisual {
  const bodyPart = getPart(build.body);
  const wheelPart = getPart(build.wheels);
  const wingPart = getPart(build.wing);
  const root = new THREE.Group();
  root.matrixAutoUpdate = true;

  const paint = physical(bodyPart.visual.color, bodyPart.visual.roughness, bodyPart.visual.metalness, 0.9);
  const dark = physical(0x111318, 0.42, 0.35, 0.35);
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x8fc7dd, roughness: 0.06, metalness: 0, transmission: 0.25, transparent: true, opacity: 0.62, clearcoat: 1 });
  const tire = new THREE.MeshStandardMaterial({ color: wheelPart.visual.color, roughness: wheelPart.visual.roughness, metalness: 0.02 });
  const hub = physical(0xc8c2b6, 0.24, 0.86, 0.3);

  const shape = bodyPart.visual.shape;
  const length = shape === 'dart' ? 0.66 : shape === 'muscle' ? 0.62 : 0.6;
  const width = shape === 'crawler' ? 0.35 : shape === 'muscle' ? 0.34 : 0.31;
  const height = shape === 'crawler' ? 0.12 : shape === 'muscle' ? 0.105 : 0.085;

  const hull = mesh(new RoundedBoxGeometry(width, height, length, 3, 0.025), paint, [0, 0.03, 0]);
  hull.scale.z = 1;
  root.add(hull);

  const noseGeo = shape === 'dart'
    ? new THREE.ConeGeometry(width * 0.48, 0.18, 4, 1)
    : new THREE.BoxGeometry(width * 0.88, height * 0.72, 0.13);
  const nose = mesh(noseGeo, paint, [0, 0.025, length * 0.5 + 0.025]);
  if (shape === 'dart') {
    nose.rotation.x = Math.PI / 2;
    nose.rotation.y = Math.PI / 4;
    nose.scale.y = 0.55;
  }
  root.add(nose);

  const cabinLength = shape === 'muscle' ? 0.2 : 0.23;
  const cabin = mesh(new RoundedBoxGeometry(width * 0.62, 0.07, cabinLength, 2, 0.018), glass, [0, 0.105, -0.035]);
  cabin.rotation.x = shape === 'dart' ? -0.08 : 0;
  root.add(cabin);

  if (shape === 'muscle') {
    root.add(mesh(new THREE.BoxGeometry(width * 0.35, 0.045, 0.12), paint, [0, 0.105, 0.17]));
  }
  if (shape === 'crawler') {
    root.add(mesh(new THREE.BoxGeometry(width * 0.8, 0.035, 0.08), dark, [0, 0.112, 0.22]));
  }

  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff3bc, roughness: 0.22, emissive: 0x463300, emissiveIntensity: 0.18 });
  for (const x of [-width * 0.26, width * 0.26]) {
    root.add(mesh(new RoundedBoxGeometry(0.045, 0.018, 0.012, 2, 0.005), lampMat, [x, 0.04, length * 0.5 + 0.09]));
    root.add(mesh(new RoundedBoxGeometry(0.026, 0.015, 0.012, 2, 0.004), new THREE.MeshStandardMaterial({ color: 0xa51218, roughness: 0.3, emissive: 0x2a0000, emissiveIntensity: 0.2 }), [x, 0.04, -length * 0.5 - 0.012]));
  }
  root.add(mesh(new RoundedBoxGeometry(width * 0.92, 0.025, 0.035, 2, 0.008), dark, [0, -0.005, length * 0.5 + 0.045]));
  root.add(mesh(new RoundedBoxGeometry(width * 0.9, 0.025, 0.03, 2, 0.008), dark, [0, -0.005, -length * 0.5 - 0.018]));
  const stripeMat = physical(shape === 'dart' ? 0xf3e7c8 : 0xf7efe0, 0.3, 0.25, 0.5);
  for (const x of [-width * 0.12, width * 0.12]) {
    root.add(mesh(new THREE.BoxGeometry(0.026, 0.006, length * 0.72), stripeMat, [x, 0.03 + height * 0.51, 0.02]));
  }

  const wheels: THREE.Mesh[] = [];
  const radius = wheelPart.wheelRadius;
  const wheelWidth = wheelPart.wheelWidth;
  const wheelGeo = new THREE.CylinderGeometry(radius, radius, wheelWidth, 24, 1);
  const hubGeo = new THREE.CylinderGeometry(radius * 0.46, radius * 0.46, wheelWidth + 0.012, 16, 1);
  for (const z of [-0.22, 0.22]) {
    for (const x of [-width * 0.54, width * 0.54]) {
      const wheel = mesh(wheelGeo, tire, [x, -0.052, z]);
      wheel.rotation.z = Math.PI / 2;
      const cap = mesh(hubGeo, hub, [x + (x > 0 ? 0.005 : -0.005), -0.052, z]);
      cap.rotation.z = Math.PI / 2;
      root.add(wheel, cap);
      wheels.push(wheel);
    }
  }

  if (build.wing !== 'no-wing') {
    const wingMat = physical(wingPart.visual.color, wingPart.visual.roughness, wingPart.visual.metalness, 0.55);
    const wingWidth = width * (build.wing === 'big-barn-door' ? 1.08 : 0.88);
    const wingHeight = build.wing === 'big-barn-door' ? 0.13 : 0.1;
    const wing = mesh(new RoundedBoxGeometry(wingWidth, 0.018, 0.075, 2, 0.007), wingMat, [0, wingHeight, -length * 0.43]);
    wing.rotation.x = -0.12;
    root.add(wing);
    for (const x of [-wingWidth * 0.34, wingWidth * 0.34]) {
      root.add(mesh(new THREE.BoxGeometry(0.018, wingHeight - 0.035, 0.022), wingMat, [x, wingHeight * 0.52, -length * 0.43]));
    }
  }

  if (build.weight !== 'center') {
    const z = build.weight === 'front' ? 0.25 : -0.25;
    root.add(mesh(new THREE.BoxGeometry(0.12, 0.032, 0.075), physical(0x303238, 0.25, 0.9, 0.2), [0, -0.015, z]));
  }

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return { root, wheels, spin: 0, buildKey: JSON.stringify(build) };
}

export function updateCarVisual(visual: CarVisual, state: CarState, dt: number) {
  visual.root.position.set(...state.position);
  visual.root.quaternion.set(...state.rotation);
  visual.spin += (state.speed / Math.max(0.02, getPart(state.build.wheels).wheelRadius)) * dt;
  for (const wheel of visual.wheels) wheel.rotation.y = visual.spin;
}

export function disposeCarVisual(visual: CarVisual) {
  visual.root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const material of materials) material.dispose();
    }
  });
}
