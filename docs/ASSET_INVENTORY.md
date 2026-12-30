# GTA AURAIYA — Google Drive GLB Asset Inventory

**Source Folder:** `GTA AURAIYA – 3D GAME ASSETS` (`17g0evFbQHvGdKIIIq52BrvGp2by1v1BT`)
**Access Method:** Public shared Drive folder link (Note: `gdrive` OAuth plugin CLI was not authenticated in this session; folder is publicly readable via link). Original Drive files were **never renamed or modified**.
**Total Assets Found:** **34 GLB files** (`23` vehicles, `11` characters) — **~981 MB total raw**!

> [!WARNING]
> **Critical Mobile & GitHub Pages Constraint**
> Raw 14–91 MB GLBs cannot be loaded directly on POCO X6 5G WebGL memory or pushed to GitHub Pages (100 MB per-file hard limit). Selected gameplay assets are optimized via `@gltf-transform/cli` (`dedup` + `prune` + `simplify` + `resize 512px` + `webp`) into `public/models/`, reducing size by ~80–85% before runtime loading.

---

## 1. Characters (`PLAYER CHARACTERS` — 11 files)

| Original Filename | Drive ID | Raw Size | Opt. Size | Tris (Raw → Opt) | Rig / Skins | Embedded Anims | Integration Status |
|---|---|---:|---:|---:|---|---|---|
| `indian_male_metaverse_avatar_in_formal_dress.glb` | `1w1fjt1FgTT0yy08NZdLqsn92vIULMOYb` | 4.49 MB | **0.84 MB** | 12,954 → 12,954 | **1 (68-joint humanoid)** | 0 embedded (skeletal pose driven) | **INTEGRATED (TEST PLAYER)** (`public/models/characters/player_indian_male.glb`) |
| `player.glb` | `1cf4KxjQHkzISwnpWZMqMb4TyMDA5PMM8` | 14.13 MB | — | 237,158 | **0 (static Meshy AI mesh)** | 0 | Inspected — held back (unrigged static mesh, 18× heavier than rigged avatar) |
| `Police_npc_male1.glb` | `11m2tnc_-xOBgu9F7ARG6MzmlNzyRYdFQ` | 0.64 MB | — | 2,662 | 0 (static) | 0 | Pending (ultra-light static mesh; good for stationary guard/checkpoint) |
| `Npc_4.glb` | `1NxPoDGs7dq6cO0COmYISGPLAdQK5EZ_3` | 8.70 MB | — | Pending | Pending | Pending | Pending inspection |
| `semi_cartoon_-_indian_human_3d_character.glb` | `1WFQZHa0ks50heIfM62gngyiGYbbc_J4W` | 10.48 MB | — | 109,622 | 0 (static) | 0 | Inspected (static, unrigged) |
| `Npc_2.glb` | `1Nowu3W-l2Jr-8KOeUR-iTn4EDpAJQufb` | 38.79 MB | — | Pending | Pending | Pending | Pending (needs compression) |
| `Npc_girl_1.glb` | `1rph8EN-aWrbWc1B8SpcLrCFQgKpop7sQ` | 56.39 MB | — | Pending | Pending | Pending | Pending (needs heavy compression) |
| `police_npc_man.glb` | `1ZxW-Aur6xqfcd3mRp_H31uHfnI020p9L` | 66.50 MB | — | Pending | Pending | Pending | Pending (needs heavy compression) |
| `Npc_girl_2.glb` | `1wJD8hGfT5S_H-QKooKsambv9MIy8SDW4` | 70.14 MB | — | Pending | Pending | Pending | Pending (needs heavy compression) |
| `Npc_1.glb` | `1GciahgSAWiNWA5cyPRU25tKvVI8skgxH` | 70.37 MB | — | Pending | Pending | Pending | Pending (needs heavy compression) |
| `Npc_3.glb` | `1wB5Jc-eH_ne0f4nJKH6Vlv5yThB4CWb9` | 74.94 MB | — | Pending | Pending | Pending | Pending (needs heavy compression) |

---

## 2. Vehicles (`Cars/bikes/buses/etc` — 23 files)

