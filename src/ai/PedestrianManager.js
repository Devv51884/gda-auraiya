import * as THREE from 'three';
import { TRAFFIC_DENSITY_PRESETS, WORLD_BOUNDS } from '../config/constants.js';
import { createRiggedHumanoid } from '../entities/HumanoidFactory.js';

/**
 * Closed sidewalk walking paths outside Subhash Chowk building footprints.
 */
function buildSidewalkPaths() {
  const sY = WORLD_BOUNDS.sidewalkHeight;
  return [
    { y: sY, pts: [[10.5, -13.5], [49.5, -13.5], [49.5, -11.8], [10.5, -11.8]] },
    { y: sY, pts: [[-10.5, -13.5], [-49.5, -13.5], [-49.5, -11.8], [-10.5, -11.8]] },
    { y: sY, pts: [[11.0, 12.6], [49.5, 12.6], [49.5, 14.2], [20.5, 14.2]] },
    { y: sY, pts: [[-10.5, 12.6], [-49.5, 12.6], [-49.5, 14.2], [-10.5, 14.2]] },
    { y: sY, pts: [[9.6, -48.0], [9.6, -14.0], [11.4, -14.0], [11.4, -48.0]] },
    { y: sY, pts: [[9.6, 16.0], [9.6, 48.0], [11.4, 48.0], [11.4, 16.0]] },
    { y: sY, pts: [[-9.6, -48.0], [-9.6, -14.0], [-11.4, -14.0], [-11.4, -48.0]] },
    { y: sY, pts: [[-9.6, 16.0], [-9.6, 48.0], [-11.4, 48.0], [-11.4, 16.0]] },
    { y: 0.04, pts: [[-448, 368], [-448, 390], [-456, 390], [-456, 368]] },
    { y: 0.04, pts: [[-482, 362], [-482, 386], [-476, 386], [-476, 362]] },
  ];
}

/**
 * Replaces Minecraft-style blocky pedestrians and vendors with cloned rigged
 * 68-joint humanoid GLBs dressed in 8 distinct Indian outfit palettes!
 * Zero extra network requests (reuses cached player_indian_male.glb via SkeletonUtils).
 */
export class PedestrianManager {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'auraiya_pedestrians_glb';
    this.scene.add(this.root);

    this.paths = buildSidewalkPaths();
    this.peds = [];
    this.vendors = [];
    this.maxActive = TRAFFIC_DENSITY_PRESETS.low.maxPeds;
    this.activeVisibleCount = 0;
    this.glbReady = false;
    this.idlePhase = 0;

