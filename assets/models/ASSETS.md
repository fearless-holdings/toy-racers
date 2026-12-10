# Runtime vehicle asset provenance

The four runtime GLBs in `public/models/` derive from these CC0 vehicle models:

| Runtime archetype | Source model | Author/source | License | Local modification |
| --- | --- | --- | --- | --- |
| `gt-speedster.glb` | `sports-car.glb` | [grab3d.com/models/vehicles/sports-car](https://grab3d.com/models/vehicles/sports-car/), Cozy Vehicles Kit | CC0-1.0 | Runtime scale and paint tint only |
| `muscle-interceptor.glb` | `muscle-car.glb` | [grab3d.com/models/vehicles/muscle-car](https://grab3d.com/models/vehicles/muscle-car/), Cozy Cars Kit | CC0-1.0 | Runtime scale and paint tint only |
| `crawler-coupe.glb` | `suv.glb` | [grab3d.com/models/vehicles/suv](https://grab3d.com/models/vehicles/suv/), Cozy Vehicles Kit | CC0-1.0 | Runtime scale and paint tint only |
| `dart-prototype.glb` | `race-car.glb` | [grab3d.com/models/vehicles/race-car](https://grab3d.com/models/vehicles/race-car/), Cozy Boats & Aircraft Kit | CC0-1.0 | Integrated rear wing geometry removed in Blender; runtime scale and paint tint |

The unmodified source GLBs are kept in this directory. Their root-node extras record `license: CC0-1.0`, `source: grab3d.com`, triangle counts, dimensions, construction notes, and kit names. No brand or trademarked vehicle livery is present. Modular rear wings, chassis/weight parts, wheel resizing, and contact shadows are generated at runtime.
