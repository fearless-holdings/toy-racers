import { Rng } from './rng';
import type { CompiledTrack, TrackFrame } from './types';

type V3 = [number, number, number];

const WIDTH = 1.35;
const WALL_HEIGHT = 0.125;
const WALL_THICKNESS = 0.16;
const FLOOR_THICKNESS = 0.07;
const FILLET = 0.085;

export interface TrackSegmentSpec {
  type: 'Straight' | 'BankedTurn' | 'Crest' | 'Drop' | 'Chicane' | 'FinishZone';
  rows: number[];
  bankingDeg: number;
}

export const flagshipSegments: TrackSegmentSpec[] = [
  { type: 'Drop', rows: [0], bankingDeg: 4 },
  { type: 'BankedTurn', rows: [0, 1], bankingDeg: 34 },
  { type: 'Straight', rows: [1], bankingDeg: 3 },
  { type: 'BankedTurn', rows: [1, 2], bankingDeg: 31 },
  { type: 'Chicane', rows: [2], bankingDeg: 7 },
  { type: 'BankedTurn', rows: [2, 3], bankingDeg: 36 },
  { type: 'Crest', rows: [3], bankingDeg: 4 },
  { type: 'BankedTurn', rows: [3, 4], bankingDeg: 33 },
  { type: 'FinishZone', rows: [4], bankingDeg: 2 }
];

function add(a: V3, b: V3): V3 { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function sub(a: V3, b: V3): V3 { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function mul(a: V3, s: number): V3 { return [a[0] * s, a[1] * s, a[2] * s]; }
function dot(a: V3, b: V3): number { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a: V3, b: V3): V3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function len(a: V3): number { return Math.sqrt(dot(a, a)); }
function norm(a: V3, fallback: V3 = [0, 1, 0]): V3 {
  const l = len(a);
  return l > 1e-8 ? mul(a, 1 / l) : fallback;
}
function rotateAround(v: V3, axis: V3, angle: number): V3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = norm(axis);
  return add(add(mul(v, c), mul(cross(k, v), s)), mul(k, dot(k, v) * (1 - c)));
}

function catmull(p0: V3, p1: V3, p2: V3, p3: V3, t: number): V3 {
  const t2 = t * t;
  const t3 = t2 * t;
  const out: V3 = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    out[i] = 0.5 * ((2 * p1[i]) + (-p0[i] + p2[i]) * t + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 + (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3);
  }
  return out;
}

function controlPath(): { points: V3[]; banks: number[] } {
  const rows = [-24, -8, 8, 24];
  const xL = -18;
  const xR = 18;
  const step = 0.35;
  const points: V3[] = [];
  const turnSigns: number[] = [];
  const push = (x: number, z: number, sign: number) => {
    const last = points[points.length - 1];
    if (!last || Math.hypot(x - last[0], z - last[2]) > 1e-5) {
      points.push([x, 0, z]);
      turnSigns.push(sign);
    }
  };

  for (let r = 0; r < rows.length; r++) {
    const z = rows[r];
    const forward = r % 2 === 0;
    const x0 = forward ? xL : xR;
    const x1 = forward ? xR : xL;
    const straightLength = Math.abs(x1 - x0);
    const straightSteps = Math.max(1, Math.ceil(straightLength / step));
    for (let i = 0; i <= straightSteps; i++) {
      const t = i / straightSteps;
      push(x0 + (x1 - x0) * t, z, 0);
    }

    if (r < rows.length - 1) {
      const z2 = rows[r + 1];
      const radius = Math.abs(z2 - z) / 2;
      const cz = z + radius;
      const cx = x1;
      const arcLength = Math.PI * radius;
      const arcSteps = Math.max(8, Math.ceil(arcLength / step));
      const ccw = forward;
      for (let i = 1; i <= arcSteps; i++) {
        const t = i / arcSteps;
        const theta = ccw
          ? -Math.PI / 2 + t * Math.PI
          : -Math.PI / 2 - t * Math.PI;
        push(cx + radius * Math.cos(theta), cz + radius * Math.sin(theta), ccw ? 1 : -1);
      }
    }
  }

  const distances = [0];
  for (let i = 1; i < points.length; i++) {
    distances.push(distances[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][2] - points[i - 1][2]));
  }
  const total = distances[distances.length - 1];
  for (let i = 0; i < points.length; i++) {
    const u = distances[i] / total;
    const s = distances[i];
    const crests = 0.09 * Math.exp(-(((s - 58) / 0.85) ** 2))
      + 0.11 * Math.exp(-(((s - 112) / 0.9) ** 2))
      + 0.085 * Math.exp(-(((s - 158) / 0.8) ** 2));
    points[i][1] = 8.8 - 8.4 * u + Math.sin(u * Math.PI * 10) * 0.025 + crests;
  }

  const maxBank = 34 * Math.PI / 180;
  const raw = turnSigns.map(sign => sign * maxBank);
  const banks: number[] = [];
  const radiusSamples = Math.ceil(4.5 / step);
  for (let i = 0; i < raw.length; i++) {
    let weighted = 0;
    let weightTotal = 0;
    for (let j = -radiusSamples; j <= radiusSamples; j++) {
      const k = Math.min(raw.length - 1, Math.max(0, i + j));
      const w = 1 + Math.cos(Math.PI * j / (radiusSamples + 1));
      weighted += raw[k] * w;
      weightTotal += w;
    }
    banks.push(weighted / weightTotal);
  }
  return { points, banks };
}

