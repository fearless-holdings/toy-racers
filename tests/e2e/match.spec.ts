import { expect, test } from '@playwright/test';

test.setTimeout(180000);

test('complete best-of-three match state machine with lane swaps and results', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/?lowfx=1');
  await page.getByRole('button', { name: /open the workbench/i }).click({ force: true });
  await page.getByRole('button', { name: /1P vs CPU/i }).click({ force: true });
  await page.getByRole('button', { name: /drop the gate/i }).click({ force: true });
  await page.waitForFunction(() => (window as any).__toyRacers.state().phase === 'countdown', null, { timeout: 15000 });
  await page.evaluate(() => (window as any).__toyRacers.startRace(1234));
  await page.waitForFunction(() => (window as any).__toyRacers.state().phase === 'racing', null, { timeout: 15000 });

  const observedLanes: string[] = [];
  for (let heat = 1; heat <= 3; heat++) {
    const racingState = await page.evaluate(() => (window as any).__toyRacers.state());
    observedLanes.push(racingState.cars.map((car: any) => car.lane).join(','));
    await page.evaluate(() => (window as any).__toyRacers.advanceFrames(3400));
    await page.waitForFunction(() => ['heatResult', 'matchResult'].includes((window as any).__toyRacers.state().phase), null, { timeout: 15000 });
    const state = await page.evaluate(() => (window as any).__toyRacers.state());
    expect(state.heatResult).toBeTruthy();
    for (const car of state.heatResult.cars) expect(car.finished || car.dnf).toBe(true);
    if (state.phase === 'matchResult') break;
    await expect(page.getByText(/takes the heat|No contest/i)).toBeVisible();
    if (heat === 1) {
      await page.getByRole('button', { name: /tune builds/i }).click({ force: true });
      await expect(page.getByText('Build both cars')).toBeVisible();
      await page.getByRole('button', { name: new RegExp(`drop the gate · heat ${state.heat}`, 'i') }).click({ force: true });
    } else {
      await page.getByRole('button', { name: /next heat|rerun heat/i }).click({ force: true });
    }
    await page.waitForFunction(() => (window as any).__toyRacers.state().phase === 'countdown', null, { timeout: 15000 });
    await page.evaluate(() => (window as any).__toyRacers.advanceFrames(2));
  }
  expect(observedLanes[0]).toBe('left,right');
  if (observedLanes.length > 1) expect(observedLanes[1]).toBe('right,left');

  const finalState = await page.evaluate(() => (window as any).__toyRacers.state());
  expect(finalState.phase).toBe('matchResult');
  expect(Math.max(...finalState.wins)).toBe(2);
  await expect(page.getByText('Match result')).toBeVisible();
  await expect(page.getByRole('button', { name: /rematch/i })).toBeVisible();
  await page.getByRole('button', { name: /workbench/i }).click({ force: true });
  await expect(page.getByText('Build both cars')).toBeVisible();
  await expect(page.getByRole('button', { name: /drop the gate · heat 1/i })).toBeVisible();
  expect(errors).toEqual([]);
});
