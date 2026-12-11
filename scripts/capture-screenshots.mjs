import { chromium } from '@playwright/test';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const artifacts = path.join(root, 'artifacts');
mkdirSync(artifacts, { recursive: true });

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

const gpuCheck = spawnSync('node', ['scripts/gpucheck.mjs'], { cwd: root, encoding: 'utf8' });
process.stdout.write(gpuCheck.stdout);
process.stderr.write(gpuCheck.stderr);
if (gpuCheck.status !== 0) process.exit(gpuCheck.status ?? 1);

const server = spawn('node', ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5190'], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
await waitForServer('http://127.0.0.1:5190');

const browser = await chromium.launch({
  headless: true,
  args: ['--headless=new', '--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu-rasterization']
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://127.0.0.1:5190', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__toyRacers, null, { timeout: 30000 });
await wait(600);
await page.screenshot({ path: path.join(artifacts, 'final-track-preview.png') });

await page.getByRole('button', { name: /open the workbench/i }).click({ force: true });
await wait(650);
await page.screenshot({ path: path.join(artifacts, 'final-workbench.png') });

await page.evaluate(() => window.__toyRacers.startRace(8221,
  { body: 'muscle-interceptor', chassis: 'brass-anchor', wheels: 'wide-grip', wing: 'big-barn-door', weight: 'rear' },
  { body: 'dart-prototype', chassis: 'magnesium-light', wheels: 'slick-velocity', wing: 'split-racer', weight: 'center' }
));
await page.evaluate(() => window.__toyRacers.advanceFrames(650, false));
await page.screenshot({ path: path.join(artifacts, 'final-race-hud.png') });
let state = null;
for (let i = 0; i < 18; i++) {
  state = await page.evaluate(() => window.__toyRacers.advanceFrames(140, false));
  if (state?.phase === 'heatResult' || state?.phase === 'matchResult') break;
}
await page.screenshot({ path: path.join(artifacts, 'final-heat-result.png') });
writeFileSync(path.join(artifacts, 'final-screenshots.json'), JSON.stringify({ state, errors }, null, 2));
await browser.close();
server.kill();
if (errors.length) {
  console.error(`Screenshot capture browser errors: ${errors.join(' | ')}`);
  process.exit(1);
}
console.log('Captured final screenshots');
