import { createBrowserJolt } from './sim/browser';
import * as THREE from 'three';
import { compileTrack, frameAt } from './sim/track';
import { SimWorld } from './sim/world';
import { BODY_SHELLS, CHASSIS, WHEELS, WINGS } from './sim/parts';
import { Rng } from './sim/rng';
import { DEFAULT_BUILD, type CarBuild, type CarState, type HeatResult, type WeightPlacement } from './sim/types';
import { SceneRenderer } from './render/SceneRenderer';
import { preloadCarAssets } from './render/carVisual';
import { Sfx } from './audio/Sfx';

export type GamePhase = 'boot' | 'preview' | 'workbench' | 'countdown' | 'racing' | 'heatResult' | 'matchResult';
export type OpponentMode = 'cpu' | 'hotseat';

export interface UiSnapshot {
  phase: GamePhase;
  mode: OpponentMode;
  heat: number;
  wins: [number, number];
  builds: [CarBuild, CarBuild];
  cars: CarState[];
  heatResult: HeatResult | null;
  countdown: number;
  message: string;
  cpuNote: string;
  matchActive: boolean;
}

const FIXED_DT = 1 / 240;
interface CpuPersona {
  name: string;
  style: string;
  build: CarBuild;
  tweak: Partial<CarBuild>;
  tweakNote: string;
}

const personas: CpuPersona[] = [
  {
    name: 'Big-Brass Ben',
    style: 'heavy brass, wide tires, huge rear wing',
    build: { body: 'muscle-interceptor', chassis: 'brass-anchor', wheels: 'wide-grip', wing: 'big-barn-door', weight: 'rear' },
    tweak: { weight: 'center' },
    tweakNote: 'centers the clip-on weight to calm the rear end'
  },
  {
    name: 'Slick Nora',
    style: 'light magnesium dart with low-drag slicks',
    build: { body: 'dart-prototype', chassis: 'magnesium-light', wheels: 'slick-velocity', wing: 'split-racer', weight: 'center' },
    tweak: { weight: 'rear' },
    tweakNote: 'moves the clip-on weight rearward for launch bite'
  },
  {
    name: 'Featherweight Fox',
    style: 'fragile featherweight hard-roller speed build',
    build: { body: 'gt-speedster', chassis: 'plastic-feather', wheels: 'hard-roller', wing: 'no-wing', weight: 'front' },
    tweak: { weight: 'center' },
    tweakNote: 'centers the clip-on weight after a sketchy run'
  }
];

export class GameController {
  private renderer!: SceneRenderer;
  private world: SimWorld | null = null;
  private Jolt: any;
  private phase: GamePhase = 'boot';
  private mode: OpponentMode = 'cpu';
  private builds: [CarBuild, CarBuild] = [structuredClone(DEFAULT_BUILD), structuredClone(DEFAULT_BUILD)];
  private heat = 1;
  private heatRetry = 0;
  private wins: [number, number] = [0, 0];
  private heatResult: HeatResult | null = null;
  private matchActive = false;
  private externalStepping = false;
  private accumulator = 0;
  private countdown = 0;
  private uiClock = 0;
  private listeners = new Set<(s: UiSnapshot) => void>();
  private running = false;
  private lastWallHits = 0;
  private lastCarContacts = 0;
  private sfx = new Sfx();
  private seedBase = Math.floor(Math.random() * 1_000_000);
  private personaIndex = 0;
  private cpuNote = `${personas[0].name} brings a signature build: ${personas[0].style}.`;
  private previewCars: CarState[] = [];

  constructor(private canvas: HTMLCanvasElement) {}

  async init() {
    this.Jolt = await createBrowserJolt();
    await preloadCarAssets();
    const track = compileTrack(1);
    this.renderer = new SceneRenderer(this.canvas, track);
    this.phase = 'preview';
    this.previewCars = this.makePreviewCars();
    this.exposeCaptureHook();
    this.running = true;
    this.renderer.render(1 / 60, this.previewCars, false);
    this.emit();
    this.loop();
  }

  subscribe(fn: (s: UiSnapshot) => void) {
    this.listeners.add(fn);
    fn(this.snapshot());
    return () => { this.listeners.delete(fn); };
  }

  setMode(mode: OpponentMode) {
    this.mode = mode;
    if (mode === 'cpu') this.resetCpuBuild();
    this.refreshPreviewBuilds();
    this.phase = 'workbench';
    this.emit();
  }

  openWorkbench() {
    if (this.mode === 'cpu') this.resetCpuBuild();
    this.phase = 'workbench';
    this.emit();
  }

  setPart(player: 0 | 1, slot: keyof Omit<CarBuild, 'weight'>, id: string) {
    this.builds[player] = { ...this.builds[player], [slot]: id };
    this.refreshPreviewBuilds();
    this.emit();
  }

