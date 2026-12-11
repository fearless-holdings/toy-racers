import { chromium } from '@playwright/test';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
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
    await wait(250);
  }
  throw new Error(`Server did not start: ${url}`);
}

function ffmpegEncoder() {
  try {
    const out = execFileSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' });
    return out.includes('h264_nvenc') ? 'h264_nvenc' : 'libx264';
  } catch {
    return 'libx264';
  }
}

const gpuCheck = spawnSync('node', ['scripts/gpucheck.mjs'], { cwd: root, encoding: 'utf8' });
process.stdout.write(gpuCheck.stdout);
process.stderr.write(gpuCheck.stderr);
if (gpuCheck.status !== 0) process.exit(gpuCheck.status ?? 1);
const selectedGpu = JSON.parse(readFileSync(path.join(artifacts, 'gpu-check.json'), 'utf8')).selected;
const gpuArgsByMode = {
  'vulkan-egl': ['--headless=new', '--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'],
  'angle-gl-egl': ['--headless=new', '--use-gl=egl', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'],
  'x11-display': ['--use-gl=egl', '--ignore-gpu-blocklist', '--enable-gpu-rasterization']
};
const gpuArgs = gpuArgsByMode[selectedGpu.mode] ?? gpuArgsByMode['vulkan-egl'];

const server = spawn('node', ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
await waitForServer('http://127.0.0.1:5173');

const browser = await chromium.launch({ headless: selectedGpu.mode !== 'x11-display', args: gpuArgs });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://127.0.0.1:5173', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__toyRacers, null, { timeout: 30000 });

const allClips = [
  {
    name: 'balanced-duel', seed: 1234, frames: 2100,
    buildA: { body: 'gt-speedster', chassis: 'zamak-standard', wheels: 'rubber-balanced', wing: 'ducktail-medium', weight: 'center' },
    buildB: { body: 'muscle-interceptor', chassis: 'zamak-standard', wheels: 'rubber-balanced', wing: 'ducktail-medium', weight: 'center' }
  },
  { name: 'grip-vs-speed', seed: 8221, frames: 2100, buildA: { body: 'muscle-interceptor', chassis: 'brass-anchor', wheels: 'wide-grip', wing: 'big-barn-door', weight: 'rear' }, buildB: { body: 'dart-prototype', chassis: 'magnesium-light', wheels: 'slick-velocity', wing: 'split-racer', weight: 'center' } },
  { name: 'unstable-lightweight', seed: 4409, frames: 2100, buildA: { body: 'gt-speedster', chassis: 'plastic-feather', wheels: 'hard-roller', wing: 'no-wing', weight: 'front' }, buildB: { body: 'crawler-coupe', chassis: 'zamak-standard', wheels: 'rubber-balanced', wing: 'ducktail-medium', weight: 'center' } }
];
const clipFilter = (process.env.CLIP_ONLY ?? '').split(',').map((x) => x.trim()).filter(Boolean);
const clips = clipFilter.length ? allClips.filter((clip) => clipFilter.includes(clip.name)) : allClips;

const encoder = ffmpegEncoder();
const manifest = [];
for (const clip of clips) {
  const dir = path.join(artifacts, `frames-${clip.name}`);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  await page.evaluate(({ seed, buildA, buildB }) => window.__toyRacers.startRace(seed, buildA, buildB), clip);
  let actualFrames = 0;
  for (let frame = 0; frame < clip.frames; frame++) {
    const state = await page.evaluate((i) => window.__toyRacers.stepFrame(i), frame);
    await page.screenshot({ path: path.join(dir, `f${String(frame).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 94 });
    actualFrames = frame + 1;
    if (frame % 120 === 0) console.log(`${clip.name}: frame ${frame}/${clip.frames}`);
    if (state?.phase === 'heatResult' || state?.phase === 'matchResult') break;
  }
  const mp4 = path.join(artifacts, `${clip.name}.mp4`);
  const ff = spawnSync('ffmpeg', ['-y', '-framerate', '60', '-i', path.join(dir, 'f%05d.jpg'), '-c:v', encoder, '-pix_fmt', 'yuv420p', '-r', '60', '-movflags', '+faststart', mp4], { encoding: 'utf8' });
  if (ff.status !== 0) throw new Error(`ffmpeg failed for ${clip.name}: ${ff.stderr.slice(-1200)}`);
  const sheet = path.join(artifacts, `${clip.name}-contact-sheet.png`);
  const keyframes = [0.08, 0.18, 0.28, 0.38, 0.48, 0.58, 0.68, 0.82, 0.97].map((f) => Math.max(0, Math.min(actualFrames - 1, Math.floor(actualFrames * f))));
  const select = keyframes.map((n) => `eq(n\\,${n})`).join('+');
  spawnSync('ffmpeg', ['-y', '-i', mp4, '-vf', `select='${select}',scale=640:360,tile=3x3`, '-frames:v', '1', sheet], { stdio: 'ignore' });
  rmSync(dir, { recursive: true, force: true });
  manifest.push({ name: clip.name, mp4, contactSheet: sheet, frames: actualFrames, seed: clip.seed });
}
writeFileSync(path.join(artifacts, 'capture-manifest.json'), JSON.stringify({ encoder, clips: manifest, errors }, null, 2));
await browser.close();
server.kill();
if (errors.length) {
  console.error(`Capture completed with browser errors: ${errors.join(' | ')}`);
  process.exit(1);
}
console.log(`Captured ${manifest.length} clips with ${encoder}`);
