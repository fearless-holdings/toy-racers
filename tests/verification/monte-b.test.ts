import { writeFileSync, mkdirSync } from 'node:fs';
import { it } from 'vitest';
import { runMonteCarloShard } from '../../src/sim/verification';

it('monte carlo heats 100-199', async () => {
  const out = await runMonteCarloShard(1, 100, 100, false);
  mkdirSync('artifacts', { recursive: true });
  writeFileSync('artifacts/physics-monte-1.json', JSON.stringify(out));
}, 300000);
