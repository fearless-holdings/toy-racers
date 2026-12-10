# ADR-001: Toy Racers Tech Stack & Gate 1 Architecture

- **Status:** Accepted
- **Date:** 2026-12-10
- **Related Spec:** [docs/product-spec.md](./product-spec.md)

---

## Decision

Build **Toy Racers** on a **100% code-first, browser-first TypeScript stack**:

- **Bundler & Language:** TypeScript 5.x + Vite 6.x (ESM static build, sub-second HMR)
- **3D Rendering:** Plain imperative **`three@0.187.0`** (`@types/three@0.187.0`) using **`WebGLRenderer`** + **`MeshPhysicalMaterial`** (clearcoat metallic-flake diecast paint) + HDRI IBL (`HDRLoader` / `RoomEnvironment`) + `ACESFilmicToneMapping` + moving fitted `PCFShadowMap` directional sun
- **Post-Processing:** **`postprocessing@6.39.6`** (`pmndrs`, peer dep `>=0.168.0 <0.188.0`) — `DepthOfFieldEffect` (DOOM-2016 separate near/far CoC optical bokeh dynamically focus-pulled to the active lead car) + `BloomEffect` + `ToneMappingEffect` + `SMAAEffect` in a merged `EffectPass` with `HalfFloatType` HDR buffers
- **3D Rigid-Body Physics:** Official **`jolt-physics@1.1.2`** (MIT, Jorrit Rouwe; Jolt 5.7.0 always-deterministic WASM)
  - Browser runtime: single-threaded `jolt-physics/wasm` (~1.93 MB `.wasm` + ~947 KB `.js`, ~850 KB gzipped; **no `SharedArrayBuffer` / COOP-COEP headers required**)
  - Headless test runtime: `jolt-physics/wasm-compat` running directly in Node.js (exact same WASM binary as the browser)
  - Debug build: `jolt-physics/debug-wasm-compat` for solver assertions and collider debug rendering
- **2D HUD & Workbench UI:** Thin **React 19 + Tailwind CSS** HTML/CSS overlay strictly outside the 3D render loop (**no React Three Fiber**)
- **Audio (MVP):** Native **Web Audio API** (minimal clean SFX: starting-gate snap, velocity-scaled collision/scrape clacks, finish chime)
- **3D Assets:** Procedural geometry in code for the track, support columns, props, and sunlit spare room + lightweight `.glb` models for car parts validated and Meshopt-optimized with `@gltf-transform/cli@4.5.1`
- **Verification & Devin Cloud T4 Pipeline:** **Vitest** (headless Node.js physics suite) + **Playwright Chromium** (`--headless=new --use-angle=vulkan --enable-features=Vulkan --ignore-gpu-blocklist`) + **FFmpeg** (`h264_nvenc` / `libx264`) for deterministic 60fps 1080p MP4 broadcast clips on Devin Cloud's NVIDIA T4

---

## Locked Constraints Driving This Decision

1. **Browser-first shareable URL:** Instant zero-install play on desktop/laptop browsers on any static host (Cloudflare Pages, Vercel, GitHub Pages, itch.io) with no COOP/COEP header barriers.
2. **100% code-first (agent-driven):** Plain-text TypeScript, modular JSON/TS track data, zero GUI editor dependency so concurrent Devin Cloud sessions can build, diff, run headless physics suites, and render T4 review clips autonomously.
3. **High-craft PBR + bokeh within ~11 days:** Realistic miniature *Toy Story* / *Hot Wheels Unleashed* / *3DBotMaker* look (metallic clearcoat paint, sunlit HDRI spare room, crisp shadows, shallow-DOF broadcast lens) without heavy native-only pipelines.
4. **Curved banked-track rigid-body stability (Primary Risk):** Live, deterministic, real-time 3D rigid-body physics with zero steering/throttle, smooth curved banked-wall collisions without polygon snagging, and reproducible `--seed` debugging.

---

## Architectural Invariants & Contracts

