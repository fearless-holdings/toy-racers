import { writeFileSync, mkdirSync } from 'node:fs';
import { it } from 'vitest';
import { runMonteCarloShard } from '../../src/sim/verification';

it('monte carlo heats 0-99 with heap measurement', async () => {
  const out = await runMonteCarloShard(0, 0, 100, true);
  mkdirSync('artifacts', { recursive: true });
  writeFileSync('artifacts/physics-monte-0.json', JSON.stringify(out));
}, 300000);
