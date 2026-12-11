import { compileTrack, distanceToTrackSurface, frameAt, progressAlongTrack } from './track';
import { composeCarPhysics } from './parts';
import { Rng } from './rng';
import type { CarBuild, CarState, CompiledTrack, HeatResult, RaceSetup, WheelModel } from './types';

type JoltModule = any;
type V3 = [number, number, number];

const LAYER_NON_MOVING = 0;
const LAYER_MOVING = 1;
const NUM_OBJECT_LAYERS = 2;
const FIXED_DT = 1 / 240;
const GRAVITY = 98.1;

function vec3Of(v: any): V3 {
  return [v.GetX(), v.GetY(), v.GetZ()];
}

function readVec3(v: any): V3 {
  const out = vec3Of(v);
  return out;
}

function quatOf(q: any): [number, number, number, number] {
  return [q.GetX(), q.GetY(), q.GetZ(), q.GetW()];
}

function quatFromBasis(x: V3, y: V3, z: V3): [number, number, number, number] {
  const m00 = x[0], m01 = y[0], m02 = z[0];
  const m10 = x[1], m11 = y[1], m12 = z[1];
  const m20 = x[2], m21 = y[2], m22 = z[2];
  const trace = m00 + m11 + m22;
  let qw: number, qx: number, qy: number, qz: number;
  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2;
    qw = 0.25 * s;
    qx = (m21 - m12) / s;
    qy = (m02 - m20) / s;
    qz = (m10 - m01) / s;
  } else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
    qw = (m21 - m12) / s;
    qx = 0.25 * s;
    qy = (m01 + m10) / s;
    qz = (m02 + m20) / s;
  } else if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
    qw = (m02 - m20) / s;
    qx = (m01 + m10) / s;
    qy = 0.25 * s;
    qz = (m12 + m21) / s;
  } else {
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
    qw = (m10 - m01) / s;
    qx = (m02 + m20) / s;
    qy = (m12 + m21) / s;
    qz = 0.25 * s;
  }
  return [qx, qy, qz, qw];
}

function rotateYByQuat(q: [number, number, number, number]): V3 {
  const [x, y, z, w] = q;
  return [
    2 * (x * y + w * z),
    1 - 2 * (x * x + z * z),
    2 * (y * z - w * x)
  ];
}

function setupCollisionFiltering(Jolt: JoltModule, settings: any) {
  const objectFilter = new Jolt.ObjectLayerPairFilterTable(NUM_OBJECT_LAYERS);
  objectFilter.EnableCollision(LAYER_NON_MOVING, LAYER_MOVING);
  objectFilter.EnableCollision(LAYER_MOVING, LAYER_MOVING);
  const bpNonMoving = new Jolt.BroadPhaseLayer(0);
  const bpMoving = new Jolt.BroadPhaseLayer(1);
  const bpInterface = new Jolt.BroadPhaseLayerInterfaceTable(NUM_OBJECT_LAYERS, 2);
  bpInterface.MapObjectToBroadPhaseLayer(LAYER_NON_MOVING, bpNonMoving);
  bpInterface.MapObjectToBroadPhaseLayer(LAYER_MOVING, bpMoving);
  Jolt.destroy(bpNonMoving);
  Jolt.destroy(bpMoving);
  settings.mObjectLayerPairFilter = objectFilter;
  settings.mBroadPhaseLayerInterface = bpInterface;
  settings.mObjectVsBroadPhaseLayerFilter = new Jolt.ObjectVsBroadPhaseLayerFilterTable(bpInterface, 2, objectFilter, NUM_OBJECT_LAYERS);
}

interface CarRuntime {
  id: number;
  build: CarBuild;
  lane: 'left' | 'right';
  body: any;
  constraint?: any;
  stepListener?: any;
  callbacks?: any;
  shape?: any;
  state: CarState;
  stallTime: number;
  upsideDownTime: number;
  frameHint: number;
  previousVerticalVelocity: number;
  contactCooldown: number;
  previousLateral: number | null;
}