### 1. Strict Module Separation
```text
src/
  sim/      # Pure TS + jolt-physics ONLY (zero DOM, zero Three.js)
  render/   # Plain Three.js r187 + postprocessing@6.39.6 + TV camera director
  ui/       # Thin React + Tailwind 2D motorsport HUD & workbench overlay
  audio/    # Native Web Audio API minimal SFX mixer
```
`src/sim/` must remain 100% runnable inside plain Node.js (Vitest) so Gate 1 can execute 100+ full 30-second heats in seconds without a browser.

### 2. Dimensional Scaling & Timestep (1:64 Scale Fidelity)
- **Length scale:** `S = 10×` (`~70 mm` diecast car -> `0.70 m`, `~5 mm` wheel radius -> `0.05 m`, track width `~1.2–1.5 m`, extruded solid outer walls `>= 0.15 m` thick).
- **Time scale:** `1:1` real time.
- **Gravity:** Scaled linearly to **`g_sim = 10 × 9.81 = 98.1 m/s²`** to preserve the exact 1:64 Froude number ($\text{Fr} = v/\sqrt{gL}$) so drop times, corner centripetal forces, and wall bounces feel snappy and miniature rather than slow-motion full-scale.
- **Mass scale:** Normalized around `1.0 kg = 40 g` (chassis + weight builds stay in `0.5–2.0 kg`).
- **Fixed step & CCD:** **`240 Hz`** fixed physics step (`dt = 1/240 s`, 4 physics substeps per 60fps visual frame) + Jolt `EMotionQuality::LinearCast` CCD on dynamic car bodies + render-side transform interpolation for jitter-free broadcast cameras.

### 3. Single-Body Welded Track Mesh (Jolt Internal-Edge Invariant)
- Jolt's `BodyCreationSettings.mEnhancedInternalEdgeRemoval = true` **only resolves internal edges within a single static `Body`**. Spawning modular track pieces as separate static bodies causes ghost-collision hops at every seam.
- **Contract:** Author tracks in a clean modular spline data schema (`Straight`, `BankedTurn`, `Crest`, `Drop`, `Chicane`, `FinishZone`), then **compile the entire track into ONE welded manifold static `MeshShape` body** with adaptive curvature subdivision (~2° per turn segment), thick extruded solid walls, and small filleted floor-to-wall inner corners.
- Inject realistic toy-track snap-joint micro-variance *explicitly* via seeded seam perturbations only at intentional snap-joint locations.
- **Escape hatch:** If Gate 1 detects residual facet chatter on extreme outer-wall grinds, filter contact normals in Jolt's `ContactListener` against the exact analytical spline normal $\mathbf{n}_{spline}(s, u)$.

### 4. Non-Steered Toy Wheel & Axle Model
- **Primary (Gate 1 default — `W2`):** Jolt `VehicleConstraint` (`WheeledVehicleController` + `VehicleCollisionTesterCastCylinder`) with zero throttle, zero steering, stiff micro-travel spring (rigid wire-axle play), real wheel radius/width/inertia, and `VehicleConstraintCallbacksEm.GetCombinedFriction` for tire material differences — paired with a smooth chamfered compound rigid-body hull for car-car bumps and outer-wall slams.
- **Gate 1 A/B fallback (`W3`):** Single compound rigid body with smooth wheel-capsules + anisotropic tire-friction `ContactListener` if `VehicleConstraint` feels overly damped on sharp banking transitions.
- **Explicitly avoided (`W1`):** 4 separate rigid-body wheel cylinders on hinge joints (1:22 wheel-to-chassis mass ratio and ~700 rad/s spin destabilize constraints on wall slams).

### 5. Jolt WASM Heap Discipline
- `jolt-physics` WebIDL allocations (`new Jolt.Vec3()`, `Quat`, settings objects) live on the WASM linear heap and are not JS garbage-collected.
- **Contract:** Pre-allocate scratch vectors outside the 240 Hz step loop, destroy temporary creation objects immediately with `Jolt.destroy()`, provide `SimWorld.dispose()`, and enforce a Gate 1 Vitest regression asserting **0-byte WASM heap growth across 100 consecutive heats**.

