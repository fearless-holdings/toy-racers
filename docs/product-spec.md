# Product / Software Spec Seed: Toy Racers

- **Date:** 2026-12-10

---

## Core Thesis

**Toy Racers** recreates the childhood feeling of grabbing Hot Wheels cars on a spare-room floor with a friend — except you can swap physical parts and drop them side-by-side onto a massive, dedicated hobbyist-grade sloped gravity track covered like a live TV motorsport broadcast. Every overtake, lateral bump, Turn 2 outer-wall slam, and spin emerges strictly from live, race-time rigid-body physics (gravity, mass, center of mass, friction, aerodynamics, collisions) with zero steering, zero throttle, zero RPG stat bars, and zero pre-computed outcomes. Players read the race with their own eyes, guess what went wrong, tweak parts between Best-of-3 heats on an open side-by-side workbench, and run it back. The entire build gates on proving believable miniature physics visually on Devin Cloud's NVIDIA T4 before any UI, room polish, or audio work begins.

---

## Verified Facts & Positions (`[F]`)

- **[F] Compute target:** Devin Cloud concurrent sessions + NVIDIA T4 GPU support (`https://devin.ai/blog/devin-gets-a-gpu`).
- **[F] Shared-track physical battle:** Two cars run side-by-side on a single wide sloped toy track (no lane divider), *"bumping laterally into each other and into the track sides"*, slamming outer walls on turns, spinning, and continuing to fight all the way to the finish line.
- **[F] Zero RPG spreadsheets or stat bars:** *"the races are driven and deciding by real-world physics (gravity, friction, aerodynamics, collisions, etc) the diagnostics are just guesses, and the game feels like being a kid and choosing an actual toy car to race against your friend, only you can actually swap parts of the car."*
- **[F] Live dynamic physics & organic upsets:** Races are strictly simulated live in real time — never pre-computed. Realistic physical micro-variance (drop-gate jitter + subtle track-seam bumps) gives underdogs genuine upset chances on repeat runs; exact RNG seeding stays under the hood for debugging and automated verification.
- **[F] World & visual look:** Realistic miniature toy look built cleanly in code (*Toy Story* / *Hot Wheels Unleashed* / *3DBotMaker* aesthetic) — glossy injection-molded plastic track elevated on plastic columns and ad-hoc props like stacked books inside a sunlit dedicated hobbyist spare room (*"just like a toy track that a father and son would build together in a spare room of their house if they both were very dedicated to their hobby and had significant amount of money to dispose of"*), metallic-flake diecast paint, and a shallow-DOF broadcast lens.
- **[F] Track geometry & banking:** Every track features straights and turns of varying angles, and **all turns must be banked** because *"toy cars don't have steering"* (non-steered free-rolling axles guided by gravity, banking, lateral tire friction, and outer walls).
- **[F] Car customization (v1):** Open side-by-side workbench + upfront track preview. **4 visual/physical part slots** (`Body Shell`, `Chassis / Material Weight`, `Wheels / Tires`, `Rear Wing`) **+ Front / Center / Rear clip-on weight placement**.
- **[F] Track & match loop (MVP):** **1 flagship 25–40s banked spare-room megatrack** dialed to perfection (straights, varied-angle banked turns, elevation drops, slight crests, chicanes; modular data format so future tracks plug in cleanly). **Best-of-3 heats**, **2P local hotseat + 1P vs CPU** (named toy-builder personas adapting slightly between heats), **zero mid-race player input**, alternating Left/Right starting lanes across Heats 1–2 (coin flip or winner's choice on Heat 3).
- **[F] Broadcast & audio (MVP):** Auto-directed **live TV broadcast** cameras + clean minimal motorsport HUD (positions, gap, speed); **minimal clean SFX** only (starting-gate snap, collisions/scrapes, finish chime).
- **[F] Primary engineering risk:** *"I think keeping the physics believable is going to be the hardest part, and that might require a few iterations with human visual checks until we get it right; and if we don't get it right, the rest doesn't really matter."*
- **[F] Delivery, authoring & visual constraints (2026-12-10):** **Browser-first (shareable URL)** for desktop/laptop play, **100% code-first (agent-driven)** with zero GUI editor clicks during the 11-day Devin Cloud sprint, and **High-craft PBR + bokeh** (metallic clearcoat paint, sunlit HDRI spare room, crisp shadows, shallow-DOF broadcast lens).
- **[F] Approved tech stack (`ADR-001`, 2026-12-10):** **TypeScript + Vite + Plain Three.js (`three@0.187.0` `WebGLRenderer`) + `postprocessing@6.39.6` (DOOM-2016 optical DOF bokeh) + official `jolt-physics@1.1.2` WASM (single-threaded browser + Node.js headless `wasm-compat`) + thin React/Tailwind 2D overlay (no R3F) + Native Web Audio API + Vitest + Playwright Chromium/FFmpeg on Devin Cloud NVIDIA T4.** See [docs/tech-stack-adr.md](./tech-stack-adr.md).

## Inferences (`[I]`)

- **[I]** Reference feel blends *3DBotMaker Diecast Racing League* collision energy and TV camera coverage with a sunlit, high-craft spare-room Hot Wheels megatrack.

---

## Decision Rules (`IF / THEN / EXCEPT`)

- **IF** implementing any car part or garage view **THEN** drive every behavior strictly from real physical properties (mass, 3D center of mass, inertia tensor, collider geometry, wheel radius/width/friction/restitution, aerodynamic drag/downforce) with zero synthetic RPG stat bars or hidden rubber-banding **EXCEPT** mathematically consistent global unit scaling and high-frequency substeps required for solver stability at 1:64 scale.
- **IF** calibrating outer track wall height and banking **THEN** keep normal hard side-by-side bumps and corner wall-slams contained on-track so cars spin, scrape, and recover **EXCEPT** on truly extreme high-energy collisions or unstable builds where a rare flip or fly-off triggers a real heat DNF.
- **IF** running live heats vs. automated test runs **THEN** inject realistic physical micro-variance (drop-gate jitter + subtle track-joint seam imperfections) via an explicit RNG seed so live heats stay unpredictable while any seed replays identically for debugging **EXCEPT** never inject artificial mid-race catch-up forces.
- **IF** starting cloud implementation **THEN** build and pass a bare **Physics Proof Sandbox (Gate 1)** — clearing both automated headless physics metrics and human visual approval on T4 GPU broadcast clips — **BEFORE** building garage UI polish, spare-room props, HUD, or SFX.
- **IF** automated testing shows any single part combo winning `>=90–95%` of mixed head-to-head heats **THEN** treat it as a physics/track-realism defect (too sterile, insufficient seam or collision sensitivity) and fix real track/material physics **EXCEPT** never apply artificial balance nerfs.

---

## Edge-Case Contract (Teachback Verified)

- **Given** a car flips upside-down, stalls near 0 speed for more than 3 seconds, or launches over the outer wall onto the spare-room floor **When** the other car crosses the finish line **Then** the wrecked car is scored **DNF** and the finisher wins the heat (fly-offs must remain rare).
- **Given** both cars flip, stall, or launch off the track before reaching the finish line **When** neither can finish **Then** call the heat a **No-Contest / Draw** and re-run the heat (zero points awarded for crashing slightly further down the ramp).
- **Given** two players run identical builds in identical lanes twice in live play **When** the starting gate drops **Then** real-time dynamic physics plus seeded gate/seam micro-variance produces organic, non-identical heats with genuine upset potential (while passing an explicit `--seed` reproduces the exact run for debugging).

---

## Explicit Non-Goals & Cuts (Out of MVP)

- Motorized throttle, steering, or any mid-race player input
- RPG stat bars, numerical performance scores, or spreadsheet diagnostics telling players the "optimal build"
- Pre-computed / scripted race results or hidden rubber-banding
- Post-race scrubbable replay viewer & slow-mo playback (live TV broadcast only in MVP)
- Live online networked multiplayer (local hotseat + 1P vs CPU only in v1)
- Vertical loops, corkscrews, and gap jumps
- Multiple tracks in MVP (1 flagship banked spare-room track perfected first; modular format for later tracks)
- Voice commentary, crowd hype audio, or heavy continuous foley mixing (minimal clean SFX only)

---

## Tensions (`[!]`) & Open Unknowns (`[?]`)

- **[Resolved 2026-12-10 -> ADR-001]** Engine & physics stack selected: **Three.js (`three@0.187.0`) + `postprocessing@6.39.6` + `jolt-physics@1.1.2` WASM (TS/Vite)** — see [docs/tech-stack-adr.md](./tech-stack-adr.md).
- **[?] Gate 1 wheel model empirical check:** Validate `VehicleConstraint` (`VehicleCollisionTesterCastCylinder`) vs. compound wheel-capsule + anisotropic `ContactListener` fallback on banked hairpin transitions and wall slams during Gate 1.
