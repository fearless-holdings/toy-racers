import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const artifacts = path.join(root, 'artifacts');
mkdirSync(artifacts, { recursive: true });
if (!existsSync(path.join(root, 'dist', 'index.html'))) throw new Error('dist/index.html missing; run npm run build first');

function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }
async function waitForServer(url, timeout = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await wait(200);
  }
  throw new Error(`Server did not start: ${url}`);
}

const port = 8193;
const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
await waitForServer(`http://127.0.0.1:${port}/dist/`);

const browser = await chromium.launch({
  headless: true,
  args: ['--headless=new', '--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu-rasterization']
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
const failedRequests = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('requestfailed', (r) => failedRequests.push(`${r.url()} ${r.failure()?.errorText}`));
await page.goto(`http://127.0.0.1:${port}/dist/`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__toyRacers, null, { timeout: 30000 });
await wait(700);
await page.screenshot({ path: path.join(artifacts, 'final-static-subpath.png') });
await page.getByRole('button', { name: /open the workbench/i }).click({ force: true });
await page.waitForFunction(() => window.__toyRacers.state().phase === 'workbench', null, { timeout: 10000 });
await page.getByRole('button', { name: /drop the gate/i }).click({ force: true });
await page.waitForFunction(() => window.__toyRacers.state().phase === 'countdown', null, { timeout: 10000 });
await page.evaluate(() => window.__toyRacers.startRace(1234));
const race = await page.evaluate(() => window.__toyRacers.advanceFrames(240, false));
const state = await page.evaluate(() => window.__toyRacers.state());
const progress = state.cars.reduce((sum, car) => sum + car.progress, 0);
await page.screenshot({ path: path.join(artifacts, 'final-static-subpath-race.png') });
writeFileSync(path.join(artifacts, 'static-verification.json'), JSON.stringify({ url: `http://127.0.0.1:${port}/dist/`, phase: state.phase, raceTime: race?.time, progress, errors, failedRequests }, null, 2));
if (state.phase !== 'racing' || progress < 8) throw new Error(`static race did not advance: phase=${state.phase} progress=${progress}`);
await browser.close();
server.kill();
if (errors.length || failedRequests.length) {
  console.error(`Static verification failed: ${[...errors, ...failedRequests].join(' | ')}`);
  process.exit(1);
}
console.log(`Static subpath verification passed at /dist/ (phase=${state.phase})`);
