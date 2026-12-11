export type WheelModel = 'w2' | 'w3';
export type WeightPlacement = 'front' | 'center' | 'rear';

export interface PartArchetype {
  id: string;
  label: string;
  mass: number;
  drag: number;
  downforce: number;
  friction: number;
  restitution: number;
  wheelRadius: number;
  wheelWidth: number;
  comShift: [number, number, number];
  visual: {
    color: number;
    roughness: number;
    metalness: number;
    shape: 'speedster' | 'muscle' | 'crawler' | 'dart';
  };
}

export interface CarBuild {
  body: string;
  chassis: string;
  wheels: string;
  wing: string;
  weight: WeightPlacement;
}

export interface CarPhysics {
  mass: number;
  drag: number;
  downforce: number;
  friction: number;
  restitution: number;
  wheelRadius: number;
  wheelWidth: number;
  com: [number, number, number];
}

export interface CarState {
  id: number;
  build: CarBuild;
  lane: 'left' | 'right';
  position: [number, number, number];
  rotation: [number, number, number, number];
  velocity: [number, number, number];
  speed: number;
  progress: number;
  finished: boolean;
  finishTime: number | null;
  dnf: boolean;
  dnfReason: 'flip' | 'stall' | 'flyoff' | 'timeout' | null;
  wallHits: number;
  carContacts: number;
  maxSpeed: number;
}

export interface HeatResult {
  seed: number;
  wheelModel: WheelModel;
  duration: number;
  winner: number | null;
  noContest: boolean;
  cars: CarState[];
  events: {
    wallHits: number;
    carContacts: number;
    leadChanges: number;
    flyoffs: number;
    maxSpeed: number;
    ghostVerticalImpulses: number;
    tunnelingEvents: number;
    nanEvents: number;
  };
}

export interface RaceSetup {
  seed: number;
  wheelModel: WheelModel;
  builds: [CarBuild, CarBuild];
  lanes?: ['left' | 'right', 'left' | 'right'];
  maxTime?: number;
  carCount?: 1 | 2;
}

export interface TrackFrame {
  center: [number, number, number];
  tangent: [number, number, number];
  side: [number, number, number];
  normal: [number, number, number];
  bank: number;
  s: number;
}

export interface CompiledTrack {
  vertices: Float32Array;
  indices: Uint32Array;
  frames: TrackFrame[];
  length: number;
  width: number;
  wallHeight: number;
  finishS: number;
  startS: number;
}

export const DEFAULT_BUILD: CarBuild = {
  body: 'gt-speedster',
  chassis: 'zamak-standard',
  wheels: 'rubber-balanced',
  wing: 'ducktail-medium',
  weight: 'center'
};
