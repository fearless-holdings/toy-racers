import { expect, test } from '@playwright/test';

test('preview, workbench, race state machine, and console hygiene', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/?lowfx=1');
  await expect(page.getByRole('button', { name: /open the workbench/i })).toBeVisible({ timeout: 15000 });
  await expect(page.locator('canvas.webgl')).toBeVisible();
  await page.getByRole('button', { name: /open the workbench/i }).click({ force: true });
  await expect(page.getByText('Build both cars')).toBeVisible();
  await expect(page.getByText('CPU controlled')).toBeVisible();
  await expect(page.getByLabel('Body Shell').nth(1)).toBeDisabled();
  await page.getByRole('button', { name: /2P hotseat/i }).click({ force: true });
  await expect(page.getByLabel('Body Shell').nth(1)).toBeEnabled();
  await page.getByRole('button', { name: /drop the gate/i }).click({ force: true });
  await expect(page.getByText(/READY|GO/)).toBeVisible();
  await expect(page.getByText(/Heat 1 \/ Best of 3/)).toBeVisible({ timeout: 15000 });
  const state = await page.evaluate(() => (window as any).__toyRacers.state());
  expect(state.phase === 'countdown' || state.phase === 'racing').toBeTruthy();
  expect(errors).toEqual([]);
});
