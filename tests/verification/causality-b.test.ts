import { writeFileSync, mkdirSync } from 'node:fs';
import { it } from 'vitest';
import { runAuxiliaryShard, runCausalityShard } from '../../src/sim/verification';

it('part causality seeds 15-29 and auxiliary comparisons', async () => {
  const causality = await runCausalityShard(1, 15, 30);
  const auxiliary = await runAuxiliaryShard(1);
  mkdirSync('artifacts', { recursive: true });
  writeFileSync('artifacts/physics-causality-1.json', JSON.stringify(causality));
  writeFileSync('artifacts/physics-auxiliary.json', JSON.stringify(auxiliary));
}, 300000);
