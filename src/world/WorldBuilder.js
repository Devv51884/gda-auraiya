import * as THREE from 'three';
import { WORLD_BOUNDS } from '../config/constants.js';
import { makePbrMaterial } from './PbrTextures.js';

/**
 * Builds the starter playable Auraiya city sector centered on Subhash Chowk
 * and the NH-19 corridor, heavily batched with InstancedMesh and shared materials
 * to slash WebGL draw calls (~600 -> ~80) for smooth Android Adreno 710 performance.
 */
export class WorldBuilder {
  constructor(scene, physics, textureFactory) {
    this.scene = scene;
    this.physics = physics;
    this.tex = textureFactory;

    this.root = new THREE.Group();
    this.root.name = 'auraiya_starter_world';
    this.scene.add(this.root);

    this.trafficLights = [];
    this.interactables = [];
    this.mapData = {
      bounds: WORLD_BOUNDS.halfSize,
      roads: [],
      buildings: [],
      roundabout: { x: 0, z: 0, outerRadius: 15.5, innerRadius: 7.5 },
      labels: [],
      interactables: [],
    };
    this.signalTimer = 0;

    // Collected instance transform batches flushed into InstancedMeshes at end of build()
    this.batches = {
      whiteStripes: [],
      yellowStripes: [],
      poleBodies: [],
      poleArms: [],
      lampHeads: [],
      treeTrunks: [],
      treeCanopyA: [],
      treeCanopyB: [],
      shrubs: [],
      bollards: [],
      medianCapsYellow: [],
      medianCapsDark: [],
      waterTanksDark: [],
      waterTanksLight: [],
      parapets: [],
    };

    // Shared reusable materials (cuts shader program recompiles & state switches)
    this.sharedMats = {
      whiteStripe: new THREE.MeshBasicMaterial({ color: '#e6e8ec' }),
      yellowStripe: new THREE.MeshBasicMaterial({ color: '#eab308' }),
      median: makePbrMaterial('concrete', { color: '#9ca3af', seed: 14, normalScale: 0.9 }),
      curbDark: new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.88 }),
      curbYellow: new THREE.MeshStandardMaterial({ color: '#d99b18', roughness: 0.8 }),
      roof: makePbrMaterial('concrete', { color: '#7a756c', seed: 18, normalScale: 0.9 }),
      parapet: makePbrMaterial('concrete', { color: '#cbb99e', seed: 22, normalScale: 0.85 }),
      tankDark: new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.58 }),
      tankLight: new THREE.MeshStandardMaterial({ color: '#d6d3cb', roughness: 0.58 }),
      pole: new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.48, metalness: 0.6 }),
      lamp: new THREE.MeshStandardMaterial({
        color: '#fff4d6',
        emissive: '#fbbf24',
        emissiveIntensity: 0.45,
        roughness: 0.2,
      }),
      trunk: new THREE.MeshStandardMaterial({ color: '#5c432c', roughness: 0.96 }),
      leafA: new THREE.MeshStandardMaterial({ color: '#3b6d31', roughness: 0.88 }),
      leafB: new THREE.MeshStandardMaterial({ color: '#4b823c', roughness: 0.86 }),
      shrub: new THREE.MeshStandardMaterial({ color: '#386631', roughness: 0.92 }),
      bollard: new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.5, metalness: 0.3 }),
    };

    // Temporary matrix helpers used only during build()
    this._dummy = new THREE.Object3D();
    this._awningCache = new Map();
    this.detailMeshes = []; // Optional decorative shadows toggled on LOW preset
  }

  _pushTransform(list, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    list.push({ x, y, z, rx, ry, rz, sx, sy, sz });
  }

  _flushBatch(list, geometry, material, { castShadow = false, receiveShadow = false } = {}) {
    if (!list.length) return null;
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    const d = this._dummy;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      d.position.set(t.x, t.y, t.z);
      d.rotation.set(t.rx, t.ry, t.rz);
      d.scale.set(t.sx, t.sy, t.sz);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    this.root.add(mesh);
    return mesh;
  }

  build() {
    this.buildGround();
    this.buildRoadNetwork();
    this.buildSubhashChowk();
    this.buildSidewalksAndBlocks();
    this.buildBuildings();
    this.buildHighwayGantries();
    this.buildStreetlights();
    this.buildTrafficSignals();
    this.buildTrees();
    this.buildStreetProps();
    this.buildInteractables();
    this.buildPerimeterGuardrails();
    this.flushAllInstances();
    return this.mapData;
  }

  flushAllInstances() {
    const unitPlane = new THREE.PlaneGeometry(1, 1);
    const unitBox = new THREE.BoxGeometry(1, 1, 1);

    // Road dashes, edge lines & zebra stripes -> 2 draw calls total instead of ~160!
    this._flushBatch(this.batches.whiteStripes, unitPlane, this.sharedMats.whiteStripe);
    this._flushBatch(this.batches.yellowStripes, unitPlane, this.sharedMats.yellowStripe);

    // Median end caps -> 2 draw calls instead of 32!
    this._flushBatch(this.batches.medianCapsYellow, unitBox, this.sharedMats.curbYellow);
    this._flushBatch(this.batches.medianCapsDark, unitBox, this.sharedMats.curbDark);

    // Rooftop parapets & water tanks -> 3 draw calls instead of ~120!
    this._flushBatch(this.batches.parapets, unitBox, this.sharedMats.parapet, { receiveShadow: true });
    const tankGeo = new THREE.CylinderGeometry(0.68, 0.68, 1.3, 10);
    this._flushBatch(this.batches.waterTanksDark, tankGeo, this.sharedMats.tankDark);
    this._flushBatch(this.batches.waterTanksLight, tankGeo, this.sharedMats.tankLight);

    // Streetlights -> 3 draw calls instead of 84!
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.14, 6.8, 7);
    this._flushBatch(this.batches.poleBodies, poleGeo, this.sharedMats.pole);
    this._flushBatch(this.batches.poleArms, unitBox, this.sharedMats.pole);
    this._flushBatch(this.batches.lampHeads, unitBox, this.sharedMats.lamp);

    // Trees -> 3 draw calls instead of ~140!
    const trunkGeo = new THREE.CylinderGeometry(0.2, 0.32, 3.2, 6);
    const puffGeo = new THREE.SphereGeometry(1, 10, 8); // Smooth organic shade canopy
    this._flushBatch(this.batches.treeTrunks, trunkGeo, this.sharedMats.trunk, { castShadow: true });
    this._flushBatch(this.batches.treeCanopyA, puffGeo, this.sharedMats.leafA, { castShadow: true });
    this._flushBatch(this.batches.treeCanopyB, puffGeo, this.sharedMats.leafB, { castShadow: true });

    // Roundabout shrubs & bollards -> 2 draw calls instead of 28!
    this._flushBatch(this.batches.shrubs, puffGeo, this.sharedMats.shrub);
    const bollardGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.72, 7);
    this._flushBatch(this.batches.bollards, bollardGeo, this.sharedMats.bollard);
  }

  buildGround() {
    const city = WORLD_BOUNDS.city;
    const pad = 260;
    const w = city.maxX - city.minX + pad * 2;
    const d = city.maxZ - city.minZ + pad * 2;
    const cx = (city.minX + city.maxX) * 0.5;
    const cz = (city.minZ + city.maxZ) * 0.5;

    const geo = new THREE.PlaneGeometry(w, d);
    const groundMat = this.tex.getGroundMaterial();
    if (groundMat.map) {
      groundMat.map.repeat.set(Math.round(w / 18), Math.round(d / 18));
    }
    const mesh = new THREE.Mesh(geo, groundMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(cx, 0, cz);
    mesh.receiveShadow = true;
    this.root.add(mesh);

    this.physics.addGroundRect({
      cx,
      cz,
      halfW: w * 0.5,
      halfD: d * 0.5,
    });
  }

  _addRoadSegment({ x, z, w, d, orientation, hasMedian = false, label = null }) {
    const y = WORLD_BOUNDS.roadElevation;
    const rx = orientation === 'EW' ? w / 10 : d / 10;
    const mat = this.tex.getAsphaltMaterial(1, Math.max(1, Math.round(rx)));
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    this.root.add(mesh);

    if (orientation === 'EW') {
      this._pushTransform(this.batches.whiteStripes, x, y + 0.014, z - d * 0.5 + 0.65, -Math.PI / 2, 0, 0, w, 0.22, 1);
      this._pushTransform(this.batches.whiteStripes, x, y + 0.014, z + d * 0.5 - 0.65, -Math.PI / 2, 0, 0, w, 0.22, 1);
      for (let px = x - w * 0.5 + 4; px < x + w * 0.5 - 3; px += 7) {
        if (Math.abs(px) < 18 || Math.abs(px - 58) < 8 || Math.abs(px + 58) < 8) continue;
        if (hasMedian) {
          this._pushTransform(this.batches.whiteStripes, px, y + 0.014, z - d * 0.25, -Math.PI / 2, 0, 0, 3.2, 0.18, 1);
          this._pushTransform(this.batches.whiteStripes, px, y + 0.014, z + d * 0.25, -Math.PI / 2, 0, 0, 3.2, 0.18, 1);
        } else {
          this._pushTransform(this.batches.yellowStripes, px, y + 0.014, z, -Math.PI / 2, 0, 0, 3.2, 0.18, 1);
        }
      }
    } else {
      this._pushTransform(this.batches.whiteStripes, x - w * 0.5 + 0.65, y + 0.014, z, -Math.PI / 2, 0, 0, 0.22, d, 1);
      this._pushTransform(this.batches.whiteStripes, x + w * 0.5 - 0.65, y + 0.014, z, -Math.PI / 2, 0, 0, 0.22, d, 1);
      const list = hasMedian ? this.batches.whiteStripes : this.batches.yellowStripes;
      for (let pz = z - d * 0.5 + 4; pz < z + d * 0.5 - 3; pz += 7) {
        if (Math.abs(pz) < 18 || Math.abs(pz - 54) < 8 || Math.abs(pz + 54) < 8) continue;
        this._pushTransform(list, x, y + 0.014, pz, -Math.PI / 2, 0, 0, 0.18, 3.2, 1);
      }
    }

    this.mapData.roads.push({ x, z, w, d, label });
    if (label) this.mapData.labels.push({ x, z, text: label });
  }

  _addZebraCrossing(cx, cz, orientation, span) {
    const count = Math.floor(span / 1.55);
    const start = -((count - 1) * 1.55) / 2;
    for (let i = 0; i < count; i++) {
      const offset = start + i * 1.55;
      if (orientation === 'EW') {
        this._pushTransform(this.batches.whiteStripes, cx, 0.038, cz + offset, -Math.PI / 2, 0, 0, 3.2, 0.72, 1);
      } else {
        this._pushTransform(this.batches.whiteStripes, cx + offset, 0.038, cz, -Math.PI / 2, 0, 0, 0.72, 3.2, 1);
      }
    }
  }

  buildRoadNetwork() {
    const full = WORLD_BOUNDS.halfSize * 2 - 4;

    this._addRoadSegment({ x: 0, z: 0, w: full, d: 18, orientation: 'EW', hasMedian: true, label: 'NH-19 CORRIDOR' });
    this._addRoadSegment({ x: 0, z: 0, w: 14, d: full, orientation: 'NS', hasMedian: false, label: 'DIBIYAPUR RD' });
    this._addRoadSegment({ x: 0, z: -54, w: 132, d: 10, orientation: 'EW', label: 'SADAR BAZAAR' });
    this._addRoadSegment({ x: 0, z: 54, w: 132, d: 10, orientation: 'EW', label: 'STATION ROAD' });
    this._addRoadSegment({ x: -58, z: 0, w: 10, d: 118, orientation: 'NS' });
    this._addRoadSegment({ x: 58, z: 0, w: 10, d: 118, orientation: 'NS' });

    const medianSpans = [
      { x1: -152, x2: -66 },
      { x1: -50, x2: -21 },
      { x1: 21, x2: 50 },
      { x1: 66, x2: 152 },
    ];
    for (const seg of medianSpans) {
      const len = seg.x2 - seg.x1;
      const cx = (seg.x1 + seg.x2) * 0.5;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, 0.34, 1.35), this.sharedMats.median);
      mesh.position.set(cx, 0.17, 0);
      mesh.receiveShadow = true;
      this.root.add(mesh);
      // Taller invisible collider ensures elevated vehicle sweep cleanly hits medians
      this.physics.addStaticBox({ x: cx, y: 0.55, z: 0, w: len, h: 1.1, d: 1.35 });

      for (let i = 0; i < 4; i++) {
        const capX = i < 2 ? seg.x1 + 1.2 + i * 1.4 : seg.x2 - 1.2 - (i - 2) * 1.4;
        const list = i % 2 === 0 ? this.batches.medianCapsYellow : this.batches.medianCapsDark;
        this._pushTransform(list, capX, 0.18, 0, 0, 0, 0, 1.1, 0.36, 1.4);
      }
    }

    this._addZebraCrossing(-20, 0, 'EW', 15.5);
    this._addZebraCrossing(20, 0, 'EW', 15.5);
    this._addZebraCrossing(0, -20, 'NS', 11.5);
    this._addZebraCrossing(0, 20, 'NS', 11.5);
  }

  buildSubhashChowk() {
    const apron = new THREE.Mesh(
      new THREE.CircleGeometry(17.5, 36),
      this.tex.getAsphaltMaterial(2, 2)
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = 0.025;
    apron.receiveShadow = true;
    this.root.add(apron);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(11.4, 11.75, 36),
      this.sharedMats.whiteStripe
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    this.root.add(ring);

    const island = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 7.6, 0.48, 24),
      new THREE.MeshStandardMaterial({ color: '#c4bcae', roughness: 0.88 })
    );
    island.position.y = 0.24;
    island.receiveShadow = true;
    this.root.add(island);
    // Solid barrier collider matches inner island without pinching the NH-19 traffic lane
    this.physics.addStaticCylinder({ x: 0, y: 1.0, z: 0, radius: 6.9, height: 2.0 });

    const lawn = new THREE.Mesh(
      new THREE.CylinderGeometry(6.3, 6.4, 0.56, 24),
      new THREE.MeshStandardMaterial({ color: '#4d7c3f', roughness: 0.96 })
    );
    lawn.position.y = 0.28;
    lawn.receiveShadow = true;
    this.root.add(lawn);

    const sandstone = new THREE.MeshStandardMaterial({ color: '#c98863', roughness: 0.82 });
    const marble = new THREE.MeshStandardMaterial({ color: '#ece7dc', roughness: 0.55 });
    const bronze = new THREE.MeshStandardMaterial({ color: '#3b3329', roughness: 0.4, metalness: 0.65 });

    const step1 = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.5, 0.55, 8), sandstone);
    step1.position.y = 0.82;
    step1.castShadow = true;
    const step2 = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.2, 2.3, 8), marble);
    step2.position.y = 2.15;
    step2.castShadow = true;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.0, 0.32, 8), sandstone);
    cap.position.y = 3.45;
    const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 3.8, 10), bronze);
    obelisk.position.y = 5.5;
    const finial = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45, 0),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.3, metalness: 0.75 })
    );
    finial.position.y = 7.55;
    this.root.add(step1, step2, cap, obelisk, finial);
    this.physics.addStaticCylinder({ x: 0, y: 2.0, z: 0, radius: 3.3, height: 3.6 });

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      this._pushTransform(this.batches.shrubs, Math.cos(a) * 5.0, 0.88, Math.sin(a) * 5.0, 0, a, 0, 0.78, 0.5, 0.78);
    }

    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      this._pushTransform(this.batches.bollards, Math.cos(a) * 7.1, 0.82, Math.sin(a) * 7.1);
    }

    this.mapData.labels.push({ x: 0, z: 0, text: 'SUBHASH CHOWK', primary: true });
  }

  buildSidewalksAndBlocks() {
    const h = WORLD_BOUNDS.sidewalkHeight;
    const blocks = [
      { x: -30, z: -30, w: 46, d: 38 },
      { x: 30, z: -30, w: 46, d: 38 },
      { x: -30, z: 30, w: 46, d: 38 },
      { x: 30, z: 30, w: 46, d: 38 },
      { x: -94, z: -34, w: 58, d: 44 },
      { x: 94, z: -34, w: 58, d: 44 },
      { x: -94, z: 34, w: 58, d: 44 },
      { x: 94, z: 34, w: 58, d: 44 },
    ];

    this.mapData.sidewalks = blocks.map((b) => ({
      minX: b.x - b.w * 0.5,
      maxX: b.x + b.w * 0.5,
      minZ: b.z - b.d * 0.5,
      maxZ: b.z + b.d * 0.5,
      h,
    }));

    for (const blk of blocks) {
      const mat = this.tex.getSidewalkMaterial(Math.round(blk.w / 6), Math.round(blk.d / 6));
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(blk.w, h, blk.d), mat);
      mesh.position.set(blk.x, h * 0.5, blk.z);
      mesh.receiveShadow = true;
      this.root.add(mesh);
      this.physics.addStaticBox({ x: blk.x, y: h * 0.5, z: blk.z, w: blk.w, h, d: blk.d });
    }
  }

  _getAwningMat(color) {
    if (!this._awningCache.has(color)) {
      this._awningCache.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.12 }));
    }
    return this._awningCache.get(color);
  }

  _addBuilding(cfg) {
    const {
      x, z, w, d, h,
      color = '#dcc7a9',
      floors = 3,
      hasShop = true,
      sign = null,
      awningColor = null,
      roofTank = true,
      seed = 1,
      facing = 'S',
    } = cfg;

    const base = WORLD_BOUNDS.sidewalkHeight;
    const facadeMat = this.tex.getFacadeMaterial(color, floors, hasShop, seed);
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), facadeMat);
    body.position.set(x, base + h * 0.5, z);
    body.castShadow = true;
    body.receiveShadow = true;
    this.root.add(body);

    // Instanced rooftop parapet walls
    const pH = 0.85;
    const pT = 0.35;
    const py = base + h + pH * 0.5;
    this._pushTransform(this.batches.parapets, x, py, z - d * 0.5 + pT * 0.5, 0, 0, 0, w, pH, pT);
    this._pushTransform(this.batches.parapets, x, py, z + d * 0.5 - pT * 0.5, 0, 0, 0, w, pH, pT);
    this._pushTransform(this.batches.parapets, x + w * 0.5 - pT * 0.5, py, z, 0, 0, 0, pT, pH, d);
    this._pushTransform(this.batches.parapets, x - w * 0.5 + pT * 0.5, py, z, 0, 0, 0, pT, pH, d);

    // Instanced rooftop water tank
    if (roofTank) {
      const list = seed % 2 === 0 ? this.batches.waterTanksDark : this.batches.waterTanksLight;
      this._pushTransform(list, x + (seed % 2 === 0 ? 1 : -1) * (w * 0.25), base + h + 0.65, z - d * 0.18);
    }

    if (sign || awningColor) {
      const faceOffsetZ = facing === 'S' ? d * 0.5 : -d * 0.5;
      const faceOffsetX = facing === 'E' ? w * 0.5 : -w * 0.5;
      const isNS = facing === 'N' || facing === 'S';
      const dirSign = facing === 'S' || facing === 'E' ? 1 : -1;

      if (sign) {
        const sW = Math.min((isNS ? w : d) * 0.78, 8.2);
        const sMat = this.tex.getSignboardMaterial(sign.title, sign.sub, sign.bg, sign.fg);
        const sMesh = new THREE.Mesh(new THREE.BoxGeometry(sW, 1.55, 0.22), sMat);
        if (isNS) {
          sMesh.position.set(x, base + 3.85, z + faceOffsetZ + dirSign * 0.18);
          if (facing === 'N') sMesh.rotation.y = Math.PI;
        } else {
          sMesh.position.set(x + faceOffsetX + dirSign * 0.18, base + 3.85, z);
          sMesh.rotation.y = facing === 'E' ? Math.PI / 2 : -Math.PI / 2;
        }
        this.root.add(sMesh);
      }

      if (awningColor) {
        const aW = (isNS ? w : d) * 0.86;
        const awn = new THREE.Mesh(new THREE.BoxGeometry(aW, 0.14, 1.9), this._getAwningMat(awningColor));
        if (isNS) {
          awn.position.set(x, base + 2.95, z + faceOffsetZ + dirSign * 0.88);
          awn.rotation.x = dirSign * 0.26;
        } else {
          awn.rotation.y = facing === 'E' ? Math.PI / 2 : -Math.PI / 2;
          awn.position.set(x + faceOffsetX + dirSign * 0.88, base + 2.95, z);
          awn.rotation.z = -dirSign * 0.26;
        }
        this.root.add(awn);
      }
    }

    this.physics.addStaticBox({ x, y: base + h * 0.5, z, w, h, d });
    this.mapData.buildings.push({ x, z, w, d });
  }

  buildBuildings() {
    const buildings = [
      { x: 22, z: -21, w: 14, d: 12, h: 11.2, color: '#e3cca8', floors: 3, facing: 'S', awningColor: '#b45309', seed: 1,
        sign: { title: 'AURAIYA SWEETS', sub: 'PURE DESI GHEE • EST 1984', bg: '#8f1d22' } },
      { x: 39, z: -21, w: 14, d: 12, h: 9.0, color: '#c9d6d8', floors: 2, facing: 'S', awningColor: '#0f766e', seed: 2,
        sign: { title: 'SHARMA MEDICAL', sub: '24 HR PHARMACY & CLINIC', bg: '#0f5c4d' } },
      { x: 22, z: -38, w: 13, d: 13, h: 13.8, color: '#d8b498', floors: 4, facing: 'W', awningColor: '#1d4ed8', seed: 3,
        sign: { title: 'HOTEL SANGAM', sub: 'AC ROOMS & FAMILY DINING', bg: '#1e3a5f' } },
      { x: 40, z: -38, w: 15, d: 12, h: 10.6, color: '#dfd3be', floors: 3, facing: 'N', seed: 4,
        sign: { title: 'DIGITAL SEVA', sub: 'ONLINE & PRINT CENTER', bg: '#264653' } },

      { x: -23, z: -21, w: 15, d: 12, h: 11.8, color: '#e1c29b', floors: 3, facing: 'S', awningColor: '#9a3412', seed: 5,
        sign: { title: 'GUPTA TEXTILES', sub: 'SAREE & MENSWEAR', bg: '#6d2e46' } },
      { x: -41, z: -21, w: 13, d: 12, h: 8.6, color: '#cbd5e1', floors: 2, facing: 'S', awningColor: '#374151', seed: 6,
        sign: { title: 'VERMA ELECTRONICS', sub: 'MOBILES & APPLIANCES', bg: '#1e293b' } },
      { x: -23, z: -38, w: 14, d: 13, h: 14.5, color: '#d4bca0', floors: 4, facing: 'E', seed: 7,
        sign: { title: 'NATIONAL BOOKS', sub: 'STATIONERY & EXAMS', bg: '#3f3f46' } },
      { x: -41, z: -38, w: 13, d: 12, h: 10.2, color: '#e6cfc3', floors: 3, facing: 'N', seed: 8 },

      { x: 24, z: 22, w: 14, d: 11, h: 10.5, color: '#d9d0be', floors: 3, facing: 'N', awningColor: '#b91c1c', seed: 9,
        sign: { title: 'CHAI POINT', sub: 'KULLAD CHAI & SAMOSA', bg: '#78350f' } },
      { x: 41, z: 22, w: 13, d: 11, h: 12.6, color: '#c4cdd6', floors: 3, facing: 'N', awningColor: '#0369a1', seed: 10,
        sign: { title: 'YADAV AUTO PARTS', sub: 'BIKE & CAR SPARES', bg: '#1e3a8a' } },
      { x: 24, z: 39, w: 15, d: 12, h: 9.2, color: '#d8be9a', floors: 2, facing: 'S', seed: 11,
        sign: { title: 'CITY BAKERY', sub: 'FRESH CAKES & SNACKS', bg: '#7c2d12' } },
      { x: 41, z: 39, w: 13, d: 11, h: 13.0, color: '#dfcfb7', floors: 4, facing: 'S', seed: 12 },

      { x: -23, z: 22, w: 15, d: 12, h: 11.4, color: '#d6baa0', floors: 3, facing: 'N', awningColor: '#15803d', seed: 13,
        sign: { title: 'KISAN HARDWARE', sub: 'TOOLS & BUILDING SUPPLY', bg: '#14532d' } },
      { x: -41, z: 22, w: 13, d: 12, h: 9.4, color: '#e5d8c5', floors: 2, facing: 'N', seed: 14 },
      { x: -23, z: 39, w: 14, d: 12, h: 12.2, color: '#cfd6dc', floors: 3, facing: 'E', seed: 15 },
      { x: -41, z: 39, w: 14, d: 12, h: 8.8, color: '#e2ccb4', floors: 2, facing: 'S', seed: 16 },

      { x: 82, z: -26, w: 18, d: 15, h: 14.0, color: '#dfd2bc', floors: 4, facing: 'S', seed: 17,
        sign: { title: 'NH-19 PLAZA', sub: 'HIGHWAY COMMERCIAL HUB', bg: '#0f5c4d' } },
      { x: 108, z: -28, w: 16, d: 14, h: 10.5, color: '#c9b49d', floors: 3, facing: 'S', seed: 18 },
      { x: 84, z: 28, w: 20, d: 14, h: 9.8, color: '#e4cca8', floors: 2, facing: 'N', awningColor: '#c2410c', seed: 19,
        sign: { title: 'HIGHWAY DHABA', sub: 'PARATHA • TANDOOR • TEA', bg: '#9a3412' } },
      { x: 110, z: 30, w: 14, d: 16, h: 12.8, color: '#c5cfd6', floors: 3, facing: 'N', seed: 20 },

      { x: -82, z: -26, w: 17, d: 15, h: 13.5, color: '#d7c2a8', floors: 4, facing: 'S', seed: 21 },
      { x: -108, z: -28, w: 16, d: 14, h: 10.2, color: '#d5dadd', floors: 3, facing: 'S', seed: 22 },
      { x: -84, z: 28, w: 18, d: 14, h: 11.5, color: '#dcc5a9', floors: 3, facing: 'N', seed: 23 },
      { x: -110, z: 28, w: 15, d: 15, h: 15.0, color: '#c9b7a5', floors: 4, facing: 'N', seed: 24 },
    ];

    for (const b of buildings) this._addBuilding(b);
  }

  buildHighwayGantries() {
    const steelMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.42, metalness: 0.65 });
    const configs = [
      { x: 38, z: 0, rotY: -Math.PI / 2, left: '← ETAWAH 58 KM', right: 'KANPUR 106 KM →', title: 'AURAIYA • SUBHASH CHOWK' },
      { x: -38, z: 0, rotY: Math.PI / 2, left: '← KANPUR 106 KM', right: 'ETAWAH 58 KM →', title: 'AURAIYA • NH-19 BYPASS' },
    ];

    for (const c of configs) {
      const group = new THREE.Group();
      group.position.set(c.x, 0, c.z);
      group.rotation.y = c.rotY;

      const span = 19.6;
      const postH = 7.4;
      const leftPost = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, postH, 8), steelMat);
      leftPost.position.set(-span * 0.5, postH * 0.5, 0);
      const rightPost = leftPost.clone();
      rightPost.position.x = span * 0.5;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 0.6, 0.42, 0.42), steelMat);
      beam.position.set(0, postH - 0.4, 0);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(12.2, 2.75, 0.22),
        this.tex.getHighwayGantryMaterial(c.left, c.right, c.title)
      );
      board.position.set(0, postH - 0.9, 0.25);

      group.add(leftPost, rightPost, beam, board);
      this.root.add(group);

      const zOff = span * 0.5;
      this.physics.addStaticCylinder({ x: c.x, y: postH * 0.5, z: c.z - zOff, radius: 0.3, height: postH });
      this.physics.addStaticCylinder({ x: c.x, y: postH * 0.5, z: c.z + zOff, radius: 0.3, height: postH });
    }
  }

  buildStreetlights() {
    const addPole = (x, z, armDirX = 0, armDirZ = 0) => {
      const h = 6.8;
      this._pushTransform(this.batches.poleBodies, x, h * 0.5, z);
      this._pushTransform(this.batches.poleArms, x + armDirX * 0.75, h - 0.2, z + armDirZ * 0.75, 0, Math.abs(armDirZ) > 0 ? Math.PI / 2 : 0, 0, 1.6, 0.09, 0.09);
      this._pushTransform(this.batches.lampHeads, x + armDirX * 1.45, h - 0.3, z + armDirZ * 1.45, 0, 0, 0, 0.55, 0.14, 0.32);
      this.physics.addStaticCylinder({ x, y: 2.0, z, radius: 0.16, height: 4.0 });
    };

    for (const px of [-102, -74, -44, -22, 22, 44, 74, 102]) {
      addPole(px, -10.1, 0, 1);
      addPole(px, 10.1, 0, -1);
    }
    for (const pz of [-82, -62, -32, 32, 62, 82]) {
      addPole(-8.2, pz, 1, 0);
      addPole(8.2, pz, -1, 0);
    }
  }

  buildTrafficSignals() {
    const mastGeo = new THREE.CylinderGeometry(0.1, 0.14, 5.1, 7);
    const housingGeo = new THREE.BoxGeometry(0.42, 1.15, 0.34);
    const bulbGeo = new THREE.CircleGeometry(0.12, 8);
    const housingMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.65 });

    // Share 2 phase material triplets instead of 4 separate sets
    const phaseMats = [0, 1].map(() => ({
      redMat: new THREE.MeshStandardMaterial({ color: '#450a0a', emissive: '#ef4444', emissiveIntensity: 0.1 }),
      amberMat: new THREE.MeshStandardMaterial({ color: '#451a03', emissive: '#f59e0b', emissiveIntensity: 0.1 }),
      greenMat: new THREE.MeshStandardMaterial({ color: '#052e16', emissive: '#22c55e', emissiveIntensity: 0.1 }),
    }));

    const placements = [
      { x: 11.2, z: 11.2, ry: 0, phase: 0 },
      { x: -11.2, z: -11.2, ry: Math.PI, phase: 0 },
      { x: -11.2, z: 11.2, ry: -Math.PI / 2, phase: 1 },
      { x: 11.2, z: -11.2, ry: Math.PI / 2, phase: 1 },
    ];

    for (const p of placements) {
      const g = new THREE.Group();
      g.position.set(p.x, WORLD_BOUNDS.sidewalkHeight, p.z);
      g.rotation.y = p.ry;
      const pm = phaseMats[p.phase];

      const mast = new THREE.Mesh(mastGeo, this.sharedMats.curbDark);
      mast.position.y = 2.55;
      const box = new THREE.Mesh(housingGeo, housingMat);
      box.position.set(0, 4.9, 0.18);
      const rBulb = new THREE.Mesh(bulbGeo, pm.redMat);
      rBulb.position.set(0, 5.24, 0.36);
      const aBulb = new THREE.Mesh(bulbGeo, pm.amberMat);
      aBulb.position.set(0, 4.9, 0.36);
      const gBulb = new THREE.Mesh(bulbGeo, pm.greenMat);
      gBulb.position.set(0, 4.56, 0.36);
      g.add(mast, box, rBulb, aBulb, gBulb);

      this.root.add(g);
      this.physics.addStaticCylinder({ x: p.x, y: 2.0, z: p.z, radius: 0.16, height: 4.0 });
    }

    this.trafficLights = phaseMats.map((m, phase) => ({ ...m, phase }));
  }

  _addTree(x, z, scale = 1.0) {
    const trunkH = 3.2 * scale;
    this._pushTransform(this.batches.treeTrunks, x, trunkH * 0.5, z, 0, 0, 0, scale, scale, scale);
    this._pushTransform(this.batches.treeCanopyA, x, 4.2 * scale, z, 0, x, 0, 2.25 * scale, 1.75 * scale, 2.25 * scale);
    this._pushTransform(this.batches.treeCanopyB, x - 1.1 * scale, 3.7 * scale, z + 0.7 * scale, 0, z, 0, 1.55 * scale, 1.2 * scale, 1.55 * scale);
    this._pushTransform(this.batches.treeCanopyA, x + 1.15 * scale, 3.8 * scale, z - 0.65 * scale, 0, x + z, 0, 1.65 * scale, 1.28 * scale, 1.65 * scale);
    this._pushTransform(this.batches.treeCanopyB, x + 0.3 * scale, 4.9 * scale, z + 0.5 * scale, 0, 1.0, 0, 1.4 * scale, 1.08 * scale, 1.4 * scale);

    this.physics.addStaticCylinder({ x, y: trunkH * 0.5, z, radius: 0.34 * scale, height: trunkH });
  }

  buildTrees() {
    const spots = [
      [-14.5, -14.5, 1.05], [14.5, -14.5, 1.0], [14.5, 14.5, 1.1], [-14.5, 14.5, 0.95],
      [-51, -13.5, 1.0], [51, -13.5, 1.1], [-51, 13.5, 0.98], [51, 13.5, 1.05],
      [-68, -14, 1.2], [68, -14, 1.15], [-68, 14, 1.1], [68, 14, 1.2],
      [-12, -46, 0.95], [12, -46, 1.0], [-12, 46, 1.05], [12, 46, 0.95],
      [-12, -72, 1.2], [12, -72, 1.1], [-12, 72, 1.15], [12, 72, 1.2],
      [-95, -13.5, 1.1], [95, -13.5, 1.1], [-95, 13.5, 1.05], [95, 13.5, 1.15],
      [75, -62, 1.3], [-75, -62, 1.2], [75, 62, 1.25], [-75, 62, 1.2],
    ];
    for (const [x, z, s] of spots) this._addTree(x, z, s);
  }

  buildStreetProps() {
    const barrierMat = new THREE.MeshStandardMaterial({ color: '#a8a29e', roughness: 0.92 });
    const barrierGeo = new THREE.BoxGeometry(2.6, 0.95, 0.62);
    const capGeo = new THREE.BoxGeometry(2.58, 0.16, 0.64);
    const barrierPositions = [
      { x: -30, z: -10.8 }, { x: -33.2, z: -10.8 },
      { x: 30, z: 10.8 }, { x: 33.2, z: 10.8 },
    ];
    for (const bp of barrierPositions) {
      const mesh = new THREE.Mesh(barrierGeo, barrierMat);
      mesh.position.set(bp.x, 0.475, bp.z);
      mesh.receiveShadow = true;
      const top = new THREE.Mesh(capGeo, this.sharedMats.bollard);
      top.position.set(bp.x, 0.85, bp.z);
      this.root.add(mesh, top);
      this.physics.addStaticBox({ x: bp.x, y: 0.475, z: bp.z, w: 2.6, h: 0.95, d: 0.62 });
    }

    // Chai stall kiosk
    const kioskX = 16.5;
    const kioskZ = 16.8;
    const baseH = WORLD_BOUNDS.sidewalkHeight;
    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 1.05, 1.4),
      new THREE.MeshStandardMaterial({ color: '#7c4d2b', roughness: 0.85 })
    );
    counter.position.set(kioskX, baseH + 0.525, kioskZ);
    counter.castShadow = true;
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.12, 2.0),
      new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.65 })
    );
    canopy.position.set(kioskX, baseH + 2.45, kioskZ);
    canopy.rotation.x = 0.08;
    const postGeo = new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6);
    for (const ox of [-1.2, 1.2]) {
      for (const oz of [-0.62, 0.62]) {
        const post = new THREE.Mesh(postGeo, this.sharedMats.pole);
        post.position.set(kioskX + ox, baseH + 1.2, kioskZ + oz);
        this.root.add(post);
      }
    }
    this.root.add(counter, canopy);
    this.physics.addStaticBox({ x: kioskX, y: baseH + 0.525, z: kioskZ, w: 2.6, h: 1.05, d: 1.4 });
  }

  buildInteractables() {
    const spots = [
      {
        id: 'chowk_info',
        x: 9.2,
        z: 10.0,
        label: 'Subhash Chowk Guide',
        message: 'Subhash Chowk Hub (Origin 26.4660°N, 79.5125°E). Drive N/S/E/W through the open gateways onto the real OpenStreetMap Auraiya city roads (District Hospital, Arya Clinic, SH-21 Dibiyapur Rd & NH-19 Corridor).',
        radius: 3.4,
        color: '#f59e0b',
      },
      {
        id: 'chai_stall',
        x: 16.5,
        z: 14.5,
        label: 'Chai Point Stall',
        message: 'Fresh kullad chai! Stamina & health restoration mechanics arrive with full gameplay loop in Milestone 7.',
        radius: 3.2,
        color: '#10b981',
      },
    ];

    for (const s of spots) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.65, 0.9, 20),
        new THREE.MeshBasicMaterial({ color: s.color, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(s.x, WORLD_BOUNDS.sidewalkHeight + 0.06, s.z);
      this.root.add(ring);

      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 1.35, 6),
        new THREE.MeshBasicMaterial({ color: s.color, transparent: true, opacity: 0.55 })
      );
      beacon.position.set(s.x, WORLD_BOUNDS.sidewalkHeight + 0.7, s.z);
      this.root.add(beacon);

      this.interactables.push({ ...s, ring, beacon });
      this.mapData.interactables.push({ x: s.x, z: s.z, color: s.color, label: s.label });
    }
  }

  buildPerimeterGuardrails() {
    // Open gateway signs at Subhash Chowk exits (no blocking walls inside the city!)
    const steelMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.48, metalness: 0.55 });
    const gateways = [
      { x: 0, z: -156, ry: 0, left: '← SH-21 DIBIYAPUR', right: 'PHAPHUND 16 KM →', title: 'AURAIYA NORTH LINK (OSM)' },
      { x: 0, z: 156, ry: Math.PI, left: '← ARYA CLINIC', right: 'AURAIYA TOWN →', title: 'TOWN ROAD EXIT (OSM)' },
      { x: 156, z: 0, ry: -Math.PI / 2, left: '← NARAINPUR', right: 'NH-19 KANPUR →', title: 'EAST SECTOR EXIT (OSM)' },
      { x: -156, z: 0, ry: Math.PI / 2, left: '← HOSPITAL / NH-19', right: 'MURADGANJ 15 KM →', title: 'AURAIYA TOWN & NH-19 (OSM)' },
    ];
    for (const gw of gateways) {
      const group = new THREE.Group();
      group.position.set(gw.x, 0, gw.z);
      group.rotation.y = gw.ry;
      const span = 18.0;
      const postH = 6.2;
      const lp = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, postH, 7), steelMat);
      lp.position.set(-span * 0.5, postH * 0.5, 0);
      const rp = lp.clone();
      rp.position.x = span * 0.5;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 0.5, 0.3, 0.3), steelMat);
      beam.position.set(0, postH - 0.3, 0);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(10.8, 2.2, 0.18),
        this.tex.getHighwayGantryMaterial(gw.left, gw.right, gw.title)
      );
      board.position.set(0, postH - 0.85, 0.2);
      group.add(lp, rp, beam, board);
      this.root.add(group);
      const offX = gw.ry === 0 || Math.abs(gw.ry) === Math.PI ? span * 0.5 : 0;
      const offZ = offX === 0 ? span * 0.5 : 0;
      this.physics.addStaticCylinder({ x: gw.x - offX, y: postH * 0.5, z: gw.z - offZ, radius: 0.28, height: postH });
      this.physics.addStaticCylinder({ x: gw.x + offX, y: postH * 0.5, z: gw.z + offZ, radius: 0.28, height: postH });
    }

    // Outer perimeter guardrails around the full expanded Auraiya OSM city bounds
    const c = WORLD_BOUNDS.city;
    const w = c.maxX - c.minX;
    const d = c.maxZ - c.minZ;
    const cx = (c.minX + c.maxX) * 0.5;
    const cz = (c.minZ + c.maxZ) * 0.5;
    const railMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.55, metalness: 0.45 });
    const h = 1.6;
    const t = 1.0;
    const walls = [
      { x: cx, z: c.minZ, w, d: t },
      { x: cx, z: c.maxZ, w, d: t },
      { x: c.minX, z: cz, w: t, d },
      { x: c.maxX, z: cz, w: t, d },
    ];
    for (const wall of walls) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(wall.w, h, wall.d), railMat);
      m.position.set(wall.x, h * 0.5, wall.z);
      this.root.add(m);
      this.physics.addStaticBox({ x: wall.x, y: 2.0, z: wall.z, w: wall.w, h: 4.0, d: wall.d });
    }
  }

  findNearestInteractable(pos) {
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < this.interactables.length; i++) {
      const item = this.interactables[i];
      const d = Math.hypot(pos.x - item.x, pos.z - item.z);
      if (d <= item.radius && d < bestDist) {
        bestDist = d;
        best = item;
      }
    }
    return best;
  }

  /**
   * Returns live traffic light phase ('green' | 'amber' | 'red') for 'EW' (NH-19) or 'NS' (Dibiyapur Rd).
   */
  getSignalState(axis = 'EW') {
    const localT = axis === 'EW' ? this.signalTimer : (this.signalTimer + 8) % 16;
    if (localT < 6.5) return 'green';
    if (localT < 8.0) return 'amber';
    return 'red';
  }

  update(dt) {
    // Only update emissive properties when phase crosses a boundary
    const prevPhaseBucket = this.signalTimer < 6.5 ? 0 : this.signalTimer < 8.0 ? 1 : this.signalTimer < 14.5 ? 2 : 3;
    this.signalTimer = (this.signalTimer + dt) % 16;
    const nextPhaseBucket = this.signalTimer < 6.5 ? 0 : this.signalTimer < 8.0 ? 1 : this.signalTimer < 14.5 ? 2 : 3;

    if (prevPhaseBucket !== nextPhaseBucket) {
      const t = this.signalTimer;
      for (let i = 0; i < this.trafficLights.length; i++) {
        const tl = this.trafficLights[i];
        const localT = tl.phase === 0 ? t : (t + 8) % 16;
        tl.greenMat.emissiveIntensity = localT < 6.5 ? 2.4 : 0.08;
        tl.amberMat.emissiveIntensity = localT >= 6.5 && localT < 8.0 ? 2.4 : 0.08;
        tl.redMat.emissiveIntensity = localT >= 8.0 ? 2.4 : 0.08;
      }
    }

    const pulse = 0.92 + Math.sin(this.signalTimer * 3.8) * 0.1;
    for (let i = 0; i < this.interactables.length; i++) {
      const item = this.interactables[i];
      item.ring.scale.set(pulse, pulse, 1);
      item.beacon.rotation.y += dt * 1.4;
    }
  }
}