function sampleCenterline() {
  const { points, banks } = controlPath();
  const samples: { p: V3; bank: number }[] = [];
  const divisions = 14;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const b0 = banks[Math.max(0, i - 1)];
    const b1 = banks[i];
    const b2 = banks[i + 1];
    const b3 = banks[Math.min(banks.length - 1, i + 2)];
    for (let j = 0; j < divisions; j++) {
      const t = j / divisions;
      const p = catmull(p0, p1, p2, p3, t);
      const bank = 0.5 * ((2 * b1) + (-b0 + b2) * t + (2 * b0 - 5 * b1 + 4 * b2 - b3) * t * t + (-b0 + 3 * b1 - 3 * b2 + b3) * t * t * t);
      samples.push({ p, bank });
    }
  }
  samples.push({ p: points[points.length - 1], bank: banks[banks.length - 1] });

  const cumulative: number[] = [0];
  for (let i = 1; i < samples.length; i++) cumulative.push(cumulative[i - 1] + len(sub(samples[i].p, samples[i - 1].p)));
  const total = cumulative[cumulative.length - 1];
  const ds = 0.16;
  const count = Math.floor(total / ds) + 1;
  const frames: TrackFrame[] = [];
  let cursor = 0;
  for (let k = 0; k < count; k++) {
    const s = Math.min(total, k * ds);
    while (cursor < cumulative.length - 2 && cumulative[cursor + 1] < s) cursor++;
    const s0 = cumulative[cursor];
    const s1 = cumulative[cursor + 1];
    const a = samples[cursor];
    const b = samples[cursor + 1];
    const t = s1 > s0 ? (s - s0) / (s1 - s0) : 0;
    const center: V3 = [
      a.p[0] + (b.p[0] - a.p[0]) * t,
      a.p[1] + (b.p[1] - a.p[1]) * t,
      a.p[2] + (b.p[2] - a.p[2]) * t
    ];
    const tangent = norm(sub(b.p, a.p), [1, 0, 0]);
    let side = norm(cross([0, 1, 0], tangent), [0, 0, 1]);
    let normal = norm(cross(tangent, side), [0, 1, 0]);
    const bank = a.bank + (b.bank - a.bank) * t;
    side = rotateAround(side, tangent, bank);
    normal = rotateAround(normal, tangent, bank);
    frames.push({ center, tangent, side, normal, bank, s });
  }
  return frames;
}

function profilePoints(): [number, number][] {
  const hw = WIDTH / 2;
  const f = FILLET;
  const pts: [number, number][] = [
    [-hw - WALL_THICKNESS, -FLOOR_THICKNESS],
    [hw + WALL_THICKNESS, -FLOOR_THICKNESS],
    [hw + WALL_THICKNESS, WALL_HEIGHT],
    [hw, WALL_HEIGHT]
  ];
  const rcX = hw - f;
  const rcY = f;
  for (let i = 0; i <= 3; i++) {
    const theta = -(i / 3) * Math.PI / 2;
    pts.push([rcX + f * Math.cos(theta), rcY + f * Math.sin(theta)]);
  }
  pts.push([-rcX, 0]);
  const lcX = -hw + f;
  for (let i = 1; i <= 4; i++) {
    const theta = -Math.PI / 2 - (i / 4) * Math.PI / 2;
    pts.push([lcX + f * Math.cos(theta), rcY + f * Math.sin(theta)]);
  }
  pts.push([-hw, WALL_HEIGHT]);
  pts.push([-hw - WALL_THICKNESS, WALL_HEIGHT]);
  return pts;
}

