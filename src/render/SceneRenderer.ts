import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BloomEffect,
  DepthOfFieldEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
  SMAAEffect,
  ToneMappingEffect,
  ToneMappingMode
} from 'postprocessing';
import { frameAt } from '../sim/track';
import type { CarState, CompiledTrack } from '../sim/types';
import { createTrackGeometry, createTrackMesh } from './trackVisual';
import { createRoom } from './room';
import { createCarVisual, disposeCarVisual, updateCarVisual, type CarVisual } from './carVisual';

export class SceneRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly composer: EffectComposer;
  track: CompiledTrack;
  private cars: CarVisual[] = [];
  private trackMesh: THREE.Mesh;
  private carGroup = new THREE.Group();
  private dof: DepthOfFieldEffect;
  private timer = new THREE.Timer();
  private cameraPos = new THREE.Vector3(0, 11, -31);
  private cameraFocus = new THREE.Vector3(0, 5, -12);
  private lastCut = -10;
  private cameraMode = 0;
  private elapsed = 0;
  private sun: THREE.DirectionalLight;
  private gatePivot: THREE.Group | null = null;
  private gateOpen = 0;
  private lowFx = new URLSearchParams(window.location.search).has('lowfx');

  constructor(canvas: HTMLCanvasElement, track: CompiledTrack) {
    this.track = track;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(this.lowFx ? 1 : Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x201812);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.72;

    this.camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.05, 120);
    this.camera.position.copy(this.cameraPos);
    this.camera.lookAt(this.cameraFocus);

    const hemi = new THREE.HemisphereLight(0xfff2df, 0x3d2b22, 0.9);
    this.scene.add(hemi);
    this.sun = new THREE.DirectionalLight(0xffdfb4, 3.4);
    this.sun.position.set(-17, 16, 19);
    this.sun.target.position.set(0, 2, 0);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 2;
    this.sun.shadow.camera.far = 55;
    this.sun.shadow.camera.left = -31;
    this.sun.shadow.camera.right = 31;
    this.sun.shadow.camera.top = 31;
    this.sun.shadow.camera.bottom = -31;
    this.sun.shadow.bias = -0.00012;
    this.sun.shadow.normalBias = 0.025;
    this.scene.add(this.sun, this.sun.target);

    this.scene.add(createRoom(track));
    this.trackMesh = createTrackMesh(track);
    this.scene.add(this.trackMesh);
    this.addTrackSeams(track);
    this.scene.add(this.carGroup);
    this.addStartGate(track);

    this.composer = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType });
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.dof = new DepthOfFieldEffect(this.camera, {
      focusDistance: 4,
      focusRange: 2.3,
      bokehScale: 3.0,
      resolutionScale: 0.5
    });
    const bloom = new BloomEffect({ intensity: 0.24, luminanceThreshold: 0.74, luminanceSmoothing: 0.18 });
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    const smaa = new SMAAEffect();
    this.composer.addPass(new EffectPass(this.camera, this.dof, bloom, tone, smaa));

    window.addEventListener('resize', () => this.resize());
    this.timer.connect(document);
    Object.assign(window, { renderer: this.renderer, scene: this.scene });
  }



  private addTrackSeams(track: CompiledTrack) {
    const group = new THREE.Group();
    const seamGeometry = new THREE.BoxGeometry(1.28, 0.0025, 0.014);
    const seamMaterial = new THREE.MeshStandardMaterial({ color: 0xd95516, roughness: 0.42, metalness: 0.02 });
    const clipGeometry = new THREE.BoxGeometry(0.13, 0.055, 0.08);
    const clipMaterial = new THREE.MeshPhysicalMaterial({ color: 0xff7c1f, roughness: 0.34, clearcoat: 0.45 });
    let index = 0;
    for (let s = 3.1; s < track.finishS - 1.2; s += 2.75) {
      const frame = frameAt(track, s);
      const basis = new THREE.Matrix4().makeBasis(
        new THREE.Vector3(...frame.side),
        new THREE.Vector3(...frame.normal),
        new THREE.Vector3(...frame.tangent)
      );
      const seam = new THREE.Mesh(seamGeometry, seamMaterial);
      seam.position.set(
        frame.center[0] + frame.normal[0] * 0.007,
        frame.center[1] + frame.normal[1] * 0.007,
        frame.center[2] + frame.normal[2] * 0.007
      );
      seam.quaternion.setFromRotationMatrix(basis);
      seam.castShadow = seam.receiveShadow = true;
      group.add(seam);
      if (index % 4 === 1) {
        for (const sideSign of [-1, 1]) {
          const clip = new THREE.Mesh(clipGeometry, clipMaterial);
          clip.position.copy(seam.position)
            .addScaledVector(new THREE.Vector3(...frame.side), sideSign * 0.62)
            .addScaledVector(new THREE.Vector3(...frame.normal), -0.045);
          clip.quaternion.copy(seam.quaternion);
          clip.castShadow = clip.receiveShadow = true;
          group.add(clip);
        }
      }
      index++;
    }
    this.scene.add(group);
  }

  private addStartGate(track: CompiledTrack) {
    const frame = frameAt(track, track.startS - 0.08);
    const group = new THREE.Group();
    group.position.set(
      frame.center[0] + frame.normal[0] * 0.03,
      frame.center[1] + frame.normal[1] * 0.03,
      frame.center[2] + frame.normal[2] * 0.03
    );
    const basis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(...frame.side),
      new THREE.Vector3(...frame.normal),
      new THREE.Vector3(...frame.tangent)
    );
    group.quaternion.setFromRotationMatrix(basis);
    const plastic = new THREE.MeshPhysicalMaterial({ color: 0xffc23d, roughness: 0.28, metalness: 0.05, clearcoat: 0.55 });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x28231f, roughness: 0.7 });
    for (const x of [-0.61, 0.61]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.34, 12), plastic);
      post.position.set(x, 0.17, 0);
      post.castShadow = post.receiveShadow = true;
      group.add(post);
    }
    this.gatePivot = new THREE.Group();
    this.gatePivot.position.set(0, 0.29, 0);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.045, 0.055), plastic);
    bar.castShadow = bar.receiveShadow = true;
    this.gatePivot.add(bar);
    for (const x of [-0.31, 0.31]) {
      const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.19, 0.026), rubber);
      paddle.position.set(x, -0.11, 0);
      paddle.castShadow = paddle.receiveShadow = true;
      this.gatePivot.add(paddle);
    }
    group.add(this.gatePivot);
    this.scene.add(group);
  }


  setTrack(track: CompiledTrack) {
    this.track = track;
    this.trackMesh.geometry.dispose();
    this.trackMesh.geometry = createTrackGeometry(track);
  }

  resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer.setSize(window.innerWidth, window.innerHeight);
  }

  setCars(states: CarState[]) {
    while (this.cars.length < states.length) {
      const visual = createCarVisual(states[this.cars.length].build);
      this.cars.push(visual);
      this.carGroup.add(visual.root);
    }
    for (let i = 0; i < states.length; i++) {
      const key = JSON.stringify(states[i].build);
      if (this.cars[i].buildKey !== key) {
        this.carGroup.remove(this.cars[i].root);
        disposeCarVisual(this.cars[i]);
        this.cars[i] = createCarVisual(states[i].build);
        this.carGroup.add(this.cars[i].root);
      }
      updateCarVisual(this.cars[i], states[i], 1 / 60);
    }
  }

  updateCamera(dt: number, states: CarState[], racing: boolean) {
    if (racing) this.elapsed += dt;
    const active = states.filter((s) => !s.dnf);
    const targetState = (active.length ? active : states).reduce((a, b) => (a.progress > b.progress ? a : b), states[0]);
    if (!targetState) return;
    const target = new THREE.Vector3(...targetState.position);
    let cameraProgress = targetState.progress;
    let cameraSpread = 0;
    const candidates = active.length ? active : states;
    if (racing && candidates.length > 1) {
      const ordered = [...candidates].sort((a, b) => a.progress - b.progress);
      const gap = ordered[ordered.length - 1].progress - ordered[0].progress;
      cameraSpread = gap;
      if (gap < 6) {
        target.set(0, 0, 0);
        cameraProgress = 0;
        for (const car of candidates) {
          target.add(new THREE.Vector3(...car.position));
          cameraProgress += car.progress;
        }
        target.multiplyScalar(1 / candidates.length);
        cameraProgress /= candidates.length;
      }
    }
    const frame = frameAt(this.track, cameraProgress);
    const tangent = new THREE.Vector3(...frame.tangent);
    const side = new THREE.Vector3(...frame.side);
    const normal = new THREE.Vector3(...frame.normal);

    if (racing && this.elapsed - this.lastCut > 5.2) {
      this.cameraMode = (this.cameraMode + 1) % 4;
      this.lastCut = this.elapsed;
      this.cameraPos.copy(this.computeCameraPosition(this.cameraMode, target, tangent, side, normal, cameraProgress, cameraSpread));
      this.cameraFocus.copy(target).addScaledVector(tangent, 0.55);
    }
    const desired = racing
      ? this.computeCameraPosition(this.cameraMode, target, tangent, side, normal, cameraProgress, cameraSpread)
      : new THREE.Vector3(-29, 20, -32);
    const focusGoal = racing ? target.clone().addScaledVector(tangent, 0.55) : new THREE.Vector3(0, 4.2, 0);
    if (racing) focusGoal.y = Math.min(focusGoal.y, desired.y - 0.2);
    const rate = this.cameraMode === 1 ? 7.5 : 5.2;
    const blend = 1 - Math.exp(-rate * dt);
    this.cameraPos.lerp(desired, blend);
    this.cameraFocus.lerp(focusGoal, 1 - Math.exp(-11 * dt));
    this.camera.position.copy(this.cameraPos);
    this.camera.lookAt(this.cameraFocus);
    this.dof.target = racing ? target : new THREE.Vector3(0, 4.2, 0);

    this.sun.position.copy(target).add(new THREE.Vector3(-15, 15, 18));
    this.sun.target.position.copy(target);
  }

  private computeCameraPosition(mode: number, target: THREE.Vector3, tangent: THREE.Vector3, side: THREE.Vector3, normal: THREE.Vector3, progress: number, spread = 0) {
    const out = target.clone();
    const scale = 1 + Math.min(0.65, spread * 0.12);
    if (mode === 0) out.addScaledVector(tangent, -2.05 * scale).addScaledVector(side, 0.62 * scale).addScaledVector(normal, 0.52 * scale);
    else if (mode === 1) {
      const ahead = frameAt(this.track, Math.min(this.track.finishS, progress + 3.6 + spread * 0.45));
      out.set(...ahead.center).addScaledVector(side, 1.82 * scale).addScaledVector(normal, 0.54 * scale);
    } else if (mode === 2) out.addScaledVector(normal, 3.15 * scale).addScaledVector(side, 1.05 * scale).addScaledVector(tangent, -0.65 * scale);
    else {
      const fixed = frameAt(this.track, Math.min(this.track.finishS, progress + 5.2 + spread * 0.5));
      out.set(...fixed.center).addScaledVector(side, -1.85 * scale).addScaledVector(normal, 0.46 * scale);
    }
    out.y = Math.max(out.y, 0.35);
    return out;
  }

  render(dt: number | undefined, states: CarState[], racing: boolean) {
    if (dt === undefined) {
      this.timer.update();
      dt = Math.min(Math.max(this.timer.getDelta(), 0), 0.1);
    }
    this.setCars(states);
    this.updateCamera(dt, states, racing);
    this.gateOpen = Math.max(0, Math.min(1, this.gateOpen + (racing ? dt * 2.4 : -dt * 3.2)));
    if (this.gatePivot) this.gatePivot.rotation.x = -this.gateOpen * 1.22;
    if (this.lowFx) this.renderer.render(this.scene, this.camera);
    else this.composer.render(dt);
  }

  captureFrame(states: CarState[], racing: boolean) {
    this.render(1 / 60, states, racing);
  }
}
