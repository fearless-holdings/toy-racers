import { chromium } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

function nvidiaInfo() {
  try {
    return execFileSync('nvidia-smi', ['--query-gpu=name,driver_version', '--format=csv,noheader'], { encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
}

async function probe(mode, args, headless = true) {
  let browser;
  try {
    browser = await chromium.launch({ headless, args });
    const page = await browser.newPage();
    await page.goto('about:blank');
    const info = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl) return { error: 'WebGL unavailable' };
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
        vendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
        version: gl.getParameter(gl.VERSION)
      };
    });
    await browser.close();
    return { mode, ...info };
  } catch (error) {
    if (browser) await browser.close().catch(() => {});
    return { mode, error: error.message.split('\n')[0] };
  }
}

const gpu = nvidiaInfo();
if (!gpu) {
  console.error('GPUCHECK FAIL: nvidia-smi unavailable or no NVIDIA driver');
  process.exit(1);
}
console.log(`NVIDIA: ${gpu}`);

const attempts = [
  ['vulkan-egl', ['--headless=new', '--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'], true],
  ['angle-gl-egl', ['--headless=new', '--use-gl=egl', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'], true]
];
if (process.env.DISPLAY) attempts.push(['x11-display', ['--use-gl=egl', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'], false]);

let selected = null;
const results = [];
for (const [mode, args, headless] of attempts) {
  const result = await probe(mode, args, headless);
  results.push(result);
  console.log(`${mode}: ${result.renderer ?? result.error}`);
  if (!selected && result.renderer && /NVIDIA|T4/i.test(result.renderer) && !/SwiftShader/i.test(result.renderer)) selected = result;
}

mkdirSync('artifacts', { recursive: true });
writeFileSync('artifacts/gpu-check.json', JSON.stringify({ gpu, selected, results }, null, 2));
if (!selected) {
  console.error('GPUCHECK FAIL: Chromium WebGL is not NVIDIA T4 (SwiftShader/software rendering is forbidden)');
  process.exit(1);
}
console.log(`GPUCHECK PASS: ${selected.renderer} via ${selected.mode}`);
