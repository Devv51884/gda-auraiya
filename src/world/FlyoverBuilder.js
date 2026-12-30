import * as THREE from 'three';
import { makePbrMaterial, getPbrMaps } from './PbrTextures.js';

function makeFlyoverSign(text, subText, bg, fg, border = '#111827') {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = border;
  ctx.lineWidth = 12;
  ctx.strokeRect(8, 8, c.width - 16, c.height - 16);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 62px "Rajdhani", sans-serif';
  ctx.fillText(text, c.width / 2, subText ? 102 : 128, c.width - 64);
  if (subText) {
    ctx.font = 'bold 34px "Rajdhani", sans-serif';
    ctx.fillText(subText, c.width / 2, 178, c.width - 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.08 });
}

function makeWallPanelMaterial() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c8bfb0';
  ctx.fillRect(0, 0, 512, 256);
  // Precast concrete vertical panel seams matching Shri Sevadas Porwal Marg photo
  ctx.strokeStyle = '#6f6960';
  ctx.lineWidth = 5;
  for (let x = 0; x <= 512; x += 64) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke();
  }
  // Civic yellow/ochre painted mural band
  ctx.fillStyle = '#eab308';
  ctx.fillRect(8, 40, 496, 174);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 28px "Rajdhani", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SWACHH AURAIYA • SAFE DRIVING', 256, 108);
  ctx.fillStyle = '#b91c1c';
  ctx.font = 'bold 22px "Rajdhani", sans-serif';
  ctx.fillText('NH-19 • JALAUN CHAURAHA CORRIDOR', 256, 152);
  // Grime & water stain stripe at base
  ctx.fillStyle = 'rgba(28,28,24,0.38)';
  ctx.fillRect(0, 222, 512, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(0.04, 0.16);
  tex.anisotropy = 4;

  const pbr = getPbrMaps('concrete', { color: '#bfb7a8', size: 128, rx: 0.08, ry: 0.25, seed: 33 });
  return new THREE.MeshStandardMaterial({
    map: tex,
    normalMap: pbr.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: pbr.roughnessMap,
    roughness: 1.0,
  });
}

function makeCheckeredCurbTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 32;
  const ctx = c.getContext('2d');
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1f2937' : '#f1f5f9';
    ctx.fillRect(i * 32, 0, 32, 32);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(14, 1);
  return tex;
}

/**
 * Procedurally models & PBR-textures the NH-19/AH1 Elevated Overbridges,
 * Jalaun Chauraha pier crossing, Shri Sevadas Porwal Marg underpass & mural ramp,
 * and 3 OSM highway bypass overpasses with solid ramps, flared pier caps,
 * W-beam steel crash barriers, checkered median curbs, and drivable elevation zones.
 */
export class FlyoverBuilder {
  constructor(scene, physics) {
    this.scene = scene;
    this.physics = physics;
    this.group = new THREE.Group();
    this.group.name = 'auraiya_flyovers_m6';
    this.scene.add(this.group);
    this.elevationZones = []; // Oriented/axis-aligned elevation sampling zones
    this._mats = null;
  }

