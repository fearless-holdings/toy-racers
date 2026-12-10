import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { getPart } from '../sim/parts';
import type { CarBuild, CarState } from '../sim/types';

export interface CarVisual {
  root: THREE.Group;
  buildKey: string;
  wheels: THREE.Group[];
  spin: number;
}

type LoftSection = { z: number; width: number; height: number; lift?: number };

const BODY_DROP = 0.032;

function physical(color: number, roughness: number, metalness: number, clearcoat = 0.75) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness,
    clearcoat,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.2
  });
}

let flakeTexture: THREE.CanvasTexture | null = null;
function metallicFlakes() {
  if (flakeTexture) return flakeTexture;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#888888';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 950; i++) {
    const v = 105 + Math.floor(Math.random() * 150);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * 128, Math.random() * 128, 1, 1);
  }
  flakeTexture = new THREE.CanvasTexture(canvas);
  flakeTexture.wrapS = flakeTexture.wrapT = THREE.RepeatWrapping;
  flakeTexture.repeat.set(5, 5);
  flakeTexture.magFilter = THREE.NearestFilter;
  return flakeTexture;
}

function paintMaterial(color: number, roughness: number, metalness: number) {
  const material = physical(color, roughness, metalness, 0.96);
  material.bumpMap = metallicFlakes();
  material.bumpScale = 0.0035;
  material.roughnessMap = metallicFlakes();
  return material;
}

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number], cast = true) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(...position);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}

function loftGeometry(length: number, width: number, height: number, sections: LoftSection[], radialSegments = 18) {
  const positions: number[] = [];
  const indices: number[] = [];
  const exponent = 1.6;
  for (const section of sections) {
    const z = section.z * length;
    const rx = (width * section.width) / 2;
    const ry = (height * section.height) / 2;
    for (let j = 0; j < radialSegments; j++) {
      const theta = (j / radialSegments) * Math.PI * 2;
      const c = Math.cos(theta);
      const s = Math.sin(theta);
      const x = rx * Math.sign(c) * Math.abs(c) ** exponent;
      let y = ry * Math.sign(s) * Math.abs(s) ** exponent;
      if (y < 0) y *= 0.88;
      y += section.lift ?? 0;
      positions.push(x, y, z);
    }
  }
  const rings = sections.length;
  for (let i = 0; i < rings - 1; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const n = (j + 1) % radialSegments;
      const a = i * radialSegments + j;
      const b = i * radialSegments + n;
      const c = (i + 1) * radialSegments + j;
      const d = (i + 1) * radialSegments + n;
      indices.push(a, c, b, b, c, d);
    }
  }
  for (const end of [0, rings - 1]) {
    const centerIndex = positions.length / 3;
    positions.push(0, 0, sections[end].z * length);
    const base = end * radialSegments;
    for (let j = 0; j < radialSegments; j++) {
      const n = (j + 1) % radialSegments;
      if (end === 0) indices.push(centerIndex, base + n, base + j);
      else indices.push(centerIndex, base + j, base + n);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function bodyProfile(shape: string): LoftSection[] {
  if (shape === 'dart') return [
    { z: -0.5, width: 0.9, height: 0.76 }, { z: -0.32, width: 1, height: 0.92 },
    { z: -0.08, width: 0.92, height: 0.88 }, { z: 0.16, width: 0.72, height: 0.66 },
    { z: 0.36, width: 0.44, height: 0.46 }, { z: 0.5, width: 0.18, height: 0.28 }
  ];
  if (shape === 'muscle') return [
    { z: -0.5, width: 0.94, height: 0.76 }, { z: -0.34, width: 1, height: 0.92 },
    { z: -0.08, width: 0.99, height: 0.96 }, { z: 0.18, width: 0.94, height: 0.86 },
    { z: 0.38, width: 0.82, height: 0.64 }, { z: 0.5, width: 0.64, height: 0.46 }
  ];
  if (shape === 'crawler') return [
    { z: -0.5, width: 0.96, height: 0.9, lift: 0.008 }, { z: -0.32, width: 1, height: 1.04, lift: 0.01 },
    { z: 0, width: 1, height: 1.05, lift: 0.01 }, { z: 0.3, width: 0.95, height: 0.95, lift: 0.006 },
    { z: 0.5, width: 0.85, height: 0.76 }
  ];
  return [
    { z: -0.5, width: 0.78, height: 0.68 }, { z: -0.34, width: 0.97, height: 0.94 },
    { z: -0.1, width: 0.96, height: 1 }, { z: 0.14, width: 0.88, height: 0.78 },
    { z: 0.34, width: 0.62, height: 0.46 }, { z: 0.5, width: 0.25, height: 0.24 }
  ];
}

function cabinGeometry(shape: string, width: number) {
  const cabinLength = shape === 'muscle' ? 0.22 : shape === 'crawler' ? 0.25 : 0.24;
  const cabinHeight = shape === 'crawler' ? 0.108 : 0.09;
  return loftGeometry(cabinLength, width * 0.56, cabinHeight, [
    { z: -0.5, width: 0.78, height: 0.58 },
    { z: -0.25, width: 0.98, height: 0.92 },
    { z: 0.18, width: 0.92, height: 1 },
    { z: 0.5, width: 0.58, height: 0.48 }
  ], 14);
}

function createWheel(radius: number, width: number, tireMaterial: THREE.Material, hubMaterial: THREE.Material) {
  const group = new THREE.Group();
  const tireGeo = new THREE.TorusGeometry(radius * 0.72, radius * 0.28, 12, 32);
  tireGeo.rotateY(Math.PI / 2);
  tireGeo.scale(1, 1, 1);
  const tire = new THREE.Mesh(tireGeo, tireMaterial);
  tire.scale.x = width / (radius * 0.56);
  tire.castShadow = tire.receiveShadow = true;
  group.add(tire);

  const rimGeo = new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, 0.006, 24, 1);
  rimGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(radius * 0.17, radius * 0.17, 0.011, 16, 1);
  hubGeo.rotateZ(Math.PI / 2);
  for (const side of [-1, 1]) {
    const x = side * (width / 2 + 0.0035);
    const rim = new THREE.Mesh(rimGeo, hubMaterial);
    rim.position.x = x;
    rim.castShadow = rim.receiveShadow = true;
    group.add(rim);
    const hub = new THREE.Mesh(hubGeo, hubMaterial);
    hub.position.x = x + side * 0.002;
    hub.castShadow = hub.receiveShadow = true;
    group.add(hub);
    for (let i = 0; i < 5; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.006, radius * 0.12, radius * 0.48), hubMaterial);
      spoke.position.x = x + side * 0.004;
      spoke.position.z = radius * 0.27;
      const holder = new THREE.Group();
      holder.add(spoke);
      holder.rotation.x = (i / 5) * Math.PI * 2;
      holder.traverse((obj) => { if (obj instanceof THREE.Mesh) obj.castShadow = obj.receiveShadow = true; });
      group.add(holder);
    }
  }
  return group;
}


