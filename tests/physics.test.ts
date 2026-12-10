import { describe, expect, it } from 'vitest';
import { createNodeJolt } from '../src/sim/node';
import { runHeat } from '../src/sim/world';
import { DEFAULT_BUILD, type RaceSetup } from '../src/sim/types';

function setup(seed = 42): RaceSetup {
  return {
    seed,
    wheelModel: 'w2',
    builds: [DEFAULT_BUILD, DEFAULT_BUILD],
    maxTime: 50
  };
}

describe('simulation smoke', () => {
  it('creates and completes a heat without numerical failures', async () => {
    const result = await runHeat(createNodeJolt, setup());
    expect(result.events.nanEvents).toBe(0);
    expect(result.events.tunnelingEvents).toBe(0);
    expect(result.winner).not.toBeNull();
    expect(result.cars[0].finishTime).toBeGreaterThan(25);
    expect(result.cars[0].finishTime).toBeLessThan(40);
  }, 30000);
});
