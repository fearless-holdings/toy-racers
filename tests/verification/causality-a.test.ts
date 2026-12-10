import { writeFileSync, mkdirSync } from 'node:fs';
import { it } from 'vitest';
import { runCausalityShard } from '../../src/sim/verification';

it('part causality seeds 0-14', async () => {
  const out = await runCausalityShard(0, 0, 15);
  mkdirSync('artifacts', { recursive: true });
  writeFileSync('artifacts/physics-causality-0.json', JSON.stringify(out));
}, 240000);
