import * as THREE from 'three';
import { TRAFFIC_DENSITY_PRESETS, WORLD_BOUNDS } from '../config/constants.js';

/**
 * Closed sidewalk walking paths carefully verified to sit outside ALL
 * Subhash Chowk building footprints (keeps pedestrians strictly on footpaths).
 */
function buildSidewalkPaths() {
  const sY = WORLD_BOUNDS.sidewalkHeight;
  return [
    // NE block front promenade (Auraiya Sweets / Sharma Medical)
    { y: sY, pts: [[10.5, -13.5], [49.5, -13.5], [49.5, -11.8], [10.5, -11.8]] },
    // NW block front promenade (Gupta Textiles / Verma Electronics)
    { y: sY, pts: [[-10.5, -13.5], [-49.5, -13.5], [-49.5, -11.8], [-10.5, -11.8]] },
    // SE block front promenade (Chai Point / Yadav Auto Parts)
    { y: sY, pts: [[11.0, 12.6], [49.5, 12.6], [49.5, 14.2], [20.5, 14.2]] },
    // SW block front promenade (Kisan Hardware)
    { y: sY, pts: [[-10.5, 12.6], [-49.5, 12.6], [-49.5, 14.2], [-10.5, 14.2]] },
    // East outer Dibiyapur Rd sidewalk (south & north)
    { y: sY, pts: [[9.6, -48.0], [9.6, -14.0], [11.4, -14.0], [11.4, -48.0]] },
    { y: sY, pts: [[9.6, 16.0], [9.6, 48.0], [11.4, 48.0], [11.4, 16.0]] },
    // West outer Dibiyapur Rd sidewalk (south & north)
    { y: sY, pts: [[-9.6, -48.0], [-9.6, -14.0], [-11.4, -14.0], [-11.4, -48.0]] },
    { y: sY, pts: [[-9.6, 16.0], [-9.6, 48.0], [-11.4, 48.0], [-11.4, 16.0]] },
    // District Hospital front apron path (expanded OSM area!)
    { y: 0.04, pts: [[-448, 368], [-448, 390], [-456, 390], [-456, 368]] },
    { y: 0.04, pts: [[-482, 362], [-482, 386], [-476, 386], [-476, 362]] },
  ];
}

export class PedestrianManager {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'auraiya_pedestrians';
    this.scene.add(this.root);

    this.paths = buildSidewalkPaths();
    this.peds = [];
    this.vendors = [];
    this.maxActive = TRAFFIC_DENSITY_PRESETS.low.maxPeds;
    this.activeVisibleCount = 0;