export interface SimWorldOptions {
  seed: number;
  wheelModel: WheelModel;
  builds: [CarBuild, CarBuild];
  lanes?: ['left' | 'right', 'left' | 'right'];
  carCount?: 1 | 2;
  track?: CompiledTrack;
}

export class SimWorld {
  readonly track: CompiledTrack;
  readonly cars: CarRuntime[] = [];
  readonly wheelModel: WheelModel;
  time = 0;
  wallHits = 0;
  carContacts = 0;
  leadChanges = 0;
  ghostVerticalImpulses = 0;
  tunnelingEvents = 0;
  nanEvents = 0;
  private leader: number | null = null;
  private leadCooldown = 0;
  private Jolt: JoltModule;
  private jolt: any;
  private physicsSystem: any;
  private bodyInterface: any;
  private trackBody: any;
  private floorBody: any;
  private trackShape: any;
  private scratchForce: any;
  private scratchDown: any;
  private scratchPoint: any;
  private contactListener: any;
  private disposed = false;

  constructor(Jolt: JoltModule, options: SimWorldOptions) {
    this.Jolt = Jolt;
    this.wheelModel = options.wheelModel;
    this.track = options.track ?? compileTrack(options.seed);
    const settings = new Jolt.JoltSettings();
    setupCollisionFiltering(Jolt, settings);
    settings.mMaxWorkerThreads = 1;
    this.jolt = new Jolt.JoltInterface(settings);
    Jolt.destroy(settings);
    this.physicsSystem = this.jolt.GetPhysicsSystem();
    const gravity = new Jolt.Vec3(0, -GRAVITY, 0);
    this.physicsSystem.SetGravity(gravity);
    Jolt.destroy(gravity);
    this.bodyInterface = this.physicsSystem.GetBodyInterface();
    this.scratchForce = new Jolt.Vec3(0, 0, 0);
    this.scratchDown = new Jolt.Vec3(0, 0, 0);
    this.scratchPoint = new Jolt.RVec3(0, 0, 0);
    this.createTrackBody(options.seed);
    this.createFloorBody();
    this.createContactListener();
    const lanes = options.lanes ?? ['left', 'right'];
    const carCount = options.carCount ?? 2;
    for (let id = 0; id < carCount; id++) this.createCar(id, options.builds[id], lanes[id], options.seed);
  }

  private createTrackBody(seed: number) {
    const Jolt = this.Jolt;
    const vertices = new Jolt.VertexList();
    vertices.resize(this.track.vertices.length / 3);
    for (let i = 0; i < vertices.size(); i++) {
      const v = vertices.at(i);
      v.x = this.track.vertices[i * 3];
      v.y = this.track.vertices[i * 3 + 1];
      v.z = this.track.vertices[i * 3 + 2];
    }
    const triangles = new Jolt.IndexedTriangleList();
    triangles.resize(this.track.indices.length / 3);
    for (let i = 0; i < triangles.size(); i++) {
      const t = triangles.at(i);
      t.set_mIdx(0, this.track.indices[i * 3]);
      t.set_mIdx(1, this.track.indices[i * 3 + 1]);
      t.set_mIdx(2, this.track.indices[i * 3 + 2]);
      t.mMaterialIndex = 0;
      t.mUserData = i;
    }
    const materials = new Jolt.PhysicsMaterialList();
    const meshSettings = new Jolt.MeshShapeSettings(vertices, triangles, materials);
    meshSettings.mActiveEdgeCosThresholdAngle = Math.cos((170 * Math.PI) / 180);
    meshSettings.mBuildQuality = Jolt.MeshShapeSettings_EBuildQuality_FavorRuntimePerformance;
    const result = meshSettings.Create();
    if (!result.IsValid()) throw new Error('Track MeshShape creation failed');
    const shape = result.Get();
    shape.AddRef();
    result.Clear();
    Jolt.destroy(meshSettings);
    Jolt.destroy(vertices);
    Jolt.destroy(triangles);
    Jolt.destroy(materials);
    this.trackShape = shape;
    const pos = new Jolt.RVec3(0, 0, 0);
    const rot = new Jolt.Quat(0, 0, 0, 1);
    const bodySettings = new Jolt.BodyCreationSettings(shape, pos, rot, Jolt.EMotionType_Static, LAYER_NON_MOVING);
    bodySettings.mEnhancedInternalEdgeRemoval = true;
    bodySettings.mFriction = 0.08;
    bodySettings.mRestitution = 0.38;
    shape.Release();
    this.trackBody = this.bodyInterface.CreateBody(bodySettings);
    Jolt.destroy(bodySettings);
    Jolt.destroy(pos);
    Jolt.destroy(rot);
    this.bodyInterface.AddBody(this.trackBody.GetID(), Jolt.EActivation_Activate);
  }


