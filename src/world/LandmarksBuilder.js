import * as THREE from 'three';
import { latLonToWorld } from './GeoProjection.js';

/**
 * Shared verified + honestly-marked estimated landmark coordinates for Auraiya.
 * Used by BOTH 3D LandmarksBuilder, FullMap (Leaflet), and Minimap so all views stay synced.
 */
export const AURAIYA_LANDMARKS = [
  {
    id: 'subhash_chowk',
    name: 'Subhash Chowk Hub',
    lat: 26.4660,
    lon: 79.5125,
    spawnX: 14,
    spawnZ: 22,
    yaw: Math.PI,
    category: 'junction',
    verified: false,
    playable: true,
    note: 'Starter playable hub (approx. origin anchor pending exact pin)',
  },
  {
    id: 'district_hospital',
    name: 'District Hospital Auraiya',
    lat: 26.46263,
    lon: 79.50784,
    yaw: 0.84,
    category: 'hospital',
    verified: true,
    playable: true,
    note: 'OSM verified node • District Hospital compound',
  },
  {
    id: 'arya_clinic',
    name: 'Arya Physiotherapy Clinic',
    lat: 26.46371,
    lon: 79.51404,
    yaw: 0.84,
    category: 'hospital',
    verified: true,
    playable: true,
    note: 'OSM verified node 7027903596',
  },
  {
    id: 'devkali_mandir',
    name: 'Devkali Mandir',
    lat: 26.43173,
    lon: 79.49344,
    category: 'temple',
    verified: true,
    playable: true,
    note: 'OSM verified way 670706892 (Devi Kali Temple) • Reconstructed from user photos',
  },
  {
    id: 'suditi_global_academy',
    name: 'Suditi Global Academy',
    lat: 26.4472,
    lon: 79.5320,
    category: 'school',
    verified: false,
    playable: true,
    note: 'Address verified: NH-19 Kanpur Rd, Janetpur-Jaitapur Mod • Est. corridor pin pending exact GPS',
  },
  {
    id: 'jaypee_international_school',
    name: 'Jaypee International School',
    lat: 26.4765,
    lon: 79.5210,
    category: 'school',
    verified: false,
    playable: true,
    note: 'Address verified: Baghakatra, Govind Nagar (reported permanently closed) • Est. pin pending exact GPS',
  },
  {
    id: 'chicholi_hospital',
    name: 'District Combined Hospital Chicholi',
    lat: 26.51954,
    lon: 79.55175,
    category: 'hospital',
    verified: true,
    playable: false,
    note: 'OSM verified node 7167358959',
  },
  {
    id: 'dibiyapur',
    name: 'Dibiyapur',
    lat: 26.6307,
    lon: 79.5536,
    category: 'town',
    verified: true,
    playable: false,
    note: 'OSM verified town',
  },
  {
    id: 'phaphund_station',
    name: 'Phaphund Railway Station',
    lat: 26.632444,
    lon: 79.554517,
    category: 'town',
    verified: true,
    playable: false,
    note: 'OSM verified railway=station',
  },
  {
    id: 'phaphund_town',
    name: 'Phaphund Town',
    lat: 26.598752,
    lon: 79.453754,
    category: 'town',
    verified: true,
    playable: false,
    note: 'Verified Census town pin',
  },
  {
    id: 'muradganj',
    name: 'Muradganj',
    lat: 26.520941,
    lon: 79.380718,
    category: 'town',
    verified: true,
    playable: false,
    note: 'OSM verified village',
  },
  {
    id: 'jalaun_chauraha_flyover',
    name: 'Jalaun Chauraha & Flyover',
    lat: 26.46713,
    lon: 79.5125,
    spawnX: 0,
    spawnZ: -94,
    yaw: Math.PI,
    category: 'junction',
    verified: false,
    playable: true,
    note: 'Photo-referenced NH-19 flyover, yellow piers & देवकली मंदिर board',
  },
  {
    id: 'sevadas_underpass',
    name: 'Shri Sevadas Porwal Marg',
    lat: 26.46713,
    lon: 79.51305,
    spawnX: 52,
    spawnZ: -102,
    yaw: Math.PI,
    category: 'junction',
    verified: false,
    playable: true,
    note: 'Photo-referenced service road & box culvert underpass',
  },
  {
    id: 'khanpur_bypass_osm',
    name: 'NH-19 Khanpur Bypass Bridge',
    lat: 26.45431,
    lon: 79.51382,
    spawnX: 132,
    spawnZ: 1335,
    yaw: Math.PI,
    category: 'junction',
    verified: true,
    playable: true,
    note: 'OSM bridge ways 874503894 / 874503895 on NH-19',
  },
  {
    id: 'dayalpur_bypass_osm',
    name: 'NH-19 Dayalpur Bypass',
    lat: 26.46463,
    lon: 79.49992,
    spawnX: -1254,
    spawnZ: 185,
    yaw: Math.PI,
    category: 'junction',
    verified: true,
    playable: true,
    note: 'OSM bridge ways 874503914 / 874503915 on NH-19',
  },
  {
    id: 'sarai_ajitmal',
    name: 'Sarai Ajitmal',
    lat: 26.5548,
    lon: 79.3187,
    category: 'town',
    verified: true,
    playable: false,
    note: 'OSM verified village',
  },
];