    this._initSharedAssets();
    this._spawnVendorsAndCarts();
    this._spawnPedestrianPool();
    this.setDensity('low');
  }

  _initSharedAssets() {
    this.geos = {
      box: new THREE.BoxGeometry(1, 1, 1),
    };
    this.mats = {
      skin: new THREE.MeshStandardMaterial({ color: '#c48d63', roughness: 0.85 }),
      hair: new THREE.MeshStandardMaterial({ color: '#1b1815', roughness: 0.9 }),
      pantsDark: new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.9 }),
      pantsKhaki: new THREE.MeshStandardMaterial({ color: '#856d4b', roughness: 0.9 }),
      wood: new THREE.MeshStandardMaterial({ color: '#7c4d2b', roughness: 0.88 }),
      canopyOrange: new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.7 }),
      canopyGreen: new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.7 }),
      tomato: new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.65 }),
      mango: new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.6 }),
      greens: new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.75 }),
      tops: [
        new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.82 }), // Saffron kurta
        new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.82 }), // Blue shirt
        new THREE.MeshStandardMaterial({ color: '#be123c', roughness: 0.82 }), // Crimson sari/tunic
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.84 }), // White kurta
        new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.82 }), // Teal top
        new THREE.MeshStandardMaterial({ color: '#ca8a04', roughness: 0.82 }), // Mustard kurta
      ],
    };
  }

  _buildCharacter(topIdx = 0, pantsIdx = 0) {
    const g = new THREE.Group();
    const box = this.geos.box;
    const topMat = this.mats.tops[topIdx % this.mats.tops.length];
    const legMat = pantsIdx % 2 === 0 ? this.mats.pantsDark : this.mats.pantsKhaki;

    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.11, 0.76, 0);
    const lLegM = new THREE.Mesh(box, legMat);
    lLegM.position.y = -0.38;
    lLegM.scale.set(0.18, 0.76, 0.2);
    leftLeg.add(lLegM);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.11, 0.76, 0);
    const rLegM = new THREE.Mesh(box, legMat);
    rLegM.position.y = -0.38;
    rLegM.scale.set(0.18, 0.76, 0.2);
    rightLeg.add(rLegM);

    const torso = new THREE.Mesh(box, topMat);
    torso.position.y = 1.06;
    torso.scale.set(0.46, 0.62, 0.26);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.31, 1.32, 0);
    const lArmM = new THREE.Mesh(box, topMat);
    lArmM.position.y = -0.25;
    lArmM.scale.set(0.14, 0.5, 0.16);
    leftArm.add(lArmM);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.31, 1.32, 0);
    const rArmM = new THREE.Mesh(box, topMat);
    rArmM.position.y = -0.25;
    rArmM.scale.set(0.14, 0.5, 0.16);
    rightArm.add(rArmM);

    const head = new THREE.Mesh(box, this.mats.skin);
    head.position.y = 1.54;
    head.scale.set(0.28, 0.28, 0.28);

    const hair = new THREE.Mesh(box, this.mats.hair);
    hair.position.set(0, 1.66, -0.02);
    hair.scale.set(0.29, 0.1, 0.29);

    g.add(leftLeg, rightLeg, torso, leftArm, rightArm, head, hair);
    return { group: g, leftLeg, rightLeg, leftArm, rightArm };
  }

  _spawnVendorsAndCarts() {
    const sY = WORLD_BOUNDS.sidewalkHeight;
    // Chai Point wallah behind existing kiosk at (16.5, 16.8)
    const chaiGuy = this._buildCharacter(3, 1);
    chaiGuy.group.position.set(16.5, sY, 17.85);
    chaiGuy.group.rotation.y = Math.PI;
    this.root.add(chaiGuy.group);
    this.vendors.push(chaiGuy);

    // Vegetable & fruit market carts (thelas) flanking Subhash Chowk bazaar sidewalks
    const carts = [
      { x: 14.5, z: -15.2, ry: 0, canopy: this.mats.canopyOrange, topIdx: 0 },
      { x: -14.8, z: -15.2, ry: 0, canopy: this.mats.canopyGreen, topIdx: 4 },
      { x: 32.0, z: -14.8, ry: 0, canopy: this.mats.canopyOrange, topIdx: 5 },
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
      const vendor = this._buildCharacter(c.topIdx, 0);
      vendor.group.position.set(0, 0, -1.0);
      cg.add(bed, crate1, crate2, crate3, roof, vendor.group);
      this.root.add(cg);
      this.vendors.push(vendor);
    }
  }

  _spawnPedestrianPool() {
    // 28 prebuilt lightweight sidewalk walkers (active count controlled by trafficDensity setting!)
    for (let i = 0; i < 28; i++) {
      const path = this.paths[i % this.paths.length];
      const wp = i % path.pts.length;
      const nextWp = (wp + 1) % path.pts.length;
      const [sx, sz] = path.pts[wp];
      const char = this._buildCharacter(i, i + 1);
      char.group.position.set(sx, path.y, sz);
      this.root.add(char.group);

      this.peds.push({
        id: i,
        ...char,
        path,
        wpIdx: nextWp,
        x: sx,
        z: sz,
        y: path.y,
        yaw: 0,
        speed: 1.25 + (i % 5) * 0.2,
        phase: i * 1.13,
        idleTimer: 0,
        enabled: false,
      });
    }
  }

  setDensity(key) {
    const preset = TRAFFIC_DENSITY_PRESETS[key] || TRAFFIC_DENSITY_PRESETS.low;
    this.maxActive = preset.maxPeds;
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
    };
  }

  update(dt, focusPos, playerPos, isDriving) {
    let visCount = 0;
    for (let i = 0; i < this.peds.length; i++) {
      const p = this.peds[i];
      if (!p.enabled) continue;

      // Distance-based activation cull (> 95m hides & skips limb animation!)
      const dSq = (p.x - focusPos.x) ** 2 + (p.z - focusPos.z) ** 2;
      if (dSq > 95 * 95) {
        p.group.visible = false;
        continue;
      }
      p.group.visible = true;
      visCount++;

      // Brief polite stop & look when player walks right next to NPC
      const nearPlayer = !isDriving && playerPos && Math.hypot(playerPos.x - p.x, playerPos.z - p.z) < 2.6;
      if (nearPlayer) {
        p.yaw = Math.atan2(playerPos.x - p.x, playerPos.z - p.z);
        p.group.rotation.y = p.yaw;
        p.leftLeg.rotation.x *= 0.85;
        p.rightLeg.rotation.x *= 0.85;
        p.leftArm.rotation.x *= 0.85;
        p.rightArm.rotation.x *= 0.85;
        continue;
      }

      if (p.idleTimer > 0) {
        p.idleTimer -= dt;
        p.leftLeg.rotation.x *= 0.85;
        p.rightLeg.rotation.x *= 0.85;
        p.leftArm.rotation.x *= 0.85;
        p.rightArm.rotation.x *= 0.85;
        continue;
      }

      const [tx, tz] = p.path.pts[p.wpIdx];
      const dx = tx - p.x;
      const dz = tz - p.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.7) {
        p.wpIdx = (p.wpIdx + 1) % p.path.pts.length;
        if (p.wpIdx === 0) p.idleTimer = 1.4; // Natural pause at corner
      } else {
        const vx = (dx / dist) * p.speed;
        const vz = (dz / dist) * p.speed;
        p.x += vx * dt;
        p.z += vz * dt;
        p.yaw = Math.atan2(dx, dz);
        p.group.position.set(p.x, p.y, p.z);
        p.group.rotation.y = p.yaw;

        // Lightweight walk animation
        p.phase += dt * (p.speed * 4.4);
        const swing = Math.sin(p.phase) * 0.45;
        p.leftLeg.rotation.x = swing;
        p.rightLeg.rotation.x = -swing;
        p.leftArm.rotation.x = -swing * 0.85;
        p.rightArm.rotation.x = swing * 0.85;
      }
    }
    this.activeVisibleCount = visCount;
  }
}