  private createFloorBody() {
    const Jolt = this.Jolt;
    const half = new Jolt.Vec3(30, 0.06, 30);
    const shapeSettings = new Jolt.BoxShapeSettings(half, 0, null);
    const shapeResult = shapeSettings.Create();
    const shape = shapeResult.Get();
    shape.AddRef();
    shapeResult.Clear();
    Jolt.destroy(shapeSettings);
    Jolt.destroy(half);
    const pos = new Jolt.RVec3(0, -0.06, 0);
    const rot = new Jolt.Quat(0, 0, 0, 1);
    const bodySettings = new Jolt.BodyCreationSettings(shape, pos, rot, Jolt.EMotionType_Static, LAYER_NON_MOVING);
    bodySettings.mFriction = 0.55;
    bodySettings.mRestitution = 0.16;
    this.floorBody = this.bodyInterface.CreateBody(bodySettings);
    shape.Release();
    Jolt.destroy(bodySettings);
    Jolt.destroy(pos);
    Jolt.destroy(rot);
    this.bodyInterface.AddBody(this.floorBody.GetID(), Jolt.EActivation_Activate);
  }

  private createContactListener() {
    const Jolt = this.Jolt;
    this.contactListener = new Jolt.ContactListenerJS();
    this.contactListener.OnContactValidate = () => Jolt.ValidateResult_AcceptAllContactsForThisBodyPair;
    this.contactListener.OnContactAdded = (body1Ptr: number, body2Ptr: number) => {
      const body1 = Jolt.wrapPointer(body1Ptr, Jolt.Body);
      const body2 = Jolt.wrapPointer(body2Ptr, Jolt.Body);
      const i1 = body1.GetID().GetIndex();
      const i2 = body2.GetID().GetIndex();
      const trackIndex = this.trackBody.GetID().GetIndex();
      const floorIndex = this.floorBody.GetID().GetIndex();
      const runtime1 = this.cars.find((c) => c.body.GetID().GetIndex() === i1);
      const runtime2 = this.cars.find((c) => c.body.GetID().GetIndex() === i2);
      const car1 = !!runtime1;
      const car2 = !!runtime2;
      if (car1 && car2) {
        this.carContacts++;
      } else if ((car1 && i2 === trackIndex) || (car2 && i1 === trackIndex)) {
        this.wallHits++;
      } else if ((runtime1 && i2 === floorIndex) || (runtime2 && i1 === floorIndex)) {
        const car = runtime1 ?? runtime2;
        if (car && !car.state.finished && !car.state.dnf && this.time > 1) {
          car.state.dnf = true;
          car.state.dnfReason = 'flyoff';
        }
      }
    };
    this.contactListener.OnContactPersisted = () => {};
    this.contactListener.OnContactRemoved = () => {};
    this.physicsSystem.SetContactListener(this.contactListener);
  }

