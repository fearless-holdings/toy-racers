import * as THREE from 'three';
import { frameAt } from '../sim/track';
import type { CompiledTrack } from '../sim/types';

function mat(color: number, roughness = 0.55, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function canvasTexture(size: [number, number], draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, repeat: [number, number]) {
  const canvas = document.createElement('canvas');
  canvas.width = size[0];
  canvas.height = size[1];
  const ctx = canvas.getContext('2d')!;
  draw(ctx, canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(...repeat);
  texture.anisotropy = 4;
  return texture;
}

function woodTexture() {
  return canvasTexture([1024, 1024], (ctx, w, h) => {
    ctx.fillStyle = '#815230';
    ctx.fillRect(0, 0, w, h);
    for (let row = 0; row < 8; row++) {
      const y = row * h / 8;
      ctx.fillStyle = row % 2 ? '#875735' : '#794b2a';
      ctx.fillRect(0, y, w, h / 8);
      ctx.strokeStyle = 'rgba(48,25,12,0.55)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
      for (let g = 0; g < 38; g++) {
        const yy = y + 8 + ((g * 37 + row * 19) % (h / 8 - 16));
        ctx.strokeStyle = `rgba(45,22,10,${0.07 + (g % 4) * 0.025})`;
        ctx.lineWidth = 1 + (g % 2);
        ctx.beginPath();
        ctx.moveTo(0, yy);
        for (let x = 0; x <= w; x += 64) ctx.lineTo(x, yy + Math.sin((x + g * 31) * 0.018) * 4);
        ctx.stroke();
      }
      const seamX = (row * 311) % w;
      ctx.fillStyle = 'rgba(42,22,10,0.55)';
      ctx.fillRect(seamX, y, 4, h / 8);
    }
  }, [3.5, 3.5]);
}

function rugTexture() {
  return canvasTexture([512, 768], (ctx, w, h) => {
    ctx.fillStyle = '#324b5e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#233445';
    ctx.lineWidth = 34;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.strokeStyle = '#c08342';
    ctx.lineWidth = 7;
    ctx.strokeRect(48, 48, w - 96, h - 96);
    for (let y = 110; y < h - 90; y += 92) {
      for (let x = 100; x < w - 70; x += 96) {
        ctx.strokeStyle = 'rgba(210,178,116,0.34)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x, y - 22);
        ctx.lineTo(x + 28, y);
        ctx.lineTo(x, y + 22);
        ctx.lineTo(x - 28, y);
        ctx.closePath();
        ctx.stroke();
      }
    }
  }, [1, 1]);
}

function plasterTexture() {
  return canvasTexture([512, 512], (ctx, w, h) => {
    ctx.fillStyle = '#c9bba6';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) {
      const v = 178 + ((i * 47) % 35);
      ctx.fillStyle = `rgba(${v},${v - 9},${v - 24},0.09)`;
      ctx.fillRect((i * 73) % w, (i * 151) % h, 1 + (i % 3), 1);
    }
  }, [5, 2]);
}


function posterTexture(title: string, background: string, accent: string, carColor: string) {
  return canvasTexture([768, 512], (ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, background);
    gradient.addColorStop(1, '#171d2a');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 3;
    for (let x = -w; x < w * 2; x += 84) {
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(x + 180, 0);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(w * 0.48, h * 0.58);
    ctx.rotate(-0.11);
    ctx.lineCap = 'round';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 62;
    ctx.beginPath();
    ctx.moveTo(-330, 92);
    ctx.bezierCurveTo(-130, -86, 130, -80, 330, 42);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-320, 91);
    ctx.bezierCurveTo(-130, -78, 130, -72, 320, 42);
    ctx.stroke();
    ctx.fillStyle = carColor;
    ctx.beginPath();
    ctx.moveTo(-100, 0);
    ctx.lineTo(-62, -34);
    ctx.lineTo(44, -34);
    ctx.lineTo(98, 0);
    ctx.lineTo(78, 20);
    ctx.lineTo(-82, 20);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(15,24,35,0.9)';
    ctx.fillRect(-35, -28, 64, 22);
    for (const x of [-58, 56]) {
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(x, 20, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d8d4c9';
      ctx.beginPath();
      ctx.arc(x, 20, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(255,244,214,0.95)';
    ctx.font = '900 58px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, w / 2, 82);
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,244,214,0.72)';
    ctx.fillText('1:64 GRAVITY RACING', w / 2, 122);
  }, [1, 1]);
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
  const floorMat = new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0xffffff, roughness: 0.5, metalness: 0.02 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(62, 62, 12, 12), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  floor.receiveShadow = true;
  room.add(floor);

  const wallMat = new THREE.MeshStandardMaterial({ map: plasterTexture(), color: 0xffffff, roughness: 0.84 });
  const back = box([62, 15, 0.35], wallMat, [0, 7.5, 28.2]);
  const left = box([0.35, 15, 62], wallMat, [-30.2, 7.5, 0]);
  const right = box([0.35, 15, 62], mat(0xbfae96, 0.84), [30.2, 7.5, 0]);
  const front = box([62, 15, 0.35], mat(0xc6b59e, 0.84), [0, 7.5, -30.2]);
  back.castShadow = left.castShadow = right.castShadow = front.castShadow = false;
  room.add(back, left, right, front);

  const wainscotMat = mat(0xd8c9b1, 0.72);
  const trimMat = mat(0x8a6849, 0.58);
  room.add(box([62, 3.05, 0.08], wainscotMat, [0, 1.53, 27.98]));
  room.add(box([62, 3.05, 0.08], wainscotMat, [0, 1.53, -29.98]));
  room.add(box([0.08, 3.05, 62], wainscotMat, [-29.98, 1.53, 0]));
  room.add(box([0.08, 3.05, 62], wainscotMat, [29.98, 1.53, 0]));
  for (const z of [27.92, -29.92]) {
    room.add(box([62, 0.16, 0.13], trimMat, [0, 3.15, z]));
    room.add(box([62, 0.1, 0.1], trimMat, [0, 12.3, z]));
    for (const x of [-24, -16, -8, 0, 8, 16, 24]) room.add(box([0.1, 2.85, 0.1], trimMat, [x, 1.5, z]));
  }
  for (const x of [-29.92, 29.92]) {
    room.add(box([0.13, 0.16, 62], trimMat, [x, 3.15, 0]));
    room.add(box([0.1, 0.1, 62], trimMat, [x, 12.3, 0]));
    for (const z of [-24, -16, -8, 0, 8, 16, 24]) room.add(box([0.1, 2.85, 0.1], trimMat, [x, 1.5, z]));
  }

  const ceilingMat = new THREE.MeshStandardMaterial({ color: 0xcfc2ae, roughness: 0.9, emissive: 0x6f6254, emissiveIntensity: 0.34 });
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(62, 62), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 14.55;
  ceiling.receiveShadow = true;
  room.add(ceiling);
  const beamMat = mat(0x765337, 0.58);
  for (const z of [-20, 0, 20]) room.add(box([62, 0.34, 0.48], beamMat, [0, 14.32, z]));
  const shelfMat = mat(0x745036, 0.56);
  const shelfColors = [0xc94535, 0x2f6f9f, 0xe5b949, 0x5f8f55, 0x76539c, 0xd97a2b];
  for (const [sy, sz] of [[10.7, 3.5], [12.65, -8.5]] as const) {
    room.add(box([0.62, 0.18, 15], shelfMat, [-29.56, sy, sz]));
    for (let i = 0; i < 6; i++) {
      const bw = 0.42 + (i % 2) * 0.16;
      const bh = 0.55 + ((i * 17) % 4) * 0.12;
      const bd = 1.25 + ((i * 11) % 3) * 0.32;
      room.add(box([bw, bh, bd], mat(shelfColors[(i + (sz < 0 ? 3 : 0)) % shelfColors.length], 0.68), [-29.42, sy + 0.1 + bh / 2, sz - 5.8 + i * 2.2], (i - 2) * 0.025));
    }
  }
  for (const [sy, sx] of [[10.95, 11], [12.75, 17]] as const) {
    room.add(box([14, 0.18, 0.62], shelfMat, [sx, sy, 27.56]));
    for (let i = 0; i < 6; i++) {
      const bw = 1.15 + ((i * 11) % 3) * 0.32;
      const bh = 0.5 + ((i * 19) % 4) * 0.13;
      const bd = 0.42 + (i % 2) * 0.14;
      room.add(box([bw, bh, bd], mat(shelfColors[(i + 2) % shelfColors.length], 0.68), [sx - 5.7 + i * 2.25, sy + 0.1 + bh / 2, 27.36], (i - 2) * 0.03));
    }
  }

  const lightMat = new THREE.MeshStandardMaterial({ color: 0xfff2cf, emissive: 0xffdf9a, emissiveIntensity: 0.9, roughness: 0.35 });
  for (const x of [-14, 8]) for (const z of [-10, 12]) room.add(box([5.2, 0.08, 2.1], lightMat, [x, 14.08, z]));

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
  const posterBlue = new THREE.MeshBasicMaterial({ map: posterTexture('TOY RACERS', '#244f78', '#ff8a20', '#2d69c8') });
  const posterRed = new THREE.MeshBasicMaterial({ map: posterTexture('MEGA TRACK', '#742b31', '#f2b43a', '#d5b23d') });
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

  const rug = new THREE.Mesh(new THREE.PlaneGeometry(31, 42), new THREE.MeshStandardMaterial({ map: rugTexture(), color: 0xffffff, roughness: 0.94 }));
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.006, 0);
  rug.receiveShadow = true;
  room.add(rug);

  const columnMat = new THREE.MeshPhysicalMaterial({ color: 0xff8b22, roughness: 0.31, clearcoat: 0.5, clearcoatRoughness: 0.2 });
  const bookColors = [0x633442, 0x304e66, 0x3d5740, 0x6f5734, 0x4d4260];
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
        const book = new THREE.Group();
        const jitterX = (((b * 37 + i * 11) % 9) - 4) * 0.012;
        const jitterZ = (((b * 23 + i * 7) % 9) - 4) * 0.012;
        book.position.set(f.center[0] + jitterX, y + bh / 2, f.center[2] + jitterZ);
        book.rotation.y = (((b * 19 + i * 5) % 9) - 4) * 0.022;
        const cover = mat(bookColors[(b + i) % bookColors.length], 0.72);
        const widthScale = 1 + (((b * 13 + i) % 5) - 2) * 0.018;
        book.add(box([1.25 * widthScale, bh, 0.9], cover, [0, 0, 0]));
        book.add(box([1.14 * widthScale, Math.max(0.025, bh * 0.68), 0.028], mat(0xe8dec6, 0.78), [0.025, 0, 0.455]));
        book.add(box([0.08, bh + 0.006, 0.92], mat(0x2d2521, 0.7), [-0.585 * widthScale, 0, 0]));
        room.add(book);
        y += bh;
      }
    }
  });

  const benchMat = mat(0x6c4327, 0.46);
  room.add(box([9.5, 0.35, 3.4], benchMat, [-23.8, 2.2, -15.5]));
  for (const x of [-27.8, -19.8]) for (const z of [-16.8, -14.2]) room.add(box([0.28, 2.2, 0.28], benchMat, [x, 1.1, z]));
  room.add(box([3.2, 0.035, 1.75], mat(0x24523d, 0.72), [-24.7, 2.4, -15.55]));
  room.add(box([1.45, 0.28, 0.85], mat(0x294f73, 0.5), [-21.1, 2.54, -16.25]));
  for (let i = 0; i < 4; i++) room.add(box([0.29, 0.08, 0.72], mat([0xd73d31, 0xf0bd35, 0x3f8f55, 0x405e9e][i], 0.45), [-21.58 + i * 0.32, 2.73, -16.25]));
  room.add(box([1.6, 0.09, 0.42], new THREE.MeshPhysicalMaterial({ color: 0xff7a1c, roughness: 0.28, clearcoat: 0.6 }), [-26.3, 2.46, -14.65], 0.18));
  for (let i = 0; i < 3; i++) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 20), mat(0x111111, 0.7));
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(-25.7 + i * 0.33, 2.51, -16.4);
    wheel.castShadow = wheel.receiveShadow = true;
    room.add(wheel);
  }
  for (const [x, color] of [[-23.2, 0xc53a2f], [-22.75, 0x2b5f9e]] as const) {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.75, 10), mat(0xb9bec2, 0.3, 0.7));
    shaft.rotation.z = Math.PI / 2;
    shaft.position.set(x, 2.48, -14.65);
    shaft.castShadow = shaft.receiveShadow = true;
    room.add(shaft);
    room.add(box([0.32, 0.09, 0.11], mat(color, 0.48), [x - 0.48, 2.48, -14.65]));
  }
  const lampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.35, 10), mat(0x2a2c2f, 0.35, 0.5));
  lampArm.position.set(-20.2, 3.0, -14.3);
  lampArm.rotation.z = -0.55;
  lampArm.castShadow = lampArm.receiveShadow = true;
  room.add(lampArm);
  room.add(box([0.55, 0.28, 0.42], mat(0xf2c64d, 0.38), [-20.65, 3.55, -14.3], 0.2));

  const bookcaseMat = mat(0x62432e, 0.58);
  room.add(box([0.7, 8, 12], bookcaseMat, [27.8, 3.6, -8]));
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

  const finishLine = new THREE.Group();
  finishLine.position.set(
    finish.center[0] + finish.normal[0] * 0.012,
    finish.center[1] + finish.normal[1] * 0.012,
    finish.center[2] + finish.normal[2] * 0.012
  );
  finishLine.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(
    new THREE.Vector3(...finish.side),
    new THREE.Vector3(...finish.normal),
    new THREE.Vector3(...finish.tangent)
  ));
  const black = mat(0x111111, 0.55);
  const white = mat(0xf2eee4, 0.48);
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 10; i++) {
      const tile = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.007, 0.12), (i + row) % 2 ? black : white);
      tile.position.set((i - 4.5) * 0.135, 0, (row - 0.5) * 0.12);
      tile.castShadow = false;
      tile.receiveShadow = true;
      finishLine.add(tile);
    }
  }
  room.add(finishLine);
  return room;
}
