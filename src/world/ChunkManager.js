import * as THREE from 'three';
import osmData from './osm/auraiyaOsmData.json';
import { CHUNK_CONFIG, WORLD_BOUNDS } from '../config/constants.js';
import { makePbrMaterial } from './PbrTextures.js';

function distToSegment(px, pz, x1, z1, x2, z2) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return Math.hypot(px - x1, pz - z1);
  let t = ((px - x1) * dx + (pz - z1) * dz) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), pz - (z1 + t * dz));
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Chunk-based OpenStreetMap Auraiya City Expansion Manager.
 * Streams real OSM roads (NH-19, SH-21, tertiary, residential), 3 real OSM
 * building footprints, verified OSM healthcare amenities, and clearly labeled
 * UP small-town placeholder architecture (shops, houses, petrol stations, bus
 * stops, parking bays, dividers, streetlights, trees, road signs) with per-chunk
 * LOD and dynamic Rapier collider activation for stable mobile FPS.
 */
export class ChunkManager {
  constructor(scene, physics, textureFactory) {
    this.scene = scene;
    this.physics = physics;
    this.tex = textureFactory;
    this.chunkSize = CHUNK_CONFIG.size;

    this.root = new THREE.Group();
    this.root.name = 'auraiya_osm_chunks';
    this.scene.add(this.root);

    this.osmData = osmData;
    this.allSegments = []; // Flat list of road segments for clearance checks & minimap
    this.chunkBuckets = new Map(); // key "cx,cz" -> data descriptor
    this.loadedChunks = new Map(); // key -> { cx, cz, group, baseGroup, detailGroup, colliders, disposableGeos }

    this.lastCenterKey = '';
    this.lastPresetKey = 'low';
    this.activeColliderCount = 0;
    this.activeLODHigh = 0;
    this.activeLODLow = 0;

    // Public lists shared with Minimap & Locations UI (1:1 world consistency)
    this.cityPois = [];
    this.placeholderBuildings = [];
    this.sharedGeos = {};
    this.sharedMats = {};

    this._dummy = new THREE.Object3D();
    this._initSharedAssets();
    this._prepareWorldIndex();
  }

  _chunkKey(cx, cz) {
    return `${cx},${cz}`;
  }

  _worldToChunk(x, z) {
    return {
      cx: Math.floor(x / this.chunkSize),
      cz: Math.floor(z / this.chunkSize),
    };
  }

  _getBucket(cx, cz) {
    const key = this._chunkKey(cx, cz);
    if (!this.chunkBuckets.has(key)) {
      this.chunkBuckets.set(key, {
        cx,
        cz,
        roadSegs: [],
        joints: [],
        osmBuildings: [],
        proceduralBuildings: [],
        amenities: [],
        petrolStations: [],
        busStops: [],
        parkingLots: [],
        trees: [],
        streetlights: [],
        roadSigns: [],
        dividers: [],
        bollards: [],
        kiosks: [],
      });
    }
    return this.chunkBuckets.get(key);
  }