  private spawnPose(lane: 'left' | 'right', seed: number, id: number) {
    const rng = new Rng(seed + id * 7919);
    const frame = frameAt(this.track, this.track.startS + rng.range(-0.015, 0.015));
    const laneOffset = lane === 'left' ? -0.31 : 0.31;
    const lateralJitter = rng.range(-0.012, 0.012);
    const side = frame.side;
    const normal = frame.normal;
    const center = frame.center;
    const pos: V3 = [
      center[0] + side[0] * (laneOffset + lateralJitter) + normal[0] * 0.17,
      center[1] + side[1] * (laneOffset + lateralJitter) + normal[1] * 0.17,
      center[2] + side[2] * (laneOffset + lateralJitter) + normal[2] * 0.17
    ];
    const yawJitter = rng.range(-0.012, 0.012);
    const tangent = [
      frame.tangent[0] * Math.cos(yawJitter) + side[0] * Math.sin(yawJitter),
      frame.tangent[1] * Math.cos(yawJitter) + side[1] * Math.sin(yawJitter),
      frame.tangent[2] * Math.cos(yawJitter) + side[2] * Math.sin(yawJitter)
    ] as V3;
    const rotation = quatFromBasis(side, normal, tangent);
    return { pos, rotation };
  }

  private createCar(id: number, build: CarBuild, lane: 'left' | 'right', seed: number) {
    const Jolt = this.Jolt;
    const physics = composeCarPhysics(build);
    const pose = this.spawnPose(lane, seed, id);
    const half: V3 = [0.175, 0.082, 0.35];
    let shape: any;
    const createShapeWithCom = (compound: any) => {
      const offset = new Jolt.Vec3(physics.com[0], physics.com[1] - 0.025, physics.com[2]);
      const offsetSettings = new Jolt.OffsetCenterOfMassShapeSettings(offset, compound);
      const result = offsetSettings.Create();
      const created = result.Get();
      created.AddRef();
      result.Clear();
      Jolt.destroy(offsetSettings);
      Jolt.destroy(offset);
      return created;
    };
    if (this.wheelModel === 'w3') {
      const compound = new Jolt.StaticCompoundShapeSettings();
      const hullHalf = new Jolt.Vec3(...half);
      const hullSettings = new Jolt.BoxShapeSettings(hullHalf, 0.025, null);
      Jolt.destroy(hullHalf);
      const hullPos = new Jolt.Vec3(0, 0, 0);
      const hullRot = Jolt.Quat.prototype.sIdentity();
      compound.AddShape(hullPos, hullRot, hullSettings);
      Jolt.destroy(hullPos);
      Jolt.destroy(hullRot);
      const axleAxis = new Jolt.Vec3(0, 0, 1);
      const axleRot = Jolt.Quat.prototype.sRotation(axleAxis, Math.PI / 2);
      Jolt.destroy(axleAxis);
      for (const z of [-0.22, 0.22]) {
        for (const x of [-(0.115 + physics.wheelWidth * 1.5), 0.115 + physics.wheelWidth * 1.5]) {
          const wheelSettings = new Jolt.CapsuleShapeSettings(physics.wheelWidth * 0.32, physics.wheelRadius, null);
          const wheelPos = new Jolt.Vec3(x, -0.095, z);
          compound.AddShape(wheelPos, axleRot, wheelSettings);
          Jolt.destroy(wheelPos);
        }
      }
      Jolt.destroy(axleRot);
      shape = createShapeWithCom(compound);
    } else {
      const hullHalf = new Jolt.Vec3(half[0], 0.07, half[2]);
      const hullSettings = new Jolt.BoxShapeSettings(hullHalf, 0.022, null);
      Jolt.destroy(hullHalf);
      shape = createShapeWithCom(hullSettings);
    }

    const pos = new Jolt.RVec3(...pose.pos);
    const rot = new Jolt.Quat(...pose.rotation);
    const bodySettings = new Jolt.BodyCreationSettings(shape, pos, rot, Jolt.EMotionType_Dynamic, LAYER_MOVING);
    bodySettings.mMotionQuality = Jolt.EMotionQuality_LinearCast;
    bodySettings.mFriction = this.wheelModel === 'w3' ? 0.025 : 0.08;
    bodySettings.mRestitution = physics.restitution;
    bodySettings.mLinearDamping = 0.002;
    bodySettings.mAngularDamping = 0.055;
    bodySettings.mOverrideMassProperties = Jolt.EOverrideMassProperties_CalculateInertia;
    bodySettings.mMassPropertiesOverride.mMass = physics.mass;
    bodySettings.mMaxLinearVelocity = 42;
    bodySettings.mMaxAngularVelocity = 95;
    bodySettings.mAllowSleeping = false;
    shape.Release();
    const body = this.bodyInterface.CreateBody(bodySettings);
    Jolt.destroy(bodySettings);
    Jolt.destroy(pos);
    Jolt.destroy(rot);
    this.bodyInterface.AddBody(body.GetID(), Jolt.EActivation_Activate);

    const runtime: CarRuntime = {
      id,
      build,
      lane,
      body,
      shape,
      stallTime: 0,
      upsideDownTime: 0,
      frameHint: Math.round(this.track.startS / (this.track.length / Math.max(1, this.track.frames.length - 1))),
      previousVerticalVelocity: 0,
      contactCooldown: 0,
      previousLateral: null,
      state: {
        id,
        build,
        lane,
        position: pose.pos,
        rotation: pose.rotation,
        velocity: [0, 0, 0],
        speed: 0,
        progress: this.track.startS,
        finished: false,
        finishTime: null,
        dnf: false,
        dnfReason: null,
        wallHits: 0,
        carContacts: 0,
        maxSpeed: 0
      }
    };

    if (this.wheelModel === 'w2') this.attachVehicle(runtime, physics);
    this.cars.push(runtime);
  }

