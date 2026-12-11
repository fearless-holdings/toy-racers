import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const artifacts = path.join(root, 'artifacts');
mkdirSync(artifacts, { recursive: true });
const required = [
  'final-track-preview.png', 'final-workbench.png', 'final-race-hud.png',
  'balanced-duel.mp4', 'grip-vs-speed.mp4', 'unstable-lightweight.mp4'
];
for (const file of required) {
  if (!existsSync(path.join(artifacts, file))) throw new Error(`Missing ${file}; run final captures first`);
}
const encoder = execFileSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' }).includes('h264_nvenc') ? 'h264_nvenc' : 'libx264';
const font = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
function makeCard(file, text, subtext) {
  const ff = spawnSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'color=c=0x101418:s=1920x1080:d=2.2:r=60',
    '-vf', `drawtext=fontfile=${font}:text='${text}':fontcolor=0xf8fafc:fontsize=76:x=(w-text_w)/2:y=(h-text_h)/2-34,drawtext=fontfile=${font}:text='${subtext}':fontcolor=0xfacc15:fontsize=28:x=(w-text_w)/2:y=(h-text_h)/2+64`,
    '-c:v', encoder, '-pix_fmt', 'yuv420p', path.join(artifacts, file)], { encoding: 'utf8' });
  if (ff.status !== 0) throw new Error(`title card failed: ${ff.stderr.slice(-800)}`);
}
makeCard('reel-title.mp4', 'TOY RACERS', 'physical diecast racing · no steering · no rubber banding');
makeCard('reel-outro.mp4', 'STATIC BUILD READY', 'best-of-three · workbench tuning · broadcast camera');

const p = (f) => path.join(artifacts, f);
const out = p('final-reel.mp4');
const args = ['-y',
  '-i', p('reel-title.mp4'),
  '-loop', '1', '-t', '2.1', '-i', p('final-track-preview.png'),
  '-loop', '1', '-t', '2.8', '-i', p('final-workbench.png'),
  '-loop', '1', '-t', '1.8', '-i', p('final-race-hud.png'),
  '-i', p('balanced-duel.mp4'),
  '-i', p('grip-vs-speed.mp4'),
  '-i', p('unstable-lightweight.mp4'),
  '-i', p('reel-outro.mp4'),
  '-filter_complex', [
    '[0:v]fps=60,scale=1920:1080,format=yuv420p[v0]',
    '[1:v]fps=60,scale=1920:1080,format=yuv420p[v1]',
    '[2:v]fps=60,scale=1920:1080,format=yuv420p[v2]',
    '[3:v]fps=60,scale=1920:1080,format=yuv420p[v3]',
    '[4:v]trim=start=4:end=13,setpts=PTS-STARTPTS,fps=60,scale=1920:1080,format=yuv420p[v4]',
    '[5:v]trim=start=7:end=15,setpts=PTS-STARTPTS,fps=60,scale=1920:1080,format=yuv420p[v5]',
    '[6:v]trim=start=5:end=13,setpts=PTS-STARTPTS,fps=60,scale=1920:1080,format=yuv420p[v6]',
    '[7:v]fps=60,scale=1920:1080,format=yuv420p[v7]',
    '[v0][v1][v2][v3][v4][v5][v6][v7]concat=n=8:v=1:a=0[v]'
  ].join(';'),
  '-map', '[v]', '-c:v', encoder, '-pix_fmt', 'yuv420p', '-r', '60', '-movflags', '+faststart', out
];
const ff = spawnSync('ffmpeg', args, { encoding: 'utf8' });
if (ff.status !== 0) throw new Error(`final reel failed: ${ff.stderr.slice(-1600)}`);
writeFileSync(path.join(artifacts, 'final-reel.json'), JSON.stringify({ encoder, output: out }, null, 2));
console.log(`Created final reel with ${encoder}`);
