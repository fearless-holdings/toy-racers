import type { CarBuild, CarPhysics, PartArchetype } from './types';

export const BODY_SHELLS: readonly PartArchetype[] = [
  { id: 'gt-speedster', label: 'GT Speedster', mass: 0.28, drag: 0.010, downforce: 0.006, friction: 0.32, restitution: 0.20, wheelRadius: 0, wheelWidth: 0, comShift: [0, 0.005, -0.01], visual: { color: 0xd93636, roughness: 0.22, metalness: 0.58, shape: 'speedster' } },
  { id: 'muscle-interceptor', label: 'Muscle Interceptor', mass: 0.36, drag: 0.014, downforce: 0.002, friction: 0.38, restitution: 0.24, wheelRadius: 0, wheelWidth: 0, comShift: [0, 0.015, 0.025], visual: { color: 0x2459c9, roughness: 0.28, metalness: 0.52, shape: 'muscle' } },
  { id: 'crawler-coupe', label: 'Crawler Coupe', mass: 0.33, drag: 0.016, downforce: 0.001, friction: 0.42, restitution: 0.28, wheelRadius: 0, wheelWidth: 0, comShift: [0, 0.038, 0], visual: { color: 0x28a05a, roughness: 0.38, metalness: 0.38, shape: 'crawler' } },
  { id: 'dart-prototype', label: 'Dart Prototype', mass: 0.24, drag: 0.008, downforce: 0.008, friction: 0.30, restitution: 0.17, wheelRadius: 0, wheelWidth: 0, comShift: [0, -0.002, -0.025], visual: { color: 0xf2b632, roughness: 0.18, metalness: 0.66, shape: 'dart' } }
];

export const CHASSIS: readonly PartArchetype[] = [
  { id: 'zamak-standard', label: 'Zamak Standard', mass: 0.45, drag: 0, downforce: 0, friction: 0.34, restitution: 0.18, wheelRadius: 0, wheelWidth: 0, comShift: [0, 0, 0], visual: { color: 0x777777, roughness: 0.35, metalness: 0.8, shape: 'speedster' } },
  { id: 'plastic-feather', label: 'Plastic Feather', mass: 0.24, drag: 0, downforce: 0, friction: 0.28, restitution: 0.24, wheelRadius: 0, wheelWidth: 0, comShift: [0, 0.045, 0], visual: { color: 0xdedbd2, roughness: 0.55, metalness: 0.05, shape: 'speedster' } },
  { id: 'brass-anchor', label: 'Brass Anchor', mass: 0.72, drag: 0, downforce: 0, friction: 0.38, restitution: 0.14, wheelRadius: 0, wheelWidth: 0, comShift: [0, -0.03, 0.01], visual: { color: 0xb6862c, roughness: 0.25, metalness: 0.9, shape: 'muscle' } },
  { id: 'magnesium-light', label: 'Magnesium Light', mass: 0.34, drag: 0, downforce: 0, friction: 0.31, restitution: 0.20, wheelRadius: 0, wheelWidth: 0, comShift: [0, -0.01, -0.01], visual: { color: 0xb7bec8, roughness: 0.3, metalness: 0.85, shape: 'dart' } }
];

export const WHEELS: readonly PartArchetype[] = [
  { id: 'rubber-balanced', label: 'Rubber Balanced', mass: 0.10, drag: 0.001, downforce: 0, friction: 1.15, restitution: 0.12, wheelRadius: 0.052, wheelWidth: 0.034, comShift: [0, 0, 0], visual: { color: 0x111111, roughness: 0.78, metalness: 0, shape: 'speedster' } },
  { id: 'slick-velocity', label: 'Slick Velocity', mass: 0.075, drag: 0, downforce: 0, friction: 0.88, restitution: 0.08, wheelRadius: 0.048, wheelWidth: 0.027, comShift: [0, 0, 0], visual: { color: 0x090909, roughness: 0.42, metalness: 0.05, shape: 'dart' } },
  { id: 'wide-grip', label: 'Wide Grip', mass: 0.14, drag: 0.002, downforce: 0, friction: 1.38, restitution: 0.10, wheelRadius: 0.055, wheelWidth: 0.046, comShift: [0, 0.002, 0], visual: { color: 0x171717, roughness: 0.84, metalness: 0, shape: 'crawler' } },
  { id: 'hard-roller', label: 'Hard Roller', mass: 0.06, drag: -0.0005, downforce: 0, friction: 0.38, restitution: 0.18, wheelRadius: 0.050, wheelWidth: 0.022, comShift: [0, -0.002, 0], visual: { color: 0x30343a, roughness: 0.28, metalness: 0.35, shape: 'speedster' } }
];