  setWeight(player: 0 | 1, weight: WeightPlacement) {
    this.builds[player] = { ...this.builds[player], weight };
    this.refreshPreviewBuilds();
    this.emit();
  }

  startMatch() {
    this.sfx.unlock();
    this.wins = [0, 0];
    this.heat = 1;
    this.heatRetry = 0;
    this.matchActive = true;
    if (this.mode === 'cpu') this.resetCpuBuild();
    this.startHeat();
  }

  continueMatch() {
    if (this.phase === 'heatResult') this.startHeat();
    if (this.phase === 'matchResult') {
      this.personaIndex = (this.personaIndex + 1) % personas.length;
      if (this.world) {
        this.world.dispose();
        this.world = null;
      }
      if (this.mode === 'cpu') this.resetCpuBuild();
      this.refreshPreviewBuilds();
      this.phase = 'workbench';
      this.emit();
    }
  }

  tuneBuilds() {
    if (this.phase !== 'heatResult') return;
    if (this.world) {
      this.world.dispose();
      this.world = null;
    }
    this.refreshPreviewBuilds();
    this.phase = 'workbench';
    this.emit();
  }

  dropGate() {
    if (this.matchActive) {
      this.sfx.unlock();
      this.startHeat();
    } else {
      this.startMatch();
    }
  }

  private startHeat() {
    if (this.world) this.world.dispose();
    const lanes: ['left' | 'right', 'left' | 'right'] = this.heat % 2 === 1 ? ['left', 'right'] : ['right', 'left'];
    if (this.heat === 3 && new Rng(this.seedBase + this.heat * 1777).next() < 0.5) lanes.reverse();
    const heatSeed = this.seedBase + this.heat * 101 + this.heatRetry * 1009;
    const track = compileTrack(heatSeed);
    this.renderer.setTrack(track);
    this.renderer.resetBroadcast();
    this.world = new SimWorld(this.Jolt, {
      seed: heatSeed,
      track,
      wheelModel: 'w2',
      builds: [structuredClone(this.builds[0]), structuredClone(this.builds[1])],
      lanes
    });
    this.heatResult = null;
    this.accumulator = 0;
    this.countdown = 1.35;
    this.phase = 'countdown';
    this.lastWallHits = this.lastCarContacts = 0;
    this.emit();
  }

  private resetCpuBuild() {
    this.builds[1] = structuredClone(personas[this.personaIndex].build);
    this.cpuNote = `${personas[this.personaIndex].name} brings a signature build: ${personas[this.personaIndex].style}.`;
  }

  private adaptCpuBuild() {
    const persona = personas[this.personaIndex];
    const cpu = structuredClone(this.builds[1]);
    if (!this.heatResult || this.heatResult.noContest) {
      this.builds[1] = cpu;
      this.cpuNote = `${persona.name} keeps the same setup for the rerun.`;
      return;
    }
    if (this.heatResult.winner === 0) {
      Object.assign(cpu, persona.tweak);
      this.cpuNote = `${persona.name} ${persona.tweakNote}.`;
    } else {
      this.cpuNote = `${persona.name} keeps the winning setup.`;
    }
    this.builds[1] = cpu;
  }

  private loop = () => {
    if (!this.running) return;
    requestAnimationFrame(this.loop);
    const dt = 1 / 60;
    if (this.phase === 'countdown') {
      this.countdown -= dt;
      if (this.countdown <= 0) {
        this.phase = 'racing';
        this.sfx.gateSnap();
        this.emit();
      }
    } else if (this.phase === 'racing' && this.world && !this.externalStepping) {
      this.accumulator += dt;
      while (this.accumulator >= FIXED_DT) {
        this.world.step(FIXED_DT);
        this.accumulator -= FIXED_DT;
      }
      this.consumeContactAudio();
      if (this.world.isDone(55)) this.finishHeat();
    }
    if (!this.externalStepping) {
      const cars = this.world ? this.world.cars.map((c) => c.state) : this.previewCars;
      this.renderer.render(undefined, cars, this.phase === 'racing');
      this.uiClock += dt;
      if ((this.phase === 'racing' || this.phase === 'countdown') && this.uiClock >= 0.15) {
        this.uiClock = 0;
        this.emit();
      }
    }
  };

  private consumeContactAudio() {
    if (!this.world) return;
    const wallDelta = this.world.wallHits - this.lastWallHits;
    const carDelta = this.world.carContacts - this.lastCarContacts;
    if (wallDelta + carDelta > 0) {
      const speed = Math.max(...this.world.cars.map((car) => car.state.speed));
      this.sfx.impact(Math.min(8, wallDelta + carDelta * 2 + speed * 0.32));
    }
    this.lastWallHits = this.world.wallHits;
    this.lastCarContacts = this.world.carContacts;
  }

