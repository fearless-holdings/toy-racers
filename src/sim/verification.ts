import { createNodeJolt } from './node';
import { runHeat } from './world';
import { Rng } from './rng';
import { BODY_SHELLS, CHASSIS, WHEELS, WINGS, buildLabel } from './parts';
import { DEFAULT_BUILD, type CarBuild, type HeatResult } from './types';

export interface ShardFile {
  kind: string;
  shard: number;
  results?: HeatResult[];
  causality?: CausalitySample[];
  comparison?: HeatResult[];
  determinism?: { winnerDelta: number; finishDeltaMs: number; exactWinner: boolean };
  heap?: { heapStart: number; heapEnd: number; freeStart: number; freeEnd: number };
  ghost?: { seeds: number; impulses: number };
}

export interface CausalitySample {
  comparison: string;
  seed: number;
  baselineProgress: number;
  variantProgress: number;
  delta: number;
}

export function randomBuild(rng: Rng): CarBuild {
  const pick = <T extends readonly { id: string }[]>(arr: T) => arr[Math.floor(rng.next() * arr.length)].id;
  return {
    body: pick(BODY_SHELLS),
    chassis: pick(CHASSIS),
    wheels: pick(WHEELS),
    wing: pick(WINGS),
    weight: rng.next() < 1 / 3 ? 'front' : rng.next() < 0.5 ? 'center' : 'rear'
  };
}

const matrixBuilds: CarBuild[] = [
  { body: 'gt-speedster', chassis: 'zamak-standard', wheels: 'rubber-balanced', wing: 'ducktail-medium', weight: 'center' },
  { body: 'muscle-interceptor', chassis: 'brass-anchor', wheels: 'wide-grip', wing: 'big-barn-door', weight: 'rear' },
  { body: 'dart-prototype', chassis: 'magnesium-light', wheels: 'slick-velocity', wing: 'split-racer', weight: 'center' },
  { body: 'gt-speedster', chassis: 'plastic-feather', wheels: 'hard-roller', wing: 'no-wing', weight: 'front' },
  { body: 'crawler-coupe', chassis: 'zamak-standard', wheels: 'wide-grip', wing: 'no-wing', weight: 'rear' },
  { body: 'muscle-interceptor', chassis: 'magnesium-light', wheels: 'rubber-balanced', wing: 'ducktail-medium', weight: 'front' }
];

export function monteCarloSetup(index: number) {
  const seed = 10_000 + index * 977;
  const rng = new Rng(seed);
  let a = randomBuild(rng);
  let b = randomBuild(rng);
  if (index < 60) {
    const pairs: [number, number][] = [];
    for (let i = 0; i < matrixBuilds.length; i++) for (let j = i + 1; j < matrixBuilds.length; j++) pairs.push([i, j]);
    const [ia, ib] = pairs[index % pairs.length];
    a = matrixBuilds[ia];
    b = matrixBuilds[ib];
  }
  if (buildLabel(a) === buildLabel(b)) b = { ...b, wheels: b.wheels === 'hard-roller' ? 'rubber-balanced' : 'hard-roller' };
  return {
    seed,
    wheelModel: 'w2' as const,
    builds: [a, b] as [CarBuild, CarBuild],
    lanes: (index % 2 === 0 ? ['left', 'right'] : ['right', 'left']) as ['left' | 'right', 'left' | 'right'],
    maxTime: 55
  };
}

export async function runMonteCarloShard(shard: number, start: number, count: number, measureHeap: boolean): Promise<ShardFile> {
  const Jolt = await createNodeJolt();
  if (measureHeap) await runHeat(createNodeJolt, { ...monteCarloSetup(999), maxTime: 8 });
  const heapStart = Jolt.HEAP8.buffer.byteLength;
  const freeStart = Jolt.JoltInterface.prototype.sGetFreeMemory();
  const results: HeatResult[] = [];
  for (let i = 0; i < count; i++) {
    results.push(await runHeat(createNodeJolt, monteCarloSetup(start + i)));
  }
  const heapEnd = Jolt.HEAP8.buffer.byteLength;
  const freeEnd = Jolt.JoltInterface.prototype.sGetFreeMemory();
  return {
    kind: 'monte-carlo',
    shard,
    results,
    heap: measureHeap ? { heapStart, heapEnd, freeStart, freeEnd } : undefined
  };
}

