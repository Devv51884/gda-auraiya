# GTA Auraiya — 3D Open World

A playable 3D open-world prototype set in **Auraiya, Uttar Pradesh, India**, built with Three.js, Vite, JavaScript ES Modules, Rapier.js physics (`@dimforge/rapier3d-compat`), and Leaflet-ready architecture.

## Milestone 1 Features (Implemented)

- **Three.js 3D Engine:** Procedural sky dome shader, environment reflections (`PMREMGenerator`), dynamic sun shadows, atmospheric fog, and live `Low` / `Medium` / `High` graphics presets saved to `LocalStorage`.
- **Starter Auraiya Sector (`26.4660°N, 79.5125°E`):** Subhash Chowk roundabout monument, NH-19 4-lane corridor with median dividers & green highway gantries, Dibiyapur / Station Road, Sadar Bazaar loop, sidewalks, zebra crossings, animated traffic signals, streetlights, shade trees, chai stall, and Indian-style shops with rolling shutters & signage.
- **Rapier.js Physics:** 112 static colliders and a `KinematicCharacterController` with autostep, ground snapping, coyote time, jump gravity, and camera wall-occlusion raycasts.
- **Third-Person Player & Follow Camera:** Articulated character with procedural idle/walk/run/jump animations and smooth orbit follow camera (Pointer Lock + mouse drag + touch swipe).
- **UI & Cross-Platform Controls:** Loading screen, Main Menu over live 3D orbit, real-time top-down Minimap with WGS84 coordinates, Wallet (`₹ 1,500`), contextual interaction markers (`E`), Pause Menu, Settings & Controls modals, and responsive Mobile Touch Controls (virtual joystick, camera swipe zone, `RUN`, `USE`, `JUMP`).
- **PWA Foundation:** `manifest.webmanifest` and offline-friendly asset setup.

## Milestone 2 Features (Implemented)

- **Fixed Third-Person Camera:** Proper behind-player spawn alignment, separate XZ vs vertical jump damping, 5-probe Rapier wall collision avoidance (`collider.handle` filtering), clamped PC mouse & mobile touch sensitivity, smooth walk ↔ drive transitions (`6.0m` ↔ `8.6m`), subtle speed FOV kick, and gentle auto-chase alignment behind the moving vehicle.
- **Playable Vehicle (`UP 79 GT`):** Metallic crimson compact SUV/hatchback parked on NH-19 (`22.5, 5.0`) with Rapier kinematic cuboid collision & sliding, bicycle steering physics, acceleration/braking/reverse/handbrake, rolling & steering wheels, subtle body pitch/roll, glowing brake/reverse lights, and safe door-side exit raycast check.
- **Dual Mobile Controls (POCO X6 5G Landscape Optimized):** Automatically switches between Walking (joystick, `RUN`, `JUMP`, `USE`) and Driving (multi-touch `◀`, `▶`, `GAS`, `BRK`, `REV`, `EXIT`) with non-overlapping speedometer HUD (`KM/H`, gear `P/R/D`).
- **Updated Minimap:** Shows live parked/driven vehicle icon and smoothly zooms out while driving.

## Milestone 3 Features (Implemented)

- **Real OpenStreetMap Auraiya Data (`src/world/osm/auraiyaOsmData.json`):** Compact **25.9 kB** offline-bundled snapshot fetched from OpenStreetMap (Overpass API `0.7.62.4` + Nominatim, `2026-12-29T19:44:50Z`), containing **74 real highway polylines** (`NH-19` trunk, `SH-21` primary, tertiary, residential), **3 real OSM building footprints**, **3 verified healthcare amenities** (`District Hospital`, `District Hospital Blood Bank - Auriya`, `Arya physiotherapy clinic`), and simplified **regional NH-19 + Yamuna River** corridors.
- **Chunk-Based World Streaming & LOD (`src/world/ChunkManager.js`):** 180m × 180m chunk grid (`106` indexed chunks) across `2.4 km × 1.92 km` centered on Auraiya. On `LOW` preset (default on Android/POCO X6 5G), at most `3×3 = 9` chunks stay loaded; on `MEDIUM`/`HIGH`, `5×5` chunks load with an outer LOD-low shell ring. Rapier static colliders activate dynamically only inside the immediate `3×3` ring and unload cleanly beyond it.
- **Open Subhash Chowk Gateways:** Replaced the old tight `±160m` walls with 4 open regional link gateways connecting directly onto the real OSM Auraiya street network.
- **Small-Town UP Environment:** Extruded real OSM building footprints, white/teal healthcare landmarks, plus clearly tagged procedural placeholder houses, commercial shop rows, 2 highway petrol stations (`NH-19` & `SH-21`), bus stops, public parking bays, median dividers, streetlights, direction road signs, and neem/peepal trees — batched with `InstancedMesh` and shared materials.
- **Upgraded Minimap & Map Modal:** Minimap renders real OSM roads, footprints, amenities (`H`), petrol stations (`F`), bus stops (`B`), parking (`P`), zoom scale pill, and interactive **`+`/`-` zoom controls** (`58m` to `1.2km`). The new **MAP** modal uses Font Awesome Free icons (zero emojis) and shows a live SVG regional overview (`NH-19`, `Yamuna`, `Auraiya`, `Dibiyapur`, `Phaphund`, `Muradganj`, `Sarai Ajitmal`), `OSM` vs `HUB/PH` badges, verified coordinates/distances, Mission Preview (`Milestone 7`), and fast-travel `GO` buttons for playable city zones.