  _getMats() {
    if (this._mats) return this._mats;
    this._mats = {
      concrete: makePbrMaterial('concrete', { color: '#c0bab0', rx: 6, ry: 1, seed: 11, normalScale: 0.35 }),
      concretePier: makePbrMaterial('concrete', { color: '#b5afa5', rx: 2, ry: 2, seed: 27, normalScale: 0.38 }),
      asphalt: makePbrMaterial('asphalt', { color: '#3b4048', rx: 12, ry: 2, seed: 44, normalScale: 0.25 }),
      asphaltService: makePbrMaterial('asphalt', { color: '#424850', rx: 18, ry: 2, seed: 55, normalScale: 0.22 }),
      dirtShoulder: makePbrMaterial('dirt', { color: '#a89674', rx: 16, ry: 2, seed: 77, normalScale: 0.2 }),
      guardrail: makePbrMaterial('metal_ribbed', { color: '#94a3b8', rx: 16, ry: 1, seed: 19, metalness: 0.72, roughness: 0.9, normalScale: 0.7 }),
      wallPanel: makeWallPanelMaterial(),
      yellowBeam: makePbrMaterial('plaster', { color: '#eab308', rx: 4, ry: 1, seed: 61, normalScale: 0.35 }),
      checkeredCurb: new THREE.MeshStandardMaterial({ map: makeCheckeredCurbTexture(), roughness: 0.78 }),
      bearingDark: new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.92 }),
      railMetal: new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.65, roughness: 0.42 }),
      lampGlow: new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#fde68a', emissiveIntensity: 0.9 }),
      whiteLine: new THREE.MeshBasicMaterial({ color: '#f8fafc' }),
      yellowLine: new THREE.MeshBasicMaterial({ color: '#eab308' }),
    };
    return this._mats;
  }

  buildAll() {
    // 1. Primary playable NH-19 Flyover + Jalaun Chauraha + Shri Sevadas Porwal Marg
    this._buildJalaunFlyoverCorridor(0, -126, 'jalaun_flyover_main');
    // 2. Real OSM NH-19 / AH1 bypass overpasses — NOW with complete solid approach ramps & colliders!
    this._buildOsmBridgeOverpass(-718, 1228, -0.52, 'NH-19 • JALAUN BYPASS FLYOVER');
    this._buildOsmBridgeOverpass(132, 1301, 0.0, 'NH-19 • KHANPUR BYPASS FLYOVER');
    this._buildOsmBridgeOverpass(-1254, 152, 1.18, 'NH-19 • DAYALPUR BYPASS OVERPASS');
  }

  /** Supports both axis-aligned & rotated bridge deck/ramp elevation sampling. */
  sampleElevation(x, z) {
    for (let i = 0; i < this.elevationZones.length; i++) {
      const e = this.elevationZones[i];
      let lx = x - e.ox;
      let lz = z - e.oz;
      if (e.ry) {
        const cs = Math.cos(-e.ry);
        const sn = Math.sin(-e.ry);
        const rx = lx * cs + lz * sn;
        const rz = -lx * sn + lz * cs;
        lx = rx;
        lz = rz;
      }
      if (lx >= e.minX && lx <= e.maxX && lz >= e.minZ && lz <= e.maxZ) {
        if (e.ramp === 'east') {
          const t = (lx - e.minX) / (e.maxX - e.minX);
          return Math.max(0, Math.min(1, t)) * e.height;
        }
        if (e.ramp === 'west') {
          const t = (e.maxX - lx) / (e.maxX - e.minX);
          return Math.max(0, Math.min(1, t)) * e.height;
        }
        return e.height;
      }
    }
    return 0;
  }

  _addPierPair(parent, ox, oz, px, deckH, deckW, m, headerSign = null, ry = 0) {
    // Flared hammerhead pier cap with elastomeric bearing pads
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.05, deckW + 0.5), headerSign ? m.yellowBeam : m.concretePier);
    cap.position.set(px, deckH - 1.15, 0);
    cap.castShadow = true;
    cap.receiveShadow = true;
    parent.add(cap);

    const neck = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.5, deckW - 1.8), m.concretePier);
    neck.position.set(px, deckH - 1.85, 0);
    parent.add(neck);

    for (const pz of [-3.6, 3.6]) {
      // Bearing pads under girder
      const pad = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 1.1), m.bearingDark);
      pad.position.set(px, deckH - 0.56, pz);
      parent.add(pad);

      // Cylindrical concrete shaft
      const shaftH = deckH - 2.35;
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.88, shaftH, 14), m.concretePier);
      pier.position.set(px, 0.35 + shaftH * 0.5, pz);
      pier.castShadow = true;
      pier.receiveShadow = true;
      parent.add(pier);

      // Square footing pedestal
      const foot = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.42, 2.2), m.concrete);
      foot.position.set(px, 0.21, pz);
      foot.receiveShadow = true;
      parent.add(foot);

      if (this.physics) {
        const cs = Math.cos(ry);
        const sn = Math.sin(ry);
        const wx = ox + px * cs + pz * sn;
        const wz = oz - px * sn + pz * cs;
        this.physics.addStaticCylinder({ x: wx, y: shaftH * 0.5, z: wz, radius: 0.92, height: deckH - 1.6 });
      }
    }

    // Black-and-white checkered median island curb wrapping pier pair
    const island = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.32, 9.6), m.checkeredCurb);
    island.position.set(px, 0.16, 0);
    island.receiveShadow = true;
    parent.add(island);

    if (headerSign) {
      const capS = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.98, 10.6), headerSign);
      capS.position.set(px + 1.34, deckH - 1.15, 0);
      capS.rotation.y = Math.PI * 0.5;
      parent.add(capS);
    }
  }

  _addDeckParapetsAndLamps(parent, spanLen, deckH, deckW, m) {
    for (const side of [-1, 1]) {
      const bz = side * (deckW * 0.5 - 0.32);
      // Lower beveled crash barrier
      const barrier = new THREE.Mesh(new THREE.BoxGeometry(spanLen, 1.05, 0.52), m.concrete);
      barrier.position.set(0, deckH + 0.52, bz);
      barrier.castShadow = true;
      barrier.receiveShadow = true;
      parent.add(barrier);
      // Steel top safety rail
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(spanLen, 0.1, 0.12), m.railMetal);
      topRail.position.set(0, deckH + 1.28, bz);
      parent.add(topRail);
      // Rail stanchion posts every 8m
      for (let rx = -spanLen * 0.5 + 4; rx < spanLen * 0.5; rx += 8) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.12), m.railMetal);
        post.position.set(rx, deckH + 1.14, bz);
        parent.add(post);
      }
    }

    // Highway W-beam guardrail + dashed lane markings on deck
    for (let lx = -spanLen * 0.5 + 4; lx <= spanLen * 0.5 - 4; lx += 8) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.04, 0.24), m.whiteLine);
      dash.position.set(lx, deckH + 0.07, 0);
      parent.add(dash);
    }
    for (const ez of [-deckW * 0.5 + 0.9, deckW * 0.5 - 0.9]) {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(spanLen - 2, 0.04, 0.16), m.whiteLine);
      edge.position.set(0, deckH + 0.07, ez);
      parent.add(edge);
    }

    // Dual-arm tall streetlights matching NH-19/AH1 highway photos
    for (let lx = -spanLen * 0.5 + 12; lx <= spanLen * 0.5 - 12; lx += 24) {
      for (const side of [-1, 1]) {
        const lz = side * (deckW * 0.5 - 0.32);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 7.0, 8), m.railMetal);
        pole.position.set(lx, deckH + 4.1, lz);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.7), m.railMetal);
        arm.position.set(lx, deckH + 7.5, lz - side * 0.78);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.62), m.lampGlow);
        head.position.set(lx, deckH + 7.42, lz - side * 1.45);
        parent.add(pole, arm, head);
      }
    }
  }

  _addSolidRamp(parent, ox, oz, startX, dir, rampLen, deckH, deckW, m, ry = 0, useMuralWall = true) {
    const midX = startX + dir * (rampLen * 0.5);
    const rampAngle = Math.atan2(deckH, rampLen);
    const rampHyp = Math.hypot(rampLen, deckH);

    // Solid triangular retaining wall wedge directly beneath sloped ramp (zero floating gap!)
    const wedge = new THREE.Shape();
    if (dir === -1) {
      wedge.moveTo(0, 0);
      wedge.lineTo(rampLen, 0);
      wedge.lineTo(rampLen, deckH - 0.1);
    } else {
      wedge.moveTo(0, 0);
      wedge.lineTo(rampLen, 0);
      wedge.lineTo(0, deckH - 0.1);
    }
    wedge.closePath();
    const wGeo = new THREE.ExtrudeGeometry(wedge, { depth: deckW, bevelEnabled: false });
    wGeo.translate(dir === -1 ? startX - rampLen : startX, 0, -deckW * 0.5);
    const rMesh = new THREE.Mesh(wGeo, useMuralWall ? m.wallPanel : m.concrete);
    rMesh.castShadow = true;
    rMesh.receiveShadow = true;
    parent.add(rMesh);

    // Sloped asphalt driving surface + concrete edge curbs + white center dashes
    const slope = new THREE.Mesh(new THREE.BoxGeometry(rampHyp, 0.34, deckW), m.asphalt);
    slope.position.set(midX, deckH * 0.5, 0);
    slope.rotation.z = dir === -1 ? rampAngle : -rampAngle;
    slope.receiveShadow = true;
    parent.add(slope);

    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(rampHyp, 0.85, 0.45), m.concrete);
      curb.position.set(midX, deckH * 0.5 + 0.42, side * (deckW * 0.5 - 0.24));
      curb.rotation.z = dir === -1 ? rampAngle : -rampAngle;
      curb.castShadow = true;
      parent.add(curb);
    }

    // Center line stripe running along ramp
    const dash = new THREE.Mesh(new THREE.BoxGeometry(rampHyp - 2, 0.04, 0.2), m.whiteLine);
    dash.position.set(midX, deckH * 0.5 + 0.2, 0);
    dash.rotation.z = dir === -1 ? rampAngle : -rampAngle;
    parent.add(dash);

    this.elevationZones.push({
      ox,
      oz,
      ry,
      minX: Math.min(startX, startX + dir * rampLen),
      maxX: Math.max(startX, startX + dir * rampLen),
      minZ: -deckW * 0.5,
      maxZ: deckW * 0.5,
      height: deckH,
      ramp: dir === -1 ? 'east' : 'west',
    });
  }

  _buildJalaunFlyoverCorridor(ox, oz, name) {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(ox, 0, oz);
    const m = this._getMats();

    const deckH = 6.2;
    const deckW = 12.8;
    const spanLen = 108;

    // Sandy highway shoulders + paved service roads flanking north & south (AH1 / Shri Sevadas Porwal Marg)
    const shoulderGeo = new THREE.BoxGeometry(260, 0.02, 42);
    const shoulder = new THREE.Mesh(shoulderGeo, m.dirtShoulder);
    shoulder.position.set(0, 0.01, 0);
    shoulder.receiveShadow = true;
    g.add(shoulder);

    for (const sz of [-13.5, 13.5]) {
      const sr = new THREE.Mesh(new THREE.BoxGeometry(250, 0.05, 9.6), m.asphaltService);
      sr.position.set(0, 0.025, sz);
      sr.receiveShadow = true;
      g.add(sr);
      // Dashed lane line on service roads
      for (let lx = -112; lx <= 112; lx += 12) {
        const d = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.04, 0.18), m.whiteLine);
        d.position.set(lx, 0.06, sz);
        g.add(d);
      }
      // W-beam steel crash guardrail along outer service road edge (matches AH1 photos!)
      const rail = new THREE.Mesh(new THREE.BoxGeometry(240, 0.34, 0.18), m.guardrail);
      rail.position.set(0, 0.72, sz + Math.sign(sz) * 5.2);
      g.add(rail);
    }

    // Elevated box-girder deck + sloped underside chamfer + PBR asphalt deck top
    const deck = new THREE.Mesh(new THREE.BoxGeometry(spanLen, 0.92, deckW), m.concrete);
    deck.position.set(0, deckH - 0.46, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    const spine = new THREE.Mesh(new THREE.BoxGeometry(spanLen, 0.48, deckW - 2.6), m.concretePier);
    spine.position.set(0, deckH - 1.05, 0);
    const deckTop = new THREE.Mesh(new THREE.BoxGeometry(spanLen, 0.1, deckW - 1.1), m.asphalt);
    deckTop.position.set(0, deckH + 0.02, 0);
    deckTop.receiveShadow = true;
    g.add(deck, spine, deckTop);

    this._addDeckParapetsAndLamps(g, spanLen, deckH, deckW, m);

    // Flared yellow civic piers matching Jalaun Chauraha photos
    const headerSign = makeFlyoverSign('JALAUN CHAURAHA • AURAIYA', 'NH-19 OVERPASS  |  DRIVE SAFE', '#eab308', '#111827', '#854d0e');
    for (const px of [-38, -20, 20, 38]) {
      this._addPierPair(g, ox, oz, px, deckH, deckW, m, headerSign, 0);
    }

    // Red direction signboard pointing to Devkali Mandir
    const devkaliBoard = makeFlyoverSign('देवकली मंदिर', 'DEVKALI MANDIR • 4.2 KM SOUTH', '#b91c1c', '#fef3c7', '#f8fafc');
    const boardMesh = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.75, 0.16), devkaliBoard);
    boardMesh.position.set(-10.5, 2.4, 8.2);
    const bPoleL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.6, 6), m.railMetal);
    bPoleL.position.set(-12.2, 1.3, 8.2);
    const bPoleR = bPoleL.clone();
    bPoleR.position.x = -8.8;
    g.add(boardMesh, bPoleL, bPoleR);

    // Solid concrete mural approach ramps on West & East ends
    this._addSolidRamp(g, ox, oz, -54, -1, 46, deckH, deckW, m, 0, true);
    this._addSolidRamp(g, ox, oz, 54, 1, 46, deckH, deckW, m, 0, true);

    // Shri Sevadas Porwal Marg underpass signboard
    const underSign = makeFlyoverSign('SHRI SEVADAS PORWAL MARG', 'UNDERPASS • MARKET ROAD', '#1e3a8a', '#f8fafc', '#fbbf24');
    const uMesh = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.55, 0.18), underSign);
    uMesh.position.set(49, 4.9, 6.65);
    g.add(uMesh);

    this.elevationZones.push({ ox, oz, ry: 0, minX: -54, maxX: 54, minZ: -deckW * 0.5, maxZ: deckW * 0.5, height: deckH, ramp: 'flat' });
    if (this.physics) {
      this.physics.addGroundRect({ cx: ox, cz: oz, halfW: 132, halfD: 30 });
    }
    this.group.add(g);
  }

  _buildOsmBridgeOverpass(ox, oz, ry, label) {
    const g = new THREE.Group();
    g.position.set(ox, 0, oz);
    g.rotation.y = ry;
    const m = this._getMats();

    const spanLen = 64;
    const deckH = 6.0;
    const deckW = 12.6;

    // Sandy dirt shoulder + paved base crossing road beneath overpass
    const baseDirt = new THREE.Mesh(new THREE.BoxGeometry(156, 0.02, 46), m.dirtShoulder);
    baseDirt.position.set(0, 0.01, 0);
    baseDirt.receiveShadow = true;
    const serviceRoad = new THREE.Mesh(new THREE.BoxGeometry(156, 0.05, 11.2), m.asphaltService);
    serviceRoad.position.set(0, 0.025, 14.2);
    serviceRoad.receiveShadow = true;
    g.add(baseDirt, serviceRoad);

    // Elevated PBR concrete box-girder deck + asphalt driving top
    const deck = new THREE.Mesh(new THREE.BoxGeometry(spanLen, 0.9, deckW), m.concrete);
    deck.position.y = deckH - 0.45;
    deck.castShadow = true;
    deck.receiveShadow = true;
    const spine = new THREE.Mesh(new THREE.BoxGeometry(spanLen, 0.42, deckW - 2.4), m.concretePier);
    spine.position.y = deckH - 1.0;
    const top = new THREE.Mesh(new THREE.BoxGeometry(spanLen, 0.1, deckW - 1.0), m.asphalt);
    top.position.y = deckH + 0.02;
    top.receiveShadow = true;
    g.add(deck, spine, top);

    this._addDeckParapetsAndLamps(g, spanLen, deckH, deckW, m);

    const sign = makeFlyoverSign(label, 'NH-19 • AH1 HIGHWAY OVERPASS', '#eab308', '#111827', '#854d0e');
    const sMesh = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.85, 0.2), sign);
    sMesh.position.set(0, 4.95, 6.65);
    g.add(sMesh);

    for (const px of [-20, 20]) {
      this._addPierPair(g, ox, oz, px, deckH, deckW, m, null, ry);
    }

    // Complete solid approach ramps on BOTH sides so bridges are never floating cut-offs!
    this._addSolidRamp(g, ox, oz, -spanLen * 0.5, -1, 38, deckH, deckW, m, ry, false);
    this._addSolidRamp(g, ox, oz, spanLen * 0.5, 1, 38, deckH, deckW, m, ry, false);

    // W-beam guardrail along service road
    const rail = new THREE.Mesh(new THREE.BoxGeometry(150, 0.34, 0.18), m.guardrail);
    rail.position.set(0, 0.72, 20.0);
    g.add(rail);

    this.elevationZones.push({ ox, oz, ry, minX: -spanLen * 0.5, maxX: spanLen * 0.5, minZ: -deckW * 0.5, maxZ: deckW * 0.5, height: deckH, ramp: 'flat' });
    if (this.physics) {
      this.physics.addGroundRect({ cx: ox, cz: oz, halfW: 90, halfD: 55 });
    }
    this.group.add(g);
  }
}
