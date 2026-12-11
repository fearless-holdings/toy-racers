import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GameController, type UiSnapshot } from '../game';
import { BODY_SHELLS, CHASSIS, WHEELS, WINGS } from '../sim/parts';
import type { CarBuild, WeightPlacement } from '../sim/types';
import { createCarVisual, disposeCarVisual, type CarVisual } from '../render/carVisual';

const groups = [
  ['body', 'Body Shell', BODY_SHELLS],
  ['chassis', 'Chassis / Material Weight', CHASSIS],
  ['wheels', 'Wheels / Tires', WHEELS],
  ['wing', 'Rear Wing', WINGS]
] as const;

function cx(...xs: (string | false | undefined)[]) { return xs.filter(Boolean).join(' '); }

const dnfLabels: Record<string, string> = {
  flip: 'flipped',
  stall: 'stalled',
  flyoff: 'off track',
  timeout: 'out of time'
};

const partNotes: Record<string, string> = {
  'gt-speedster': 'low, balanced shell with a clean nose',
  'muscle-interceptor': 'heavy coupe shell with a blunt tail',
  'crawler-coupe': 'tall shell that tolerates rough contact',
  'dart-prototype': 'open-wheel shell built around airflow',
  'zamak-standard': 'ordinary diecast weight distribution',
  'plastic-feather': 'very light and lively over seams',
  'brass-anchor': 'dense metal plate that plants the car',
  'magnesium-light': 'light metal plate with quick response',
  'rubber-balanced': 'all-round toy tires with predictable bite',
  'slick-velocity': 'hard low-drag tires that skate when loaded',
  'wide-grip': 'wide soft tires that bite into banking',
  'hard-roller': 'thin hard wheels that roll freely but break loose',
  'ducktail-medium': 'modest rear blade with manageable drag',
  'no-wing': 'clean tail with the least aero load',
  'big-barn-door': 'large bolt-on wing that pins the rear',
  'split-racer': 'twin rear blades with a planted tail'
};

const weightNotes: Record<WeightPlacement, string> = {
  front: 'nose-heavy launch and corner entry',
  center: 'neutral weight distribution',
  rear: 'rear traction with a livelier nose'
};


function BuildPreview({ build }: { build: CarBuild }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    visual: CarVisual | null;
  } | null>(null);
  const buildKey = JSON.stringify(build);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const width = canvas.clientWidth || 520;
    const height = canvas.clientHeight || 112;
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.02, 8);
    camera.position.set(0.43, 0.17, 0.52);
    camera.lookAt(0, -0.02, 0);
    scene.add(new THREE.HemisphereLight(0xfff4df, 0x2b211c, 1.45));
    const key = new THREE.DirectionalLight(0xffe2ba, 2.3);
    key.position.set(1.5, 2.2, 1.4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xbfd8ff, 0.9);
    rim.position.set(-1.4, 0.8, -1.2);
    scene.add(rim);
    sceneRef.current = { renderer, scene, camera, visual: null };
    return () => {
      const current = sceneRef.current;
      if (current?.visual) disposeCarVisual(current.visual);
      renderer.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    const current = sceneRef.current;
    if (!current) return;
    if (current.visual) {
      current.scene.remove(current.visual.root);
      disposeCarVisual(current.visual);
    }
    const visual = createCarVisual(build);
    visual.root.rotation.y = -1.9;
    visual.root.rotation.x = 0.03;
    visual.root.position.y = 0.045;
    current.scene.add(visual.root);
    current.visual = visual;
    current.renderer.render(current.scene, current.camera);
  }, [buildKey]);

  return <div className="relative mb-3 overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-zinc-800/80 to-zinc-950/90">
    <canvas ref={canvasRef} className="block h-28 w-full" />
    <div className="pointer-events-none absolute left-2 top-2 rounded-full bg-black/45 px-2 py-0.5 text-[9px] font-black uppercase tracking-[0.18em] text-zinc-300">live build preview</div>
  </div>;
}