  _initSharedAssets() {
    this.sharedGeos = {
      unitBox: new THREE.BoxGeometry(1, 1, 1),
      unitPlane: new THREE.PlaneGeometry(1, 1),
      unitDisk: new THREE.CircleGeometry(1, 14),
      trunk: new THREE.CylinderGeometry(0.18, 0.28, 3.0, 8),
      canopy: new THREE.SphereGeometry(1, 10, 8),
      pole: new THREE.CylinderGeometry(0.08, 0.13, 6.2, 8),
      tank: new THREE.CylinderGeometry(0.62, 0.62, 1.2, 8),
      pillar: new THREE.CylinderGeometry(0.16, 0.18, 4.6, 8),
    };

    const asphaltMain = this.tex.getAsphaltMaterial(1, 5);
    const asphaltLink = this.tex.getAsphaltMaterial(1, 3);
    const sidewalkMat = this.tex.getSidewalkMaterial(2, 6);

    this.sharedMats = {
      roadTrunk: asphaltMain,
      roadPrimary: asphaltMain,
      roadSecondary: asphaltLink,
      roadResidential: asphaltLink,
      roadConnector: asphaltMain,
      sidewalk: sidewalkMat,
      whiteStripe: new THREE.MeshBasicMaterial({ color: '#e5e7eb' }),
      yellowStripe: new THREE.MeshBasicMaterial({ color: '#eab308' }),
      divider: new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.9 }),
      dividerCap: new THREE.MeshStandardMaterial({ color: '#d99b18', roughness: 0.8 }),
      // Full PBR Indian facades with procedural noise, normalMap & glossy glass vs matte plaster roughnessMap!
      bldShopCream: makePbrMaterial('facade_shop', { color: '#e0ccb0', accent: '#991b1b', seed: 1, normalScale: 1.0 }),
      bldShopOchre: makePbrMaterial('facade_shop', { color: '#d8b382', accent: '#0f5c4d', seed: 2, normalScale: 1.0 }),
      bldShopSlate: makePbrMaterial('facade_shop', { color: '#c5d0d8', accent: '#1e3a8a', seed: 3, normalScale: 1.0 }),
      bldResTerra: makePbrMaterial('facade_res', { color: '#ca8e72', seed: 4, normalScale: 0.95 }),
      bldResSage: makePbrMaterial('facade_res', { color: '#b5c4b0', seed: 5, normalScale: 0.95 }),
      bldResCream: makePbrMaterial('facade_res', { color: '#e3d7c3', seed: 6, normalScale: 0.95 }),
      bldOsm: makePbrMaterial('concrete', { color: '#cbd5e1', rx: 0.12, ry: 0.12, seed: 8, normalScale: 0.9 }),
      parapet: makePbrMaterial('concrete', { color: '#bfa98d', seed: 9, normalScale: 0.85 }),
      tankDark: new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.6 }),
      tankLight: new THREE.MeshStandardMaterial({ color: '#d6d3cb', roughness: 0.6 }),
      hospitalWall: new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.72 }),
      hospitalTrim: new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.62 }),
      hospitalApron: new THREE.MeshStandardMaterial({ color: '#8d969f', roughness: 0.92 }),
      crossRed: new THREE.MeshBasicMaterial({ color: '#dc2626' }),
      petrolRoofOrange: new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.52 }),
      petrolRoofBlue: new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.52 }),
      petrolApron: new THREE.MeshStandardMaterial({ color: '#5b616a', roughness: 0.88 }),
      busRoof: new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.6 }),
      busWall: new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.72 }),
      parkingPad: new THREE.MeshStandardMaterial({ color: '#3b424c', roughness: 0.9 }),
      pole: new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5, metalness: 0.55 }),
      bollard: new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.45, metalness: 0.25 }),
      lamp: new THREE.MeshBasicMaterial({ color: '#fde68a' }),
      trunk: new THREE.MeshStandardMaterial({ color: '#5c432c', roughness: 0.96 }),
      leafA: new THREE.MeshStandardMaterial({ color: '#3b6d31', roughness: 0.88 }),
      leafB: new THREE.MeshStandardMaterial({ color: '#4d853d', roughness: 0.86 }),
      signGreen: new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.5 }),
      awningRed: new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.68 }),
      awningBlue: new THREE.MeshStandardMaterial({ color: '#1e40af', roughness: 0.68 }),
      awningAmber: new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.68 }),
      kioskWood: new THREE.MeshStandardMaterial({ color: '#7c4d2b', roughness: 0.86 }),
    };
  }

  _minDistToRoad(px, pz) {
    let best = Infinity;
    for (let i = 0; i < this.allSegments.length; i++) {
      const s = this.allSegments[i];
      const d = distToSegment(px, pz, s.x1, s.z1, s.x2, s.z2) - s.w * 0.5;
      if (d < best) best = d;
    }
    return best;
  }

  _isInsideStarterHub(x, z, pad = 166) {
    return Math.abs(x) < pad && Math.abs(z) < pad;
  }

  _prepareWorldIndex() {
    const city = WORLD_BOUNDS.city;
    const jointSeen = new Set();

    const registerRoad = (road, isConnector = false) => {
      const pts = road.pts;
      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, z1] = pts[i];
        const [x2, z2] = pts[i + 1];
        const dx = x2 - x1;
        const dz = z2 - z1;
        const len = Math.hypot(dx, dz);
        if (len < 1.5) continue;

        const mx = (x1 + x2) * 0.5;
        const mz = (z1 + z2) * 0.5;
        const seg = {
          x1,
          z1,
          x2,
          z2,
          mx,
          mz,
          len,
          angle: Math.atan2(dx, dz),
          planeAngle: -Math.atan2(dx, -dz), // Exact rz after rx=-PI/2 so +Y aligns with (dx, dz)
          w: road.w,
          cls: road.cls,
          ref: road.ref || '',
          isConnector,
        };
        this.allSegments.push(seg);

        // Register in chunk of midpoint (and endpoints if crossing boundary so roads never clip)
        const keys = new Set();
        for (const [px, pz] of [[x1, z1], [mx, mz], [x2, z2]]) {
          const { cx, cz } = this._worldToChunk(px, pz);
          keys.add(`${cx},${cz}`);
        }
        // Only assign visual segment once to midpoint chunk to avoid overlapping z-fight
        const midChunk = this._worldToChunk(mx, mz);
        const bucket = this._getBucket(midChunk.cx, midChunk.cz);
        bucket.roadSegs.push(seg);

        // Circular asphalt joint cap at intersections/bends
        for (const [px, pz] of [[x1, z1], [x2, z2]]) {
          const jKey = `${Math.round(px)},${Math.round(pz)}`;
          if (!jointSeen.has(jKey)) {
            jointSeen.add(jKey);
            const jc = this._worldToChunk(px, pz);
            this._getBucket(jc.cx, jc.cz).joints.push({ x: px, z: pz, r: road.w * 0.53, cls: road.cls });
          }
        }
      }
    };

    for (const r of this.osmData.roads) registerRoad(r, false);
    for (const c of this.osmData.connectors) registerRoad(c, true);

    // 1. Register 3 real OSM building footprints
    for (const ob of this.osmData.osmBuildings) {
      const { cx, cz } = this._worldToChunk(ob.cx, ob.cz);
      this._getBucket(cx, cz).osmBuildings.push(ob);
    }

    // 2. Register 3 verified OSM amenities (deduplicate co-located Blood Bank pin on minimap)
    for (const am of this.osmData.amenities) {
      if (am.x < city.minX || am.x > city.maxX || am.z < city.minZ || am.z > city.maxZ) continue;
      const { cx, cz } = this._worldToChunk(am.x, am.z);
      this._getBucket(cx, cz).amenities.push(am);
      const alreadyPinned = this.cityPois.some(
        (p) => p.verified && Math.hypot(p.x - am.x, p.z - am.z) < 14
      );
      if (!alreadyPinned) {
        this.cityPois.push({
          id: `osm_${am.id}`,
          name: am.name.replace('Blood Bank - Auriya', 'District Hospital'),
          x: am.x,
          z: am.z,
          type: am.amenity === 'blood_bank' ? 'hospital' : am.amenity,
          verified: true,
          color: '#0d9488',
        });
      }
    }

    // 3. Place 2 UP-style Petrol Stations near real NH-19 & SH-21 corridors (marked placeholder)
    const nhAnchor = this.osmData.anchors.find((a) => a.id === 'nh19_bypass');
    const shAnchor = this.osmData.anchors.find((a) => a.id === 'sh21_corridor');
    const tryPlaceOffset = (baseX, baseZ, distList, clearanceReq) => {
      for (const [ox, oz] of distList) {
        const px = baseX + ox;
        const pz = baseZ + oz;
        if (px < city.minX + 40 || px > city.maxX - 40 || pz < city.minZ + 40 || pz > city.maxZ - 40) continue;
        if (this._isInsideStarterHub(px, pz, 185)) continue;
        if (this._minDistToRoad(px, pz) >= clearanceReq) return { x: px, z: pz };
      }
      return null;
    };

    const stationCandidates = [
      {
        label: 'NH-19 Highway Fuel (Placeholder)',
        colorKey: 'orange',
        base: nhAnchor ? [nhAnchor.x, nhAnchor.z] : [-1050, 480],
        offsets: [[24, -22], [-26, -24], [28, 22], [-28, 26], [36, 0]],
      },
      {
        label: 'SH-21 Dibiyapur Rd Fuel (Placeholder)',
        colorKey: 'blue',
        base: shAnchor ? [shAnchor.x, shAnchor.z] : [-820, -450],
        offsets: [[24, 14], [-26, -12], [22, -24], [-24, 24], [34, 0]],
      },
    ];
    for (const sc of stationCandidates) {
      const pos = tryPlaceOffset(sc.base[0], sc.base[1], sc.offsets, 9.5);
      if (pos) {
        const { cx, cz } = this._worldToChunk(pos.x, pos.z);
        this._getBucket(cx, cz).petrolStations.push({ x: pos.x, z: pos.z, colorKey: sc.colorKey, label: sc.label });
        this.cityPois.push({
          id: `fuel_${sc.colorKey}`,
          name: sc.label,
          x: pos.x,
          z: pos.z,
          type: 'fuel',
          verified: false,
          color: '#f97316',
        });
      }
    }

    // 4. Add Public Parking Bays near District Hospital & Auraiya Town center (placeholder)
    const hosp = this.osmData.amenities.find((a) => a.amenity === 'hospital');
    const townAnchor = this.osmData.anchors.find((a) => a.id === 'auraiya_town');
    for (const [label, bx, bz] of [
      ['Hospital Public Parking (Placeholder)', hosp ? hosp.x : -464, hosp ? hosp.z : 375],
      ['Auraiya Market Parking (Placeholder)', townAnchor ? townAnchor.x : -233, townAnchor ? townAnchor.z : 165],
    ]) {
      const pos = tryPlaceOffset(bx, bz, [[26, 0], [-26, 0], [0, 26], [0, -26], [28, 20]], 6.0);
      if (pos) {
        const { cx, cz } = this._worldToChunk(pos.x, pos.z);
        this._getBucket(cx, cz).parkingLots.push({ x: pos.x, z: pos.z, w: 16, d: 11, label });
        this.cityPois.push({
          id: `park_${Math.round(pos.x)}`,
          name: label,
          x: pos.x,
          z: pos.z,
          type: 'parking',
          verified: false,
          color: '#38bdf8',
        });
      }
    }

    // 5. Deterministically scatter dense Indian UP-style market shops, residential mohalla houses,
    //    bus stops, kiosks, bollards, streetlights, dividers, trees & road signs along real OSM roads
    const shopPalKeys = ['bldShopCream', 'bldShopOchre', 'bldShopSlate'];
    const resPalKeys = ['bldResTerra', 'bldResSage', 'bldResCream'];
    const awnKeys = ['awningRed', 'awningBlue', 'awningAmber'];

    // Extra public parking near Arya Clinic & NH-19 corridor
    const arya = this.osmData.amenities.find((a) => a.name && a.name.toLowerCase().includes('arya'));
    for (const [label, bx, bz] of [
      ['Arya Clinic Parking (Placeholder)', arya ? arya.x : 154, arya ? arya.z : 255],
      ['NH-19 Highway Rest Parking (Placeholder)', nhAnchor ? nhAnchor.x : -1112, nhAnchor ? nhAnchor.z : 497],
    ]) {
      const pos = tryPlaceOffset(bx, bz, [[28, 12], [-28, 14], [18, -26], [-22, -24], [34, 0]], 7.5);
      if (pos) {
        const { cx, cz } = this._worldToChunk(pos.x, pos.z);
        this._getBucket(cx, cz).parkingLots.push({ x: pos.x, z: pos.z, w: 16, d: 11, label });
        this.cityPois.push({
          id: `park_${Math.round(pos.x)}_${Math.round(pos.z)}`,
          name: label,
          x: pos.x,
          z: pos.z,
          type: 'parking',
          verified: false,
          color: '#38bdf8',
        });
      }
    }

    const isClearOfSpecial = (px, pz, minD) => {
      for (const poi of this.cityPois) {
        if (Math.hypot(px - poi.x, pz - poi.z) < minD) return false;
      }
      for (const ob of this.osmData.osmBuildings) {
        if (Math.hypot(px - ob.cx, pz - ob.cz) < minD) return false;
      }
      return true;
    };

    const placedBuildings = [];
    const rand = seededRand(206122); // Auraiya PIN code seed!

    const tryAddBuilding = ({ px, pz, w, d, h, ry, isShop, hasRoadClearance }) => {
      if (px < city.minX + 18 || px > city.maxX - 18 || pz < city.minZ + 18 || pz > city.maxZ - 18) return false;
      if (this._isInsideStarterHub(px, pz, 174)) return false;
      const halfDiag = Math.hypot(w, d) * 0.5;
      if (this._minDistToRoad(px, pz) < halfDiag + hasRoadClearance) return false;
      if (!isClearOfSpecial(px, pz, halfDiag + 10.5)) return false;
      for (let j = placedBuildings.length - 1; j >= Math.max(0, placedBuildings.length - 140); j--) {
        const pb = placedBuildings[j];
        if (Math.hypot(px - pb.x, pz - pb.z) < halfDiag + pb.r + 1.8) return false;
      }
      const pal = isShop ? shopPalKeys : resPalKeys;
      const bld = {
        x: px,
        z: pz,
        w,
        d,
        h,
        ry,
        matKey: pal[Math.floor(rand() * pal.length)],
        awningKey: isShop && rand() < 0.6 ? awnKeys[Math.floor(rand() * awnKeys.length)] : null,
        hasTank: rand() < 0.72,
        tankDark: rand() < 0.5,
      };
      placedBuildings.push({ x: px, z: pz, r: halfDiag });
      this.placeholderBuildings.push({ x: px, z: pz, w, d, ry });
      const bc = this._worldToChunk(px, pz);
      this._getBucket(bc.cx, bc.cz).proceduralBuildings.push(bld);
      return true;
    };

    for (let si = 0; si < this.allSegments.length; si++) {
      const s = this.allSegments[si];
      if (s.len < 14) continue;
      const nx = -Math.cos(s.angle);
      const nz = Math.sin(s.angle);

      // Dividers on long straight NH-19 trunk segments
      if (s.cls === 'trunk' && s.len > 42 && !this._isInsideStarterHub(s.mx, s.mz, 165)) {
        const dc = this._worldToChunk(s.mx, s.mz);
        this._getBucket(dc.cx, dc.cz).dividers.push({
          x: s.mx,
          z: s.mz,
          len: Math.min(s.len - 18, 60),
          ry: s.angle,
        });
      }

      // Streetlights every ~40m on major roads outside starter hub
      if ((s.cls === 'trunk' || s.cls === 'primary' || s.cls === 'tertiary' || s.isConnector) && s.len > 30) {
        const count = Math.min(4, Math.floor(s.len / 40));
        for (let k = 0; k < count; k++) {
          const t = (k + 0.5) / count;
          const side = k % 2 === 0 ? 1 : -1;
          const lx = s.x1 + (s.x2 - s.x1) * t + nx * side * (s.w * 0.5 + 2.1);
          const lz = s.z1 + (s.z2 - s.z1) * t + nz * side * (s.w * 0.5 + 2.1);
          if (this._isInsideStarterHub(lx, lz, 166)) continue;
          if (this._minDistToRoad(lx, lz) < 1.3) continue;
          const lc = this._worldToChunk(lx, lz);
          this._getBucket(lc.cx, lc.cz).streetlights.push({ x: lx, z: lz, ry: s.angle });
        }
      }

      // Roadside bollards marking junctions on primary/trunk/tertiary roads
      if ((s.cls === 'trunk' || s.cls === 'primary' || s.cls === 'tertiary') && s.len > 28 && si % 2 === 0) {
        for (const side of [-1, 1]) {
          const blx = s.x1 + nx * side * (s.w * 0.5 + 1.5);
          const blz = s.z1 + nz * side * (s.w * 0.5 + 1.5);
          if (this._isInsideStarterHub(blx, blz, 170)) continue;
          if (this._minDistToRoad(blx, blz) < 0.9) continue;
          const bc = this._worldToChunk(blx, blz);
          this._getBucket(bc.cx, bc.cz).bollards.push({ x: blx, z: blz });
        }
      }

      // Occasional UP Bus Stops along SH-21 & major tertiary corridors
      if ((s.cls === 'primary' || s.cls === 'tertiary') && s.len > 48 && si % 7 === 2) {
        const bx = s.mx + nx * (s.w * 0.5 + 3.4);
        const bz = s.mz + nz * (s.w * 0.5 + 3.4);
        if (!this._isInsideStarterHub(bx, bz, 178) && this._minDistToRoad(bx, bz) >= 2.2 && isClearOfSpecial(bx, bz, 16)) {
          const bc = this._worldToChunk(bx, bz);
          this._getBucket(bc.cx, bc.cz).busStops.push({ x: bx, z: bz, ry: s.angle });
          this.cityPois.push({
            id: `bus_${si}`,
            name: 'Auraiya Bus Stop (Placeholder)',
            x: bx,
            z: bz,
            type: 'bus',
            verified: false,
            color: '#0ea5e9',
          });
        }
      }

      // Occasional roadside chai/fruit kiosks along market streets
      if ((s.cls === 'tertiary' || s.cls === 'residential') && s.len > 36 && si % 6 === 1) {
        const kx = s.mx - nx * (s.w * 0.5 + 3.1);
        const kz = s.mz - nz * (s.w * 0.5 + 3.1);
        if (!this._isInsideStarterHub(kx, kz, 175) && this._minDistToRoad(kx, kz) >= 2.1 && isClearOfSpecial(kx, kz, 12)) {
          const kc = this._worldToChunk(kx, kz);
          this._getBucket(kc.cx, kc.cz).kiosks.push({ x: kx, z: kz, ry: s.angle });
        }
      }

      // Occasional Direction Road Signboards at key junctions
      if ((s.cls === 'trunk' || s.cls === 'primary') && si % 6 === 0) {
        const sx = s.x1 + nx * (s.w * 0.5 + 2.9);
        const sz = s.z1 + nz * (s.w * 0.5 + 2.9);
        if (!this._isInsideStarterHub(sx, sz, 175) && this._minDistToRoad(sx, sz) >= 1.9) {
          const sc = this._worldToChunk(sx, sz);
          this._getBucket(sc.cx, sc.cz).roadSigns.push({ x: sx, z: sz, ry: s.angle });
        }
      }

      // Street-front Indian commercial shops & residential houses + 2nd-row mohalla infill
      const step = s.cls === 'residential' ? 21 : s.cls === 'tertiary' ? 23 : 30;
      const samples = Math.max(1, Math.min(6, Math.floor(s.len / step)));
      for (let k = 0; k < samples; k++) {
        const t = (k + 0.5) / samples;
        const bxBase = s.x1 + (s.x2 - s.x1) * t;
        const bzBase = s.z1 + (s.z2 - s.z1) * t;

        for (const side of [-1, 1]) {
          if (rand() < 0.14) continue;
          const isShop = s.cls !== 'residential' && rand() < 0.72;
          const w = 10 + rand() * 7;
          const d = 8.5 + rand() * 5.5;
          const h = isShop ? 7.8 + rand() * 6.0 : 5.6 + rand() * 4.8;
          const offset = s.w * 0.5 + d * 0.5 + 4.8 + rand() * 2.2;
          tryAddBuilding({
            px: bxBase + nx * side * offset,
            pz: bzBase + nz * side * offset,
            w,
            d,
            h,
            ry: s.angle,
            isShop,
            hasRoadClearance: 1.5,
          });

          // 2nd-row mohalla residential infill fills empty grass pockets inside the city
          if (rand() < 0.65) {
            const w2 = 10 + rand() * 8;
            const d2 = 9 + rand() * 6;
            const h2 = 5.4 + rand() * 5.6;
            const offset2 = offset + d * 0.5 + d2 * 0.5 + 7.5 + rand() * 5.0;
            tryAddBuilding({
              px: bxBase + nx * side * offset2,
              pz: bzBase + nz * side * offset2,
              w: w2,
              d: d2,
              h: h2,
              ry: s.angle,
              isShop: false,
              hasRoadClearance: 2.5,
            });
          }
        }
      }

      // Neem/Peepal roadside shade trees
      const treeStep = s.cls === 'trunk' ? 30 : 38;
      if (s.len > 22) {
        const tc = Math.min(4, Math.floor(s.len / treeStep));
        for (let k = 0; k < tc; k++) {
          const t = (k + 0.35) / tc;
          const side = (si + k) % 2 === 0 ? 1 : -1;
          const tx = s.x1 + (s.x2 - s.x1) * t + nx * side * (s.w * 0.5 + 3.1);
          const tz = s.z1 + (s.z2 - s.z1) * t + nz * side * (s.w * 0.5 + 3.1);
          if (tx < city.minX + 12 || tx > city.maxX - 12 || tz < city.minZ + 12 || tz > city.maxZ - 12) continue;
          if (this._isInsideStarterHub(tx, tz, 170)) continue;
          if (this._minDistToRoad(tx, tz) < 2.2) continue;
          if (!isClearOfSpecial(tx, tz, 8.5)) continue;
          const bucket = this._getBucket(...Object.values(this._worldToChunk(tx, tz)));
          bucket.trees.push({ x: tx, z: tz, s: 0.85 + rand() * 0.48 });
        }
      }
    }
  }

  _buildInstanced(parent, list, geo, mat, opts = {}) {
    if (!list.length) return null;
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    mesh.castShadow = Boolean(opts.castShadow);
    mesh.receiveShadow = Boolean(opts.receiveShadow);
    const d = this._dummy;
    const tint = opts.tint ? new THREE.Color() : null;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      d.position.set(t.x, t.y, t.z);
      d.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
      d.scale.set(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
      if (tint && t.tint) {
        tint.set(t.tint);
        mesh.setColorAt(i, tint);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    parent.add(mesh);
    return mesh;
  }

  _createChunkVisuals(bucket) {
    const group = new THREE.Group();
    group.name = `chunk_${bucket.cx}_${bucket.cz}`;
    const baseGroup = new THREE.Group();
    const detailGroup = new THREE.Group();
    group.add(baseGroup, detailGroup);

    const disposableGeos = [];

    // Road plane batches by class
    const roadBatches = {
      trunk: [],
      primary: [],
      tertiary: [],
      residential: [],
      connector: [],
    };
    const whiteStripes = [];
    const yellowStripes = [];
    const dividers = [];
    const dividerCaps = [];

    for (const seg of bucket.roadSegs) {
      const key =
        seg.isConnector
          ? 'connector'
          : seg.cls === 'trunk'
            ? 'trunk'
            : seg.cls === 'primary'
              ? 'primary'
              : seg.cls === 'tertiary' || seg.cls === 'tertiary_link' || seg.cls === 'motorway_link'
                ? 'tertiary'
                : 'residential';
      const y =
        key === 'trunk' ? 0.029 : key === 'primary' ? 0.027 : key === 'connector' ? 0.028 : key === 'tertiary' ? 0.024 : 0.021;
      roadBatches[key].push({
        x: seg.mx,
        y,
        z: seg.mz,
        rx: -Math.PI / 2,
        ry: 0,
        rz: seg.planeAngle,
        sx: seg.w,
        sy: seg.len + 0.6,
        sz: 1,
      });

      // Textured interlocking concrete footpaths flanking both sides of every road!
      if (!roadBatches.sidewalk) roadBatches.sidewalk = [];
      roadBatches.sidewalk.push({
        x: seg.mx,
        y: 0.014,
        z: seg.mz,
        rx: -Math.PI / 2,
        ry: 0,
        rz: seg.planeAngle,
        sx: seg.w + 4.4,
        sy: seg.len + 1.4,
        sz: 1,
      });

      // Center & edge lane markings (in detailGroup so outer LOD hides them)
      if (seg.len > 14) {
        const dashCount = Math.min(8, Math.floor(seg.len / 9));
        for (let k = 0; k < dashCount; k++) {
          const t = (k + 0.5) / dashCount;
          const dx = seg.x1 + (seg.x2 - seg.x1) * t;
          const dz = seg.z1 + (seg.z2 - seg.z1) * t;
          const target = seg.cls === 'trunk' || seg.cls === 'primary' ? whiteStripes : yellowStripes;
          target.push({ x: dx, y: y + 0.015, z: dz, rx: -Math.PI / 2, ry: 0, rz: seg.planeAngle, sx: 0.2, sy: 3.4, sz: 1 });
        }
      }

      // Zebra crossing stripes near junctions on main/tertiary roads
      if ((seg.cls === 'trunk' || seg.cls === 'primary' || seg.cls === 'tertiary') && seg.len > 30) {
        const tx = (seg.x2 - seg.x1) / seg.len;
        const tz = (seg.z2 - seg.z1) / seg.len;
        const nx = -tz;
        const nz = tx;
        const cx = seg.x1 + tx * 4.5;
        const cz = seg.z1 + tz * 4.5;
        const bars = Math.max(4, Math.floor(seg.w / 1.8));
        for (let b = 0; b < bars; b++) {
          const off = ((b + 0.5) / bars - 0.5) * (seg.w - 1.4);
          whiteStripes.push({
            x: cx + nx * off,
            y: y + 0.017,
            z: cz + nz * off,
            rx: -Math.PI / 2,
            ry: 0,
            rz: seg.planeAngle,
            sx: 0.65,
            sy: 2.8,
            sz: 1,
          });
        }
      }
    }

    // Joints (smooth intersections/bends)
    const jointBatches = {
      trunk: [],
      primary: [],
      residential: [],
      sidewalk: [],
    };
    for (const j of bucket.joints) {
      const jk = j.cls === 'trunk' ? 'trunk' : j.cls === 'primary' ? 'primary' : 'residential';
      const jy = jk === 'trunk' ? 0.028 : jk === 'primary' ? 0.026 : 0.02;
      jointBatches[jk].push({ x: j.x, y: jy, z: j.z, rx: -Math.PI / 2, ry: 0, rz: 0, sx: j.r, sy: j.r, sz: 1 });
      jointBatches.sidewalk.push({ x: j.x, y: 0.013, z: j.z, rx: -Math.PI / 2, ry: 0, rz: 0, sx: j.r + 2.2, sy: j.r + 2.2, sz: 1 });
    }

    const recv = { receiveShadow: true };
    const roadShadow = { castShadow: true, receiveShadow: true };
    this._buildInstanced(baseGroup, roadBatches.sidewalk || [], this.sharedGeos.unitPlane, this.sharedMats.sidewalk, recv);
    this._buildInstanced(baseGroup, jointBatches.sidewalk, this.sharedGeos.unitDisk, this.sharedMats.sidewalk, recv);
    this._buildInstanced(baseGroup, roadBatches.trunk, this.sharedGeos.unitPlane, this.sharedMats.roadTrunk, recv);
    this._buildInstanced(baseGroup, roadBatches.primary, this.sharedGeos.unitPlane, this.sharedMats.roadPrimary, recv);
    this._buildInstanced(baseGroup, roadBatches.tertiary, this.sharedGeos.unitPlane, this.sharedMats.roadSecondary, recv);
    this._buildInstanced(baseGroup, roadBatches.residential, this.sharedGeos.unitPlane, this.sharedMats.roadResidential, recv);
    this._buildInstanced(baseGroup, roadBatches.connector, this.sharedGeos.unitPlane, this.sharedMats.roadConnector, recv);
    this._buildInstanced(baseGroup, jointBatches.trunk, this.sharedGeos.unitDisk, this.sharedMats.roadTrunk, recv);
    this._buildInstanced(baseGroup, jointBatches.primary, this.sharedGeos.unitDisk, this.sharedMats.roadPrimary, recv);
    this._buildInstanced(baseGroup, jointBatches.residential, this.sharedGeos.unitDisk, this.sharedMats.roadResidential, recv);

    this._buildInstanced(detailGroup, whiteStripes, this.sharedGeos.unitPlane, this.sharedMats.whiteStripe);
    this._buildInstanced(detailGroup, yellowStripes, this.sharedGeos.unitPlane, this.sharedMats.yellowStripe);

    // Road dividers on wide NH-19 segments
    for (const dv of bucket.dividers) {
      dividers.push({ x: dv.x, y: 0.22, z: dv.z, ry: dv.ry, sx: 1.0, sy: 0.44, sz: dv.len });
      dividerCaps.push({ x: dv.x, y: 0.48, z: dv.z, ry: dv.ry, sx: 1.04, sy: 0.1, sz: dv.len });
    }
    this._buildInstanced(baseGroup, dividers, this.sharedGeos.unitBox, this.sharedMats.divider, roadShadow);
    this._buildInstanced(detailGroup, dividerCaps, this.sharedGeos.unitBox, this.sharedMats.dividerCap, roadShadow);

    // Real OSM building footprints (extruded accurately from OSM vertices!)
    for (const ob of bucket.osmBuildings) {
      const shape = new THREE.Shape();
      ob.pts.forEach(([px, pz], idx) => {
        if (idx === 0) shape.moveTo(px - ob.cx, -(pz - ob.cz));
        else shape.lineTo(px - ob.cx, -(pz - ob.cz));
      });
      shape.closePath();
      const height = 9.5;
      const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      disposableGeos.push(geo);
      const isHospitalFootprint = bucket.amenities.some(
        (am) => Math.hypot(am.x - ob.cx, am.z - ob.cz) < 22
      );
      const mesh = new THREE.Mesh(geo, isHospitalFootprint ? this.sharedMats.hospitalWall : this.sharedMats.bldOsm);
      mesh.position.set(ob.cx, 0, ob.cz);
      baseGroup.add(mesh);

      if (isHospitalFootprint) {
        const apron = new THREE.Mesh(this.sharedGeos.unitPlane, this.sharedMats.hospitalApron);
        apron.rotation.x = -Math.PI / 2;
        apron.position.set(ob.cx, 0.028, ob.cz);
        apron.scale.set(36, 30, 1);
        baseGroup.add(apron);
      }
    }

    // Verified OSM Amenities (avoid duplicate box when real OSM footprint already sits there!)
    const drawnAmenityPos = [];
    for (const am of bucket.amenities) {
      if (drawnAmenityPos.some((p) => Math.hypot(am.x - p.x, am.z - p.z) < 14)) continue;
      drawnAmenityPos.push(am);

      const hasOsmFootprint = this.osmData.osmBuildings.some(
        (ob) => Math.hypot(am.x - ob.cx, am.z - ob.cz) < 22
      );

      const g = new THREE.Group();
      g.position.set(am.x, 0, am.z);

      if (hasOsmFootprint) {
        // Clean teal & red-cross rooftop medical beacon crowning the real OSM building footprint!
        const signBase = new THREE.Mesh(this.sharedGeos.unitBox, this.sharedMats.hospitalTrim);
        signBase.position.y = 11.2;
        signBase.scale.set(7.5, 3.2, 1.2);
        const cv = new THREE.Mesh(this.sharedGeos.unitBox, this.sharedMats.crossRed);
        cv.position.set(0, 11.2, 0.66);
        cv.scale.set(0.62, 2.1, 0.14);
        const ch = new THREE.Mesh(this.sharedGeos.unitBox, this.sharedMats.crossRed);
        ch.position.set(0, 11.2, 0.66);
        ch.scale.set(2.1, 0.62, 0.14);
        const cvB = cv.clone();
        cvB.position.z = -0.66;
        const chB = ch.clone();
        chB.position.z = -0.66;
        const post = new THREE.Mesh(this.sharedGeos.unitBox, this.sharedMats.hospitalTrim);
        post.position.y = 9.8;
        post.scale.set(0.5, 1.6, 0.5);
        g.add(signBase, cv, ch, cvB, chB, post);
      } else {
        const apron = new THREE.Mesh(this.sharedGeos.unitPlane, this.sharedMats.hospitalApron);
        apron.rotation.x = -Math.PI / 2;
        apron.position.y = 0.028;
        apron.scale.set(26, 22, 1);
        const body = new THREE.Mesh(this.sharedGeos.unitBox, this.sharedMats.hospitalWall);
        body.position.y = 4.6;
        body.scale.set(16, 9.2, 12);
        const band = new THREE.Mesh(this.sharedGeos.unitBox, this.sharedMats.hospitalTrim);
        band.position.y = 8.4;
        band.scale.set(16.4, 1.0, 12.4);
        const addCross = (cx, cy, cz, rotY) => {
          const cv = new THREE.Mesh(this.sharedGeos.unitBox, this.sharedMats.crossRed);
          cv.position.set(cx, cy, cz);
          cv.rotation.y = rotY;
          cv.scale.set(0.75, 2.5, 0.18);
          const ch = new THREE.Mesh(this.sharedGeos.unitBox, this.sharedMats.crossRed);
          ch.position.set(cx, cy, cz);
          ch.rotation.y = rotY;
          ch.scale.set(2.5, 0.75, 0.18);
          g.add(cv, ch);
        };
        addCross(0, 6.2, 6.12, 0);
        addCross(0, 6.2, -6.12, Math.PI);
        addCross(8.12, 6.2, 0, Math.PI / 2);
        addCross(-8.12, 6.2, 0, -Math.PI / 2);
        g.add(apron, body, band);
      }
      baseGroup.add(g);
    }

    // Procedural UP-style Petrol Stations (placeholder)
    for (const st of bucket.petrolStations) {
      const g = new THREE.Group();
      g.position.set(st.x, 0, st.z);
      const pad = new THREE.Mesh(this.sharedGeos.unitPlane, this.sharedMats.petrolApron);
      pad.rotation.x = -Math.PI / 2;
      pad.position.y = 0.03;
      pad.scale.set(22, 15, 1);
      const roofMat = st.colorKey === 'orange' ? this.sharedMats.petrolRoofOrange : this.sharedMats.petrolRoofBlue;
      const roof = new THREE.Mesh(this.sharedGeos.unitBox, roofMat);
      roof.position.y = 4.9;
      roof.scale.set(14, 0.9, 8.5);
      for (const px of [-5, 5]) {
        for (const pz of [-2.8, 2.8]) {
          const p = new THREE.Mesh(this.sharedGeos.pillar, this.sharedMats.hospitalWall);
          p.position.set(px, 2.3, pz);
          g.add(p);
        }
      }
      const office = new THREE.Mesh(this.sharedGeos.unitBox, this.sharedMats.hospitalWall);
      office.position.set(0, 2.0, -5.6);
      office.scale.set(7.5, 4.0, 3.2);
      g.add(pad, roof, office);
      baseGroup.add(g);
    }

    // Bus Stops (placeholder)
    for (const bs of bucket.busStops) {
      const g = new THREE.Group();
      g.position.set(bs.x, 0, bs.z);
      g.rotation.y = bs.ry;
      const back = new THREE.Mesh(this.sharedGeos.unitBox, this.sharedMats.busWall);
      back.position.set(0, 1.35, -0.7);
      back.scale.set(4.2, 2.4, 0.25);
      const roof = new THREE.Mesh(this.sharedGeos.unitBox, this.sharedMats.busRoof);
      roof.position.set(0, 2.7, 0);
      roof.scale.set(4.6, 0.25, 2.0);
      g.add(back, roof);
      detailGroup.add(g);
    }

    // Public Parking Bays (placeholder)
    for (const pk of bucket.parkingLots) {
      const pad = new THREE.Mesh(this.sharedGeos.unitPlane, this.sharedMats.parkingPad);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(pk.x, 0.032, pk.z);
      pad.scale.set(pk.w, pk.d, 1);
      baseGroup.add(pad);
      // White parking lines
      for (let ox = -pk.w * 0.36; ox <= pk.w * 0.36; ox += 3.6) {
        const line = new THREE.Mesh(this.sharedGeos.unitPlane, this.sharedMats.whiteStripe);
        line.rotation.x = -Math.PI / 2;
        line.position.set(pk.x + ox, 0.04, pk.z);
        line.scale.set(0.14, pk.d * 0.72, 1);
        detailGroup.add(line);
      }
    }

    // Instanced Procedural Buildings (GPU-instanced PBR facades + shadow maps + per-instance tint!)
    const bldByMat = {};
    const parapets = [];
    const tanksDark = [];
    const tanksLight = [];
    const awnings = { awningRed: [], awningBlue: [], awningAmber: [] };
    const tints = ['#ffffff', '#f5ebe0', '#eae4dc', '#fff8ee', '#e8e4dc', '#f0e6d8'];

    for (let bi = 0; bi < bucket.proceduralBuildings.length; bi++) {
      const b = bucket.proceduralBuildings[bi];
      if (!bldByMat[b.matKey]) bldByMat[b.matKey] = [];
      bldByMat[b.matKey].push({
        x: b.x,
        y: b.h * 0.5,
        z: b.z,
        ry: b.ry,
        sx: b.w,
        sy: b.h,
        sz: b.d,
        tint: tints[bi % tints.length],
      });
      parapets.push({ x: b.x, y: b.h + 0.35, z: b.z, ry: b.ry, sx: b.w + 0.25, sy: 0.72, sz: b.d + 0.25 });
      if (b.hasTank) {
        const list = b.tankDark ? tanksDark : tanksLight;
        list.push({ x: b.x + 1.2, y: b.h + 1.2, z: b.z });
      }
      if (b.awningKey) {
        const nx = Math.cos(b.ry);
        const nz = -Math.sin(b.ry);
        awnings[b.awningKey].push({
          x: b.x + nx * (b.d * 0.5 + 0.8),
          y: 2.8,
          z: b.z + nz * (b.d * 0.5 + 0.8),
          ry: b.ry,
          sx: b.w * 0.75,
          sy: 0.16,
          sz: 1.6,
        });
      }
    }

    for (const [mk, list] of Object.entries(bldByMat)) {
      this._buildInstanced(baseGroup, list, this.sharedGeos.unitBox, this.sharedMats[mk], {
        castShadow: true,
        receiveShadow: true,
        tint: true,
      });
    }
    this._buildInstanced(detailGroup, parapets, this.sharedGeos.unitBox, this.sharedMats.parapet, { castShadow: true, receiveShadow: true });
    this._buildInstanced(detailGroup, tanksDark, this.sharedGeos.tank, this.sharedMats.tankDark, { castShadow: true });
    this._buildInstanced(detailGroup, tanksLight, this.sharedGeos.tank, this.sharedMats.tankLight, { castShadow: true });
    for (const [ak, list] of Object.entries(awnings)) {
      this._buildInstanced(detailGroup, list, this.sharedGeos.unitBox, this.sharedMats[ak], { castShadow: true });
    }

    // Instanced Trees (low-poly neem/peepal)
    const trunks = [];
    const canopyA = [];
    const canopyB = [];
    for (const tr of bucket.trees) {
      const s = tr.s;
      trunks.push({ x: tr.x, y: 1.5 * s, z: tr.z, sx: s, sy: s, sz: s });
      canopyA.push({ x: tr.x, y: 3.8 * s, z: tr.z, ry: tr.x, sx: 2.1 * s, sy: 1.6 * s, sz: 2.1 * s });
      canopyB.push({ x: tr.x + 0.9 * s, y: 3.4 * s, z: tr.z - 0.6 * s, ry: tr.z, sx: 1.45 * s, sy: 1.15 * s, sz: 1.45 * s });
    }
    this._buildInstanced(detailGroup, trunks, this.sharedGeos.trunk, this.sharedMats.trunk);
    this._buildInstanced(detailGroup, canopyA, this.sharedGeos.canopy, this.sharedMats.leafA);
    this._buildInstanced(detailGroup, canopyB, this.sharedGeos.canopy, this.sharedMats.leafB);

    // Instanced Streetlights & Road Signs
    const poles = [];
    const lamps = [];
    for (const sl of bucket.streetlights) {
      poles.push({ x: sl.x, y: 3.1, z: sl.z });
      lamps.push({ x: sl.x, y: 6.2, z: sl.z, ry: sl.ry, sx: 0.7, sy: 0.16, sz: 0.35 });
    }
    this._buildInstanced(detailGroup, poles, this.sharedGeos.pole, this.sharedMats.pole);
    this._buildInstanced(detailGroup, lamps, this.sharedGeos.unitBox, this.sharedMats.lamp);

    const signPosts = [];
    const signBoards = [];
    for (const sg of bucket.roadSigns) {
      signPosts.push({ x: sg.x, y: 1.8, z: sg.z, sx: 0.12, sy: 3.6, sz: 0.12 });
      signBoards.push({ x: sg.x, y: 3.4, z: sg.z, ry: sg.ry, sx: 2.6, sy: 1.0, sz: 0.14 });
    }
    this._buildInstanced(detailGroup, signPosts, this.sharedGeos.unitBox, this.sharedMats.pole);
    this._buildInstanced(detailGroup, signBoards, this.sharedGeos.unitBox, this.sharedMats.signGreen);

    // Instanced roadside yellow bollards (junction corner markers)
    const bollards = bucket.bollards.map((bl) => ({ x: bl.x, y: 0.45, z: bl.z, sx: 0.24, sy: 0.9, sz: 0.24 }));
    this._buildInstanced(detailGroup, bollards, this.sharedGeos.unitBox, this.sharedMats.bollard);

    // Instanced market chai/fruit kiosks
    const kioskBases = [];
    const kioskRoofs = [];
    for (const k of bucket.kiosks) {
      kioskBases.push({ x: k.x, y: 0.65, z: k.z, ry: k.ry, sx: 2.4, sy: 1.3, sz: 1.5 });
      kioskRoofs.push({ x: k.x, y: 2.35, z: k.z, ry: k.ry, sx: 2.9, sy: 0.16, sz: 2.0 });
    }
    this._buildInstanced(detailGroup, kioskBases, this.sharedGeos.unitBox, this.sharedMats.kioskWood);
    this._buildInstanced(detailGroup, kioskRoofs, this.sharedGeos.unitBox, this.sharedMats.awningAmber);

    return {
      cx: bucket.cx,
      cz: bucket.cz,
      group,
      baseGroup,
      detailGroup,
      colliders: null, // Created lazily only when inside colliderRadius!
      disposableGeos,
      bucket,
    };
  }

  _activateColliders(chunk) {
    if (chunk.colliders !== null) return;
    const cols = [];
    const b = chunk.bucket;

    // Buildings (tall boxes so elevated vehicle ball sweep slides cleanly)
    for (const pb of b.proceduralBuildings) {
      cols.push(this.physics.addStaticBox({ x: pb.x, y: pb.h * 0.5, z: pb.z, w: pb.w, h: pb.h, d: pb.d, ry: pb.ry }));
    }
    // Real OSM buildings (compact bounding box collider matching footprint)
    for (const ob of b.osmBuildings) {
      const xs = ob.pts.map((p) => p[0]);
      const zs = ob.pts.map((p) => p[1]);
      const w = Math.max(4, Math.max(...xs) - Math.min(...xs));
      const d = Math.max(4, Math.max(...zs) - Math.min(...zs));
      cols.push(this.physics.addStaticBox({ x: ob.cx, y: 4.75, z: ob.cz, w, h: 9.5, d }));
    }
    // Amenities (only add box collider when not already covered by a real OSM building footprint)
    for (const am of b.amenities) {
      const hasOsmFootprint = this.osmData.osmBuildings.some(
        (ob) => Math.hypot(am.x - ob.cx, am.z - ob.cz) < 22
      );
      if (!hasOsmFootprint) {
        cols.push(this.physics.addStaticBox({ x: am.x, y: 4.6, z: am.z, w: 16, h: 9.2, d: 12 }));
      }
    }
    // Petrol station office & canopy pillars
    for (const st of b.petrolStations) {
      cols.push(this.physics.addStaticBox({ x: st.x, y: 2.0, z: st.z - 5.6, w: 7.5, h: 4.0, d: 3.2 }));
      for (const px of [-5, 5]) {
        for (const pz of [-2.8, 2.8]) {
          cols.push(this.physics.addStaticCylinder({ x: st.x + px, y: 2.3, z: st.z + pz, radius: 0.25, height: 4.6 }));
        }
      }
    }
    // Market kiosks
    for (const k of b.kiosks) {
      cols.push(this.physics.addStaticBox({ x: k.x, y: 0.75, z: k.z, w: 2.4, h: 1.5, d: 1.5, ry: k.ry }));
    }
    // NH-19 Dividers (raised height >= 1.25m for clean vehicle sweep collision)
    for (const dv of b.dividers) {
      cols.push(this.physics.addStaticBox({ x: dv.x, y: 0.65, z: dv.z, w: 1.0, h: 1.3, d: dv.len, ry: dv.ry }));
    }
    // Tree trunks
    for (const tr of b.trees) {
      cols.push(this.physics.addStaticCylinder({ x: tr.x, y: 1.5, z: tr.z, radius: 0.28 * tr.s, height: 3.0 }));
    }
    // Streetlight poles
    for (const sl of b.streetlights) {
      cols.push(this.physics.addStaticCylinder({ x: sl.x, y: 2.0, z: sl.z, radius: 0.16, height: 4.0 }));
    }

    chunk.colliders = cols;
  }

  _deactivateColliders(chunk) {
    if (!chunk.colliders) return;
    for (let i = 0; i < chunk.colliders.length; i++) {
      this.physics.removeStaticCollider(chunk.colliders[i]);
    }
    chunk.colliders = null;
  }

  _disposeChunk(chunk) {
    this._deactivateColliders(chunk);
    this.root.remove(chunk.group);
    for (const geo of chunk.disposableGeos) {
      geo.dispose();
    }
  }

  /**
   * Called each frame (fast O(1) early-out unless chunk index or graphics preset changed).
   */
  update(focusPos, presetKey = 'low') {
    const { cx, cz } = this._worldToChunk(focusPos.x, focusPos.z);
    const key = `${cx},${cz}`;
    if (key === this.lastCenterKey && presetKey === this.lastPresetKey) return;
    this.lastCenterKey = key;
    this.lastPresetKey = presetKey;

    const renderRadius = CHUNK_CONFIG.renderRadius[presetKey] ?? 1;
    const colliderRadius = CHUNK_CONFIG.colliderRadius;
    const keepSet = new Set();

    let highCount = 0;
    let lowCount = 0;
    let colCount = 0;

    for (let dz = -renderRadius; dz <= renderRadius; dz++) {
      for (let dx = -renderRadius; dx <= renderRadius; dx++) {
        const ncx = cx + dx;
        const ncz = cz + dz;
        const nKey = this._chunkKey(ncx, ncz);
        const bucket = this.chunkBuckets.get(nKey);
        if (!bucket) continue;

        keepSet.add(nKey);
        let chunk = this.loadedChunks.get(nKey);
        if (!chunk) {
          chunk = this._createChunkVisuals(bucket);
          this.root.add(chunk.group);
          this.loadedChunks.set(nKey, chunk);
        }

        const cheb = Math.max(Math.abs(dx), Math.abs(dz));
        // LOD: outer chunks show roads + building shells only (huge perf boost!)
        const showDetail = cheb <= 1;
        chunk.detailGroup.visible = showDetail;
        if (showDetail) highCount++;
        else lowCount++;

        // Dynamic physics collider streaming
        if (cheb <= colliderRadius) {
          this._activateColliders(chunk);
          colCount += chunk.colliders.length;
        } else {
          this._deactivateColliders(chunk);
        }
      }
    }

    // Unload chunks outside active render radius
    for (const [k, chunk] of this.loadedChunks.entries()) {
      if (!keepSet.has(k)) {
        this._disposeChunk(chunk);
        this.loadedChunks.delete(k);
      }
    }

    this.activeLODHigh = highCount;
    this.activeLODLow = lowCount;
    this.activeColliderCount = colCount;
  }

  getChunkStats() {
    return {
      loaded: this.loadedChunks.size,
      totalIndexed: this.chunkBuckets.size,
      lodHigh: this.activeLODHigh,
      lodLow: this.activeLODLow,
      chunkColliders: this.activeColliderCount,
    };
  }

  getOsmData() {
    return this.osmData;
  }

  getCityPois() {
    return this.cityPois;
  }

  getPlaceholderBuildings() {
    return this.placeholderBuildings;
  }

  /** Returns zone name based on actual world position & nearby OSM anchors. */
  detectZone(pos) {
    const r = Math.hypot(pos.x, pos.z);
    if (r < 21) return 'Subhash Chowk Hub';
    if (Math.abs(pos.z) < 12 && Math.abs(pos.x) < 158) return 'NH-19 Hub Corridor';
    if (Math.abs(pos.x) < 158 && Math.abs(pos.z) < 158) {
      if (pos.z < -42) return 'Sadar Bazaar Hub';
      if (pos.z > 42) return 'Station Road Hub';
      if (pos.x > 0 && pos.z < 0) return 'NE Market Block';
      if (pos.x < 0 && pos.z < 0) return 'Main Chowk Plaza';
      if (pos.x > 0 && pos.z > 0) return 'Chai Point Corner';
      return 'Kisan Market';
    }

    // Check proximity to real OSM amenities / corridors
    for (const am of this.osmData.amenities) {
      if (Math.hypot(pos.x - am.x, pos.z - am.z) < 95) {
        return am.amenity === 'blood_bank' ? 'District Hospital' : am.name.replace(' - Auriya', '');
      }
    }
    const town = this.osmData.anchors.find((a) => a.id === 'auraiya_town');
    if (town && Math.hypot(pos.x - town.x, pos.z - town.z) < 140) return 'Auraiya Town (OSM)';

    // Check nearest road class
    let bestD = Infinity;
    let bestSeg = null;
    for (let i = 0; i < this.allSegments.length; i++) {
      const s = this.allSegments[i];
      const d = distToSegment(pos.x, pos.z, s.x1, s.z1, s.x2, s.z2);
      if (d < bestD) {
        bestD = d;
        bestSeg = s;
      }
    }
    if (bestSeg && bestD < 32) {
      if (bestSeg.ref === 'NH19') return 'NH-19 Highway (OSM)';
      if (bestSeg.ref === 'SH21') return 'SH-21 Dibiyapur Rd';
      if (bestSeg.isConnector) return 'Auraiya Link Rd';
    }
    return pos.x < -300 ? 'West Auraiya (OSM)' : pos.x > 250 ? 'Narainpur Sector' : 'Auraiya City (OSM)';
  }
}
