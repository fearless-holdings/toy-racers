import * as THREE from 'three';
import { frameAt } from '../sim/track';
import type { CompiledTrack } from '../sim/types';

function mat(color: number, roughness = 0.55, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function box(size: [number, number, number], material: THREE.Material, pos: [number, number, number], rotY = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  m.position.set(...pos);
  m.rotation.y = rotY;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function createRoom(track: CompiledTrack): THREE.Group {
  const room = new THREE.Group();
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.48, metalness: 0.02 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(62, 62, 12, 12), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  floor.receiveShadow = true;
  room.add(floor);

  const wallMat = mat(0xcbbda8, 0.82);
  const back = box([62, 26, 0.35], wallMat, [0, 13, 28.2]);
  const left = box([0.35, 26, 62], wallMat, [-30.2, 13, 0]);
  const right = box([0.35, 26, 62], mat(0xbfae96, 0.84), [30.2, 13, 0]);
  const front = box([62, 26, 0.35], mat(0xc6b59e, 0.84), [0, 13, -30.2]);
  back.castShadow = left.castShadow = right.castShadow = front.castShadow = false;
  room.add(back, left, right, front);

  const ceilingMat = new THREE.MeshStandardMaterial({ color: 0xcfc2ae, roughness: 0.9, emissive: 0x6f6254, emissiveIntensity: 0.34 });
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(62, 62), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 25.8;
  ceiling.receiveShadow = true;
  room.add(ceiling);
  const beamMat = mat(0x765337, 0.58);
  for (const z of [-20, 0, 20]) room.add(box([62, 0.34, 0.48], beamMat, [0, 25.48, z]));
  const lightMat = new THREE.MeshStandardMaterial({ color: 0xfff2cf, emissive: 0xffdf9a, emissiveIntensity: 0.9, roughness: 0.35 });
  for (const x of [-14, 8]) for (const z of [-10, 12]) room.add(box([5.2, 0.08, 2.1], lightMat, [x, 25.28, z]));

  const windowFrame = box([10.8, 7.2, 0.22], mat(0x5c4735, 0.45), [-18, 8.4, 27.95]);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(9.7, 6.2), new THREE.MeshBasicMaterial({ color: 0xfff0c8 }));
  glass.position.set(-18, 8.4, 27.8);
  glass.rotation.y = Math.PI;
  room.add(windowFrame, glass);
  room.add(box([0.16, 6.3, 0.08], mat(0x5c4735, 0.45), [-18, 8.4, 27.72]));
  room.add(box([9.8, 0.16, 0.08], mat(0x5c4735, 0.45), [-18, 8.4, 27.71]));
  room.add(box([62, 0.28, 0.16], mat(0x74563e, 0.62), [0, 0.14, 27.95]));
  room.add(box([62, 0.28, 0.16], mat(0x74563e, 0.62), [0, 0.14, -29.95]));
  room.add(box([6.2, 3.4, 0.12], mat(0x5c4735, 0.5), [-8, 8.2, -29.92]));
  room.add(box([5.75, 2.95, 0.08], mat(0xa87542, 0.78), [-8, 8.2, -29.84]));
  for (let i = 0; i < 5; i++) {
    room.add(box([0.72, 0.52, 0.06], mat([0xf0dfb8, 0xc94535, 0x365f88, 0xefc84a, 0x4f7d4b][i], 0.68), [-9.8 + (i % 3) * 1.55, 8.65 - Math.floor(i / 3) * 0.9, -29.78], (i - 2) * 0.035));
  }

  const posterFrame = mat(0x4f3828, 0.5);
  const posterBlue = mat(0x203e63, 0.72);
  const posterRed = mat(0x8e2f28, 0.72);
  room.add(box([5.2, 3.3, 0.12], posterFrame, [8.5, 8.2, 27.9]));
  room.add(box([4.75, 2.85, 0.08], posterBlue, [8.5, 8.2, 27.82]));
  room.add(box([2.7, 0.32, 0.06], mat(0xff8b22, 0.5), [8.35, 7.65, 27.76], -0.18));
  room.add(box([1.2, 0.5, 0.06], mat(0xf5e7c8, 0.55), [8.3, 8.25, 27.75]));
  room.add(box([0.12, 3.2, 5.4], posterFrame, [-29.92, 8.7, 5.5]));
  room.add(box([0.08, 2.75, 4.95], posterRed, [-29.86, 8.7, 5.5]));
  room.add(box([0.06, 0.34, 3.1], mat(0xffc23d, 0.55), [-29.8, 8.12, 5.4]));
  room.add(box([0.06, 0.62, 1.35], mat(0xe8ddc8, 0.58), [-29.79, 8.78, 5.6]));
  const pegMat = mat(0x8d6a43, 0.75);
  room.add(box([0.1, 3.5, 5.8], pegMat, [29.9, 7.6, -16]));
  for (let i = 0; i < 12; i++) {
    room.add(box([0.07, 0.08, 0.08], mat(0x3d2c20, 0.6), [29.82, 6.35 + Math.floor(i / 4) * 0.72, -18 + (i % 4) * 1.1]));
  }

  const rug = new THREE.Mesh(new THREE.PlaneGeometry(31, 42), new THREE.MeshStandardMaterial({ color: 0x354b5c, roughness: 0.92 }));
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.006, 0);
  rug.receiveShadow = true;
  room.add(rug);

  const columnMat = new THREE.MeshPhysicalMaterial({ color: 0xff8b22, roughness: 0.31, clearcoat: 0.5, clearcoatRoughness: 0.2 });
  const bookColors = [0x7d263b, 0x254f7a, 0x315e35, 0x8a6427, 0x4c3c76];
  const supportS = [24, 58, 92, 126, 160, 194];
  supportS.forEach((s, i) => {
    const f = frameAt(track, s);
    const footY = 0;
    const topY = f.center[1] - 0.11;
    const h = Math.max(0.2, topY - footY);
    if (i % 2 === 0) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, h, 12), columnMat);
      col.position.set(f.center[0], footY + h / 2, f.center[2]);
      col.castShadow = col.receiveShadow = true;
      room.add(col);
    } else {
      let y = footY;
      for (let b = 0; b < Math.ceil(h / 0.22); b++) {
        const bh = Math.min(0.22, h - y + footY);
        if (bh <= 0) break;
        room.add(box([1.25, bh, 0.9], mat(bookColors[(b + i) % bookColors.length], 0.68), [f.center[0], y + bh / 2, f.center[2]], (b % 2) * 0.12));
        y += bh;
      }
    }
  });

  const benchMat = mat(0x6c4327, 0.46);
  room.add(box([9.5, 0.35, 3.4], benchMat, [-23.8, 2.2, -15.5]));
  for (const x of [-27.8, -19.8]) for (const z of [-16.8, -14.2]) room.add(box([0.28, 2.2, 0.28], benchMat, [x, 1.1, z]));

  const shelfMat = mat(0x62432e, 0.58);
  room.add(box([0.7, 8, 12], shelfMat, [27.8, 3.6, -8]));
  for (let i = 0; i < 10; i++) {
    room.add(box([1.1, 0.65 + (i % 3) * 0.15, 1.4], mat(bookColors[i % bookColors.length], 0.65), [27.2, 1.0 + Math.floor(i / 3) * 1.7, -12 + (i % 3) * 3.1], i * 0.2));
  }

  const finish = frameAt(track, track.finishS);
  const bannerMat = new THREE.MeshStandardMaterial({ color: 0xf1ede2, roughness: 0.5 });
  const banner = box([2.4, 0.22, 0.08], bannerMat, [finish.center[0], finish.center[1] + 1.05, finish.center[2]]);
  banner.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(...finish.side));
  room.add(banner);
  for (const sideSign of [-1, 1]) {
    const px = finish.center[0] + finish.side[0] * sideSign * 1.15;
    const pz = finish.center[2] + finish.side[2] * sideSign * 1.15;
    room.add(box([0.08, 1.1, 0.08], bannerMat, [px, finish.center[1] + 0.5, pz]));
  }
  return room;
}