    this._initSharedAssets();
    this._spawnCartsAndPlaceholderVendors();
    this._spawnPedestrianPool();
    this.setDensity('low');
    this._upgradeAllToRiggedGlb();
  }

  _initSharedAssets() {
    this.geos = { box: new THREE.BoxGeometry(1, 1, 1) };
    this.mats = {
      wood: new THREE.MeshStandardMaterial({ color: '#7c4d2b', roughness: 0.88 }),
      canopyOrange: new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.7 }),
      canopyGreen: new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.7 }),
      tomato: new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.65 }),
      mango: new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.6 }),
      greens: new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.75 }),
    };
  }

  _spawnCartsAndPlaceholderVendors() {
    const sY = WORLD_BOUNDS.sidewalkHeight;
    // Chai Point wallah spot behind kiosk at (16.5, 17.85)
    const chaiAnchor = new THREE.Group();
    chaiAnchor.position.set(16.5, sY, 17.85);
    chaiAnchor.rotation.y = Math.PI;
    this.root.add(chaiAnchor);
    this.vendors.push({ anchor: chaiAnchor, paletteIndex: 3, setPose: null });

    const carts = [
      { x: 14.5, z: -15.2, ry: 0, canopy: this.mats.canopyOrange, paletteIndex: 0 },
      { x: -14.8, z: -15.2, ry: 0, canopy: this.mats.canopyGreen, paletteIndex: 4 },
      { x: 32.0, z: -14.8, ry: 0, canopy: this.mats.canopyOrange, paletteIndex: 5 },
    ];
    for (const c of carts) {
      const cg = new THREE.Group();
      cg.position.set(c.x, sY, c.z);
      cg.rotation.y = c.ry;
      const bed = new THREE.Mesh(this.geos.box, this.mats.wood);
      bed.position.y = 0.78;
      bed.scale.set(2.2, 0.22, 1.25);
      const crate1 = new THREE.Mesh(this.geos.box, this.mats.tomato);
      crate1.position.set(-0.65, 1.0, 0);
      crate1.scale.set(0.62, 0.24, 0.9);
      const crate2 = new THREE.Mesh(this.geos.box, this.mats.mango);
      crate2.position.set(0, 1.0, 0);
      crate2.scale.set(0.62, 0.24, 0.9);
      const crate3 = new THREE.Mesh(this.geos.box, this.mats.greens);
      crate3.position.set(0.65, 1.0, 0);
      crate3.scale.set(0.62, 0.24, 0.9);
      const roof = new THREE.Mesh(this.geos.box, c.canopy);
      roof.position.y = 2.15;
      roof.scale.set(2.5, 0.12, 1.55);
      for (const ox of [-1.0, 1.0]) {
        const leg = new THREE.Mesh(this.geos.box, this.mats.wood);
        leg.position.set(ox, 0.4, 0);
        leg.scale.set(0.12, 0.8, 0.9);
        const pole = new THREE.Mesh(this.geos.box, this.mats.wood);
        pole.position.set(ox, 1.45, -0.5);
        pole.scale.set(0.08, 1.35, 0.08);
        cg.add(leg, pole);
      }
      const vendorAnchor = new THREE.Group();
      vendorAnchor.position.set(0, 0, -1.0);
      cg.add(bed, crate1, crate2, crate3, roof, vendorAnchor);
      this.root.add(cg);
      this.vendors.push({ anchor: vendorAnchor, paletteIndex: c.paletteIndex, setPose: null });
    }
  }

  _spawnPedestrianPool() {
    // 8 real rigged GLB pedestrians (+4 vendors +4 mission NPCs = 16 GLB humans total) for smooth mobile FPS
    for (let i = 0; i < 8; i++) {
      const path = this.paths[i % this.paths.length];
      const wp = i % path.pts.length;
      const nextWp = (wp + 1) % path.pts.length;
      const [sx, sz] = path.pts[wp];
      const holder = new THREE.Group();
      holder.position.set(sx, path.y, sz);
      this.root.add(holder);

      this.peds.push({
        id: i,
        group: holder,
        setPose: null,
        paletteIndex: i % 8,
        path,
        wpIdx: nextWp,
        x: sx,
        z: sz,
        y: path.y,
        yaw: 0,
        speed: 1.3 + (i % 5) * 0.18,
        phase: i * 1.13,
        idleTimer: 0,
        enabled: false,
      });
    }
  }

  async _upgradeAllToRiggedGlb() {
    try {
      for (const v of this.vendors) {
        const h = await createRiggedHumanoid({ paletteIndex: v.paletteIndex, height: 1.72 });
        v.anchor.add(h.group);
        v.setPose = h.setPose;
      }
      for (const p of this.peds) {
        const h = await createRiggedHumanoid({
          paletteIndex: p.paletteIndex,
          height: 1.66 + (p.id % 4) * 0.04,
        });
        p.group.add(h.group);
        p.setPose = h.setPose;
      }
      this.glbReady = true;
    } catch (err) {
      console.warn('[PedestrianManager] Failed to load rigged GLB pedestrians:', err);
    }
  }

  setDensity(key) {
    const preset = TRAFFIC_DENSITY_PRESETS[key] || TRAFFIC_DENSITY_PRESETS.low;
    this.maxActive = Math.min(this.peds.length, preset.maxPeds);
    for (let i = 0; i < this.peds.length; i++) {
      const p = this.peds[i];
      p.enabled = i < this.maxActive;
      p.group.visible = p.enabled;
    }
  }

  getStats() {
    return {
      active: this.activeVisibleCount,
      max: this.maxActive,
      glbReady: this.glbReady,
    };
  }

  update(dt, focusPos, playerPos, isDriving) {
    this.idlePhase += dt * 2.0;
    for (let i = 0; i < this.vendors.length; i++) {
      const v = this.vendors[i];
      if (v.setPose) v.setPose('idle', this.idlePhase + i * 1.3);
    }

    let visCount = 0;
    for (let i = 0; i < this.peds.length; i++) {
      const p = this.peds[i];
      if (!p.enabled) continue;

      const dSq = (p.x - focusPos.x) ** 2 + (p.z - focusPos.z) ** 2;
      if (dSq > 85 * 85) {
        p.group.visible = false;
        continue;
      }
      p.group.visible = true;
      visCount++;

      const nearPlayer = !isDriving && playerPos && Math.hypot(playerPos.x - p.x, playerPos.z - p.z) < 2.6;
      if (nearPlayer) {
        p.yaw = Math.atan2(playerPos.x - p.x, playerPos.z - p.z);
        p.group.rotation.y = p.yaw;
        if (p.setPose) p.setPose('idle', this.idlePhase + p.id);
        continue;
      }

      if (p.idleTimer > 0) {
        p.idleTimer -= dt;
        if (p.setPose) p.setPose('idle', this.idlePhase + p.id);
        continue;
      }

      const [tx, tz] = p.path.pts[p.wpIdx];
      const dx = tx - p.x;
      const dz = tz - p.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.7) {
        p.wpIdx = (p.wpIdx + 1) % p.path.pts.length;
        if (p.wpIdx === 0) p.idleTimer = 1.4;
      } else {
        const vx = (dx / dist) * p.speed;
        const vz = (dz / dist) * p.speed;
        p.x += vx * dt;
        p.z += vz * dt;
        p.yaw = Math.atan2(dx, dz);
        p.group.position.set(p.x, p.y, p.z);
        p.group.rotation.y = p.yaw;

        p.phase += dt * (p.speed * 4.4);
        if (p.setPose) p.setPose('walk', p.phase);
      }
    }
    this.activeVisibleCount = visCount;
  }
}
