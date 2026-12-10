import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const required = [
  'artifacts/physics-monte-0.json',
  'artifacts/physics-monte-1.json',
  'artifacts/physics-causality-0.json',
  'artifacts/physics-causality-1.json',
  'artifacts/physics-auxiliary.json'
];
const missing = required.filter((p) => !existsSync(p));
if (missing.length) {
  console.error(`Missing physics artifacts: ${missing.join(', ')}`);
  process.exit(1);
}
const [monte0, monte1, causality0, causality1, auxiliary] = required.map((p) => JSON.parse(readFileSync(p, 'utf8')));
const heats = [...monte0.results, ...monte1.results];
const checks = [];
const check = (name, pass, value, target) => checks.push({ name, pass, value, target });

const finishers = heats.map((h) => h.winner !== null ? h.cars[h.winner].finishTime : null).filter((x) => x !== null).sort((a, b) => a - b);
const medianFinish = finishers.length ? finishers[Math.floor(finishers.length / 2)] : Infinity;
check('200 headless heats completed', heats.length === 200, heats.length, 200);
check('zero NaN/exploded bodies', heats.every((h) => h.events.nanEvents === 0), heats.reduce((a, h) => a + h.events.nanEvents, 0), 0);
check('zero wall tunneling', heats.every((h) => h.events.tunnelingEvents === 0), heats.reduce((a, h) => a + h.events.tunnelingEvents, 0), 0);
check('median winning finish 25-40s', medianFinish > 25 && medianFinish < 40, medianFinish, '(25,40)');

const heap = monte0.heap;
check('zero-byte WASM heap growth over 100 consecutive heats', heap.heapEnd - heap.heapStart === 0, heap.heapEnd - heap.heapStart, 0);
check('zero-byte Jolt free-memory loss over 100 consecutive heats', heap.freeStart - heap.freeEnd === 0, heap.freeStart - heap.freeEnd, 0);

const samples = [...causality0.causality, ...causality1.causality];
const byComparison = new Map();
for (const sample of samples) {
  if (!byComparison.has(sample.comparison)) byComparison.set(sample.comparison, []);
  byComparison.get(sample.comparison).push(sample.delta);
}
const causality = {};
for (const [name, deltas] of byComparison) {
  const mean = deltas.reduce((a, b) => a + b, 0) / deltas.length;
  const variance = deltas.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, deltas.length - 1);
  const stderr = Math.sqrt(variance / deltas.length);
  const t = stderr > 0 ? mean / stderr : 0;
  const meanAbs = deltas.reduce((a, b) => a + Math.abs(b), 0) / deltas.length;
  const affectedSeeds = deltas.filter((d) => Math.abs(d) > 0.04).length;
  causality[name] = { samples: deltas.length, meanDeltaM: mean, meanAbsDeltaM: meanAbs, affectedSeeds, t };
  check(`part causality ${name}`, deltas.length >= 30 && affectedSeeds >= 24 && meanAbs > 0.04, causality[name], '>=24/30 seeds with >0.04m behavior delta');
}

const matrix = heats.slice(0, 60);
const buildStats = new Map();
for (const heat of matrix) {
  for (const car of heat.cars) {
    const key = Object.values(car.build).join('/');
    const entry = buildStats.get(key) ?? { starts: 0, wins: 0 };
    entry.starts++;
    if (heat.winner === car.id) entry.wins++;
    buildStats.set(key, entry);
  }
}
const rates = [...buildStats.values()].filter((entry) => entry.starts >= 12).map((entry) => ({ ...entry, rate: entry.wins / entry.starts }));
const maxWins = Math.max(0, ...rates.map((entry) => entry.wins));
const maxWinRate = Math.max(0, ...rates.map((entry) => entry.rate));
check('no mixed-matrix build wins >=90%', rates.length >= 5 && maxWinRate < 0.9, { maxWins, maxWinRate, starts: rates.map((entry) => entry.starts) }, '<90% win rate, >=12 starts per compared build');
const racingIncidentRate = matrix.filter((h) => h.events.carContacts > 0 || h.events.leadChanges > 0).length / matrix.length;
check('>=60% mixed races have contact or lead change', racingIncidentRate >= 0.6, racingIncidentRate, '>=0.60');
const extreme = matrix.filter((h) => h.cars.some((c) => c.build.wheels === 'hard-roller' || c.build.wing === 'no-wing' || c.build.wing === 'big-barn-door' || c.build.chassis === 'plastic-feather'));
const flyoffRaces = extreme.filter((h) => h.events.flyoffs > 0).length;
const flyoffRate = extreme.length ? flyoffRaces / extreme.length : 0;
check('extreme fly-offs >0% and <10%', flyoffRate > 0 && flyoffRate < 0.1, { flyoffRate, extremeRaces: extreme.length }, '(0,0.10)');

const det = auxiliary.determinism;
check('same seed reproduces winner and finish within ±1ms', det.exactWinner && det.finishDeltaMs <= 1, det, 'same winner, <=1ms');
check('zero unprovoked ghost-edge impulses in solo coast', auxiliary.ghost.impulses === 0, auxiliary.ghost.impulses, 0);

const w2 = auxiliary.comparison.filter((h) => h.wheelModel === 'w2');
const w3 = auxiliary.comparison.filter((h) => h.wheelModel === 'w3');
const avg = (arr, fn) => arr.reduce((a, x) => a + fn(x), 0) / arr.length;
const comparison = {
  w2: { heats: w2.length, finishers: w2.filter((h) => h.winner !== null).length, avgProgress: avg(w2, (h) => Math.max(...h.cars.map((c) => c.progress))), meanWinningTime: avg(w2.filter((h) => h.winner !== null), (h) => h.cars[h.winner].finishTime) || null },
  w3: { heats: w3.length, finishers: w3.filter((h) => h.winner !== null).length, avgProgress: avg(w3, (h) => Math.max(...h.cars.map((c) => c.progress))), meanWinningTime: avg(w3.filter((h) => h.winner !== null), (h) => h.cars[h.winner].finishTime) || null },
  verdict: 'W2 VehicleConstraint selected empirically when it completes more heats with stable progress; W3 remains fallback telemetry only.'
};
check('W2/W3 empirical comparison completed', w2.length >= 6 && w3.length >= 6, comparison.w2.heats + comparison.w3.heats, '>=12');

const scorecard = {
  generatedAt: new Date().toISOString(),
  passed: checks.every((c) => c.pass),
  checks,
  summary: {
    heats: heats.length,
    medianFinish,
    heapDelta: heap.heapEnd - heap.heapStart,
    freeMemoryLoss: heap.freeStart - heap.freeEnd,
    causality,
    matrix: { maxWins, maxWinRate, racingIncidentRate, flyoffRate, extremeRaces: extreme.length },
    comparison
  }
};
writeFileSync('artifacts/telemetry-scorecard.json', JSON.stringify(scorecard, null, 2));
writeFileSync('artifacts/w2-w3-comparison.json', JSON.stringify(comparison, null, 2));
for (const c of checks) console.log(`${c.pass ? 'PASS' : 'FAIL'} ${c.name}: ${JSON.stringify(c.value)}`);
console.log(scorecard.passed ? 'PHYSICS VERIFICATION PASS' : 'PHYSICS VERIFICATION FAIL');
process.exit(scorecard.passed ? 0 : 1);