export function compileTrack(seed = 1): CompiledTrack {
  const rng = new Rng(seed * 977 + 1337);
  const frames = sampleCenterline();
  const seamSpacing = 7.25;
  const seamOffsets = new Map<number, number>();
  for (const frame of frames) {
    const seamIndex = Math.floor(frame.s / seamSpacing);
    if (!seamOffsets.has(seamIndex)) seamOffsets.set(seamIndex, rng.range(-0.0045, 0.0045));
    const seam = seamOffsets.get(seamIndex)!;
    const local = (frame.s % seamSpacing) / seamSpacing;
    const blend = Math.min(1, Math.min(local, 1 - local) * 8);
    frame.center[1] += seam * blend;
  }

  const profile = profilePoints();
  const pcount = profile.length;
  const vertices = new Float32Array(frames.length * pcount * 3);
  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];
    for (let j = 0; j < pcount; j++) {
      const [x, y] = profile[j];
      const pos = add(frame.center, add(mul(frame.side, x), mul(frame.normal, y)));
      const k = (i * pcount + j) * 3;
      vertices[k] = pos[0];
      vertices[k + 1] = pos[1];
      vertices[k + 2] = pos[2];
    }
  }

  const indices = new Uint32Array((frames.length - 1) * pcount * 6 + (pcount - 2) * 6);
  let o = 0;
  for (let i = 0; i < frames.length - 1; i++) {
    for (let j = 0; j < pcount; j++) {
      const j2 = (j + 1) % pcount;
      const a = i * pcount + j;
      const b = i * pcount + j2;
      const c = (i + 1) * pcount + j;
      const d = (i + 1) * pcount + j2;
      indices[o++] = a; indices[o++] = b; indices[o++] = c;
      indices[o++] = b; indices[o++] = d; indices[o++] = c;
    }
  }
  for (const end of [0, frames.length - 1]) {
    const base = end * pcount;
    for (let j = 1; j < pcount - 1; j++) {
      if (end === 0) {
        indices[o++] = base; indices[o++] = base + j + 1; indices[o++] = base + j;
      } else {
        indices[o++] = base; indices[o++] = base + j; indices[o++] = base + j + 1;
      }
    }
  }

  return {
    vertices,
    indices,
    frames,
    length: frames[frames.length - 1].s,
    width: WIDTH,
    wallHeight: WALL_HEIGHT,
    finishS: frames[frames.length - 1].s - 5.5,
    startS: 1.8
  };
}

export function frameAt(track: CompiledTrack, s: number): TrackFrame {
  const clamped = Math.max(0, Math.min(track.length, s));
  const approx = clamped / Math.max(0.0001, track.length) * (track.frames.length - 1);
  const i = Math.max(0, Math.min(track.frames.length - 2, Math.floor(approx)));
  const a = track.frames[i];
  const b = track.frames[i + 1];
  const span = Math.max(0.0001, b.s - a.s);
  const t = Math.max(0, Math.min(1, (clamped - a.s) / span));
  const lerp3 = (x: V3, y: V3): V3 => [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t];
  const center = lerp3(a.center, b.center);
  const tangent = norm(lerp3(a.tangent, b.tangent), a.tangent);
  const side = norm(lerp3(a.side, b.side), a.side);
  const normal = norm(lerp3(a.normal, b.normal), a.normal);
  return { center, tangent, side, normal, bank: a.bank + (b.bank - a.bank) * t, s: clamped };
}

export function progressAlongTrack(track: CompiledTrack, position: V3, hintS?: number): number {
  let best = 0;
  let bestD = Infinity;
  const spacing = track.length / Math.max(1, track.frames.length - 1);
  let start = 0;
  let end = track.frames.length - 1;
  if (hintS !== undefined) {
    const center = Math.round(hintS / spacing);
    start = Math.max(0, center - 30);
    end = Math.min(track.frames.length - 1, center + 35);
  }
  for (let i = start; i <= end; i++) {
    const c = track.frames[i].center;
    const d = (position[0] - c[0]) ** 2 + (position[1] - c[1]) ** 2 + (position[2] - c[2]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = track.frames[i].s;
    }
  }
  return best;
}

export function distanceToTrackSurface(track: CompiledTrack, position: V3): number {
  const s = progressAlongTrack(track, position);
  const f = frameAt(track, s);
  return len(sub(position, f.center));
}