const causalityVariants: { name: string; mutate: (build: CarBuild) => CarBuild }[] = [
  { name: 'body-shell', mutate: (b) => ({ ...b, body: 'muscle-interceptor' }) },
  { name: 'chassis-weight', mutate: (b) => ({ ...b, chassis: 'brass-anchor' }) },
  { name: 'wheels-tires', mutate: (b) => ({ ...b, wheels: 'hard-roller' }) },
  { name: 'rear-wing', mutate: (b) => ({ ...b, wing: 'no-wing' }) },
  { name: 'weight-front-vs-center', mutate: (b) => ({ ...b, weight: 'front' }) },
  { name: 'weight-rear-vs-center', mutate: (b) => ({ ...b, weight: 'rear' }) }
];

async function soloProgress(build: CarBuild, seed: number, maxTime = 15): Promise<number> {
  const result = await runHeat(createNodeJolt, {
    seed,
    wheelModel: 'w2',
    builds: [build, build],
    carCount: 1,
    maxTime
  });
  return result.cars[0].progress;
}

export async function runCausalityShard(shard: number, seedStart: number, seedEnd: number): Promise<ShardFile> {
  const samples: CausalitySample[] = [];
  for (const variant of causalityVariants) {
    for (let seed = seedStart; seed < seedEnd; seed++) {
      const baselineProgress = await soloProgress(DEFAULT_BUILD, seed);
      const variantProgress = await soloProgress(variant.mutate(DEFAULT_BUILD), seed);
      samples.push({
        comparison: variant.name,
        seed,
        baselineProgress,
        variantProgress,
        delta: variantProgress - baselineProgress
      });
    }
  }
  return { kind: 'causality', shard, causality: samples };
}

export async function runAuxiliaryShard(shard: number): Promise<ShardFile> {
  const comparison: HeatResult[] = [];
  for (const wheelModel of ['w2', 'w3'] as const) {
    for (let seed = 0; seed < 6; seed++) {
      comparison.push(await runHeat(createNodeJolt, {
        seed: 500 + seed,
        wheelModel,
        builds: [DEFAULT_BUILD, DEFAULT_BUILD],
        maxTime: 30
      }));
    }
  }

  const detSetup = { seed: 4242, wheelModel: 'w2' as const, builds: [DEFAULT_BUILD, DEFAULT_BUILD] as [CarBuild, CarBuild], maxTime: 50 };
  const detA = await runHeat(createNodeJolt, detSetup);
  const detB = await runHeat(createNodeJolt, detSetup);
  const finishA = detA.winner !== null ? detA.cars[detA.winner].finishTime ?? 0 : 0;
  const finishB = detB.winner !== null ? detB.cars[detB.winner].finishTime ?? 0 : 0;

  let impulses = 0;
  for (let seed = 0; seed < 6; seed++) {
    const solo = await runHeat(createNodeJolt, {
      seed: 900 + seed,
      wheelModel: 'w2',
      builds: [DEFAULT_BUILD, DEFAULT_BUILD],
      carCount: 1,
      maxTime: 20
    });
    impulses += solo.events.ghostVerticalImpulses;
  }

  return {
    kind: 'auxiliary',
    shard,
    comparison,
    determinism: {
      winnerDelta: Math.abs((detA.winner ?? -99) - (detB.winner ?? -99)),
      finishDeltaMs: Math.abs(finishA - finishB) * 1000,
      exactWinner: detA.winner === detB.winner
    },
    ghost: { seeds: 6, impulses }
  };
}
