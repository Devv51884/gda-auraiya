import * as THREE from 'three';
import { WORLD_BOUNDS } from '../config/constants.js';

/**
 * Builds the starter playable Auraiya city sector centered on Subhash Chowk
 * and the NH-19 corridor, with matching Rapier physics colliders and minimap data.
 *
 * Note: This Milestone 1 layout provides an authentic-styled starter district
 * anchored at real Auraiya coordinates (26.4660°N, 79.5125°E). Live OpenStreetMap
 * road/building ingestion and progressive chunk streaming arrive in Milestone 4.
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
    return this.mapData;
  }

  buildGround() {
    const size = WORLD_BOUNDS.halfSize * 2 + 160;
    const geo = new THREE.PlaneGeometry(size, size);
    const mesh = new THREE.Mesh(geo, this.tex.getGroundMaterial());
    mesh.rotation.x = -Math.PI / 2;
    mesh.receiveShadow = true;
    this.root.add(mesh);

    // Rapier ground plane
    this.physics.addGroundPlane(WORLD_BOUNDS.halfSize + 40);
  }

  _addRoadSegment({ x, z, w, d, orientation, hasMedian = false, label = null }) {
    const y = WORLD_BOUNDS.roadElevation;
    const rx = orientation === 'EW' ? w / 10 : d / 10;
    const mat = this.tex.getAsphaltMaterial(1, Math.max(1, Math.round(rx)));
    const geo = new THREE.PlaneGeometry(w, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    this.root.add(mesh);

    const stripeWhite = new THREE.MeshBasicMaterial({ color: '#e6e8ec' });
    const stripeYellow = new THREE.MeshBasicMaterial({ color: '#eab308' });

    if (orientation === 'EW') {
      // Edge lines
      const edgeGeo = new THREE.PlaneGeometry(w, 0.22);
      const e1 = new THREE.Mesh(edgeGeo, stripeWhite);
      e1.rotation.x = -Math.PI / 2;
      e1.position.set(x, y + 0.012, z - d * 0.5 + 0.65);
      const e2 = e1.clone();
      e2.position.z = z + d * 0.5 - 0.65;
      this.root.add(e1, e2);

      // Dashed lane dividers
      const dashGeo = new THREE.PlaneGeometry(3.2, 0.18);
      for (let px = x - w * 0.5 + 4; px < x + w * 0.5 - 3; px += 7) {
        if (Math.abs(px) < 18 || Math.abs(px - 58) < 8 || Math.abs(px + 58) < 8) continue;
        if (hasMedian) {
          const dN = new THREE.Mesh(dashGeo, stripeWhite);
          dN.rotation.x = -Math.PI / 2;
          dN.position.set(px, y + 0.012, z - d * 0.25);
          const dS = dN.clone();
          dS.position.z = z + d * 0.25;
          this.root.add(dN, dS);
        } else {
          const dc = new THREE.Mesh(dashGeo, stripeYellow);
          dc.rotation.x = -Math.PI / 2;
          dc.position.set(px, y + 0.012, z);
          this.root.add(dc);
        }
      }
    } else {
      const edgeGeo = new THREE.PlaneGeometry(0.22, d);
      const e1 = new THREE.Mesh(edgeGeo, stripeWhite);
      e1.rotation.x = -Math.PI / 2;
      e1.position.set(x - w * 0.5 + 0.65, y + 0.012, z);
      const e2 = e1.clone();
      e2.position.x = x + w * 0.5 - 0.65;
      this.root.add(e1, e2);

      const dashGeo = new THREE.PlaneGeometry(0.18, 3.2);
      for (let pz = z - d * 0.5 + 4; pz < z + d * 0.5 - 3; pz += 7) {
        if (Math.abs(pz) < 18 || Math.abs(pz - 54) < 8 || Math.abs(pz + 54) < 8) continue;
        const dc = new THREE.Mesh(dashGeo, hasMedian ? stripeWhite : stripeYellow);
        dc.rotation.x = -Math.PI / 2;
        dc.position.set(x, y + 0.012, pz);
        this.root.add(dc);
      }
    }

    this.mapData.roads.push({ x, z, w, d, label });
    if (label) {
      this.mapData.labels.push({ x, z, text: label });
    }
  }

  _addZebraCrossing(cx, cz, orientation, span) {
    const mat = new THREE.MeshBasicMaterial({ color: '#eceef2' });
    const count = Math.floor(span / 1.55);
    const start = -((count - 1) * 1.55) / 2;
    for (let i = 0; i < count; i++) {
      const offset = start + i * 1.55;
      const stripe = new THREE.Mesh(
        new THREE.PlaneGeometry(orientation === 'EW' ? 3.2 : 0.72, orientation === 'EW' ? 0.72 : 3.2),
        mat
      );
      stripe.rotation.x = -Math.PI / 2;
      if (orientation === 'EW') {
        stripe.position.set(cx, 0.038, cz + offset);
      } else {
        stripe.position.set(cx + offset, 0.038, cz);
      }
      this.root.add(stripe);
    }
  }

  buildRoadNetwork() {
    const full = WORLD_BOUNDS.halfSize * 2 - 4;

    // Primary NH-19 4-lane East-West highway corridor
    this._addRoadSegment({ x: 0, z: 0, w: full, d: 18, orientation: 'EW', hasMedian: true, label: 'NH-19 CORRIDOR' });
    // Dibiyapur / Station Road (North-South arterial)
    this._addRoadSegment({ x: 0, z: 0, w: 14, d: full, orientation: 'NS', hasMedian: false, label: 'DIBIYAPUR RD' });

    // Secondary Market Loop streets
    this._addRoadSegment({ x: 0, z: -54, w: 132, d: 10, orientation: 'EW', label: 'SADAR BAZAAR' });
    this._addRoadSegment({ x: 0, z: 54, w: 132, d: 10, orientation: 'EW', label: 'STATION ROAD' });
    this._addRoadSegment({ x: -58, z: 0, w: 10, d: 118, orientation: 'NS' });
    this._addRoadSegment({ x: 58, z: 0, w: 10, d: 118, orientation: 'NS' });

    // NH-19 central concrete median dividers (leaving intersection openings)
    const medianMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.9 });
    const curbStripeMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.85 });
    const yellowStripeMat = new THREE.MeshStandardMaterial({ color: '#d99b18', roughness: 0.78 });

    const medianSpans = [
      { x1: -152, x2: -66 },
      { x1: -50, x2: -21 },
      { x1: 21, x2: 50 },
      { x1: 66, x2: 152 },
    ];
    for (const seg of medianSpans) {
      const len = seg.x2 - seg.x1;
      const cx = (seg.x1 + seg.x2) * 0.5;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, 0.34, 1.35), medianMat);
      mesh.position.set(cx, 0.17, 0);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.root.add(mesh);
      this.physics.addStaticBox({ x: cx, y: 0.17, z: 0, w: len, h: 0.34, d: 1.35 });

      // Alternating yellow/black painted curb blocks along the median ends
      for (let i = 0; i < 4; i++) {
        const capX = i < 2 ? seg.x1 + 1.2 + i * 1.4 : seg.x2 - 1.2 - (i - 2) * 1.4;
        const cap = new THREE.Mesh(
          new THREE.BoxGeometry(1.1, 0.36, 1.4),
          i % 2 === 0 ? yellowStripeMat : curbStripeMat
        );
        cap.position.set(capX, 0.18, 0);
        this.root.add(cap);
      }
    }

    // Zebra crossings framing Subhash Chowk
    this._addZebraCrossing(-20, 0, 'EW', 15.5);
    this._addZebraCrossing(20, 0, 'EW', 15.5);
    this._addZebraCrossing(0, -20, 'NS', 11.5);
    this._addZebraCrossing(0, 20, 'NS', 11.5);
  }

  buildSubhashChowk() {
    // Wide circular roundabout asphalt apron
    const apron = new THREE.Mesh(
      new THREE.CircleGeometry(17.5, 48),
      this.tex.getAsphaltMaterial(2, 2)
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = 0.025;
    apron.receiveShadow = true;
    this.root.add(apron);

    // Outer painted ring marking
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(11.4, 11.75, 48),
      new THREE.MeshBasicMaterial({ color: '#f3f4f6' })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    this.root.add(ring);

    // Raised stone roundabout island
    const islandGeo = new THREE.CylinderGeometry(7.2, 7.6, 0.48, 32);
    const islandMat = new THREE.MeshStandardMaterial({ color: '#c4bcae', roughness: 0.88 });
    const island = new THREE.Mesh(islandGeo, islandMat);
    island.position.y = 0.24;
    island.castShadow = true;
    island.receiveShadow = true;
    this.root.add(island);
    this.physics.addStaticCylinder({ x: 0, y: 0.24, z: 0, radius: 7.4, height: 0.48 });

    // Lawn bed inside roundabout
    const lawn = new THREE.Mesh(
      new THREE.CylinderGeometry(6.3, 6.4, 0.56, 32),
      new THREE.MeshStandardMaterial({ color: '#4d7c3f', roughness: 0.96 })
    );
    lawn.position.y = 0.28;
    lawn.receiveShadow = true;
    this.root.add(lawn);

    // Warm sandstone stepped pedestal monument (inspired by UP civic chowks)
    const sandstone = new THREE.MeshStandardMaterial({ color: '#c98863', roughness: 0.82 });
    const marble = new THREE.MeshStandardMaterial({ color: '#ece7dc', roughness: 0.55 });
    const bronze = new THREE.MeshStandardMaterial({ color: '#3b3329', roughness: 0.4, metalness: 0.65 });

    const step1 = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.5, 0.55, 8), sandstone);
    step1.position.y = 0.82;
    step1.castShadow = true;
    step1.receiveShadow = true;
    const step2 = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.2, 2.3, 8), marble);
    step2.position.y = 2.15;
    step2.castShadow = true;
    step2.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.0, 0.32, 8), sandstone);
    cap.position.y = 3.45;
    cap.castShadow = true;
    const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 3.8, 12), bronze);
    obelisk.position.y = 5.5;
    obelisk.castShadow = true;
    const finial = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45, 0),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.3, metalness: 0.75 })
    );
    finial.position.y = 7.55;
    finial.castShadow = true;

    this.root.add(step1, step2, cap, obelisk, finial);
    this.physics.addStaticCylinder({ x: 0, y: 2.0, z: 0, radius: 3.3, height: 3.6 });

    // Low ornamental hedge ring shrubs
    const hedgeMat = new THREE.MeshStandardMaterial({ color: '#386631', roughness: 0.92 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const shrub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 1), hedgeMat);
      shrub.position.set(Math.cos(a) * 5.0, 0.88, Math.sin(a) * 5.0);
      shrub.scale.set(1.2, 0.75, 1.2);
      shrub.castShadow = true;
      this.root.add(shrub);
    }

    // Small saffron/gold plaza ring bollards around island perimeter
    const bollardMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.5, metalness: 0.3 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.72, 8), bollardMat);
      b.position.set(Math.cos(a) * 7.1, 0.82, Math.sin(a) * 7.1);
      b.castShadow = true;
      this.root.add(b);
    }

    this.mapData.labels.push({ x: 0, z: 0, text: 'SUBHASH CHOWK', primary: true });
  }

  buildSidewalksAndBlocks() {
    const h = WORLD_BOUNDS.sidewalkHeight;
    const blocks = [
      // Four primary inner city blocks around Subhash Chowk
      { x: -30, z: -30, w: 46, d: 38 },
      { x: 30, z: -30, w: 46, d: 38 },
      { x: -30, z: 30, w: 46, d: 38 },
      { x: 30, z: 30, w: 46, d: 38 },
      // Outer pads flanking NH-19
      { x: -94, z: -34, w: 58, d: 44 },
      { x: 94, z: -34, w: 58, d: 44 },
      { x: -94, z: 34, w: 58, d: 44 },
      { x: 94, z: 34, w: 58, d: 44 },
    ];

    for (const blk of blocks) {
      const mat = this.tex.getSidewalkMaterial(Math.round(blk.w / 6), Math.round(blk.d / 6));
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(blk.w, h, blk.d), mat);
      mesh.position.set(blk.x, h * 0.5, blk.z);
      mesh.receiveShadow = true;
      this.root.add(mesh);
      // Sidewalk collider allows autostep up/down cleanly
      this.physics.addStaticBox({ x: blk.x, y: h * 0.5, z: blk.z, w: blk.w, h, d: blk.d });
    }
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
      facing = 'S', // 'N' | 'S' | 'E' | 'W'
    } = cfg;

    const base = WORLD_BOUNDS.sidewalkHeight;
    const group = new THREE.Group();
    group.position.set(x, base, z);

    const facadeMat = this.tex.getFacadeMaterial(color, floors, hasShop, seed);
    const roofMat = new THREE.MeshStandardMaterial({ color: '#7a756c', roughness: 0.94 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [
      facadeMat, facadeMat, roofMat, roofMat, facadeMat, facadeMat,
    ]);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Rooftop parapet wall for authentic North Indian skyline
    const parapetMat = new THREE.MeshStandardMaterial({ color: '#cbb99e', roughness: 0.9 });
    const pH = 0.85;
    const pT = 0.35;
    const pN = new THREE.Mesh(new THREE.BoxGeometry(w, pH, pT), parapetMat);
    pN.position.set(0, h + pH * 0.5, -d * 0.5 + pT * 0.5);
    const pS = pN.clone(); pS.position.z = d * 0.5 - pT * 0.5;
    const pE = new THREE.Mesh(new THREE.BoxGeometry(pT, pH, d), parapetMat);
    pE.position.set(w * 0.5 - pT * 0.5, h + pH * 0.5, 0);
    const pW = pE.clone(); pW.position.x = -w * 0.5 + pT * 0.5;
    group.add(pN, pS, pE, pW);

    // Classic Indian overhead plastic water tank (black or cream cylinder)
    if (roofTank) {
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.68, 1.3, 12),
        new THREE.MeshStandardMaterial({ color: seed % 2 === 0 ? '#1f2937' : '#d6d3cb', roughness: 0.55 })
      );
      tank.position.set((seed % 2 === 0 ? 1 : -1) * (w * 0.25), h + 0.65, -d * 0.18);
      tank.castShadow = true;
      group.add(tank);
    }

    // Optional storefront signboard & corrugated awning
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
          sMesh.position.set(0, 3.85, faceOffsetZ + dirSign * 0.18);
          if (facing === 'N') sMesh.rotation.y = Math.PI;
        } else {
          sMesh.position.set(faceOffsetX + dirSign * 0.18, 3.85, 0);
          sMesh.rotation.y = facing === 'E' ? Math.PI / 2 : -Math.PI / 2;
        }
        group.add(sMesh);
      }

      if (awningColor) {
        const aW = (isNS ? w : d) * 0.86;
        const awn = new THREE.Mesh(
          new THREE.BoxGeometry(aW, 0.14, 1.9),
          new THREE.MeshStandardMaterial({ color: awningColor, roughness: 0.62, metalness: 0.15 })
        );
        if (isNS) {
          awn.position.set(0, 2.95, faceOffsetZ + dirSign * 0.88);
          awn.rotation.x = dirSign * 0.26;
        } else {
          awn.rotation.y = facing === 'E' ? Math.PI / 2 : -Math.PI / 2;
          awn.position.set(faceOffsetX + dirSign * 0.88, 2.95, 0);
          awn.rotation.z = -dirSign * 0.26;
        }
        awn.castShadow = true;
        group.add(awn);
      }
    }

    this.root.add(group);
    this.physics.addStaticBox({ x, y: base + h * 0.5, z, w, h, d });
    this.mapData.buildings.push({ x, z, w, d });
  }

  buildBuildings() {
    const buildings = [
      // NE Block — Sadar Bazaar facing NH-19 & Dibiyapur Rd
      { x: 22, z: -21, w: 14, d: 12, h: 11.2, color: '#e3cca8', floors: 3, facing: 'S', awningColor: '#b45309', seed: 1,
        sign: { title: 'AURAIYA SWEETS', sub: 'PURE DESI GHEE • EST 1984', bg: '#8f1d22' } },
      { x: 39, z: -21, w: 14, d: 12, h: 9.0, color: '#c9d6d8', floors: 2, facing: 'S', awningColor: '#0f766e', seed: 2,
        sign: { title: 'SHARMA MEDICAL', sub: '24 HR PHARMACY & CLINIC', bg: '#0f5c4d' } },
      { x: 22, z: -38, w: 13, d: 13, h: 13.8, color: '#d8b498', floors: 4, facing: 'W', awningColor: '#1d4ed8', seed: 3,
        sign: { title: 'HOTEL SANGAM', sub: 'AC ROOMS & FAMILY DINING', bg: '#1e3a5f' } },
      { x: 40, z: -38, w: 15, d: 12, h: 10.6, color: '#dfd3be', floors: 3, facing: 'N', seed: 4,
        sign: { title: 'DIGITAL SEVA', sub: 'ONLINE & PRINT CENTER', bg: '#264653' } },

      // NW Block — Main Chowk Plaza
      { x: -23, z: -21, w: 15, d: 12, h: 11.8, color: '#e1c29b', floors: 3, facing: 'S', awningColor: '#9a3412', seed: 5,
        sign: { title: 'GUPTA TEXTILES', sub: 'SAREE & MENSWEAR', bg: '#6d2e46' } },
      { x: -41, z: -21, w: 13, d: 12, h: 8.6, color: '#cbd5e1', floors: 2, facing: 'S', awningColor: '#374151', seed: 6,
        sign: { title: 'VERMA ELECTRONICS', sub: 'MOBILES & APPLIANCES', bg: '#1e293b' } },
      { x: -23, z: -38, w: 14, d: 13, h: 14.5, color: '#d4bca0', floors: 4, facing: 'E', seed: 7,
        sign: { title: 'NATIONAL BOOKS', sub: 'STATIONERY & EXAMS', bg: '#3f3f46' } },
      { x: -41, z: -38, w: 13, d: 12, h: 10.2, color: '#e6cfc3', floors: 3, facing: 'N', seed: 8 },

      // SE Block — Station Road Commercial
      { x: 24, z: 22, w: 14, d: 11, h: 10.5, color: '#d9d0be', floors: 3, facing: 'N', awningColor: '#b91c1c', seed: 9,
        sign: { title: 'CHAI POINT', sub: 'KULLAD CHAI & SAMOSA', bg: '#78350f' } },
      { x: 41, z: 22, w: 13, d: 11, h: 12.6, color: '#c4cdd6', floors: 3, facing: 'N', awningColor: '#0369a1', seed: 10,
        sign: { title: 'YADAV AUTO PARTS', sub: 'BIKE & CAR SPARES', bg: '#1e3a8a' } },
      { x: 24, z: 39, w: 15, d: 12, h: 9.2, color: '#d8be9a', floors: 2, facing: 'S', seed: 11,
        sign: { title: 'CITY BAKERY', sub: 'FRESH CAKES & SNACKS', bg: '#7c2d12' } },
      { x: 41, z: 39, w: 13, d: 11, h: 13.0, color: '#dfcfb7', floors: 4, facing: 'S', seed: 12 },

      // SW Block — Kisan Market
      { x: -23, z: 22, w: 15, d: 12, h: 11.4, color: '#d6baa0', floors: 3, facing: 'N', awningColor: '#15803d', seed: 13,
        sign: { title: 'KISAN HARDWARE', sub: 'TOOLS & BUILDING SUPPLY', bg: '#14532d' } },
      { x: -41, z: 22, w: 13, d: 12, h: 9.4, color: '#e5d8c5', floors: 2, facing: 'N', seed: 14 },
      { x: -23, z: 39, w: 14, d: 12, h: 12.2, color: '#cfd6dc', floors: 3, facing: 'E', seed: 15 },
      { x: -41, z: 39, w: 14, d: 12, h: 8.8, color: '#e2ccb4', floors: 2, facing: 'S', seed: 16 },

      // Outer NH-19 flanking skyline buildings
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
      const leftPost = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, postH, 10), steelMat);
      leftPost.position.set(-span * 0.5, postH * 0.5, 0);
      leftPost.castShadow = true;
      const rightPost = leftPost.clone();
      rightPost.position.x = span * 0.5;

      const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 0.6, 0.42, 0.42), steelMat);
      beam.position.set(0, postH - 0.4, 0);
      beam.castShadow = true;

      const boardMat = this.tex.getHighwayGantryMaterial(c.left, c.right, c.title);
      const board = new THREE.Mesh(new THREE.BoxGeometry(12.2, 2.75, 0.22), boardMat);
      board.position.set(0, postH - 0.9, 0.25);
      board.castShadow = true;

      group.add(leftPost, rightPost, beam, board);
      this.root.add(group);

      // Post colliders (convert rotated x offsets)
      const zOff = span * 0.5;
      this.physics.addStaticCylinder({ x: c.x, y: postH * 0.5, z: c.z - zOff, radius: 0.3, height: postH });
      this.physics.addStaticCylinder({ x: c.x, y: postH * 0.5, z: c.z + zOff, radius: 0.3, height: postH });
    }
  }

  buildStreetlights() {
    const poleMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.45, metalness: 0.65 });
    const lampMat = new THREE.MeshStandardMaterial({
      color: '#fff4d6',
      emissive: '#fbbf24',
      emissiveIntensity: 0.45,
      roughness: 0.2,
    });

    const addPole = (x, z, armDirX = 0, armDirZ = 0) => {
      const h = 6.8;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, h, 8), poleMat);
      pole.position.set(x, h * 0.5, z);
      pole.castShadow = true;
      this.root.add(pole);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.09, 0.09), poleMat);
      arm.position.set(x + armDirX * 0.75, h - 0.2, z + armDirZ * 0.75);
      if (Math.abs(armDirZ) > 0) arm.rotation.y = Math.PI / 2;
      this.root.add(arm);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.32), lampMat);
      head.position.set(x + armDirX * 1.45, h - 0.3, z + armDirZ * 1.45);
      this.root.add(head);

      this.physics.addStaticCylinder({ x, y: 2.0, z, radius: 0.16, height: 4.0 });
    };

    // Along NH-19 sidewalks
    for (const px of [-102, -74, -44, -22, 22, 44, 74, 102]) {
      addPole(px, -10.1, 0, 1);
      addPole(px, 10.1, 0, -1);
    }
    // Along Dibiyapur / Station Rd
    for (const pz of [-82, -62, -32, 32, 62, 82]) {
      addPole(-8.2, pz, 1, 0);
      addPole(8.2, pz, -1, 0);
    }
  }

  buildTrafficSignals() {
    const poleMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.5, metalness: 0.6 });
    const housingMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.6 });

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

      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 5.1, 8), poleMat);
      mast.position.y = 2.55;
      mast.castShadow = true;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.15, 0.34), housingMat);
      box.position.set(0, 4.9, 0.18);
      g.add(mast, box);

      const redMat = new THREE.MeshStandardMaterial({ color: '#450a0a', emissive: '#ef4444', emissiveIntensity: 0.1 });
      const amberMat = new THREE.MeshStandardMaterial({ color: '#451a03', emissive: '#f59e0b', emissiveIntensity: 0.1 });
      const greenMat = new THREE.MeshStandardMaterial({ color: '#052e16', emissive: '#22c55e', emissiveIntensity: 0.1 });

      const bulbGeo = new THREE.CircleGeometry(0.12, 12);
      const rBulb = new THREE.Mesh(bulbGeo, redMat);
      rBulb.position.set(0, 5.24, 0.36);
      const aBulb = new THREE.Mesh(bulbGeo, amberMat);
      aBulb.position.set(0, 4.9, 0.36);
      const gBulb = new THREE.Mesh(bulbGeo, greenMat);
      gBulb.position.set(0, 4.56, 0.36);
      g.add(rBulb, aBulb, gBulb);

      this.root.add(g);
      this.physics.addStaticCylinder({ x: p.x, y: 2.0, z: p.z, radius: 0.16, height: 4.0 });
      this.trafficLights.push({ redMat, amberMat, greenMat, phase: p.phase });
    }
  }

  _addTree(x, z, scale = 1.0) {
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c432c', roughness: 0.96 });
    const leafMats = [
      new THREE.MeshStandardMaterial({ color: '#3b6d31', roughness: 0.88 }),
      new THREE.MeshStandardMaterial({ color: '#4b823c', roughness: 0.86 }),
      new THREE.MeshStandardMaterial({ color: '#2f5927', roughness: 0.9 }),
    ];

    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const trunkH = 3.2 * scale;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2 * scale, 0.32 * scale, trunkH, 7),
      trunkMat
    );
    trunk.position.y = trunkH * 0.5;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    g.add(trunk);

    // Multi-cluster neem / peepal inspired shade canopy
    const puffs = [
      { ox: 0, oy: 4.2, oz: 0, r: 2.25, m: 0 },
      { ox: -1.1, oy: 3.7, oz: 0.7, r: 1.55, m: 1 },
      { ox: 1.15, oy: 3.8, oz: -0.65, r: 1.65, m: 2 },
      { ox: 0.3, oy: 4.9, oz: 0.5, r: 1.4, m: 1 },
    ];
    for (const pf of puffs) {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(pf.r * scale, 1), leafMats[pf.m]);
      puff.position.set(pf.ox * scale, pf.oy * scale, pf.oz * scale);
      puff.scale.y = 0.78;
      puff.castShadow = true;
      g.add(puff);
    }

    this.root.add(g);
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
    // Roadside concrete jersey barriers near NH-19 outer shoulder
    const barrierMat = new THREE.MeshStandardMaterial({ color: '#a8a29e', roughness: 0.92 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.7 });
    const barrierPositions = [
      { x: -30, z: -10.8 }, { x: -33.2, z: -10.8 },
      { x: 30, z: 10.8 }, { x: 33.2, z: 10.8 },
    ];
    for (const bp of barrierPositions) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.95, 0.62), barrierMat);
      mesh.position.set(bp.x, 0.475, bp.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.16, 0.64), stripeMat);
      top.position.set(bp.x, 0.85, bp.z);
      this.root.add(mesh, top);
      this.physics.addStaticBox({ x: bp.x, y: 0.475, z: bp.z, w: 2.6, h: 0.95, d: 0.62 });
    }

    // Small roadside chai stall kiosk near SE corner of Subhash Chowk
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
    canopy.castShadow = true;
    const postMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.5, roughness: 0.5 });
    for (const ox of [-1.2, 1.2]) {
      for (const oz of [-0.62, 0.62]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6), postMat);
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
        message: 'Auraiya City Origin (26.4660°N, 79.5125°E). Real OpenStreetMap road streaming for Dibiyapur, Phaphund, Babarpur Ajitmal, Muradganj & Yamuna arrives in Milestone 4.',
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
      {
        id: 'vehicle_bay',
        x: 22.0,
        z: 6.2,
        label: 'NH-19 Vehicle Point',
        message: 'Cars and motorcycles with Rapier driving physics, enter/exit and speedometer unlock in Milestone 3.',
        radius: 3.6,
        color: '#38bdf8',
      },
    ];

    for (const s of spots) {
      const ringGeo = new THREE.RingGeometry(0.65, 0.9, 24);
      const ringMat = new THREE.MeshBasicMaterial({
        color: s.color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(s.x, WORLD_BOUNDS.sidewalkHeight + 0.06, s.z);
      this.root.add(ring);

      const beaconGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.35, 8);
      const beaconMat = new THREE.MeshBasicMaterial({
        color: s.color,
        transparent: true,
        opacity: 0.55,
      });
      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      beacon.position.set(s.x, WORLD_BOUNDS.sidewalkHeight + 0.7, s.z);
      this.root.add(beacon);

      this.interactables.push({ ...s, ring, beacon });
      this.mapData.interactables.push({ x: s.x, z: s.z, color: s.color, label: s.label });
    }
  }

  buildPerimeterGuardrails() {
    const b = WORLD_BOUNDS.halfSize;
    const railMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.5, metalness: 0.55 });
    const h = 1.4;
    const t = 0.8;
    const walls = [
      { x: 0, z: -b, w: b * 2, d: t },
      { x: 0, z: b, w: b * 2, d: t },
      { x: -b, z: 0, w: t, d: b * 2 },
      { x: b, z: 0, w: t, d: b * 2 },
    ];
    for (const w of walls) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w.w, h, w.d), railMat);
      m.position.set(w.x, h * 0.5, w.z);
      this.root.add(m);
      this.physics.addStaticBox({ x: w.x, y: 2.0, z: w.z, w: w.w, h: 4.0, d: w.d });
    }
  }

  findNearestInteractable(pos) {
    let best = null;
    let bestDist = Infinity;
    for (const item of this.interactables) {
      const d = Math.hypot(pos.x - item.x, pos.z - item.z);
      if (d <= item.radius && d < bestDist) {
        bestDist = d;
        best = item;
      }
    }
    return best;
  }

  update(dt) {
    // Animate traffic signal phases (EW vs NS)
    this.signalTimer = (this.signalTimer + dt) % 16;
    const t = this.signalTimer;
    for (const tl of this.trafficLights) {
      const localT = tl.phase === 0 ? t : (t + 8) % 16;
      const green = localT < 6.5;
      const amber = localT >= 6.5 && localT < 8.0;
      const red = localT >= 8.0;
      tl.greenMat.emissiveIntensity = green ? 2.4 : 0.08;
      tl.amberMat.emissiveIntensity = amber ? 2.4 : 0.08;
      tl.redMat.emissiveIntensity = red ? 2.4 : 0.08;
    }

    // Gentle pulse on interactive marker rings
    const pulse = 0.92 + Math.sin(performance.now() * 0.004) * 0.12;
    for (const item of this.interactables) {
      item.ring.scale.set(pulse, pulse, 1);
      item.beacon.rotation.y += dt * 1.4;
    }
  }
}