  private attachVehicle(car: CarRuntime, physics: ReturnType<typeof composeCarPhysics>) {
    const Jolt = this.Jolt;
    const vehicle = new Jolt.VehicleConstraintSettings();
    vehicle.mMaxPitchRollAngle = Math.PI * 0.72;
    const setVec = (target: string, x: number, y: number, z: number) => {
      const v = new Jolt.Vec3(x, y, z);
      target.split('.').reduce((obj: any, key: string, index: number, keys: string[]) => {
        if (index === keys.length - 1) obj[key] = v;
        return obj[key];
      }, vehicle);
      Jolt.destroy(v);
    };
    setVec('mUp', 0, 1, 0);
    setVec('mForward', 0, 0, 1);
    vehicle.mWheels.clear();
    const wheelX = 0.115 + physics.wheelWidth * 1.5;
    const wheelPositions: V3[] = [
      [-wheelX, -0.105, 0.22],
      [wheelX, -0.105, 0.22],
      [-wheelX, -0.105, -0.22],
      [wheelX, -0.105, -0.22]
    ];
    for (const p of wheelPositions) {
      const wheel = new Jolt.WheelSettingsWV();
      const assignWheelVec = (prop: string, x: number, y: number, z: number) => {
        const v = new Jolt.Vec3(x, y, z);
        (wheel as any)[prop] = v;
        Jolt.destroy(v);
      };
      assignWheelVec('mPosition', ...p);
      assignWheelVec('mSuspensionDirection', 0, -1, 0);
      assignWheelVec('mSteeringAxis', 0, 1, 0);
      assignWheelVec('mWheelUp', 0, 1, 0);
      assignWheelVec('mWheelForward', 0, 0, 1);
      wheel.mRadius = physics.wheelRadius;
      wheel.mWidth = physics.wheelWidth;
      wheel.mSuspensionMinLength = 0.004;
      wheel.mSuspensionMaxLength = 0.028;
      wheel.mSuspensionPreloadLength = 0.008;
      wheel.mSuspensionSpring.mFrequency = 7.5;
      wheel.mSuspensionSpring.mDamping = 0.72;
      wheel.mInertia = 0.00022;
      wheel.mAngularDamping = physics.friction > 1.0 ? 0.0028 : 0.0012;
      wheel.mMaxSteerAngle = 0;
      wheel.mMaxBrakeTorque = 0;
      wheel.mMaxHandBrakeTorque = 0;
      wheel.mLongitudinalFriction.Clear();
      wheel.mLongitudinalFriction.AddPoint(0, physics.friction * 0.035);
      wheel.mLongitudinalFriction.AddPoint(1, physics.friction * 0.043);
      wheel.mLongitudinalFriction.AddPoint(3, physics.friction * 0.055);
      wheel.mLateralFriction.Clear();
      wheel.mLateralFriction.AddPoint(0, physics.friction);
      wheel.mLateralFriction.AddPoint(1, physics.friction * 1.03);
      wheel.mLateralFriction.AddPoint(3, physics.friction * 0.94);
      vehicle.mWheels.push_back(wheel);
    }
    const controllerSettings = new Jolt.WheeledVehicleControllerSettings();
    controllerSettings.mEngine.mMaxTorque = 0;
    controllerSettings.mTransmission.mClutchStrength = 0;
    controllerSettings.mDifferentials.clear();
    vehicle.mController = controllerSettings;
    const constraint = new Jolt.VehicleConstraint(car.body, vehicle);
    Jolt.destroy(vehicle);
    constraint.SetVehicleCollisionTester(new Jolt.VehicleCollisionTesterCastCylinder(LAYER_MOVING, 0.04));
    constraint.SetNumStepsBetweenCollisionTestActive(1);
    constraint.SetNumStepsBetweenCollisionTestInactive(1);
    const callbacks = new Jolt.VehicleConstraintCallbacksJS();
    callbacks.GetCombinedFriction = (_wheelIndex: number, _direction: number, tireFriction: number, body2Ptr: number) => {
      const body2 = Jolt.wrapPointer(body2Ptr, Jolt.Body);
      return Math.sqrt(tireFriction * body2.GetFriction());
    };
    callbacks.OnPreStepCallback = () => {};
    callbacks.OnPostCollideCallback = () => {};
    callbacks.OnPostStepCallback = () => {};
    callbacks.SetVehicleConstraint(constraint);
    this.physicsSystem.AddConstraint(constraint);
    const controller = Jolt.castObject(constraint.GetController(), Jolt.WheeledVehicleController);
    controller.SetDriverInput(0, 0, 0, 0);
    const stepListener = new Jolt.VehicleConstraintStepListener(constraint);
    this.physicsSystem.AddStepListener(stepListener);
    car.constraint = constraint;
    car.stepListener = stepListener;
    car.callbacks = callbacks;
  }

