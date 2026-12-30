import * as THREE from 'three';
import { latLonToWorld } from './GeoProjection.js';
import { makePbrMaterial } from './PbrTextures.js';

/**
 * Shared verified + honestly-marked estimated landmark coordinates for Auraiya.
 * Used by 3D LandmarksBuilder, FullMap (Leaflet), and Minimap so all views stay synced.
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
    note: 'OSM verified way 670706892 • Reconstructed procedurally from user photos',
  },
  {
    id: 'suditi_global_academy',
    name: 'Suditi Global Academy',
    lat: 26.4472,
    lon: 79.5320,
    category: 'school',
    verified: false,
    playable: true,
    note: 'NH-19 Kanpur Rd, Janetpur-Jaitapur Mod • Reconstructed from user photos',
  },
  {
    id: 'jaypee_international_school',
    name: 'Jaypee International School',
    lat: 26.4765,
    lon: 79.5210,
    category: 'school',
    verified: false,
    playable: true,
    note: 'AH1/NH-19 corridor • Reconstructed from user photos',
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

for (const lm of AURAIYA_LANDMARKS) {
  const w = latLonToWorld(lm.lat, lm.lon);
  lm.x = w.x;
  lm.z = w.z;
  if (lm.id === 'devkali_mandir') {
    lm.spawnX = w.x + 2;
    lm.spawnZ = w.z + 44;
    lm.yaw = Math.PI;
  } else if (lm.id === 'suditi_global_academy' || lm.id === 'jaypee_international_school') {
    lm.spawnX = w.x;
    lm.spawnZ = w.z + 36;
    lm.yaw = Math.PI;
  } else if (lm.id === 'district_hospital' || lm.id === 'arya_clinic') {
    lm.spawnX = w.x + 18;
    lm.spawnZ = w.z + 16;
    lm.yaw = Math.atan2(w.x - lm.spawnX, w.z - lm.spawnZ);
  }
}

function makeSignMat(text, subText, bg, fg, border, topText = '') {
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
  if (topText) {
    ctx.font = 'bold 28px "Rajdhani", sans-serif';
    ctx.fillText(topText, canvas.width / 2, 46, canvas.width - 80);
    ctx.font = 'bold 58px "Rajdhani", sans-serif';
    ctx.fillText(text, canvas.width / 2, 126, canvas.width - 76);
    ctx.font = 'bold 30px "Rajdhani", sans-serif';
    ctx.fillText(subText, canvas.width / 2, 200, canvas.width - 76);
  } else {
    ctx.font = 'bold 64px "Rajdhani", sans-serif';
    ctx.fillText(text, canvas.width / 2, subText ? 105 : 128, canvas.width - 76);
    if (subText) {
      ctx.font = 'bold 34px "Rajdhani", sans-serif';
      ctx.globalAlpha = 0.92;
      ctx.fillText(subText, canvas.width / 2, 178, canvas.width - 76);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.44, metalness: 0.06 });
}

function makeJaypeeCourtTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#a4835c';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(248,250,252,0.55)';
  ctx.lineWidth = 6;
  ctx.strokeRect(120, 60, 272, 392);
  ctx.beginPath();
  ctx.moveTo(120, 256);
  ctx.lineTo(392, 256);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(256, 256, 48, 0, Math.PI * 2);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Reconstructs Devkali Mandir, Suditi Global Academy, and Jaypee International School
 * procedurally directly from all 10 uploaded reference photos with PBR noise, normal,
 * and roughness maps, detailed gates, courtyards, trees, and Rapier colliders.
 */
export class LandmarksBuilder {
  constructor(scene, physics) {
    this.scene = scene;
    this.physics = physics;
    this.group = new THREE.Group();
    this.group.name = 'auraiya_landmarks_pbr';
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
    m.castShadow = h > 0.35;
    m.receiveShadow = true;
    parent.add(m);
    if (collide && this.physics) {
      this.physics.addStaticBox({ x: ox + x, y, z: oz + z, w, h, d });
    }
    return m;
  }

  _addGroundPad(ox, oz, w, d) {
    if (this.physics) {
      this.physics.addGroundRect({ cx: ox, cz: oz, halfW: w * 0.5, halfD: d * 0.5 });
    }
  }