## Milestone 3.5 Features (Implemented)

- **Dense Textured UP City Environment:** Upgraded all expanded `ChunkManager` buildings from flat solid colors to shared procedural Indian PBR facade textures (`TextureFactory`) with ground-floor **rolling shop shutters + colored fascia bands**, **wooden residential doors + lintels + barred windows**, **middle-floor balconies**, **2nd-row mohalla residential infill**, **interlocking concrete footpaths** flanking every road, **junction zebra crossings**, extra **public parking bays**, **roadside yellow bollards**, **market chai/fruit kiosks**, and **neem/peepal shade trees**.
- **Real OSM Footprint & Pin Polish:** Fixed `ExtrudeGeometry` UV tiling on real OSM building footprints, deduplicated co-located `District Hospital` / `Blood Bank` boxes and minimap `H` pins into one clean white extruded hospital footprint crowned by a teal/red-cross rooftop beacon, and fixed `onTeleport` forwarding `yaw` so `GO` faces directly toward landmarks.
- **Hardened Player ↔ Vehicle Interaction:** Added `InputManager.resetWalkState()` (prevents `Space` handbrake from queueing a post-exit jump), `Player.resetPose()` (clears frozen mid-stride limbs on enter/exit), and 8-direction collision-checked exit placement (`2.15m` lateral clearance) preventing player/vehicle mesh overlap.
- **Optional Front / Hood Driving Camera:** Toggle smoothly between **Rear Chase** and **Front / Hood View** via **`C`** on PC or the **`CAM` (`fa-eye`)** button in the driving speedometer header.

## Milestone 4 Features (Implemented)

- **AI Indian Traffic (`src/ai/TrafficManager.js`):** Low-poly shared-material **Cars**, iconic green-yellow **Auto-Rickshaws**, commuter **Motorcycles with riders**, and blue/cream/orange **UPSRTC-style Buses** following road lanes across Subhash Chowk, Sadar Bazaar, Station Road, Dibiyapur Rd, and real OSM **NH-19** segments. Vehicles obey **live Subhash Chowk traffic signals** (stopping smoothly on red/amber), turn around intersections, brake/queue behind other vehicles and the player, gently separate on player bumps, and cull beyond `210m`.
- **Sidewalk Pedestrians & Vendors (`src/ai/PedestrianManager.js`):** Articulated walking NPCs following strict sidewalk paths (zero building walk-through), pausing politely to face the player nearby, with walk/idle animations culled beyond `95m`. Added roadside **chai wallah**, **fruit/vegetable market carts (thelas)**, and District Hospital compound pedestrians.
- **NPC Dialogue & Passenger Transport Missions (`src/missions/MissionManager.js`):** Talk (`E`/`USE`) to **Sunita** (`Hospital Drop-Off`, `+₹ 350`), **Vikram** (`Clinic Express Ride`, `+₹ 280`), **Dr. Mehta** (`Return to Subhash Chowk`, `+₹ 400`), or **Ramesh** (local chai banter). Active rides show a live distance card, pulsing 3D drop-off beacon, minimap destination marker, and save earned **Wallet `₹`** rewards to `LocalStorage`.
- **Traffic & NPC Density Setting:** `Off` / `Low` (default on Android/POCO X6 5G: `6V / 10P`) / `Medium` (`12V / 18P`) / `High` (`18V / 28P`) toggleable live in Settings, with live `AI xV yP` readout in `#hud-perf`.

## Roadmap

- **Milestone 4:** Expand real OSM chunk coverage along SH-21 & NH-19 to Dibiyapur, Phaphund, Babarpur Ajitmal, Muradganj & Yamuna riverbanks
- **Milestone 5:** Detailed Indian architecture, markets, day/night cycle, rain & weather
- **Milestone 6:** NPC pedestrians, AI traffic, motorcycles & vehicle switching
- **Milestone 7:** Delivery, racing & parking missions + rewards
- **Milestone 8:** Mobile/PC performance optimization & WASM code-splitting
- **Milestone 9:** Full save/load & offline PWA service worker

## Local Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

## Attribution

Map road geometry, building footprints (where available), District Hospital, Arya Physiotherapy Clinic, NH-19, SH-21, Yamuna River, and town anchor coordinates: **Data © OpenStreetMap contributors (ODbL 1.0)**. Phaphund town center pin cross-referenced with Census/MapsOfIndia (`26.59875°N, 79.45375°E`). The central Subhash Chowk starter hub and extra residential/shop/fuel/bus-stop structures are stylized gameplay placeholders where OSM lacks detailed footprints.