function PartPicker({ title, note, build, locked = false, onPart, onWeight }: {
  title: string;
  note?: string;
  build: CarBuild;
  locked?: boolean;
  onPart: (slot: keyof Omit<CarBuild, 'weight'>, id: string) => void;
  onWeight: (weight: WeightPlacement) => void;
}) {
  return <div className="rounded-3xl border border-white/20 bg-zinc-950/90 p-4 shadow-2xl backdrop-blur-md">
    <div className="mb-3 flex items-start justify-between gap-3">
      <div>
        <h2 className="text-sm font-bold uppercase tracking-[0.22em] text-amber-200">{title}</h2>
        {note && <p className="mt-1 max-w-sm text-xs leading-relaxed text-zinc-400">{note}</p>}
      </div>
      {locked ? <span className="rounded-full border border-sky-300/30 bg-sky-400/15 px-2 py-1 text-[10px] font-black uppercase tracking-wider text-sky-200">CPU controlled</span> : <span className="mt-1 h-2 w-2 rounded-full bg-emerald-400" />}
    </div>
    <BuildPreview build={build} />
    <div className="space-y-3">
      {groups.map(([slot, label, parts]) => {
        const selected = parts.find((part) => part.id === build[slot])!;
        const swatch = `#${selected.visual.color.toString(16).padStart(6, '0')}`;
        return <label key={slot} className="block">
          <span className="mb-1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-300"><span className="h-2.5 w-2.5 rounded-full border border-white/25" style={{ backgroundColor: swatch }} />{label}</span>
          <select disabled={locked} value={build[slot]} onChange={(e) => onPart(slot, e.target.value)} className="w-full rounded-lg border border-white/15 bg-zinc-900 px-3 py-2 text-sm font-semibold text-zinc-100 outline-none focus:border-amber-300 disabled:cursor-not-allowed disabled:text-zinc-200 disabled:opacity-100">
            {parts.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
          <span className="mt-1 block text-[11px] leading-snug text-zinc-400">{partNotes[build[slot]]}</span>
        </label>;
      })}
      <div>
        <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-zinc-300">Clip-on Weight</span>
        <div className="grid grid-cols-3 overflow-hidden rounded-lg border border-white/10">
          {(['front', 'center', 'rear'] as const).map((w) => <button key={w} disabled={locked} onClick={() => onWeight(w)} className={cx('px-2 py-2 text-xs font-bold uppercase tracking-wide disabled:cursor-not-allowed disabled:opacity-100', build.weight === w ? 'bg-amber-400 text-zinc-950' : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800')}>{w}</button>)}
        </div>
        <p className="mt-1 text-[11px] text-zinc-400">{weightNotes[build.weight]}</p>
      </div>
    </div>
  </div>;
}

function Hud({ snap }: { snap: UiSnapshot }) {
  const [a, b] = snap.cars;
  if ((snap.phase !== 'racing' && snap.phase !== 'countdown') || !a || !b) return null;
  const leader = a.progress >= b.progress ? [a, b, 0] as const : [b, a, 1] as const;
  const speedKmh = (s: number) => Math.round((s / 10) * 3.6 * 64);
  const gapM = Math.abs(a.progress - b.progress);
  return <div className="pointer-events-none absolute left-5 top-5 min-w-64 rounded-xl border border-white/10 bg-black/55 px-4 py-3 text-white shadow-xl backdrop-blur-sm">
    <div className="mb-2 flex items-center justify-between text-[11px] uppercase tracking-[0.18em] text-zinc-300">
      <span>Heat {snap.heat} / Best of 3</span><span>{snap.wins[0]}–{snap.wins[1]}</span>
    </div>
    {[leader[0], leader[1]].map((car, i) => <div key={car.id} className="mb-1 flex items-center gap-3">
      <div className={cx('flex h-7 w-7 items-center justify-center rounded-full text-sm font-black', i === 0 ? 'bg-amber-400 text-black' : 'bg-zinc-700 text-white')}>{i + 1}</div>
      <div className="w-16 text-sm font-bold">P{car.id + 1}</div>
      <div className="w-20 font-mono text-lg font-bold text-emerald-200">{car.dnf ? '—' : speedKmh(car.speed)}{!car.dnf && <span className="text-[10px] text-zinc-400"> km/h</span>}</div>
      <div className="text-xs uppercase text-zinc-400">{car.dnf ? 'DNF' : car.finished ? 'FIN' : car.lane}</div>
    </div>)}
    <div className="mt-2 border-t border-white/10 pt-2 text-xs text-zinc-300">Gap <span className="font-mono text-white">{gapM.toFixed(1)} m</span> · live physics</div>
  </div>;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controllerRef = useRef<GameController | null>(null);
  const [snap, setSnap] = useState<UiSnapshot | null>(null);

  useEffect(() => {
    const controller = new GameController(canvasRef.current!);
    controllerRef.current = controller;
    const unsub = controller.subscribe(setSnap);
    void controller.init();
    return () => unsub();
  }, []);

  const c = controllerRef.current;
  return <div className="relative h-full w-full overflow-hidden bg-zinc-950">
    <canvas ref={canvasRef} className="webgl" />
    {snap && <Hud snap={snap} />}

    {snap?.phase === 'preview' && <div className="absolute inset-x-0 bottom-0 flex justify-center bg-gradient-to-t from-black/80 to-transparent p-8">
      <div className="max-w-2xl text-center">
        <div className="mb-2 text-xs font-bold uppercase tracking-[0.35em] text-amber-300">Toy Racers</div>
        <h1 className="mb-3 text-4xl font-black text-white">Spare-Room Grand Prix</h1>
        <p className="mb-5 text-sm text-zinc-300">Two diecast builds. One banked gravity megatrack. Every bump, scrape and upset decided live by rigid-body physics.</p>
        <button onClick={() => c?.openWorkbench()} className="rounded-full bg-amber-400 px-8 py-3 text-sm font-black uppercase tracking-wider text-zinc-950 shadow-lg hover:bg-amber-300">Open the workbench</button>
      </div>
    </div>}

    {snap?.phase === 'workbench' && <div className="absolute inset-0 overflow-auto bg-black/60 p-5 backdrop-blur-[3px]">
      <div className="mx-auto max-w-6xl">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-[0.3em] text-amber-300">Open workbench</div>
            <h1 className="text-3xl font-black text-white">Build both cars</h1>
            <p className="text-sm text-zinc-300">No stat bars. Read the race, guess the physics, swap real parts, run it back.</p>
          </div>
          <div className="flex gap-2">
            {(['cpu', 'hotseat'] as const).map((m) => <button key={m} disabled={snap.matchActive} onClick={() => c?.setMode(m)} className={cx('rounded-full px-4 py-2 text-xs font-black uppercase tracking-wide disabled:cursor-not-allowed disabled:opacity-50', snap.mode === m ? 'bg-amber-400 text-black' : 'bg-white/10 text-white hover:bg-white/20')}>{m === 'cpu' ? '1P vs CPU' : '2P hotseat'}</button>)}
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <PartPicker title="Player 1" note="Your build. Pick parts by feel, then read what the physics does." build={snap.builds[0]} onPart={(slot, id) => c?.setPart(0, slot, id)} onWeight={(w) => c?.setWeight(0, w)} />
          <PartPicker title={snap.mode === 'cpu' ? snap.message : 'Player 2'} note={snap.cpuNote} locked={snap.mode === 'cpu'} build={snap.builds[1]} onPart={(slot, id) => c?.setPart(1, slot, id)} onWeight={(w) => c?.setWeight(1, w)} />
        </div>
        <div className="mt-5 flex justify-center">
          <button onClick={() => c?.dropGate()} className="rounded-full bg-emerald-400 px-10 py-3 text-sm font-black uppercase tracking-wider text-zinc-950 shadow-xl hover:bg-emerald-300">Drop the gate · Heat {snap.matchActive ? snap.heat : 1}</button>
        </div>
      </div>
    </div>}

    {snap?.phase === 'countdown' && <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <div className="rounded-full border border-amber-200/30 bg-black/50 px-10 py-6 text-6xl font-black text-amber-300 shadow-2xl backdrop-blur-sm">{snap.countdown > 0.45 ? 'READY' : 'GO'}</div>
    </div>}

    {(snap?.phase === 'heatResult' || snap?.phase === 'matchResult') && <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-[2px]">
      <div className="w-[32rem] rounded-2xl border border-white/15 bg-zinc-950/85 p-6 text-white shadow-2xl">
        <div className="text-xs font-bold uppercase tracking-[0.28em] text-amber-300">{snap.phase === 'matchResult' ? 'Match result' : `Heat ${snap.heatResult?.noContest ? snap.heat : Math.max(1, snap.heat - 1)} result`}</div>
        <h2 className="mt-2 text-3xl font-black">{snap.phase === 'matchResult'
          ? `P${snap.wins[0] > snap.wins[1] ? 1 : 2} wins the match`
          : snap.heatResult?.noContest ? 'No contest — rerun it' : snap.heatResult?.winner !== null && snap.heatResult?.winner !== undefined ? `P${snap.heatResult.winner + 1} takes the heat` : 'Heat complete'}</h2>
        <div className="mt-3 font-mono text-xl">Match score {snap.wins[0]}–{snap.wins[1]}</div>
        {snap.mode === 'cpu' && snap.phase === 'heatResult' && <p className="mt-2 text-xs leading-relaxed text-sky-200">{snap.cpuNote}</p>}
        <div className="mt-4 space-y-1 text-sm text-zinc-300">
          {snap.heatResult?.cars.map((car) => <div key={car.id} className="flex justify-between border-b border-white/10 py-1"><span>P{car.id + 1}</span><span>{car.finished ? `${car.finishTime?.toFixed(2)} s` : car.dnf ? `DNF · ${dnfLabels[car.dnfReason ?? ''] ?? car.dnfReason}` : 'running'}</span></div>)}
        </div>
        {snap.phase === 'matchResult' ? <div className="mt-6 grid grid-cols-2 gap-3">
          <button onClick={() => c?.continueMatch()} className="rounded-full bg-white/10 px-5 py-3 text-sm font-black uppercase tracking-wider text-white hover:bg-white/20">Workbench</button>
          <button onClick={() => c?.startMatch()} className="rounded-full bg-amber-400 px-5 py-3 text-sm font-black uppercase tracking-wider text-zinc-950 hover:bg-amber-300">Rematch</button>
        </div> : <div className="mt-6 grid grid-cols-2 gap-3">
          <button onClick={() => c?.tuneBuilds()} className="rounded-full bg-white/10 px-5 py-3 text-sm font-black uppercase tracking-wider text-white hover:bg-white/20">Tune builds</button>
          <button onClick={() => c?.continueMatch()} className="rounded-full bg-amber-400 px-5 py-3 text-sm font-black uppercase tracking-wider text-zinc-950 hover:bg-amber-300">{snap.heatResult?.noContest ? 'Rerun heat' : 'Next heat'}</button>
        </div>}
      </div>
    </div>}
  </div>;
}