  _addPalmTree(parent, x, z, h = 7.2) {
    const trunkMat = makePbrMaterial('plaster', { color: '#6b533e', rx: 1, ry: 3, seed: 82 });
    const leafMat = makePbrMaterial('lawn', { color: '#2d6a30', rx: 2, ry: 1, seed: 91 });
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, h, 8), trunkMat);
    t.position.set(x, h * 0.5, z);
    t.castShadow = true;
    parent.add(t);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.7, 5), leafMat);
      frond.position.set(x + Math.cos(ang) * 0.9, h + 0.15, z + Math.sin(ang) * 0.9);
      frond.rotation.z = -Math.cos(ang) * 1.1;
      frond.rotation.x = Math.sin(ang) * 1.1;
      frond.castShadow = true;
      parent.add(frond);
    }
  }

  _addShadeTree(parent, x, z, s = 1.0, flowerColor = null) {
    const trunkMat = makePbrMaterial('plaster', { color: '#5c432c', seed: 41 });
    const leafMat = makePbrMaterial('lawn', { color: '#3b6d31', seed: 53 });
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.28 * s, 3.0 * s, 8), trunkMat);
    t.position.set(x, 1.5 * s, z);
    t.castShadow = true;
    const c1 = new THREE.Mesh(new THREE.SphereGeometry(2.1 * s, 10, 8), leafMat);
    c1.position.set(x, 3.8 * s, z);
    c1.scale.set(1.1, 0.85, 1.1);
    c1.castShadow = true;
    parent.add(t, c1);
    if (flowerColor) {
      const flMat = new THREE.MeshStandardMaterial({ color: flowerColor, roughness: 0.78 });
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1;
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.65 * s, 8, 6), flMat);
        fl.position.set(x + Math.cos(a) * 1.45 * s, 3.6 * s, z + Math.sin(a) * 1.45 * s);
        parent.add(fl);
      }
    }
  }

  _buildYellowSchoolBus(parent, x, z, ry) {
    const bus = new THREE.Group();
    bus.position.set(x, 0, z);
    bus.rotation.y = ry;
    const yellow = makePbrMaterial('plaster', { color: '#f5b700', rx: 2, ry: 1, seed: 12, roughness: 0.45, metalness: 0.14 });
    const dark = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.85 });
    const glass = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.12, metalness: 0.8 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.3, 7.6), yellow);
    body.position.y = 1.62;
    body.castShadow = true;
    const nose = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.35, 1.1), yellow);
    nose.position.set(0, 1.15, 4.1);
    nose.castShadow = true;
    const band = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.2, 7.65), dark);
    band.position.y = 1.05;
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.75, 6.8), glass);
    win.position.y = 2.02;
    const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 0.82), glass);
    frontGlass.position.set(0, 2.02, 3.82);
    const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.28, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [[-1.12, 2.3], [1.12, 2.3], [-1.12, -2.3], [1.12, -2.3]]) {
      const wh = new THREE.Mesh(wheelGeo, dark);
      wh.position.set(wx, 0.45, wz);
      bus.add(wh);
    }
    bus.add(body, nose, band, win, frontGlass);
    parent.add(bus);
  }

  // ===== 1. DEVKALI MANDIR (Exact match to photos jkmdx1.jpg exterior & 517ik0.jpg inner marble mandapa!) =====
  _buildDevkaliMandir(ox, oz) {
    const g = new THREE.Group();
    g.name = 'landmark_devkali_mandir';
    g.position.set(ox, 0, oz);
    this._addGroundPad(ox, oz, 120, 130);

    const marbleMat = makePbrMaterial('marble', { color: '#ece9e2', rx: 4, ry: 4, seed: 10, roughness: 0.9, normalScale: 0.6 });
    const courtMat = makePbrMaterial('marble', { color: '#e9e6df', rx: 10, ry: 10, seed: 12, roughness: 0.85, normalScale: 0.55 });
    const roadMat = makePbrMaterial('asphalt', { color: '#585c64', rx: 8, ry: 6, seed: 20, normalScale: 0.22 });
    const peachMat = makePbrMaterial('plaster', { color: '#efa88e', rx: 4, ry: 2, seed: 21, normalScale: 0.75 });
    const pinkMat = makePbrMaterial('plaster', { color: '#df6ca0', rx: 2, ry: 2, seed: 23, normalScale: 0.7 });
    const yellowMat = makePbrMaterial('sandstone', { color: '#f2cb57', rx: 4, ry: 1, seed: 25, normalScale: 0.7 });
    const greenTrimMat = makePbrMaterial('plaster', { color: '#2da468', rx: 2, ry: 1, seed: 29, normalScale: 0.6 });
    const tealMat = makePbrMaterial('plaster', { color: '#14a3b8', rx: 2, ry: 2, seed: 31, normalScale: 0.7 });
    const plinthStone = makePbrMaterial('sandstone', { color: '#b58d78', rx: 6, ry: 1, seed: 35, normalScale: 0.9 });
    const whiteDomeMat = makePbrMaterial('plaster', { color: '#f4f2ec', rx: 2, ry: 2, seed: 37, roughness: 0.55 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.82, roughness: 0.22 });
    const brassMat = new THREE.MeshStandardMaterial({ color: '#c2922c', metalness: 0.85, roughness: 0.28 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.88, roughness: 0.2 });
    const saffronMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.7, side: THREE.DoubleSide });
    const barRed = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45 });
    const barWhite = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 });
    const barGreen = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.45 });
    const archDark = new THREE.MeshStandardMaterial({ color: '#3b2428', roughness: 0.9 });

    // Wide approach plaza & checkered marble inner courtyard
    this._addBox(g, ox, oz, 0, 0.02, 24, 62, 0.04, 34, roadMat, false);
    this._addBox(g, ox, oz, 0, 0.06, -4, 50, 0.12, 42, courtMat, false);

    // Ornate multi-bay South Gatehouse Facade (matching jkmdx1.jpg!)
    this._addBox(g, ox, oz, -13.2, 3.6, 15, 18.8, 7.2, 1.9, peachMat, true);
    this._addBox(g, ox, oz, 13.2, 3.6, 15, 18.8, 7.2, 1.9, peachMat, true);
    this._addBox(g, ox, oz, 0, 6.2, 15, 8.8, 2.2, 2.1, yellowMat, false);

    // Recessed decorative arch niches across left & right facade wings (yellow/green borders!)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const nx = side * (7.2 + i * 3.8);
        this._addBox(g, ox, oz, nx, 5.1, 16.0, 2.8, 2.4, 0.25, yellowMat, false);
        this._addBox(g, ox, oz, nx, 4.95, 16.12, 2.0, 1.9, 0.18, greenTrimMat, false);
        this._addBox(g, ox, oz, nx, 4.85, 16.2, 1.45, 1.5, 0.14, peachMat, false);
        // Lower painted panel
        this._addBox(g, ox, oz, nx, 2.0, 16.02, 2.2, 2.6, 0.22, pinkMat, false);
      }
      // Cornice band
      this._addBox(g, ox, oz, side * 13.2, 6.95, 15.2, 19.2, 0.5, 2.2, yellowMat, false);
    }

    // Central pointed blue-teal Mughal arch portal
    this._addBox(g, ox, oz, -3.7, 3.0, 15.3, 1.25, 6.0, 1.8, tealMat, false);
    this._addBox(g, ox, oz, 3.7, 3.0, 15.3, 1.25, 6.0, 1.8, tealMat, false);
    this._addBox(g, ox, oz, 0, 5.4, 15.35, 8.8, 1.15, 1.85, tealMat, false);
    const archShape = new THREE.Shape();
    archShape.moveTo(-2.7, 0);
    archShape.lineTo(-2.7, 3.0);
    archShape.quadraticCurveTo(-2.6, 4.9, 0, 5.35);
    archShape.quadraticCurveTo(2.6, 4.9, 2.7, 3.0);
    archShape.lineTo(2.7, 0);
    archShape.lineTo(1.9, 0);
    archShape.lineTo(1.9, 2.9);
    archShape.quadraticCurveTo(1.8, 4.2, 0, 4.55);
    archShape.quadraticCurveTo(-1.8, 4.2, -1.9, 2.9);
    archShape.lineTo(-1.9, 0);
    archShape.closePath();
    const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: 0.45, bevelEnabled: false });
    const archMesh = new THREE.Mesh(archGeo, greenTrimMat);
    archMesh.position.set(0, 0, 16.05);
    g.add(archMesh);

    // Upper 5-bay open arched Chhatri gallery above gate (jkmdx1.jpg!)
    this._addBox(g, ox, oz, 0, 7.6, 15, 14.5, 0.7, 2.2, peachMat, false);
    for (let i = 0; i < 6; i++) {
      this._addBox(g, ox, oz, -6.25 + i * 2.5, 8.95, 15, 0.48, 2.3, 1.6, peachMat, false);
    }
    this._addBox(g, ox, oz, 0, 10.25, 15, 14.8, 0.55, 2.3, yellowMat, false);
    // 9 ornamental Kalash spires + saffron flag on top ridge
    for (let i = 0; i < 9; i++) {
      const fx = -6.0 + i * 1.5;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.45, 8), marbleMat);
      base.position.set(fx, 10.72, 15);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.45, 8), goldMat);
      spire.position.set(fx, 11.6, 15);
      g.add(base, spire);
    }
    const gPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 6), steelMat);
    gPole.position.set(0, 12.6, 15);
    const gFlag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.78), saffronMat);
    gFlag.position.set(0.75, 13.4, 15);
    g.add(gPole, gFlag);

    // Left Corner Octagonal Minaret Tower with Magenta Drum & GOLDEN Dome (jkmdx1.jpg!)
    const tBase = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.75, 6.8, 8), peachMat);
    tBase.position.set(-22.2, 3.4, 15.2);
    tBase.castShadow = true;
    const tBand = new THREE.Mesh(new THREE.CylinderGeometry(2.72, 2.72, 1.2, 8), pinkMat);
    tBand.position.set(-22.2, 7.2, 15.2);
    const tDrum = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.35, 2.4, 8), pinkMat);
    tDrum.position.set(-22.2, 9.0, 15.2);
    const tDome = new THREE.Mesh(new THREE.SphereGeometry(2.25, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), goldMat);
    tDome.position.set(-22.2, 10.1, 15.2);
    tDome.castShadow = true;
    const tKalash = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.2, 8), goldMat);
    tKalash.position.set(-22.2, 12.6, 15.2);
    const tFlagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), steelMat);
    tFlagPole.position.set(-22.2, 13.6, 15.2);
    const tFlag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.78), saffronMat);
    tFlag.position.set(-21.45, 14.2, 15.2);
    g.add(tBase, tBand, tDrum, tDome, tKalash, tFlagPole, tFlag);

    // Tricolour Red/White/Green steel queue barricades outside gate (jkmdx1.jpg!)
    for (const bx of [-2.4, 0, 2.4]) {
      for (let z = 18.2; z <= 27.2; z += 1.8) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.15, 6), z % 3.6 < 1.8 ? barRed : barGreen);
        post.position.set(bx, 0.58, z);
        g.add(post);
      }
      this._addBox(g, ox, oz, bx, 0.95, 22.7, 0.07, 0.07, 9.2, barRed, false);
      this._addBox(g, ox, oz, bx, 0.62, 22.7, 0.07, 0.07, 9.2, barWhite, false);
      this._addBox(g, ox, oz, bx, 0.30, 22.7, 0.07, 0.07, 9.2, barGreen, false);
    }

    // Red DEVKALI MANDIR signboard on right side of entrance
    const signMat = makeSignMat('देवकली मंदिर', 'DEVKALI MANDIR • AURAIYA', '#991b1b', '#fef3c7', '#fbbf24');
    this._addBox(g, ox, oz, 14.5, 2.35, 17.5, 6.2, 2.2, 0.25, signMat, false);
    this._addBox(g, ox, oz, 0, 6.65, 16.45, 9.8, 1.9, 0.25, signMat, false);

    // INNER MARBLE MANDAPA PAVILION with WHITE HEMISPHERE DOME & BRASS BELLS (exact match to 517ik0.jpg!)
    this._addBox(g, ox, oz, 0, 0.85, -6, 20.4, 1.7, 16.4, plinthStone, true);
    this._addBox(g, ox, oz, 0, 1.75, -6, 20.6, 0.16, 16.6, marbleMat, false);
    for (let i = 0; i < 4; i++) {
      this._addBox(g, ox, oz, 0, 0.21 + i * 0.41, 4.1 - i * 0.48, 4.4, 0.41, 0.56, marbleMat, false);
    }
    // Stainless steel stair handrails
    for (const sx of [-2.1, 2.1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 2.8), steelMat);
      rail.position.set(sx, 1.7, 3.3);
      rail.rotation.x = 0.65;
      g.add(rail);
    }
    // Carved marble porch pillars + hanging brass bells
    for (const px of [-8.2, -4.1, 4.1, 8.2]) {
      for (const pz of [0.8, -4.5]) {
        this._addBox(g, ox, oz, px, 4.05, pz, 0.72, 4.6, 0.72, marbleMat, false);
      }
    }
    for (const bx of [-6.0, -2.5, 2.5, 6.0]) {
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.1, 6), brassMat);
      chain.position.set(bx, 5.75, 0.2);
      const bell = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 10), brassMat);
      bell.position.set(bx, 5.05, 0.2);
      g.add(chain, bell);
    }
    this._addBox(g, ox, oz, -5.8, 2.6, 1.1, 5.2, 0.08, 0.08, steelMat, false);
    this._addBox(g, ox, oz, 5.8, 2.6, 1.1, 5.2, 0.08, 0.08, steelMat, false);
    this._addBox(g, ox, oz, 0, 6.45, -6, 21.4, 0.72, 17.4, marbleMat, false);
    this._addBox(g, ox, oz, 0, 4.1, -9.8, 9.6, 4.6, 7.2, marbleMat, false);
    this._addBox(g, ox, oz, 0, 3.4, -6.12, 2.6, 3.1, 0.2, archDark, false);

    // WHITE HEMISPHERE DOME + Brass Kalash + Saffron Flag (517ik0.jpg!)
    const mainDome = new THREE.Mesh(new THREE.SphereGeometry(4.3, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), whiteDomeMat);
    mainDome.position.set(0, 6.7, -8.2);
    mainDome.castShadow = true;
    const kalash = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.35, 10), goldMat);
    kalash.position.set(0, 11.4, -8.2);
    const mainPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), goldMat);
    mainPole.position.set(0, 12.4, -8.2);
    const mainFlag = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.9), saffronMat);
    mainFlag.position.set(0.85, 13.0, -8.2);
    g.add(mainDome, kalash, mainPole, mainFlag);

    // Flanking white-domed temple galleries
    for (const sx of [-16, 16]) {
      this._addBox(g, ox, oz, sx, 3.1, -7, 7.4, 6.2, 9.5, whiteDomeMat, true);
      const sd = new THREE.Mesh(new THREE.SphereGeometry(2.7, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), whiteDomeMat);
      sd.position.set(sx, 6.2, -7);
      sd.castShadow = true;
      g.add(sd);
    }

    // Perimeter walls & large shade trees
    this._addBox(g, ox, oz, -24.5, 1.8, -4.5, 1.0, 3.6, 39, peachMat, true);
    this._addBox(g, ox, oz, 24.5, 1.8, -4.5, 1.0, 3.6, 39, peachMat, true);
    this._addBox(g, ox, oz, 0, 1.8, -24.5, 50, 3.6, 1.0, peachMat, true);
    this._addShadeTree(g, 20.5, 22.0, 1.25);
    this._addShadeTree(g, -18.5, 22.5, 1.05);

    this.group.add(g);
  }

  // ===== 2. SUDITI GLOBAL ACADEMY (Exact match to photos 4hhyy3.jpg, eqfrn1.jpg, dhcp4s.jpg!) =====
  _buildSuditiGlobalAcademy(ox, oz) {
    const g = new THREE.Group();
    g.name = 'landmark_suditi_global_academy';
    g.position.set(ox, 0, oz);
    this._addGroundPad(ox, oz, 130, 130);

    const creamMat = makePbrMaterial('plaster', { color: '#f3ede0', rx: 4, ry: 2, seed: 41, normalScale: 0.35 });
    const orangeMat = makePbrMaterial('plaster', { color: '#f97316', rx: 2, ry: 2, seed: 43, normalScale: 0.32 });
    const yellowWingMat = makePbrMaterial('plaster', { color: '#f3c63a', rx: 4, ry: 2, seed: 45, normalScale: 0.35 });
    const greenWinMat = new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.14, metalness: 0.65 });
    const glassAtriumMat = new THREE.MeshStandardMaterial({ color: '#0e4f42', roughness: 0.12, metalness: 0.75, transparent: true, opacity: 0.88 });
    const paveMat = makePbrMaterial('paver', { color: '#bcb6ab', rx: 22, ry: 18, seed: 47, normalScale: 0.22 });
    const lawnMat = makePbrMaterial('lawn', { color: '#4d7c3f', rx: 6, ry: 6, seed: 49, normalScale: 0.25 });
    const roofMat = makePbrMaterial('concrete', { color: '#a8a39b', rx: 6, ry: 3, seed: 51, normalScale: 0.35 });
    const brickWall = makePbrMaterial('brick', { color: '#a5523c', rx: 12, ry: 2, seed: 53, normalScale: 0.45 });
    const ironGate = new THREE.MeshStandardMaterial({ color: '#1f242c', metalness: 0.7, roughness: 0.4 });
    const potMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.72 });
    const plantMat = new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.88 });

    // Paved courtyard + manicured green lawn on left side (dhcp4s.jpg / eqfrn1.jpg!)
    this._addBox(g, ox, oz, 0, 0.02, 8, 86, 0.04, 68, paveMat, false);
    this._addBox(g, ox, oz, -26, 0.05, 8, 26, 0.06, 26, lawnMat, false);

    // Main 3-storey Cream Front Block + Weathered Concrete Roof + Orange Plinth
    this._addBox(g, ox, oz, 0, 6.2, -10, 44, 12.4, 11.5, creamMat, true);
    this._addBox(g, ox, oz, 0, 0.65, -10, 44.4, 1.3, 12.0, orangeMat, false);
    this._addBox(g, ox, oz, 0, 12.55, -10, 44.6, 0.4, 12.1, roofMat, false);

    // Rear Yellow & Orange Courtyard U-Wings (clearly visible in dhcp4s.jpg!)
    this._addBox(g, ox, oz, -21, 5.4, -24, 10, 10.8, 22, yellowWingMat, true);
    this._addBox(g, ox, oz, 21, 5.4, -24, 10, 10.8, 22, yellowWingMat, true);
    this._addBox(g, ox, oz, 0, 5.4, -33, 52, 10.8, 9, yellowWingMat, true);
    for (const wx of [-15, -5, 5, 15]) {
      this._addBox(g, ox, oz, wx, 5.4, -28.4, 1.2, 11.0, 0.9, orangeMat, false);
    }

    // Iconic Twin Bright ORANGE Arched Stairwell Towers flanking the front portico (dhcp4s.jpg!)
    for (const tx of [-14.2, 14.2]) {
      this._addBox(g, ox, oz, tx, 6.8, -3.9, 5.2, 13.6, 2.2, orangeMat, false);
      this._addBox(g, ox, oz, tx, 6.4, -2.75, 2.8, 9.6, 0.28, greenWinMat, false);
      // Rounded orange arch crown facing South (+Z)
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 2.25, 16, 1, false, 0, Math.PI), orangeMat);
      crown.rotation.set(Math.PI * 0.5, 0, Math.PI * 0.5);
      crown.position.set(tx, 13.4, -3.9);
      g.add(crown);
    }

    // Central Classical White Gabled Pediment Portico + 4 Tall Slender White Pillars + Green Glass Atrium (dhcp4s.jpg!)
    this._addBox(g, ox, oz, 0, 5.2, -3.9, 10.2, 10.4, 2.2, glassAtriumMat, false);
    for (const px of [-4.6, -1.8, 1.8, 4.6]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 10.4, 12), creamMat);
      col.position.set(px, 5.2, -1.6);
      col.castShadow = true;
      g.add(col);
    }
    this._addBox(g, ox, oz, 0, 10.55, -2.2, 11.8, 0.75, 4.2, creamMat, false);
    // Crisp white triangular gable pediment — unobstructed right above the 4 pillars!
    const ped = new THREE.Shape();
    ped.moveTo(-5.9, 0);
    ped.lineTo(5.9, 0);
    ped.lineTo(0, 2.35);
    ped.closePath();
    const pedMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(ped, { depth: 0.9, bevelEnabled: false }), creamMat);
    pedMesh.position.set(0, 10.9, -0.7);
    pedMesh.castShadow = true;
    g.add(pedMesh);

    // Rooftop stair/water tank rooms & cream/peach RIGHT emblem tower (4hhyy3.jpg!)
    this._addBox(g, ox, oz, -16, 14.0, -11, 5.5, 2.8, 5.5, creamMat, false);
    this._addBox(g, ox, oz, 14, 14.2, -10.5, 5.2, 3.2, 5.2, orangeMat, false);
    const towerSign = makeSignMat('SUDITI', 'GLOBAL ACADEMY', '#f3ede0', '#b45309', '#84cc16');
    this._addBox(g, ox, oz, 14, 17.2, -8.0, 9.2, 2.6, 0.35, towerSign, false);

    // Green-tinted rectangular windows across all 3 floors
    for (const fy of [3.0, 6.4, 9.8]) {
      for (const wx of [-19.4, -9.2, 9.2, 19.4]) {
        this._addBox(g, ox, oz, wx, fy, -4.15, 2.8, 1.9, 0.22, greenWinMat, false);
      }
    }

    // Front orange-red signboard mounted ABOVE the gable on the main roof cornice (4hhyy3.jpg!)
    const schoolSign = makeSignMat('SUDITI GLOBAL ACADEMY', 'NH-19 KANPUR ROAD • AURAIYA', '#ea580c', '#fffbeb', '#ffffff');
    this._addBox(g, ox, oz, 0, 14.3, -4.2, 16.4, 2.1, 0.34, schoolSign, false);

    // Brick compound wall + Black curved-top wrought-iron sliding gate (eqfrn1.jpg!)
    this._addBox(g, ox, oz, -24, 1.25, 26, 36, 2.5, 0.8, brickWall, true);
    this._addBox(g, ox, oz, 24, 1.25, 26, 36, 2.5, 0.8, brickWall, true);
    this._addBox(g, ox, oz, -42, 1.25, -4, 0.8, 2.5, 62, brickWall, true);
    this._addBox(g, ox, oz, 42, 1.25, -4, 0.8, 2.5, 62, brickWall, true);
    this._addBox(g, ox, oz, 0, 1.25, -35, 85, 2.5, 0.8, brickWall, true);
    this._addBox(g, ox, oz, -6.2, 2.4, 26, 1.3, 4.8, 1.3, creamMat, true);
    this._addBox(g, ox, oz, 6.2, 2.4, 26, 1.3, 4.8, 1.3, creamMat, true);
    // Vertical black wrought-iron bars + curved top rail connecting them!
    this._addBox(g, ox, oz, 0, 0.25, 26, 11.2, 0.22, 0.14, ironGate, false);
    this._addBox(g, ox, oz, 0, 1.5, 26, 11.2, 0.12, 0.12, ironGate, false);
    for (let bx = -5.2; bx <= 5.2; bx += 0.65) {
      const h = 2.6 + Math.cos((bx / 5.5) * Math.PI * 0.5) * 0.9;
      this._addBox(g, ox, oz, bx, h * 0.5, 26, 0.08, h, 0.08, ironGate, false);
    }
    const gateCurvePts = [];
    for (let i = 0; i <= 16; i++) {
      const bx = -5.5 + (i / 16) * 11.0;
      gateCurvePts.push(new THREE.Vector3(bx, 2.6 + Math.cos((bx / 5.5) * Math.PI * 0.5) * 0.9, 26));
    }
    const topBar = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(gateCurvePts), 20, 0.07, 6, false), ironGate);
    g.add(topBar);

    // Red potted plants lining entry drive (eqfrn1.jpg!)
    for (let pz = 6; pz <= 22; pz += 3.2) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.58, 8), potMat);
      pot.position.set(-7.6, 0.3, pz);
      const bush = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), plantMat);
      bush.position.set(-7.6, 0.92, pz);
      g.add(pot, bush);
    }

    // Yellow school bus clearly visible just inside the entrance drive!
    this._buildYellowSchoolBus(g, -4.2, 16.5, 0.15);
    this._buildYellowSchoolBus(g, 22, 14.0, -Math.PI * 0.5);

    // Bougainvillea flowering trees & palms (dhcp4s.jpg!)
    this._addPalmTree(g, -16, 18, 7.6);
    this._addPalmTree(g, 16, 20, 7.4);
    this._addShadeTree(g, -7, 21, 1.0, '#db2777');
    this._addShadeTree(g, 6, 21, 0.95, '#ec4899');
    this._addShadeTree(g, -22, 18, 1.15);

    this.group.add(g);
  }

  // ===== 3. JAYPEE INTERNATIONAL SCHOOL (Exact match to photos 5qw5x5.jpg, 07tyxi.jpg, mtcu00.jpg!) =====
  _buildJaypeeInternationalSchool(ox, oz) {
    const g = new THREE.Group();
    g.name = 'landmark_jaypee_international_school';
    g.position.set(ox, 0, oz);
    this._addGroundPad(ox, oz, 130, 130);

    const whiteMat = makePbrMaterial('plaster', { color: '#eceef0', rx: 6, ry: 2, seed: 61, normalScale: 0.3 });
    const redTowerMat = makePbrMaterial('plaster', { color: '#dc2626', rx: 2, ry: 3, seed: 63, normalScale: 0.3 });
    const coralPillar = makePbrMaterial('plaster', { color: '#ea7a68', rx: 1, ry: 2, seed: 65, normalScale: 0.32 });
    const corridorDark = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.85 });
    const dirtCourt = new THREE.MeshStandardMaterial({ map: makeJaypeeCourtTexture(), roughness: 0.98 });
    const dirtApron = makePbrMaterial('dirt', { color: '#a8906b', rx: 10, ry: 8, seed: 67, normalScale: 0.16 });
    const fenceMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.68, roughness: 0.36 });

    // Wide sandy/dirt playground & sports court matching aerial photo 5qw5x5.jpg!
    this._addBox(g, ox, oz, 0, 0.02, 6, 86, 0.04, 66, dirtApron, false);
    const court = new THREE.Mesh(new THREE.PlaneGeometry(24, 34), dirtCourt);
    court.rotation.x = -Math.PI * 0.5;
    court.position.set(12, 0.055, 6);
    court.receiveShadow = true;
    g.add(court);

    // L-SHAPED 3-storey long WHITE wing along West side + perpendicular rear wing (5qw5x5.jpg!)
    this._addBox(g, ox, oz, -16, 5.8, -2, 10.5, 11.6, 44, whiteMat, true);
    this._addBox(g, ox, oz, 8, 5.4, -22, 42, 10.8, 10.5, whiteMat, true);

    // Open shaded corridor balconies along inner side of white wings
    for (const fy of [2.1, 5.6, 9.1]) {
      this._addBox(g, ox, oz, -10.5, fy, -2, 0.5, 2.2, 40, corridorDark, false);
      this._addBox(g, ox, oz, -10.1, fy - 0.8, -2, 0.9, 0.45, 42, whiteMat, false);
      this._addBox(g, ox, oz, 8, fy, -16.5, 38, 2.1, 0.5, corridorDark, false);
      this._addBox(g, ox, oz, 8, fy - 0.8, -16.1, 40, 0.45, 0.9, whiteMat, false);
    }

    // SIGNATURE VERTICAL BRIGHT RED FRONT END-TOWER + 3 CRISP WHITE RIBS (5qw5x5.jpg & 07tyxi.jpg!)
    this._addBox(g, ox, oz, -16, 6.6, 20.6, 10.8, 13.2, 2.4, redTowerMat, true);
    for (const rx of [-3.4, 0, 3.4]) {
      this._addBox(g, ox, oz, -16 + rx, 6.7, 21.85, 0.85, 13.4, 0.35, whiteMat, false);
    }
    this._addBox(g, ox, oz, -16, 13.3, 20.6, 11.2, 0.45, 2.8, whiteMat, false);
    // Small triangular red crest above tower center
    const crest = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.35, 4), redTowerMat);
    crest.rotation.y = Math.PI * 0.25;
    crest.position.set(-16, 14.0, 21.1);
    g.add(crest);

    // Front Boundary Wall: White concrete lower wall + vertical steel grille + CORAL-RED square pillars (07tyxi.jpg / mtcu00.jpg!)
    this._addBox(g, ox, oz, -26, 0.65, 27, 30, 1.3, 0.7, whiteMat, true);
    this._addBox(g, ox, oz, 22, 0.65, 27, 38, 1.3, 0.7, whiteMat, true);
    for (const px of [-36, -24, -12, 16, 28, 40]) {
      this._addBox(g, ox, oz, px, 1.75, 27, 0.95, 3.5, 0.95, coralPillar, true);
    }
    // Vertical steel grille bars between concrete pillars
    for (let gx = -35; gx <= 39; gx += 1.0) {
      if (Math.abs(gx) < 5.6) continue;
      this._addBox(g, ox, oz, gx, 2.05, 27, 0.06, 1.55, 0.06, fenceMat, false);
    }
    // Arched white double metal entrance gate
    for (let gx = -5.0; gx <= 5.0; gx += 0.65) {
      const gh = 2.4 + Math.cos((gx / 5.4) * Math.PI * 0.5) * 0.85;
      this._addBox(g, ox, oz, gx, gh * 0.5, 27, 0.08, gh, 0.08, whiteMat, false);
    }

    // Taller gate pillars ending cleanly UNDER the wide CBSE signboard (ZERO Z-clipping!)
    this._addBox(g, ox, oz, -5.8, 2.6, 27, 1.15, 5.2, 1.15, coralPillar, true);
    this._addBox(g, ox, oz, 5.8, 2.6, 27, 1.15, 5.2, 1.15, coralPillar, true);
    const jpSign = makeSignMat(
      'JAYPEE INTERNATIONAL SCHOOL',
      'AFFILIATED TO CBSE BHARAT (10+2) CO-ED ENGLISH MEDIUM',
      '#f8fafc',
      '#b91c1c',
      '#dc2626',
      'QUALITY EDUCATION IN A DISCIPLINED ENVIRONMENT'
    );
    this._addBox(g, ox, oz, 0, 6.42, 27.38, 15.8, 2.4, 0.42, jpSign, false);

    // Side & rear walls
    this._addBox(g, ox, oz, -41, 1.25, -2, 0.8, 2.5, 58, whiteMat, true);
    this._addBox(g, ox, oz, 41, 1.25, -2, 0.8, 2.5, 58, whiteMat, true);
    this._addBox(g, ox, oz, 0, 1.25, -31, 83, 2.5, 0.8, whiteMat, true);

    // Palms & tall neem trees flanking gate like mtcu00.jpg
    this._addPalmTree(g, -9.2, 23.5, 7.8);
    this._addPalmTree(g, -11.5, 19.0, 6.8);
    this._addShadeTree(g, -28.0, 23.0, 1.35);
    this._addShadeTree(g, 24.0, 22.0, 1.15);

    this.group.add(g);
  }
}