### 6. Devin Cloud NVIDIA T4 Clip Capture Pipeline
- Mandatory preflight `gpucheck` script asserts Chromium's `UNMASKED_RENDERER_WEBGL` is NVIDIA T4 and **exits non-zero on `SwiftShader`**.
- Expose deterministic `window.__toyRacers.stepFrame(frameIndex)` stepping exact `4 × (1/240 s)` physics ticks per rendered 60fps frame, piped into `ffmpeg` (`h264_nvenc` / `libx264`) for stutter-free broadcast review MP4s.
- Fallback if headless Vulkan/EGL flags misbehave on a VM: launch Chromium against the T4 VM's active X11 desktop (`DISPLAY`) with the same capture hook.

---

## Alternatives Evaluated & Why Rejected

| Alternative | Primary Reason Rejected |
| :--- | :--- |
| **Three.js + `@dimforge/rapier3d-compat`** | Strong #2, but Rapier's vehicle controller is raycast-only (no swept cylinder wheels or tire friction combine callbacks) and had an open Node.js WASM `RuntimeError: unreachable` panic (`dimforge/rapier#1046`). |
| **Babylon.js + `@babylonjs/havok`** | Closed-source proprietary Havok WASM blob with thin Babylon-coupled API, documented Node.js headless `NullEngine` + WASM loading friction (`BabylonJS#13422`), and zero repo skill coverage. |
| **Godot 4.7 + Built-in Jolt (Web Export)** | **Fails visual hard constraint:** Web export forces the Compatibility (GLES3) renderer, where official Godot 4.7 docs confirm `CameraAttributesPhysical` DOF blur is unsupported (plus no SSR/SSAO/SDFGI), ~25–40 MB WASM overhead, and Jolt's `VehicleConstraint` is not exposed. *(Viable only if pivoting to Native Desktop Forward+.)* |
| **Bevy 0.20 + Avian3D/Rapier (WASM)** | Open Avian3D trimesh ghost-collision/bouncing bug even with `FIX_INTERNAL_EDGES` (`avianphysics/avian#705`), 10–30 MB WASM output, and slow Rust WASM release compile loops in an 11-day sprint. |
| **Unity 6.3 LTS WebGL (URP + PhysX)** | Fails 100% code-first agent workflow (`.unity` scenes, `.meta`/GUIDs, Editor/license overhead in headless Linux VMs, slow IL2CPP WebGL builds). |
| **Unreal Engine 5.8** | Disqualified — official HTML5/Web export removed in UE5. |
| **Three.js `WebGPURenderer` (Day 1)** | Deferred in favor of `WebGLRenderer` + `postprocessing@6.39.6` for guaranteed cross-browser + headless Linux T4 ANGLE/Vulkan reliability and exact alignment with repo skills. Standard/Physical materials keep a clean post-MVP upgrade path. |

---

## Falsifiers & Re-Evaluation Triggers

1. **Target platform flips from Browser-first to Native Desktop only** -> Re-evaluate **Godot 4.7 Forward+ (Vulkan/Metal + Jolt)**.
2. **Gate 1 visual review shows `W2` (`VehicleConstraint`) feels overly damped/springy on steep banked transitions** -> Switch wheel model to `W3` inside Jolt (keep stack).
3. **Gate 1 headless spike detector finds spurious longitudinal impulses on smooth banked walls** -> Enable analytical spline-normal contact filtering in Jolt's `ContactListener` (keep stack).

---

## Repo Agent Skills Mapped to This Stack

When working on Toy Racers, load only the relevant verified skills from `.agents/skills/`:
- **3D Rendering & Assets:** `threejs-scene-setup`, `threejs-materials-lighting`, `threejs-gltf-loading`, `create-game-assets`
- **Physics & Camera Feel:** `physics-tuning`, `camera-systems`, `game-feel`, `performance-optimization`
- **UI, Audio & Shipping:** `game-ui-ux`, `audio-design`, `itch-publish`