  private finishHeat() {
    if (!this.world) return;
    this.heatResult = this.world.result();
    if (this.heatResult.winner === 0) this.wins[0]++;
    if (this.heatResult.winner === 1) this.wins[1]++;
    this.sfx.finish();
    if (this.wins[0] >= 2 || this.wins[1] >= 2) {
      this.phase = 'matchResult';
      this.matchActive = false;
    } else {
      this.phase = 'heatResult';
      if (this.heatResult.noContest) this.heatRetry++;
      else {
        this.heat++;
        this.heatRetry = 0;
      }
      if (this.mode === 'cpu') this.adaptCpuBuild();
    }
    this.emit();
  }

  private makePreviewCars(): CarState[] {
    const f = frameAt(this.renderer.track, this.renderer.track.startS);
    const basis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(...f.side),
      new THREE.Vector3(...f.normal),
      new THREE.Vector3(...f.tangent)
    );
    const q = new THREE.Quaternion().setFromRotationMatrix(basis);
    return [0, 1].map((id) => ({
      id,
      build: this.builds[id],
      lane: id === 0 ? 'left' : 'right',
      position: [
        f.center[0] + f.side[0] * (id ? 0.31 : -0.31) + f.normal[0] * 0.17,
        f.center[1] + f.side[1] * (id ? 0.31 : -0.31) + f.normal[1] * 0.17,
        f.center[2] + f.side[2] * (id ? 0.31 : -0.31) + f.normal[2] * 0.17
      ],
      rotation: [q.x, q.y, q.z, q.w],
      velocity: [0, 0, 0],
      speed: 0,
      progress: this.renderer.track.startS,
      finished: false,
      finishTime: null,
      dnf: false,
      dnfReason: null,
      wallHits: 0,
      carContacts: 0,
      maxSpeed: 0
    }));
  }

  private refreshPreviewBuilds() {
    for (let i = 0; i < this.previewCars.length; i++) this.previewCars[i].build = this.builds[i];
  }

  private snapshot(): UiSnapshot {
    return {
      phase: this.phase,
      mode: this.mode,
      heat: this.heat,
      wins: [...this.wins] as [number, number],
      builds: structuredClone(this.builds),
      cars: this.world ? this.world.cars.map((c) => ({ ...c.state })) : [],
      heatResult: this.heatResult,
      countdown: Math.max(0, this.countdown),
      message: this.mode === 'cpu' ? personas[this.personaIndex].name : 'Local hotseat',
      cpuNote: this.mode === 'cpu' ? this.cpuNote : 'Player 2 controls the right-side build.',
      matchActive: this.matchActive
    };
  }

  private emit() {
    const snap = this.snapshot();
    for (const fn of this.listeners) fn(snap);
  }

  private exposeCaptureHook() {
    const api = {
      stepFrame: (frameIndex: number, render = true) => {
        this.externalStepping = true;
        if (!this.world) this.startHeat();
        if (this.phase === 'countdown') {
          this.countdown = 0;
          this.phase = 'racing';
        }
        for (let i = 0; i < 4; i++) this.world?.step(FIXED_DT);
        if (this.world?.isDone(55) && this.phase === 'racing') this.finishHeat();
        const cars = this.world ? this.world.cars.map((c) => c.state) : this.previewCars;
        if (render) this.renderer.captureFrame(cars, true);
        this.uiClock += 1 / 60;
        if (this.uiClock >= 0.15) {
          this.uiClock = 0;
          this.emit();
        }
        return { frameIndex, time: this.world?.time ?? 0, phase: this.phase, cars: cars.map((c) => ({ progress: c.progress, speed: c.speed, finished: c.finished, dnf: c.dnf })) };
      },
      advanceFrames: (frames: number, resume = true) => {
        let result: any = null;
        for (let frame = 0; frame < frames; frame++) {
          if (this.phase === 'heatResult' || this.phase === 'matchResult') break;
          result = api.stepFrame(frame, frame === frames - 1);
        }
        this.externalStepping = !resume;
        return result;
      },
      startRace: (seed = 1234, buildA?: CarBuild, buildB?: CarBuild) => {
        if (buildA) this.builds[0] = buildA;
        if (buildB) this.builds[1] = buildB;
        this.seedBase = seed;
        this.heat = 1;
        this.wins = [0, 0];
        this.heatRetry = 0;
        this.matchActive = true;
        this.startHeat();
        this.countdown = 0;
        this.externalStepping = true;
        this.phase = 'racing';
      },
      state: () => this.snapshot(),
      parts: { bodies: BODY_SHELLS, chassis: CHASSIS, wheels: WHEELS, wings: WINGS }
    };
    Object.assign(window, { __toyRacers: api });
  }
}