export function createCarVisual(build: CarBuild): CarVisual {
  const bodyPart = getPart(build.body);
  const chassisPart = getPart(build.chassis);
  const wheelPart = getPart(build.wheels);
  const wingPart = getPart(build.wing);
  const root = new THREE.Group();
  root.matrixAutoUpdate = true;

  const paint = paintMaterial(bodyPart.visual.color, bodyPart.visual.roughness, bodyPart.visual.metalness);
  const dark = physical(0x111318, 0.42, 0.35, 0.35);
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x7fb9d8, roughness: 0.045, metalness: 0, transmission: 0.32, transparent: true, opacity: 0.72, clearcoat: 1, envMapIntensity: 1.5 });
  const chassisMat = physical(chassisPart.visual.color, chassisPart.visual.roughness, chassisPart.visual.metalness, 0.28);
  const tire = new THREE.MeshStandardMaterial({ color: wheelPart.visual.color, roughness: wheelPart.visual.roughness, metalness: 0.02 });
  const hub = new THREE.MeshPhysicalMaterial({ color: 0xd8d2c4, roughness: 0.22, metalness: 0.62, clearcoat: 0.35, envMapIntensity: 1.4 });

  const shape = bodyPart.visual.shape;
  const length = shape === 'dart' ? 0.66 : shape === 'muscle' ? 0.62 : 0.64;
  const width = shape === 'crawler' ? 0.35 : shape === 'muscle' ? 0.35 : 0.33;
  const height = shape === 'crawler' ? 0.132 : shape === 'muscle' ? 0.116 : 0.096;

  const hull = mesh(loftGeometry(length, width, height, bodyProfile(shape)), paint, [0, 0.007, 0]);
  root.add(hull);

  const cabin = mesh(cabinGeometry(shape, width), glass, [0, shape === 'crawler' ? 0.078 : 0.068, shape === 'dart' ? -0.045 : -0.055]);
  root.add(cabin);

  if (shape === 'muscle') {
    root.add(mesh(loftGeometry(0.13, width * 0.28, 0.045, [
      { z: -0.5, width: 0.8, height: 0.5 }, { z: 0, width: 1, height: 1 }, { z: 0.5, width: 0.75, height: 0.5 }
    ], 12), paint, [0, 0.07, 0.15]));
  }
  if (shape === 'crawler') {
    root.add(mesh(new RoundedBoxGeometry(width * 0.72, 0.024, 0.22, 2, 0.006), dark, [0, 0.12, -0.03]));
    for (const x of [-width * 0.27, width * 0.27]) root.add(mesh(new THREE.BoxGeometry(0.018, 0.035, 0.24), dark, [x, 0.1, -0.03]));
  }

  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff3bc, roughness: 0.16, emissive: 0xffd67a, emissiveIntensity: 0.35 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xc41220, roughness: 0.24, emissive: 0x5c0008, emissiveIntensity: 0.35 });
  const lampGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.008, 16);
  lampGeo.rotateX(Math.PI / 2);
  for (const x of [-width * 0.25, width * 0.25]) {
    root.add(mesh(lampGeo, lampMat, [x, 0.005, length * 0.5 + 0.006]));
    root.add(mesh(lampGeo, tailMat, [x, 0.01, -length * 0.5 - 0.006]));
  }
  root.add(mesh(new RoundedBoxGeometry(width * 0.42, 0.02, 0.012, 2, 0.004), dark, [0, -0.017, length * 0.5 + 0.002]));
  root.add(mesh(new RoundedBoxGeometry(width * 0.38, 0.014, 0.022, 2, 0.005), dark, [0, -0.041, length * 0.5 - 0.015]));
  root.add(mesh(new RoundedBoxGeometry(width * 0.46, 0.014, 0.022, 2, 0.005), dark, [0, -0.041, -length * 0.5 + 0.012]));
  root.add(mesh(new RoundedBoxGeometry(width * 0.42, 0.016, length * 0.45, 2, 0.005), chassisMat, [0, -0.04, 0]));
  for (const z of [-0.22, 0.22]) root.add(mesh(new RoundedBoxGeometry(width * 0.38, 0.016, 0.06, 2, 0.005), dark, [0, -0.064, z]));

  const stripeMat = physical(0xf7efe0, 0.28, 0.2, 0.55);
  for (const x of [-width * 0.085, width * 0.085]) {
    const stripe = mesh(new THREE.BoxGeometry(0.014, 0.004, length * 0.58), stripeMat, [x, 0.056, 0.035], false);
    stripe.rotation.x = shape === 'dart' ? -0.045 : 0;
    root.add(stripe);
  }
  for (const [z, y, w] of [[0.15, 0.047, 0.52], [-0.25, 0.044, 0.62]] as const) {
    root.add(mesh(new THREE.BoxGeometry(width * w, 0.003, 0.005), dark, [0, y, z], false));
  }

  const wheels: THREE.Group[] = [];
  const radius = wheelPart.wheelRadius;
  const wheelWidth = wheelPart.wheelWidth;
  for (const z of [-0.22, 0.22]) {
    for (const x of [-width * 0.38, width * 0.38]) {
      const wheel = createWheel(radius, wheelWidth, tire, hub);
      wheel.position.set(x, -0.095 + BODY_DROP, z);
      root.add(wheel);
      wheels.push(wheel);
    }
  }
  const exhaustGeo = new THREE.CylinderGeometry(0.0065, 0.0065, 0.026, 14);
  exhaustGeo.rotateX(Math.PI / 2);
  for (const x of [-width * 0.24, width * 0.24]) root.add(mesh(exhaustGeo, hub, [x, -0.035, -length * 0.5 - 0.012]));

  if (build.wing !== 'no-wing') {
    const wingMat = physical(wingPart.visual.color, wingPart.visual.roughness, wingPart.visual.metalness, 0.55);
    if (build.wing === 'ducktail-medium') {
      const lip = mesh(new RoundedBoxGeometry(width * 0.7, 0.018, 0.062, 2, 0.007), paint, [0, 0.041, -length * 0.44]);
      lip.rotation.x = -0.09;
      root.add(lip);
    } else if (build.wing === 'split-racer') {
      const wingWidth = width * 0.86;
      const wingY = 0.082;
      for (const x of [-wingWidth * 0.28, wingWidth * 0.28]) {
        const wing = mesh(new RoundedBoxGeometry(wingWidth * 0.4, 0.014, 0.068, 2, 0.005), wingMat, [x, wingY, -length * 0.43]);
        wing.rotation.x = -0.13;
        wing.rotation.y = x > 0 ? -0.08 : 0.08;
        root.add(wing);
      }
      for (const x of [-wingWidth * 0.29, wingWidth * 0.29]) {
        root.add(mesh(new THREE.BoxGeometry(0.014, 0.045, 0.018), wingMat, [x, wingY - 0.028, -length * 0.43]));
      }
    } else {
      const wingWidth = width * 0.98;
      const wingY = 0.1;
      const wing = mesh(new RoundedBoxGeometry(wingWidth, 0.016, 0.068, 2, 0.006), wingMat, [0, wingY, -length * 0.43]);
      wing.rotation.x = -0.11;
      root.add(wing);
      for (const x of [-wingWidth * 0.32, wingWidth * 0.32]) {
        root.add(mesh(new THREE.BoxGeometry(0.016, 0.056, 0.02), wingMat, [x, wingY - 0.034, -length * 0.43]));
      }
    }
  }

  if (build.weight !== 'center') {
    const z = build.weight === 'front' ? 0.25 : -0.25;
    root.add(mesh(new RoundedBoxGeometry(0.12, 0.032, 0.075, 2, 0.008), physical(0x303238, 0.25, 0.9, 0.2), [0, -0.018, z]));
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
  const visualDrop = new THREE.Vector3(0, -BODY_DROP, 0).applyQuaternion(visual.root.quaternion);
  visual.root.position.add(visualDrop);
  visual.spin += (state.speed / Math.max(0.02, getPart(state.build.wheels).wheelRadius)) * dt;
  for (const wheel of visual.wheels) wheel.rotation.x = visual.spin;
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