// Compute exact world coords and safe gate-front fast-travel spawn for each landmark
for (const lm of AURAIYA_LANDMARKS) {
  const w = latLonToWorld(lm.lat, lm.lon);
  lm.x = w.x;
  lm.z = w.z;
  if (lm.id === 'devkali_mandir' || lm.id === 'suditi_global_academy' || lm.id === 'jaypee_international_school') {
    lm.spawnX = w.x;
    lm.spawnZ = w.z + 34; // Right outside the front gate on the approach plaza
    lm.yaw = Math.PI; // Facing North (-Z) straight toward the landmark gate & sign!
  } else if (lm.id === 'district_hospital' || lm.id === 'arya_clinic') {
    lm.spawnX = w.x + 18;
    lm.spawnZ = w.z + 16;
    lm.yaw = Math.atan2(w.x - lm.spawnX, w.z - lm.spawnZ);
  }
}

function makeSignTexture(text, subText, bg, fg, border) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = border;
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 64px "Rajdhani", sans-serif';
  ctx.fillText(text, canvas.width / 2, subText ? 105 : 128, canvas.width - 76);
  if (subText) {
    ctx.font = 'bold 34px "Rajdhani", sans-serif';
    ctx.globalAlpha = 0.9;
    ctx.fillText(subText, canvas.width / 2, 178, canvas.width - 76);
    ctx.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 });
}

function makeOmTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#991b1b';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 150px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ॐ', 128, 136);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMarbleTileTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e5e2dc';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#9ca3af';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  // Small dark diamond accents at corners like Devkali Mandir courtyard photo
  ctx.fillStyle = '#374151';
  for (let x = 64; x < 256; x += 64) {
    for (let y = 64; y < 256; y += 64) {
      ctx.beginPath();
      ctx.moveTo(x, y - 6); ctx.lineTo(x + 6, y); ctx.lineTo(x, y + 6); ctx.lineTo(x - 6, y);
      ctx.closePath();
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  return tex;
}

/**
 * Builds the 3 distinct Milestone 5.1 Auraiya landmarks with real campus layouts,
 * readable 3D signboards, solid ground pads, boundary walls, and Rapier colliders.
 */
export class LandmarksBuilder {
  constructor(scene, physics) {
    this.scene = scene;
    this.physics = physics;
    this.group = new THREE.Group();
    this.group.name = 'auraiya_landmarks_m51';
    this.scene.add(this.group);
  }

  buildAll() {
    const devkali = AURAIYA_LANDMARKS.find((l) => l.id === 'devkali_mandir');
    const suditi = AURAIYA_LANDMARKS.find((l) => l.id === 'suditi_global_academy');
    const jaypee = AURAIYA_LANDMARKS.find((l) => l.id === 'jaypee_international_school');

    if (devkali) this._buildDevkaliMandir(devkali.x, devkali.z);
    if (suditi) this._buildSuditiGlobalAcademy(suditi.x, suditi.z);
    if (jaypee) this._buildJaypeeInternationalSchool(jaypee.x, jaypee.z);
  }

  _addBox(parent, ox, oz, x, y, z, w, h, d, mat, collide = false) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = h > 0.4;
    m.receiveShadow = true;
    parent.add(m);
    if (collide && this.physics) {
      this.physics.addStaticBox({ x: ox + x, y, z: oz + z, w, h, d });
    }
    return m;
  }

  _addGroundPad(ox, oz, w, d) {
    // Solid Rapier ground slab so teleporting far outside starter sector never falls through!
    if (this.physics) {
      this.physics.addGroundRect({ cx: ox, cz: oz, halfW: w * 0.5, halfD: d * 0.5 });
    }
  }

  _buildYellowSchoolBus(parent, x, z, ry) {
    const bus = new THREE.Group();
    bus.position.set(x, 0, z);
    bus.rotation.y = ry;
    const yellow = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.45, metalness: 0.1 });
    const dark = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.8 });
    const glass = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.15, metalness: 0.7 });
    const stripe = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.6 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.35, 8.2), yellow);
    body.position.y = 1.65;
    body.castShadow = true;
    const band = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.24, 8.24), stripe);
    band.position.y = 1.1;
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.78, 7.2), glass);
    win.position.y = 2.05;
    const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.28, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [[-1.12, 2.5], [1.12, 2.5], [-1.12, -2.5], [1.12, -2.5]]) {
      const wh = new THREE.Mesh(wheelGeo, dark);
      wh.position.set(wx, 0.45, wz);
      bus.add(wh);
    }
    bus.add(body, band, win);
    parent.add(bus);
  }

  // ===== 1. DEVKALI MANDIR (Reconstructed from 3 user-uploaded photos!) =====
  _buildDevkaliMandir(ox, oz) {
    const g = new THREE.Group();
    g.name = 'landmark_devkali_mandir';
    g.position.set(ox, 0, oz);
    this._addGroundPad(ox, oz, 120, 130);

    const marbleMat = new THREE.MeshStandardMaterial({ color: '#ebe7de', roughness: 0.5 });
    const courtyardMat = new THREE.MeshStandardMaterial({ map: makeMarbleTileTexture(), roughness: 0.55 });
    const roadMat = new THREE.MeshStandardMaterial({ color: '#333842', roughness: 0.92 });
    const peachMat = new THREE.MeshStandardMaterial({ color: '#f3b699', roughness: 0.68 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: '#f5d061', roughness: 0.65 });
    const tealMat = new THREE.MeshStandardMaterial({ color: '#14b8a6', roughness: 0.55 });
    const pinkMat = new THREE.MeshStandardMaterial({ color: '#ec4899', roughness: 0.6 });
    const redDomeMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.45 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', metalness: 0.8, roughness: 0.25 });
    const saffronMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.7, side: THREE.DoubleSide });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.25 });
    const barrierRed = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.5 });
    const barrierGreen = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.5 });

    // Approach plaza & checkered marble courtyard
    this._addBox(g, ox, oz, 0, 0.02, 24, 58, 0.04, 34, roadMat, false);
    this._addBox(g, ox, oz, 0, 0.06, -4, 48, 0.12, 42, courtyardMat, false);

    // Grand colorful outer gateway facade (South edge, z=+15) matching user photo #3
    this._addBox(g, ox, oz, -13, 3.6, 15, 19, 7.2, 1.8, peachMat, true);
    this._addBox(g, ox, oz, 13, 3.6, 15, 19, 7.2, 1.8, peachMat, true);
    this._addBox(g, ox, oz, 0, 6.2, 15, 9, 2.2, 2.0, yellowMat, false);
    // Teal arch framing main portal
    this._addBox(g, ox, oz, -4.1, 3.0, 15.2, 1.1, 6.0, 1.7, tealMat, false);
    this._addBox(g, ox, oz, 4.1, 3.0, 15.2, 1.1, 6.0, 1.7, tealMat, false);
    this._addBox(g, ox, oz, 0, 5.4, 15.3, 9.4, 0.9, 1.6, tealMat, false);
    // Upper arched gallery pavilion above gate
    this._addBox(g, ox, oz, 0, 8.6, 15, 13, 2.8, 1.9, peachMat, false);
    this._addBox(g, ox, oz, 0, 10.2, 15, 13.4, 0.45, 2.1, yellowMat, false);
    // Multi-finial parapet row
    for (let fx = -5.5; fx <= 5.5; fx += 1.83) {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.4, 6), marbleMat);
      spire.position.set(fx, 11.1, 15);
      g.add(spire);
    }
    // Corner gold-domed octagonal turret (left side like photo #3)
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 8.2, 8), pinkMat);
    turret.position.set(-22, 4.1, 15.2);
    turret.castShadow = true;
    const tBand = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.65, 0.9, 8), peachMat);
    tBand.position.set(-22, 8.2, 15.2);
    const tDome = new THREE.Mesh(new THREE.SphereGeometry(2.2, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), goldMat);
    tDome.position.set(-22, 8.6, 15.2);
    const tFlagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6), steelMat);
    tFlagPole.position.set(-22, 11.6, 15.2);
    const tFlag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.8), saffronMat);
    tFlag.position.set(-21.25, 12.2, 15.2);
    g.add(turret, tBand, tDome, tFlagPole, tFlag);

    // Red/white/green queue barrier railings outside gate
    for (const bx of [-2.2, 0, 2.2]) {
      this._addBox(g, ox, oz, bx, 0.65, 22.5, 0.14, 1.3, 12, bx === 0 ? barrierRed : barrierGreen, false);
    }

    // Readable 3D Signboard: DEVKALI MANDIR
    const signMat = makeSignTexture('DEVKALI MANDIR', 'AURAIYA • देवी काली मंदिर', '#991b1b', '#fef3c7', '#fbbf24');
    this._addBox(g, ox, oz, 0, 6.85, 16.3, 10.5, 2.1, 0.25, signMat, false);

    // Main Marble Mandapa & Red Dome Sanctum (center-north z=-6) matching photos #1 & #2
    this._addBox(g, ox, oz, 0, 0.9, -6, 20, 1.8, 16, marbleMat, true); // raised marble plinth
    // Front entry stairs
    for (let i = 0; i < 4; i++) {
      this._addBox(g, ox, oz, 0, 0.22 + i * 0.42, 3.6 - i * 0.45, 4.2, 0.42, 0.55, marbleMat, false);
    }
    // Mandapa carved marble pillars
    for (const px of [-8, -4, 4, 8]) {
      for (const pz of [0.8, -4.5]) {
        this._addBox(g, ox, oz, px, 4.0, pz, 0.75, 4.6, 0.75, marbleMat, false);
      }
    }
    // Stainless steel queue rails on porch
    this._addBox(g, ox, oz, -5.8, 2.6, 1.0, 5.2, 0.1, 0.1, steelMat, false);
    this._addBox(g, ox, oz, 5.8, 2.6, 1.0, 5.2, 0.1, 0.1, steelMat, false);
    // Flat marble roof slab
    this._addBox(g, ox, oz, 0, 6.45, -6, 21.2, 0.7, 17.2, marbleMat, false);
    // Central inner sanctum room
    this._addBox(g, ox, oz, 0, 4.0, -9.8, 9.5, 4.5, 7.2, marbleMat, false);
    // Red main dome with gold Om emblem + saffron flag
    const mainDome = new THREE.Mesh(new THREE.SphereGeometry(4.2, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), redDomeMat);
    mainDome.position.set(0, 6.7, -8.5);
    mainDome.castShadow = true;
    const omDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(2.0, 2.0),
      new THREE.MeshBasicMaterial({ map: makeOmTexture(), transparent: true })
    );
    omDecal.position.set(0, 9.0, -4.65);
    const kalash = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.4, 8), goldMat);
    kalash.position.set(0, 11.4, -8.5);
    const mainFlag = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.85), saffronMat);
    mainFlag.position.set(0.8, 12.6, -8.5);
    const mainPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.0, 6), goldMat);
    mainPole.position.set(0, 12.1, -8.5);
    g.add(mainDome, omDecal, kalash, mainFlag, mainPole);

    // Side white dome shrines (matching photo #1)
    for (const sx of [-15, 15]) {
      this._addBox(g, ox, oz, sx, 3.1, -7, 7, 6.2, 8, marbleMat, true);
      const sd = new THREE.Mesh(new THREE.SphereGeometry(2.5, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), marbleMat);
      sd.position.set(sx, 6.2, -7);
      g.add(sd);
    }

    // Perimeter boundary walls
    this._addBox(g, ox, oz, -24, 1.8, -4.5, 1.0, 3.6, 39, peachMat, true);
    this._addBox(g, ox, oz, 24, 1.8, -4.5, 1.0, 3.6, 39, peachMat, true);
    this._addBox(g, ox, oz, 0, 1.8, -24.5, 49, 3.6, 1.0, peachMat, true);

    this.group.add(g);
  }

  // ===== 2. SUDITI GLOBAL ACADEMY (User description: cream + orange vertical columns + green windows + glass entrance + yellow buses) =====
  _buildSuditiGlobalAcademy(ox, oz) {
    const g = new THREE.Group();
    g.name = 'landmark_suditi_global_academy';
    g.position.set(ox, 0, oz);
    this._addGroundPad(ox, oz, 130, 130);

    const creamMat = new THREE.MeshStandardMaterial({ color: '#f5efe1', roughness: 0.72 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.55 });
    const greenWinMat = new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.22, metalness: 0.55 });
    const glassEntranceMat = new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.12, metalness: 0.75, transparent: true, opacity: 0.85 });
    const paveMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.88 });
    const lawnMat = new THREE.MeshStandardMaterial({ color: '#4d7c3f', roughness: 0.95 });
    const wallMat = new THREE.MeshStandardMaterial({ color: '#ede5d5', roughness: 0.8 });
    const potMat = new THREE.MeshStandardMaterial({ color: '#9a3412', roughness: 0.8 });
    const plantMat = new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.9 });

    // Paved courtyard + green landscaped lawns
    this._addBox(g, ox, oz, 0, 0.02, 8, 86, 0.04, 68, paveMat, false);
    this._addBox(g, ox, oz, -24, 0.05, 8, 22, 0.06, 20, lawnMat, false);
    this._addBox(g, ox, oz, 24, 0.05, 8, 22, 0.06, 20, lawnMat, false);

    // Main multi-storey cream building (3 storeys)
    this._addBox(g, ox, oz, 0, 6.4, -14, 48, 12.8, 12, creamMat, true);
    // Connected side wings
    this._addBox(g, ox, oz, -29, 5.4, -4, 12, 10.8, 22, creamMat, true);
    this._addBox(g, ox, oz, 29, 5.4, -4, 12, 10.8, 22, creamMat, true);

    // Distinctive ORANGE vertical architectural columns & parapet trim
    for (const cx of [-20, -10, -4.5, 4.5, 10, 20]) {
      this._addBox(g, ox, oz, cx, 6.6, -7.8, 1.4, 13.4, 1.1, orangeMat, false);
    }
    this._addBox(g, ox, oz, 0, 12.9, -14, 48.6, 0.7, 12.6, orangeMat, false);
    this._addBox(g, ox, oz, -29, 10.9, -4, 12.6, 0.6, 22.6, orangeMat, false);
    this._addBox(g, ox, oz, 29, 10.9, -4, 12.6, 0.6, 22.6, orangeMat, false);

    // Green-tinted rectangular window rows (3 floors)
    for (const fy of [2.8, 6.4, 10.0]) {
      for (const wx of [-17, -13, -7.2, 7.2, 13, 17]) {
        this._addBox(g, ox, oz, wx, fy, -7.9, 2.3, 1.9, 0.25, greenWinMat, false);
      }
      for (const wz of [-10, -4, 2]) {
        this._addBox(g, ox, oz, -22.9, fy, wz, 0.25, 1.9, 3.2, greenWinMat, false);
        this._addBox(g, ox, oz, 22.9, fy, wz, 0.25, 1.9, 3.2, greenWinMat, false);
      }
    }

    // Prominent central glass entrance lobby & canopy
    this._addBox(g, ox, oz, 0, 4.8, -7.2, 7.8, 9.6, 2.2, glassEntranceMat, false);
    this._addBox(g, ox, oz, 0, 3.9, -4.6, 9.4, 0.45, 3.8, orangeMat, false);
    // Entrance flower pots & shrubs
    for (const px of [-5.2, -3.6, 3.6, 5.2]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.35, 0.65, 8), potMat);
      pot.position.set(px, 0.35, -3.5);
      const bush = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), plantMat);
      bush.position.set(px, 1.0, -3.5);
      g.add(pot, bush);
    }

    // Readable 3D Signboard on building + entrance gate
    const schoolSign = makeSignTexture('SUDITI GLOBAL ACADEMY', 'NH-19 KANPUR ROAD • AURAIYA', '#ea580c', '#fffbeb', '#ffffff');
    this._addBox(g, ox, oz, 0, 14.3, -7.8, 22, 3.2, 0.35, schoolSign, false);

    // Boundary wall + entrance gate pillars (z=+26)
    this._addBox(g, ox, oz, -24, 1.3, 26, 36, 2.6, 0.8, wallMat, true);
    this._addBox(g, ox, oz, 24, 1.3, 26, 36, 2.6, 0.8, wallMat, true);
    this._addBox(g, ox, oz, -42, 1.3, 0, 0.8, 2.6, 52, wallMat, true);
    this._addBox(g, ox, oz, 42, 1.3, 0, 0.8, 2.6, 52, wallMat, true);
    this._addBox(g, ox, oz, 0, 1.3, -26, 85, 2.6, 0.8, wallMat, true);
    // Gate arch
    this._addBox(g, ox, oz, -6.2, 2.8, 26, 1.4, 5.6, 1.4, orangeMat, true);
    this._addBox(g, ox, oz, 6.2, 2.8, 26, 1.4, 5.6, 1.4, orangeMat, true);
    this._addBox(g, ox, oz, 0, 5.8, 26, 14.4, 1.6, 1.2, schoolSign, false);

    // Yellow school buses parked inside the compound
    this._buildYellowSchoolBus(g, -30, 16, Math.PI * 0.5);
    this._buildYellowSchoolBus(g, -18, 18, Math.PI * 0.5);
    this._buildYellowSchoolBus(g, 26, 18, -Math.PI * 0.5);

    this.group.add(g);
  }

  // ===== 3. JAYPEE INTERNATIONAL SCHOOL (User description: long white multi-storey + red vertical front facade + wings + open ground) =====
  _buildJaypeeInternationalSchool(ox, oz) {
    const g = new THREE.Group();
    g.name = 'landmark_jaypee_international_school';
    g.position.set(ox, 0, oz);
    this._addGroundPad(ox, oz, 130, 130);

    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f3f4f6', roughness: 0.7 });
    const redMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.5 });
    const winMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.25, metalness: 0.6 });
    const courtMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.88 });
    const fieldMat = new THREE.MeshStandardMaterial({ color: '#3f7a44', roughness: 0.95 });
    const wallMat = new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.8 });

    // Open central courtyard & green sports field
    this._addBox(g, ox, oz, 0, 0.02, 4, 88, 0.04, 62, courtMat, false);
    this._addBox(g, ox, oz, 0, 0.05, 8, 44, 0.06, 26, fieldMat, false);

    // Long white multi-storey main building + connected wings
    this._addBox(g, ox, oz, 0, 6.2, -16, 62, 12.4, 11, whiteMat, true);
    this._addBox(g, ox, oz, -31, 5.2, -1, 11, 10.4, 30, whiteMat, true);
    this._addBox(g, ox, oz, 31, 5.2, -1, 11, 10.4, 30, whiteMat, true);

    // Distinctive RED vertical front facade & architectural fins
    this._addBox(g, ox, oz, 0, 6.9, -10.0, 9.5, 13.8, 1.8, redMat, false);
    for (const rx of [-22, -14, 14, 22]) {
      this._addBox(g, ox, oz, rx, 6.4, -10.3, 1.1, 12.8, 0.9, redMat, false);
    }
    this._addBox(g, ox, oz, 0, 12.5, -16, 62.6, 0.6, 11.6, redMat, false);

    // Long rows of classroom windows
    for (const fy of [2.6, 6.2, 9.8]) {
      for (const wx of [-26, -18, -10, 10, 18, 26]) {
        this._addBox(g, ox, oz, wx, fy, -10.4, 3.2, 1.9, 0.22, winMat, false);
      }
      for (const wz of [-8, 0, 8]) {
        this._addBox(g, ox, oz, -25.4, fy, wz, 0.22, 1.9, 3.6, winMat, false);
        this._addBox(g, ox, oz, 25.4, fy, wz, 0.22, 1.9, 3.6, winMat, false);
      }
    }

    // Readable 3D Signboard
    const jpSign = makeSignTexture('JAYPEE INTERNATIONAL SCHOOL', 'BAGHAKATRA • GOVIND NAGAR • AURAIYA', '#b91c1c', '#ffffff', '#fca5a5');
    this._addBox(g, ox, oz, 0, 14.8, -9.8, 26, 3.4, 0.35, jpSign, false);

    // Boundary wall + entrance gate (z=+26)
    this._addBox(g, ox, oz, -25, 1.25, 26, 38, 2.5, 0.8, wallMat, true);
    this._addBox(g, ox, oz, 25, 1.25, 26, 38, 2.5, 0.8, wallMat, true);
    this._addBox(g, ox, oz, -44, 1.25, 0, 0.8, 2.5, 52, wallMat, true);
    this._addBox(g, ox, oz, 44, 1.25, 0, 0.8, 2.5, 52, wallMat, true);
    this._addBox(g, ox, oz, 0, 1.25, -26, 89, 2.5, 0.8, wallMat, true);
    // Gate pillars & overhead banner
    this._addBox(g, ox, oz, -6.2, 2.8, 26, 1.4, 5.6, 1.4, redMat, true);
    this._addBox(g, ox, oz, 6.2, 2.8, 26, 1.4, 5.6, 1.4, redMat, true);
    this._addBox(g, ox, oz, 0, 5.8, 26, 14.6, 1.6, 1.2, jpSign, false);

    this.group.add(g);
  }
}