  step(dt = FIXED_DT) {
    if (this.disposed) return;
    for (const car of this.cars) this.applyAero(car, dt);
    this.jolt.Step(dt, 1);
    this.time += dt;
    for (const car of this.cars) this.updateCarTelemetry(car, dt);
    const running = this.cars.filter((c) => !c.state.finished && !c.state.dnf);
    const candidates = this.cars.filter((c) => !c.state.dnf);
    if (candidates.length > 1) {
      const leaderCar = candidates.reduce((a, b) => (a.state.progress > b.state.progress ? a : b));
      const other = candidates.find((c) => c.id !== leaderCar.id);
      const margin = other ? leaderCar.state.progress - other.state.progress : Infinity;
      this.leadCooldown = Math.max(0, this.leadCooldown - dt);
      if (this.leader !== null && leaderCar.id !== this.leader && running.length > 0 && margin > 0.12 && this.leadCooldown === 0) {
        this.leadChanges++;
        this.leadCooldown = 0.75;
        this.leader = leaderCar.id;
      } else if (this.leader === null || margin > 0.12) {
        this.leader = leaderCar.id;
      }
    }
  }


  private rotateVector(q: [number, number, number, number], v: V3): V3 {
    const [x, y, z, w] = q;
    const uv: V3 = [y * v[2] - z * v[1], z * v[0] - x * v[2], x * v[1] - y * v[0]];
    const uuv: V3 = [y * uv[2] - z * uv[1], z * uv[0] - x * uv[2], x * uv[1] - y * uv[0]];
    return [
      v[0] + 2 * (w * uv[0] + uuv[0]),
      v[1] + 2 * (w * uv[1] + uuv[1]),
      v[2] + 2 * (w * uv[2] + uuv[2])
    ];
  }

