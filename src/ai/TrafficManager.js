import * as THREE from 'three';
import { TRAFFIC_DENSITY_PRESETS } from '../config/constants.js';
import { assetLoader } from '../core/AssetLoader.js';

/**
 * Closed-loop lane routes in the Subhash Chowk hub (India left-hand driving)
 * plus real OpenStreetMap NH-19 highway cruising routes.
 */
function buildHubRoutes() {
  return [
    // 1. Inner clockwise loop: Sadar Bazaar (E) -> East St (S) -> Station Rd (W) -> West St (N)
    {
      id: 'bazaar_cw',
      loop: true,
      signalChecks: [],
      pts: [
        [-56, -56], [56, -56],
        [60, -52], [60, 52],
        [56, 56], [-56, 56],
        [-60, 52], [-60, -52],
      ],
    },
    // 2. Inner counter-clockwise loop
    {
      id: 'bazaar_ccw',
      loop: true,
      signalChecks: [],
      pts: [
        [54, -52], [-54, -52],
        [-56, -50], [-56, 50],
        [-54, 52], [54, 52],
        [56, 50], [56, -50],
      ],
    },
    // 3. NH-19 Westbound (north side, left-hand? keeps clear of parked player car at (22.5,5))
    {
      id: 'nh19_west',
      loop: true,
      signalChecks: [{ axis: 'EW', x: 24, z: -5.2, dirX: -1, dirZ: 0 }],
      pts: [
        [146, -5.2], [20, -5.2], [11.5, -9.8], [0, -12.6], [-11.5, -9.8], [-20, -5.2], [-146, -5.2],
        [-146, -11.8], [-58, -54], [58, -54], [146, -11.8],
      ],
    },
    // 4. NH-19 Eastbound (south lane -> turns safely around Chowk)
    {
      id: 'nh19_east',
      loop: true,
      signalChecks: [{ axis: 'EW', x: -24, z: 5.2, dirX: 1, dirZ: 0 }],
      pts: [
        [-146, 5.2], [-20, 5.2], [-11.5, 9.8], [0, 12.6], [11.5, 9.8], [20, 5.2], [146, 5.2],
        [146, 11.8], [58, 54], [-58, 54], [-146, 11.8],
      ],
    },
    // 5. Dibiyapur Rd Northbound (east lane)
    {
      id: 'dibiyapur_north',
      loop: true,
      signalChecks: [{ axis: 'NS', x: 3.8, z: 24, dirX: 0, dirZ: -1 }],
      pts: [
        [3.8, 146], [3.8, 22], [10.4, 11.5], [12.4, 0], [10.4, -11.5], [3.8, -22], [3.8, -146],
        [58, -54], [58, 54],
      ],
    },
    // 6. Dibiyapur Rd Southbound (west lane)
    {
      id: 'dibiyapur_south',
      loop: true,
      signalChecks: [{ axis: 'NS', x: -3.8, z: -24, dirX: 0, dirZ: 1 }],
      pts: [
        [-3.8, -146], [-3.8, -22], [-10.4, -11.5], [-12.4, 0], [-10.4, 11.5], [-3.8, 22], [-3.8, 146],
        [-58, 54], [-58, -54],
      ],
    },
  ];
}

export class TrafficManager {
  constructor(scene, worldBuilder, osmData = null) {
    this.scene = scene;
    this.worldBuilder = worldBuilder;
    this.osmData = osmData;

    this.root = new THREE.Group();
    this.root.name = 'auraiya_ai_traffic';
    this.scene.add(this.root);

    this.vehicles = [];
    this.densityKey = 'low';
    this.maxActive = TRAFFIC_DENSITY_PRESETS.low.maxVehicles;
    this.activeVisibleCount = 0;

    this.routes = buildHubRoutes();
    this._addOsmHighwayRoutes();

    this._initSharedAssets();
    this._spawnPool();
    this.setDensity('low');
    this._upgradeTrafficToGlb();
  }

