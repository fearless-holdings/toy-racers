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

  for (let heat = 1; heat <= 3; heat++) {
    await page.evaluate(() => (window as any).__toyRacers.advanceFrames(3400));
    await page.waitForFunction(() => ['heatResult', 'matchResult'].includes((window as any).__toyRacers.state().phase), null, { timeout: 15000 });
    const state = await page.evaluate(() => (window as any).__toyRacers.state());
    expect(state.heatResult).toBeTruthy();
    if (state.phase === 'matchResult') break;
    await expect(page.getByText(/takes the heat|No contest/i)).toBeVisible();
    await page.getByRole('button', { name: /next heat/i }).click({ force: true });
    await page.waitForFunction(() => (window as any).__toyRacers.state().phase === 'countdown', null, { timeout: 15000 });
  }

  const finalState = await page.evaluate(() => (window as any).__toyRacers.state());
  expect(finalState.phase).toBe('matchResult');
  expect(Math.max(...finalState.wins)).toBe(2);
  await expect(page.getByText('Match result')).toBeVisible();
  await page.getByRole('button', { name: /back to workbench/i }).click({ force: true });
  await expect(page.getByText('Build both cars')).toBeVisible();
  expect(errors).toEqual([]);
});