  private applyAero(car: CarRuntime, dt: number) {
    if (car.state.finished || car.state.dnf) return;
    const Jolt = this.Jolt;
    const physics = composeCarPhysics(car.build);
    const velocityObj = car.body.GetLinearVelocity();
    const v = readVec3(velocityObj);
    const speed = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
    if (speed > 0.05) {
      const dragMag = physics.drag * 4.0 * speed * speed;
      this.scratchForce.Set(-v[0] / speed * dragMag, -v[1] / speed * dragMag, -v[2] / speed * dragMag);
      car.body.AddForce(this.scratchForce);
      const frame = frameAt(this.track, car.state.progress);
      const downMag = physics.downforce * 30.0 * speed * speed;
      this.scratchDown.Set(-frame.normal[0] * downMag, -frame.normal[1] * downMag, -frame.normal[2] * downMag);
      const rotObj = car.body.GetRotation();
      const q = quatOf(rotObj);
      const rear = this.rotateVector(q, [0, 0.02, -0.25]);
      const cp = car.state.position;
      this.scratchPoint.Set(cp[0] + rear[0], cp[1] + rear[1], cp[2] + rear[2]);
      car.body.AddForce(this.scratchDown, this.scratchPoint);
    }
    if (this.wheelModel === 'w3' && speed > 0.05) {
      const rr = physics.friction * 0.0035 * speed * physics.mass * GRAVITY * dt;
      car.body.AddImpulse(this.scratchForce.Set(-v[0] / speed * rr, -v[1] / speed * rr, -v[2] / speed * rr));
    }
  }

  private updateCarTelemetry(car: CarRuntime, dt: number) {
    const Jolt = this.Jolt;
    const posObj = car.body.GetPosition();
    const rotObj = car.body.GetRotation();
    const velObj = car.body.GetLinearVelocity();
    const p = vec3Of(posObj);
    const q = quatOf(rotObj);
    const v = vec3Of(velObj);
    if (!car.state.finished && !car.state.dnf && (!Number.isFinite(p[0] + p[1] + p[2] + v[0] + v[1] + v[2]) || lenSq(p) > 10000)) {
      this.nanEvents++;
      car.state.dnf = true;
      car.state.dnfReason = 'flyoff';
    }
    const speed = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
    const progress = this.localProgress(car, p);
    car.state.position = p;
    car.state.rotation = q;
    car.state.velocity = v;
    car.state.speed = speed;
    if (!car.state.finished && !car.state.dnf) car.state.maxSpeed = Math.max(car.state.maxSpeed, speed);
    car.state.progress = Math.max(car.state.progress, progress);

    const nearest = frameAt(this.track, progress);
    const lateral = (p[0] - nearest.center[0]) * nearest.side[0] + (p[1] - nearest.center[1]) * nearest.side[1] + (p[2] - nearest.center[2]) * nearest.side[2];
    const inner = this.track.width * 0.5;
    const outer = inner + 0.16;
    const previous = car.previousLateral;
    if (previous !== null && Math.abs(previous) < inner && Math.abs(lateral) > outer && Math.sign(lateral) === Math.sign(previous)) this.tunnelingEvents++;
    car.previousLateral = lateral;

    const verticalAcc = Math.abs(v[1] - car.previousVerticalVelocity) / dt;
    if (speed < 2.2 && verticalAcc > 260 && this.time > 1.2) this.ghostVerticalImpulses++;
    car.previousVerticalVelocity = v[1];

    if (!car.state.finished && !car.state.dnf) {
      if (progress >= this.track.finishS) {
        car.state.finished = true;
        car.state.finishTime = this.time;
        this.bodyInterface.SetMotionType(car.body.GetID(), Jolt.EMotionType_Static, Jolt.EActivation_DontActivate);
      } else if (this.time > 2.0) {
        const up = rotateYByQuat(q);
        const distance = distanceToTrackSurface(this.track, p);
        if (up[1] < -0.15) car.upsideDownTime += dt; else car.upsideDownTime = 0;
        if (speed < 0.28) car.stallTime += dt; else car.stallTime = 0;
        if (car.upsideDownTime > 3) {
          car.state.dnf = true;
          car.state.dnfReason = 'flip';
        } else if (car.stallTime > 3) {
          car.state.dnf = true;
          car.state.dnfReason = 'stall';
        } else if (distance > 3.8 || p[1] < -1) {
          car.state.dnf = true;
          car.state.dnfReason = 'flyoff';
        }
      }
    }
  }

