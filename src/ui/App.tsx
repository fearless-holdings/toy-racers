import { useEffect, useRef, useState } from 'react';
import { GameController, type UiSnapshot } from '../game';
import { BODY_SHELLS, CHASSIS, WHEELS, WINGS } from '../sim/parts';
import type { CarBuild, WeightPlacement } from '../sim/types';

const groups = [
  ['body', 'Body Shell', BODY_SHELLS],
  ['chassis', 'Chassis / Material Weight', CHASSIS],
  ['wheels', 'Wheels / Tires', WHEELS],
  ['wing', 'Rear Wing', WINGS]
] as const;

function cx(...xs: (string | false | undefined)[]) { return xs.filter(Boolean).join(' '); }

function PartPicker({ title, build, onPart, onWeight }: {
  title: string;
  build: CarBuild;
  onPart: (slot: keyof Omit<CarBuild, 'weight'>, id: string) => void;
  onWeight: (weight: WeightPlacement) => void;
}) {
  return <div className="rounded-2xl border border-white/15 bg-zinc-950/72 p-4 shadow-2xl backdrop-blur-md">
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-sm font-bold uppercase tracking-[0.22em] text-amber-200">{title}</h2>
      <div className="h-2 w-2 rounded-full bg-emerald-400" />
    </div>
    <div className="space-y-3">
      {groups.map(([slot, label, parts]) => <label key={slot} className="block">
        <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">{label}</span>
        <select value={build[slot]} onChange={(e) => onPart(slot, e.target.value)} className="w-full rounded-lg border border-white/10 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-amber-300">
          {parts.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </label>)}
      <div>
        <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Clip-on Weight</span>
        <div className="grid grid-cols-3 overflow-hidden rounded-lg border border-white/10">
          {(['front', 'center', 'rear'] as const).map((w) => <button key={w} onClick={() => onWeight(w)} className={cx('px-2 py-2 text-xs font-bold uppercase tracking-wide', build.weight === w ? 'bg-amber-400 text-zinc-950' : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800')}>{w}</button>)}
        </div>
      </div>
    </div>
  </div>;
}

function Hud({ snap }: { snap: UiSnapshot }) {
  const [a, b] = snap.cars;
  if (!a || !b) return null;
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
      <div className="w-20 font-mono text-lg font-bold text-emerald-200">{speedKmh(car.speed)}<span className="text-[10px] text-zinc-400"> km/h</span></div>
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

    {snap?.phase === 'workbench' && <div className="absolute inset-0 overflow-auto bg-black/38 p-5 backdrop-blur-[2px]">
      <div className="mx-auto max-w-6xl">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-[0.3em] text-amber-300">Open workbench</div>
            <h1 className="text-3xl font-black text-white">Build both cars</h1>
            <p className="text-sm text-zinc-300">No stat bars. Read the race, guess the physics, swap real parts, run it back.</p>
          </div>
          <div className="flex gap-2">
            {(['cpu', 'hotseat'] as const).map((m) => <button key={m} onClick={() => c?.setMode(m)} className={cx('rounded-full px-4 py-2 text-xs font-black uppercase tracking-wide', snap.mode === m ? 'bg-amber-400 text-black' : 'bg-white/10 text-white hover:bg-white/20')}>{m === 'cpu' ? '1P vs CPU' : '2P hotseat'}</button>)}
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <PartPicker title="Player 1" build={snap.builds[0]} onPart={(slot, id) => c?.setPart(0, slot, id)} onWeight={(w) => c?.setWeight(0, w)} />
          <PartPicker title={snap.mode === 'cpu' ? snap.message : 'Player 2'} build={snap.builds[1]} onPart={(slot, id) => c?.setPart(1, slot, id)} onWeight={(w) => c?.setWeight(1, w)} />
        </div>
        <div className="mt-5 flex justify-center">
          <button onClick={() => c?.startMatch()} className="rounded-full bg-emerald-400 px-10 py-3 text-sm font-black uppercase tracking-wider text-zinc-950 shadow-xl hover:bg-emerald-300">Drop the gate · Heat 1</button>
        </div>
      </div>
    </div>}

    {snap?.phase === 'countdown' && <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <div className="rounded-full border border-amber-200/30 bg-black/50 px-10 py-6 text-6xl font-black text-amber-300 shadow-2xl backdrop-blur-sm">{snap.countdown > 0.45 ? 'READY' : 'GO'}</div>
    </div>}

    {(snap?.phase === 'heatResult' || snap?.phase === 'matchResult') && <div className="absolute inset-0 flex items-center justify-center bg-black/42 backdrop-blur-[2px]">
      <div className="w-[32rem] rounded-2xl border border-white/15 bg-zinc-950/85 p-6 text-white shadow-2xl">
        <div className="text-xs font-bold uppercase tracking-[0.28em] text-amber-300">{snap.phase === 'matchResult' ? 'Match result' : `Heat ${snap.heat} result`}</div>
        <h2 className="mt-2 text-3xl font-black">{snap.heatResult?.noContest ? 'No contest — rerun it' : snap.heatResult?.winner !== null && snap.heatResult?.winner !== undefined ? `P${snap.heatResult.winner + 1} takes the heat` : 'Heat complete'}</h2>
        <div className="mt-3 font-mono text-xl">Match score {snap.wins[0]}–{snap.wins[1]}</div>
        <div className="mt-4 space-y-1 text-sm text-zinc-300">
          {snap.heatResult?.cars.map((car) => <div key={car.id} className="flex justify-between border-b border-white/8 py-1"><span>P{car.id + 1}</span><span>{car.finished ? `${car.finishTime?.toFixed(2)} s` : car.dnf ? `DNF · ${car.dnfReason}` : 'running'}</span></div>)}
        </div>
        <button onClick={() => c?.continueMatch()} className="mt-6 w-full rounded-full bg-amber-400 px-6 py-3 text-sm font-black uppercase tracking-wider text-zinc-950 hover:bg-amber-300">{snap.phase === 'matchResult' ? 'Back to workbench' : 'Next heat'}</button>
      </div>
    </div>}
  </div>;
}