  _addOsmHighwayRoutes() {
    if (!this.osmData || !this.osmData.roads) return;
    // Find longest real NH-19 segments for background highway cruisers
    const nhWays = this.osmData.roads
      .filter((r) => r.ref === 'NH19' && r.pts.length >= 3)
      .sort((a, b) => b.pts.length - a.pts.length)
      .slice(0, 2);

    nhWays.forEach((w, idx) => {
      this.routes.push({
        id: `osm_nh19_${idx}`,
        loop: false,
        pingPong: true,
        signalChecks: [],
        pts: w.pts.map(([x, z]) => [x, z]),
      });
    });
  }

  _initSharedAssets() {
    this.geos = {
      box: new THREE.BoxGeometry(1, 1, 1),
      wheel: new THREE.CylinderGeometry(0.32, 0.32, 0.24, 8),
      wheelSmall: new THREE.CylinderGeometry(0.24, 0.24, 0.18, 7),
    };
    this.geos.wheel.rotateZ(Math.PI * 0.5);
    this.geos.wheelSmall.rotateZ(Math.PI * 0.5);

    this.mats = {
      tire: new THREE.MeshStandardMaterial({ color: '#17191c', roughness: 0.9 }),
      glass: new THREE.MeshStandardMaterial({ color: '#1e2f42', roughness: 0.2, metalness: 0.5 }),
      headlight: new THREE.MeshBasicMaterial({ color: '#fef9c3' }),
      taillight: new THREE.MeshBasicMaterial({ color: '#ef4444' }),
      brakeOn: new THREE.MeshBasicMaterial({ color: '#ff2222' }),
      chrome: new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.3, metalness: 0.65 }),
      autoGreen: new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.55 }),
      autoYellow: new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.5 }),
      busBlue: new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.55 }),
      busCream: new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.65 }),
      busStripe: new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.55 }),
      bikeRed: new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.4 }),
      bikeDark: new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.6 }),
      riderShirt: new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.85 }),
      riderHelmet: new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.35 }),
      carColors: [
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.36, metalness: 0.45 }),
        new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.36, metalness: 0.45 }),
        new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.38, metalness: 0.4 }),
        new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.36, metalness: 0.45 }),
      ],
    };
  }

  _buildVehicleMesh(type, colorIdx) {
    const g = new THREE.Group();
    const box = this.geos.box;

    const addPart = (mat, px, py, pz, sx, sy, sz) => {
      const m = new THREE.Mesh(box, mat);
      m.position.set(px, py, pz);
      m.scale.set(sx, sy, sz);
      g.add(m);
      return m;
    };

    const addWheel = (small, px, py, pz) => {
      const w = new THREE.Mesh(small ? this.geos.wheelSmall : this.geos.wheel, this.mats.tire);
      w.position.set(px, py, pz);
      g.add(w);
      return w;
    };

    let length = 4.0;
    let width = 1.8;
    let brakeMeshes = [];

    if (type === 'auto') {
      // Iconic UP / Indian green-yellow 3-wheeler auto-rickshaw
      length = 2.85;
      width = 1.38;
      addPart(this.mats.autoGreen, 0, 0.52, 0, 1.3, 0.58, 2.55);
      addPart(this.mats.autoYellow, 0, 0.92, 0.08, 1.24, 0.32, 2.1);
      addPart(this.mats.tire, 0, 1.48, -0.1, 1.32, 0.14, 2.35); // Canopy top
      addPart(this.mats.glass, 0, 1.18, 0.98, 1.14, 0.42, 0.08);
      addPart(this.mats.headlight, 0, 0.62, 1.3, 0.36, 0.18, 0.08);
      brakeMeshes.push(
        addPart(this.mats.taillight, -0.45, 0.62, -1.3, 0.2, 0.12, 0.08),
        addPart(this.mats.taillight, 0.45, 0.62, -1.3, 0.2, 0.12, 0.08)
      );
      addWheel(true, 0, 0.24, 1.0);
      addWheel(true, -0.62, 0.24, -0.82);
      addWheel(true, 0.62, 0.24, -0.82);
    } else if (type === 'bike') {
      // Indian commuter motorcycle + seated rider silhouette
      length = 2.05;
      width = 0.72;
      addPart(this.mats.bikeRed, 0, 0.66, 0.15, 0.34, 0.3, 0.95);
      addPart(this.mats.bikeDark, 0, 0.58, -0.45, 0.3, 0.2, 0.78);
      addPart(this.mats.chrome, 0, 0.95, 0.56, 0.78, 0.08, 0.08); // Handlebar
      addPart(this.mats.headlight, 0, 0.84, 0.78, 0.2, 0.16, 0.08);
      brakeMeshes.push(addPart(this.mats.taillight, 0, 0.68, -0.88, 0.18, 0.1, 0.08));
      addWheel(true, 0, 0.27, 0.68);
      addWheel(true, 0, 0.27, -0.64);
      // Rider
      addPart(this.mats.riderShirt, 0, 1.15, -0.1, 0.42, 0.56, 0.28);
      addPart(this.mats.riderHelmet, 0, 1.56, -0.04, 0.26, 0.26, 0.28);
    } else if (type === 'bus') {
      // UPSRTC-inspired blue/cream/orange Indian city bus
      length = 8.4;
      width = 2.38;
      addPart(this.mats.busBlue, 0, 0.92, 0, 2.34, 0.98, 8.2);
      addPart(this.mats.busCream, 0, 1.98, 0, 2.32, 1.18, 8.15);
      addPart(this.mats.busStripe, 0, 1.42, 0, 2.38, 0.22, 8.24);
      addPart(this.mats.glass, 0, 2.02, 4.08, 2.1, 0.86, 0.08);
      addPart(this.mats.glass, -1.17, 2.02, 0.2, 0.06, 0.72, 6.8);
      addPart(this.mats.glass, 1.17, 2.02, 0.2, 0.06, 0.72, 6.8);
      addPart(this.mats.headlight, -0.82, 0.78, 4.13, 0.34, 0.2, 0.08);
      addPart(this.mats.headlight, 0.82, 0.78, 4.13, 0.34, 0.2, 0.08);
      brakeMeshes.push(
        addPart(this.mats.taillight, -0.88, 0.85, -4.13, 0.32, 0.22, 0.08),
        addPart(this.mats.taillight, 0.88, 0.85, -4.13, 0.32, 0.22, 0.08)
      );
      addWheel(false, -1.12, 0.36, 2.55);
      addWheel(false, 1.12, 0.36, 2.55);
      addWheel(false, -1.12, 0.36, -2.35);
      addWheel(false, 1.12, 0.36, -2.35);
    } else {
      // Indian hatchback / compact sedan
      const bodyMat = this.mats.carColors[colorIdx % this.mats.carColors.length];
      length = 4.0;
      width = 1.78;
      addPart(bodyMat, 0, 0.62, 0, 1.76, 0.56, 3.9);
      addPart(bodyMat, 0, 1.12, -0.18, 1.54, 0.5, 2.15);
      addPart(this.mats.glass, 0, 1.13, 0.89, 1.4, 0.38, 0.08);
      addPart(this.mats.glass, 0, 1.13, -1.26, 1.38, 0.36, 0.08);
      addPart(this.mats.headlight, -0.58, 0.68, 1.96, 0.34, 0.16, 0.08);
      addPart(this.mats.headlight, 0.58, 0.68, 1.96, 0.34, 0.16, 0.08);
      brakeMeshes.push(
        addPart(this.mats.taillight, -0.62, 0.72, -1.96, 0.32, 0.16, 0.08),
        addPart(this.mats.taillight, 0.62, 0.72, -1.96, 0.32, 0.16, 0.08)
      );
      addWheel(false, -0.84, 0.32, 1.24);
      addWheel(false, 0.84, 0.32, 1.24);
      addWheel(false, -0.84, 0.32, -1.22);
      addWheel(false, 0.84, 0.32, -1.22);
    }

    return { group: g, length, width, brakeMeshes };
  }

  _spawnPool() {
    const specs = [
      // First 6 (active on LOW Android preset -> rich mix of all 4 Indian vehicle types!)
      { type: 'auto', routeIdx: 0, startWp: 0, speed: 7.4 },
      { type: 'car', routeIdx: 2, startWp: 0, speed: 11.2, color: 0 },
      { type: 'bike', routeIdx: 4, startWp: 0, speed: 10.6 },
      { type: 'bus', routeIdx: 3, startWp: 0, speed: 8.6 },
      { type: 'car', routeIdx: 5, startWp: 0, speed: 10.2, color: 1 },
      { type: 'auto', routeIdx: 1, startWp: 2, speed: 7.1 },
      // Extra 6 (MEDIUM preset -> 12 vehicles total)
      { type: 'bike', routeIdx: 0, startWp: 3, speed: 11.0 },
      { type: 'car', routeIdx: 1, startWp: 4, speed: 10.4, color: 2 },
      { type: 'auto', routeIdx: 2, startWp: 7, speed: 7.6 },
      { type: 'car', routeIdx: 3, startWp: 6, speed: 10.8, color: 3 },
      { type: 'bike', routeIdx: 6 < this.routes.length ? 6 : 4, startWp: 0, speed: 11.8 },
      { type: 'bus', routeIdx: 7 < this.routes.length ? 7 : 5, startWp: 0, speed: 9.2 },
      // Extra 6 (HIGH preset -> 18 vehicles total)
      { type: 'car', routeIdx: 0, startWp: 5, speed: 9.8, color: 1 },
      { type: 'auto', routeIdx: 3, startWp: 4, speed: 7.2 },
      { type: 'bike', routeIdx: 1, startWp: 6, speed: 11.4 },
      { type: 'car', routeIdx: 4, startWp: 5, speed: 10.1, color: 0 },
      { type: 'auto', routeIdx: 5, startWp: 4, speed: 7.5 },
      { type: 'car', routeIdx: 2, startWp: 5, speed: 10.6, color: 2 },
    ];

    specs.forEach((sp, i) => {
      const route = this.routes[sp.routeIdx % this.routes.length];
      const wpIdx = sp.startWp % route.pts.length;
      const nextIdx = (wpIdx + 1) % route.pts.length;
      const [sx, sz] = route.pts[wpIdx];
      const [nx, nz] = route.pts[nextIdx];
      const heading = Math.atan2(nx - sx, nz - sz);

      const { group, length, width, brakeMeshes } = this._buildVehicleMesh(sp.type, sp.color ?? i);
      group.position.set(sx, 0.02, sz);
      group.rotation.y = heading;
      this.root.add(group);

      this.vehicles.push({
        id: i,
        type: sp.type,
        group,
        length,
        width,
        brakeMeshes,
        route,
        wpIdx: nextIdx,
        dir: 1,
        x: sx,
        z: sz,
        heading,
        cruiseSpeed: sp.speed,
        speed: sp.speed * 0.5,
        braking: false,
        enabled: false,
        colorIdx: sp.color ?? i,
      });
    });
  }

  async _upgradeTrafficToGlb() {
    // Only upgrade bikes (17 meshes, 13k tris) + 1 Indian Blue Bus to GLB in moving traffic
    // so mobile Adreno 710 stays smooth; all 6 drivable fleet vehicles remain full real GLBs!
    const modelSpecs = {
      bike: { url: './models/vehicles/motorcycles/suzuki_gsxr750.glb', targetLen: 2.05, rotateY: 0, maxCount: 2 },
      bus: { url: './models/vehicles/buses/indian_blue_bus.glb', targetLen: 8.8, rotateY: 0, maxCount: 1 },
    };

    for (const [type, spec] of Object.entries(modelSpecs)) {
      try {
        const gltf = await assetLoader.loadGLB(spec.url);
        let upgraded = 0;
        for (const v of this.vehicles) {
          if (v.type !== type || upgraded >= spec.maxCount) continue;
          upgraded += 1;
          const clone = gltf.scene.clone(true);
          clone.traverse((obj) => {
            if (obj.isMesh) {
              obj.castShadow = false;
              obj.receiveShadow = false;
            }
          });
          const mount = new THREE.Group();
          const rot = new THREE.Group();
          rot.rotation.y = spec.rotateY;
          rot.add(clone);
          mount.add(rot);

          mount.updateMatrixWorld(true);
          const b1 = new THREE.Box3().setFromObject(mount);
          const s1 = b1.getSize(new THREE.Vector3());
          if (s1.x > s1.z * 1.35) {
            rot.rotation.y += Math.PI * 0.5;
            mount.updateMatrixWorld(true);
          }
          const b2 = new THREE.Box3().setFromObject(mount);
          const s2 = b2.getSize(new THREE.Vector3());
          if (s2.z > 0.05) clone.scale.multiplyScalar(spec.targetLen / s2.z);
          mount.updateMatrixWorld(true);
          const b3 = new THREE.Box3().setFromObject(mount);
          const c3 = b3.getCenter(new THREE.Vector3());
          rot.position.x -= c3.x;
          rot.position.z -= c3.z;
          rot.position.y -= b3.min.y;

          while (v.group.children.length > 0) v.group.remove(v.group.children[0]);
          v.group.add(mount);
          v.brakeMeshes = [];
        }
      } catch (err) {
        console.warn(`[TrafficManager] Keeping procedural fallback for AI ${type}:`, err);
      }
    }
  }

  setDensity(key) {
    const preset = TRAFFIC_DENSITY_PRESETS[key] || TRAFFIC_DENSITY_PRESETS.low;
    this.densityKey = key;
    this.maxActive = preset.maxVehicles;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      v.enabled = i < this.maxActive;
      v.group.visible = v.enabled;
    }
  }

  getActiveVehicles() {
    return this.vehicles.filter((v) => v.enabled && v.group.visible);
  }

  getStats() {
    return {
      active: this.activeVisibleCount,
      max: this.maxActive,
    };
  }

  _shouldStopForSignal(v) {
    if (!v.route.signalChecks || !v.route.signalChecks.length) return false;
    const fx = Math.sin(v.heading);
    const fz = Math.cos(v.heading);
    for (const sc of v.route.signalChecks) {
      const state = this.worldBuilder.getSignalState(sc.axis);
      if (state === 'green') continue;
      // Only stop when approaching the stop line from behind it
      const dx = sc.x - v.x;
      const dz = sc.z - v.z;
      const along = dx * sc.dirX + dz * sc.dirZ;
      const align = fx * sc.dirX + fz * sc.dirZ;
      if (align > 0.65 && along > -1.0 && along < 11.5 && Math.abs(dx * -sc.dirZ + dz * sc.dirX) < 5.5) {
        return true;
      }
    }
    return false;
  }

  _hasObstacleAhead(v, playerPos, playerCarPos, isDriving) {
    const fx = Math.sin(v.heading);
    const fz = Math.cos(v.heading);
    const lookDist = v.length * 0.5 + 6.5;

    // 1. Other AI vehicles
    for (let i = 0; i < this.vehicles.length; i++) {
      const other = this.vehicles[i];
      if (other === v || !other.enabled) continue;
      const dx = other.x - v.x;
      const dz = other.z - v.z;
      const dSq = dx * dx + dz * dz;
      const checkR = lookDist + other.length * 0.5;
      if (dSq > checkR * checkR) continue;
      const forward = dx * fx + dz * fz;
      const lateral = Math.abs(-dx * fz + dz * fx);
      if (forward > 0.2 && forward < checkR && lateral < Math.max(v.width, other.width) * 0.92 + 0.6) {
        return true;
      }
    }

    // 2. Player's UP 79 GT vehicle
    if (playerCarPos) {
      const dx = playerCarPos.x - v.x;
      const dz = playerCarPos.z - v.z;
      const forward = dx * fx + dz * fz;
      const lateral = Math.abs(-dx * fz + dz * fx);
      if (forward > 0.2 && forward < lookDist + 2.8 && lateral < 2.2) {
        return true;
      }
    }

    // 3. Walking player
    if (!isDriving && playerPos) {
      const dx = playerPos.x - v.x;
      const dz = playerPos.z - v.z;
      const forward = dx * fx + dz * fz;
      const lateral = Math.abs(-dx * fz + dz * fx);
      if (forward > 0.1 && forward < lookDist + 1.2 && lateral < v.width * 0.75 + 0.9) {
        return true;
      }
    }

    return false;
  }

  /**
   * Gentle non-trapping separation so player driving into an AI vehicle bounces cleanly aside.
   */
  resolvePlayerCarBump(playerVehicle) {
    if (!playerVehicle || !playerVehicle.isOccupied) return false;
    let bumped = false;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (!v.enabled || !v.group.visible) continue;
      const dx = playerVehicle.position.x - v.x;
      const dz = playerVehicle.position.z - v.z;
      const minSep = (v.length * 0.34 + 1.35);
      const dist = Math.hypot(dx, dz);
      if (dist > 0.05 && dist < minSep) {
        const push = (minSep - dist) * 0.45;
        const nx = dx / dist;
        const nz = dz / dist;
        playerVehicle.position.x += nx * push;
        playerVehicle.position.z += nz * push;
        playerVehicle.controllerData.body.setTranslation(
          { x: playerVehicle.position.x, y: playerVehicle.controllerData.sweepY, z: playerVehicle.position.z },
          true
        );
        playerVehicle.speed *= 0.72;
        v.speed = 0;
        bumped = true;
      }
    }
    return bumped;
  }

  update(dt, focusPos, playerPos, playerCarPos, isDriving) {
    let visibleCount = 0;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (!v.enabled) continue;

      // Distance-based activation cull (> 210m hides & skips update for POCO X6 5G performance!)
      const distSq = (v.x - focusPos.x) ** 2 + (v.z - focusPos.z) ** 2;
      if (distSq > 210 * 210) {
        v.group.visible = false;
        continue;
      }
      v.group.visible = true;
      visibleCount++;

      const mustStop = this._shouldStopForSignal(v) || this._hasObstacleAhead(v, playerPos, playerCarPos, isDriving);
      const targetSpeed = mustStop ? 0 : v.cruiseSpeed;
      const accel = mustStop ? 15.0 : 5.2;
      if (v.speed < targetSpeed) v.speed = Math.min(targetSpeed, v.speed + accel * dt);
      else v.speed = Math.max(targetSpeed, v.speed - accel * dt);

      const nowBraking = mustStop || v.speed < v.cruiseSpeed * 0.4;
      if (nowBraking !== v.braking) {
        v.braking = nowBraking;
        const bMat = nowBraking ? this.mats.brakeOn : this.mats.taillight;
        for (let b = 0; b < v.brakeMeshes.length; b++) v.brakeMeshes[b].material = bMat;
      }

      const [tx, tz] = v.route.pts[v.wpIdx];
      const dx = tx - v.x;
      const dz = tz - v.z;
      const d = Math.hypot(dx, dz);

      if (d < 2.6) {
        if (v.route.loop) {
          v.wpIdx = (v.wpIdx + 1) % v.route.pts.length;
        } else if (v.route.pingPong) {
          let next = v.wpIdx + v.dir;
          if (next >= v.route.pts.length || next < 0) {
            v.dir = -v.dir;
            next = v.wpIdx + v.dir;
          }
          v.wpIdx = next;
        }
      }

      const desiredHeading = Math.atan2(dx, dz);
      let diff = desiredHeading - v.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      v.heading += diff * Math.min(1, dt * 4.8);

      v.x += Math.sin(v.heading) * v.speed * dt;
      v.z += Math.cos(v.heading) * v.speed * dt;
      v.group.position.set(v.x, 0.02, v.z);
      v.group.rotation.y = v.heading;
    }
    this.activeVisibleCount = visibleCount;
  }
}