export const WINGS: readonly PartArchetype[] = [
  { id: 'ducktail-medium', label: 'Ducktail Medium', mass: 0.045, drag: 0.003, downforce: 0.022, friction: 0, restitution: 0, wheelRadius: 0, wheelWidth: 0, comShift: [0, 0.026, -0.09], visual: { color: 0x222831, roughness: 0.32, metalness: 0.25, shape: 'speedster' } },
  { id: 'no-wing', label: 'No Wing', mass: 0.006, drag: -0.001, downforce: 0, friction: 0, restitution: 0, wheelRadius: 0, wheelWidth: 0, comShift: [0, -0.004, 0], visual: { color: 0x111111, roughness: 0.5, metalness: 0, shape: 'dart' } },
  { id: 'big-barn-door', label: 'Big Barn Door', mass: 0.085, drag: 0.008, downforce: 0.045, friction: 0, restitution: 0, wheelRadius: 0, wheelWidth: 0, comShift: [0, 0.055, -0.11], visual: { color: 0x101820, roughness: 0.28, metalness: 0.4, shape: 'muscle' } },
  { id: 'split-racer', label: 'Split Racer', mass: 0.055, drag: 0.004, downforce: 0.032, friction: 0, restitution: 0, wheelRadius: 0, wheelWidth: 0, comShift: [0, 0.034, -0.08], visual: { color: 0x2c3238, roughness: 0.24, metalness: 0.55, shape: 'dart' } }
];

const all = new Map<string, PartArchetype>();
for (const group of [BODY_SHELLS, CHASSIS, WHEELS, WINGS]) for (const part of group) all.set(part.id, part);

export function getPart(id: string): PartArchetype {
  const part = all.get(id);
  if (!part) throw new Error(`Unknown part: ${id}`);
  return part;
}

export function composeCarPhysics(build: CarBuild): CarPhysics {
  const body = getPart(build.body);
  const chassis = getPart(build.chassis);
  const wheels = getPart(build.wheels);
  const wing = getPart(build.wing);
  const weightMass = 0.18;
  const weightZ = build.weight === 'front' ? 0.27 : build.weight === 'rear' ? -0.27 : 0;
  const mass = body.mass + chassis.mass + wheels.mass + wing.mass + weightMass;
  const com: [number, number, number] = [0, 0, 0];
  for (const part of [body, chassis, wheels, wing]) {
    com[0] += part.comShift[0] * part.mass;
    com[1] += part.comShift[1] * part.mass;
    com[2] += part.comShift[2] * part.mass;
  }
  com[2] += weightZ * weightMass;
  com[1] += -0.006 * weightMass;
  com[0] /= mass;
  com[1] /= mass;
  com[2] /= mass;
  return {
    mass,
    drag: Math.max(0.0015, body.drag + wheels.drag + wing.drag),
    downforce: Math.max(0, body.downforce + wing.downforce),
    friction: wheels.friction * 0.42,
    restitution: Math.min(0.42, 0.12 + (body.restitution * body.mass + chassis.restitution * chassis.mass + wheels.restitution * wheels.mass) / Math.max(0.001, body.mass + chassis.mass + wheels.mass)),
    wheelRadius: wheels.wheelRadius,
    wheelWidth: wheels.wheelWidth,
    com
  };
}

export function buildLabel(build: CarBuild): string {
  return [build.body, build.chassis, build.wheels, build.wing, build.weight].join('/');
}
