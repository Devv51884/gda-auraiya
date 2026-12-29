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

## Roadmap

- **Milestone 3:** Motorcycles, additional cars & vehicle switching
- **Milestone 4:** Real OpenStreetMap road/building ingestion & chunk streaming (Auraiya, Dibiyapur, Phaphund, Babarpur Ajitmal, Muradganj, NH-19, Yamuna surroundings)
- **Milestone 5:** Detailed Indian architecture, markets, day/night cycle, rain & weather
- **Milestone 6:** NPC pedestrians & AI traffic
- **Milestone 7:** Delivery, racing & parking missions + rewards
- **Milestone 8:** Mobile/PC performance optimization & code-splitting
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

Geographical origin anchored at Auraiya, Uttar Pradesh, India (`26.4660°N, 79.5125°E`). Planned live map ingestion uses data from **© OpenStreetMap contributors**.
