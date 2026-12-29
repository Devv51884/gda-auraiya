# GTA Auraiya — 3D Open World

A playable 3D open-world prototype set in **Auraiya, Uttar Pradesh, India**, built with Three.js, Vite, JavaScript ES Modules, Rapier.js physics (`@dimforge/rapier3d-compat`), and Leaflet-ready architecture.

## Milestone 1 Features (Implemented)

- **Three.js 3D Engine:** Procedural sky dome shader, environment reflections (`PMREMGenerator`), dynamic sun shadows, atmospheric fog, and live `Low` / `Medium` / `High` graphics presets saved to `LocalStorage`.
- **Starter Auraiya Sector (`26.4660°N, 79.5125°E`):** Subhash Chowk roundabout monument, NH-19 4-lane corridor with median dividers & green highway gantries, Dibiyapur / Station Road, Sadar Bazaar loop, sidewalks, zebra crossings, animated traffic signals, streetlights, shade trees, chai stall, and Indian-style shops with rolling shutters & signage.
- **Rapier.js Physics:** 112 static colliders and a `KinematicCharacterController` with autostep, ground snapping, coyote time, jump gravity, and camera wall-occlusion raycasts.
- **Third-Person Player & Follow Camera:** Articulated character with procedural idle/walk/run/jump animations and smooth orbit follow camera (Pointer Lock + mouse drag + touch swipe).
- **UI & Cross-Platform Controls:** Loading screen, Main Menu over live 3D orbit, real-time top-down Minimap with WGS84 coordinates, Wallet (`₹ 1,500`), contextual interaction markers (`E`), Pause Menu, Settings & Controls modals, and responsive Mobile Touch Controls (virtual joystick, camera swipe zone, `RUN`, `USE`, `JUMP`).
- **PWA Foundation:** `manifest.webmanifest` and offline-friendly asset setup.

## Roadmap

- **Milestone 2:** Upgraded player animations & physics interactions
- **Milestone 3:** Cars & motorcycles driving physics, enter/exit, speedometer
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