  private localProgress(car: CarRuntime, p: V3): number {
    const frames = this.track.frames;
    const centerIndex = Math.max(0, Math.min(frames.length - 1, car.frameHint));
    let bestIndex = centerIndex;
    let bestD = Infinity;
    for (let i = Math.max(0, centerIndex - 4); i <= Math.min(frames.length - 1, centerIndex + 10); i++) {
      const c = frames[i].center;
      const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
      if (d < bestD) {
        bestD = d;
        bestIndex = i;
      }
    }
    if (bestD > 12) return progressAlongTrack(this.track, p);
    car.frameHint = bestIndex;
    return frames[bestIndex].s;
  }

  isDone(maxTime = 50): boolean {
    if (this.time >= maxTime) return true;
    const states = this.cars.map((c) => c.state);
    const finished = states.filter((s) => s.finished).length;
    const dnf = states.filter((s) => s.dnf).length;
    if (finished + dnf === states.length) return true;
    return finished > 0 && this.time > Math.max(...states.map((s) => s.finishTime ?? 0)) + 5;
  }

  result(): HeatResult {
    const states = this.cars.map((c) => ({ ...c.state }));
    for (const state of states) {
      if (!state.finished && !state.dnf) {
        state.dnf = true;
        state.dnfReason = 'timeout';
      }
    }
    const finishers = states.filter((s) => s.finished).sort((a, b) => (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity));
    const winner = finishers.length ? finishers[0].id : null;
    return {
      seed: 0,
      wheelModel: this.wheelModel,
      duration: this.time,
      winner,
      noContest: winner === null,
      cars: states,
      events: {
        wallHits: this.wallHits,
        carContacts: this.carContacts,
        leadChanges: this.leadChanges,
        flyoffs: states.filter((s) => s.dnfReason === 'flyoff').length,
        maxSpeed: Math.max(...states.map((s) => s.maxSpeed)),
        ghostVerticalImpulses: this.ghostVerticalImpulses,
        tunnelingEvents: this.tunnelingEvents,
        nanEvents: this.nanEvents
      }
    };
  }

  dispose() {
    if (this.disposed) return;
    const Jolt = this.Jolt;
    for (const car of this.cars) {
      if (car.stepListener) {
        this.physicsSystem.RemoveStepListener(car.stepListener);
        Jolt.destroy(car.stepListener);
      }
      if (car.constraint) {
        this.physicsSystem.RemoveConstraint(car.constraint);
      }
      if (car.callbacks) Jolt.destroy(car.callbacks);
      const id = car.body.GetID();
      this.bodyInterface.RemoveBody(id);
      this.bodyInterface.DestroyBody(id);
    }
    if (this.trackBody) {
      const id = this.trackBody.GetID();
      this.bodyInterface.RemoveBody(id);
      this.bodyInterface.DestroyBody(id);
    }
    if (this.floorBody) {
      const id = this.floorBody.GetID();
      this.bodyInterface.RemoveBody(id);
      this.bodyInterface.DestroyBody(id);
    }
    if (this.contactListener) Jolt.destroy(this.contactListener);
    Jolt.destroy(this.scratchForce);
    Jolt.destroy(this.scratchDown);
    Jolt.destroy(this.scratchPoint);
    Jolt.destroy(this.jolt);
    this.disposed = true;
  }
}

function lenSq(v: V3): number {
  return v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
}

export async function runHeat(createJolt: () => Promise<JoltModule>, setup: RaceSetup): Promise<HeatResult> {
  const Jolt = await createJolt();
  const world = new SimWorld(Jolt, setup);
  const maxTime = setup.maxTime ?? 50;
  try {
    let steps = 0;
    while (!world.isDone(maxTime)) {
      world.step(FIXED_DT);
      steps++;
      if (steps % 2400 === 0) await new Promise<void>((resolve) => setImmediate(resolve));
    }
    const result = world.result();
    result.seed = setup.seed;
    return result;
  } finally {
    world.dispose();
  }
}