| Original Filename | Drive ID | Raw Size | Opt. Size | Tris (Raw → Opt) | Wheel/Door Nodes | Orientation | Integration Status |
|---|---|---:|---:|---:|---|---|---|
| `2013_suzuki_wagonr.glb` | `1F9QK2xTGkMm4666nH_zj4lVwZE5SLAY1` | 8.01 MB | **1.41 MB** | 72,729 → 26,208 | **4 separate wheels, 4 doors, lights, bonnet, boot** | Front = `-Z` (rotated `π` in game) | **INTEGRATED (TEST CAR)** (`public/models/vehicles/suzuki_wagonr.glb`) |
| `suzuki_swift.glb` | `1oJsuGfmxwDK3J3RFtzr2nJa7zR5eboGE` | 14.88 MB | — | 424,172 | Merged by material (160 meshes, mm scale) | Needs scale+axis norm | Inspected — heavy (424K tris, no separate wheel pivots) |
| `generic_town_bus.glb` | `1EpUxmbaruzRBjqobji6-8lU6c_L-9goZ` | 3.80 MB | — | 55,527 | Pending (`KHR_materials_transmission`) | Pending | Candidate for AI bus |
| `indian_blue_bus.glb` | `19QSjuF_xNhYe9SXQ0KU3QHY6pCeMu9Sq` | 9.41 MB | — | 240,438 | Pending (`clearcoat`, `specular`) | Pending | Candidate for UPSRTC-style bus (needs heavy simplify) |
| `suzuki_gsxr_750.glb` | `1mn_QmjyVpbRX3tmlCPmt84akZl4x403D` | 2.70 MB | — | Pending | Pending | Pending | Candidate for AI bike |
| `2021_bmw_m3_g80.glb` | `1MQXj52ExOMa5RADD3F3_nRn87aMMED9s` | 2.97 MB | — | Pending | Pending | Pending | Pending |
| `2021_bmw_i4_m50_xdrive_g26.glb` | `1itwv2gLjhwyCLvO_ozgcYtB_gxyiAeg6` | 3.44 MB | — | Pending | Pending | Pending | Pending |
| `tesla_cybertruck_foundation_series_2024.glb` | `1Q6uJz4rdcp1G6_oFKFQZ5Q34UIUwyQqB` | 12.04 MB | — | Pending | Pending | Pending | Pending |
| `suzuki_gsx_750_bike_3d_model.glb` | `1uzaM-knG5zar0hg0kLsXLRF5RGCZuLpJ` | 14.71 MB | — | Pending | Pending | Pending | Pending |
| `2024_gazel_next_ambulance.glb` | `1nx1-bh4N5uP6fEL9oGeenky3q4goIUuU` | 17.92 MB | — | Pending | Pending | Pending | Good for District Hospital parked ambulance |
| `2024__mercedes-benz_a_200_l.glb` | `1J-YB7rMqZuYXT1XT6mm1pL3FzoIXjGZc` | 20.33 MB | — | Pending | Pending | Pending | Pending |
| `toyota_land_cruiser.glb` | `1Ttv5Gu9BV_a1tpJyugCGstkP60xEHv9I` | 20.52 MB | — | Pending | Pending | Pending | Pending |
| `2020_maruti_suzuki_alto_800.glb` | `1astIuwfqRdHBTYcb6_KvoXDbOu6uykJU` | 23.07 MB | — | Pending | Pending | Pending | High priority Indian street car |
| `2016_maruti_suzuki_alto_k10.glb` | `1KDUn8jEYw2hHfk7aonyWZybTu7yrgn4C` | 26.31 MB | — | Pending | Pending | Pending | High priority Indian street car |
| `2022_maruti_suzuki_vitara_brezza.glb` | `1viHedU8tk7gGhGUp95aPZYvIJxiiWQgM` | 26.88 MB | — | Pending | Pending | Pending | High priority Indian SUV |
| `scania_touring_2026.glb` | `1YjyIewEzM3pAAj_ZgxWVGDDiGhApjQcC` | 34.05 MB | — | Pending | Pending | Pending | Pending |
| `2021_suzuki_ciaz.glb` | `1Rasr4ufnfGLDFdZpd1LIWJCCcq2K879f` | 36.53 MB | — | Pending | Pending | Pending | Pending |
| `suzuki_skywave.glb` | `1AFcvSY-106aDJBQbn-cHwYKUoM4Wsk1C` | 38.13 MB | — | Pending | Pending | Pending | Scooter candidate (needs heavy simplify) |
| `2022_suzuki_ertiga.glb` | `14GrGRqo8-NRXsMwgHRjRZGiBcdWO0gtJ` | 39.07 MB | — | Pending | Pending | Pending | High priority Indian MPV |
| `2024_maruti_suzuki_eeco.glb` | `1FV6Cw0wNG84lJJGrRxxuaB15884GqBx6` | 42.11 MB | — | Pending | Pending | Pending | High priority Indian van |
| `2023_suzuki_jimny_sierra.glb` | `1j3DJqmThge63zLFPgqsyavFwEPKR_xx-` | 45.41 MB | — | Pending | Pending | Pending | Pending |
| `maruti_suzuki_xl6.glb` | `1qOnwfM5nKSccZ7r7akKKv1mf25dSn5yt` | 53.29 MB | — | Pending | Pending | Pending | Pending |
| `toyota_bus_algerian.glb` | `1xaDBWLralyl7lYbCkqsl-68aUWGVf47p` | 91.15 MB | — | Pending | Pending | Pending | Pending (heaviest asset — requires aggressive optimization) |

---

## 3. Missing Asset Categories (Not Present in Drive)
- **Auto-rickshaws / E-rickshaws** (currently procedural low-poly in `TrafficManager.js`)
- **Indian Buildings & Shops** (currently procedural PBR facades in `WorldBuilder.js` / `ChunkManager.js`)
- **Trees / Vegetation** (currently `InstancedMesh` trees)
- **Roadside Environmental Objects** (electric poles, wires, streetlights, fruit carts / thelas, signboards)

---

## 4. Reference Photos Analyzed (User-Provided, 10 Screenshots)
Used strictly as **architectural/environmental reference** for original 3D geometry (never scraped/redistributed as textures):
1. **Devkali Mandir (3 photos):** White marble pillared mandapa with dome & saffron flag, stainless steel queue railings, red dome with gold Om symbol on checkered marble courtyard, grand colorful gateway (peach/yellow/pink/teal arch, gold-domed corner turret, multi-finial parapet, red/white/green queue barriers).
2. **Shri Sevadas Porwal Marg (3 photos):** Service road beside concrete highway flyover retaining wall with painted panels/murals, tall streetlamp poles on deck, black-and-white curbs, overhead power poles/wires, parked motorcycles, blue tarp vendor stall, and **box culvert underpass** directly beneath the flyover.
3. **Jalaun Chauraha Flyover Junction (4 photos):** Elevated highway flyover crossing with thick cylindrical concrete piers, yellow painted header beams & civic murals (`...चौराहा औरैया`), rounded black-white pier islands, red direction board pointing toward **`देवकली मंदिर`**, iron median railings, autos, e-rickshaws, street thelas, and pedestrians.
