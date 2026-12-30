import * as THREE from 'three';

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
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });
}

function makeWallPanelTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c8bfb0';
  ctx.fillRect(0, 0, 512, 256);
  // Precast concrete vertical panel seams matching Shri Sevadas Porwal Marg photo
  ctx.strokeStyle = '#78716c';
  ctx.lineWidth = 4;
  for (let x = 0; x <= 512; x += 64) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke();
  }
  // Civic yellow/ochre painted band along lower half (inspired by Auraiya flyover murals)
  ctx.fillStyle = '#eab308';
  ctx.fillRect(8, 42, 496, 172);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 28px "Rajdhani", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SWACHH AURAIYA • SAFE DRIVING', 256, 108);
  ctx.fillStyle = '#b91c1c';
  ctx.font = 'bold 22px "Rajdhani", sans-serif';
  ctx.fillText('NH-19 • JALAUN CHAURAHA CORRIDOR', 256, 152);
  // Grime stripe at base
  ctx.fillStyle = 'rgba(30,30,28,0.35)';
  ctx.fillRect(0, 224, 512, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(0.04, 0.16);
  return tex;
}

/**
 * Reconstructs the elevated NH-19 Flyover, Jalaun Chauraha cylindrical pier junction
 * (yellow painted header beams + black/white rounded pier islands + देवकली मंदिर board),
 * and the Shri Sevadas Porwal Marg service road + box culvert underpass directly from
 * the user's 7 uploaded Street View architectural references.
 * Also places real OSM bridge markers at NH-19 bridge coordinates (-691, 1247) and (123, 1293).
 */
export class FlyoverBuilder {
  constructor(scene, physics) {
    this.scene = scene;
    this.physics = physics;
    this.group = new THREE.Group();
    this.group.name = 'auraiya_flyovers_m6';
    this.scene.add(this.group);
    this.elevationZones = []; // For vehicle elevation sampling on ramps & deck!
  }

  buildAll() {
    // 1. Primary playable flyover corridor north of Subhash Chowk hub (z = -126, accessible by driving N from Chowk!)
    this._buildJalaunFlyoverCorridor(0, -126, 'jalaun_flyover_main');
    // 2. Real OSM NH-19 bridge deck replica at Jalaun/West Bypass (-691, 1247)
    this._buildOsmBridgeOverpass(-718, 1228, -0.52, 'NH-19 • JALAUN BYPASS FLYOVER');
    // 3. Real OSM NH-19 bridge deck replica at Khanpur/East Bypass (132, 1301)
    this._buildOsmBridgeOverpass(132, 1301, 0.0, 'NH-19 • KHANPUR BYPASS FLYOVER');
    // 4. Real OSM Dayalpur Bypass service apron marker near (-1254, 152)
    this._buildOsmBridgeOverpass(-1254, 152, 1.18, 'NH-19 • DAYALPUR BYPASS OVERPASS');
  }

  sampleElevation(x, z) {
    for (let i = 0; i < this.elevationZones.length; i++) {
      const e = this.elevationZones[i];
      if (x >= e.minX && x <= e.maxX && z >= e.minZ && z <= e.maxZ) {
        if (e.ramp === 'east') {
          const t = (x - e.minX) / (e.maxX - e.minX);
          return Math.max(0, Math.min(1, t)) * e.height;
        }
        if (e.ramp === 'west') {
          const t = (e.maxX - x) / (e.maxX - e.minX);
          return Math.max(0, Math.min(1, t)) * e.height;
        }
        return e.height;
      }
    }
    return 0;
  }

  _buildJalaunFlyoverCorridor(ox, oz, name) {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(ox, 0, oz);

    const deckH = 6.2;
    const deckW = 12.6;
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.85 });
    const asphaltMat = new THREE.MeshStandardMaterial({ color: '#262b33', roughness: 0.9 });
    const wallPanelMat = new THREE.MeshStandardMaterial({ map: makeWallPanelTexture(), roughness: 0.88 });
    const yellowBeamMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.62 });
    const islandMat = new THREE.MeshStandardMaterial({ color: '#d4d4d8', roughness: 0.8 });
    const curbBlack = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.8 });
    const railMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.6, roughness: 0.45 });
    const lampMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#fde68a', emissiveIntensity: 0.8 });
    const lineMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.7 });

    // Service roads flanking north & south sides (Shri Sevadas Porwal Marg feel!)
    const serviceGeo = new THREE.BoxGeometry(240, 0.04, 10);
    for (const sz of [-13.5, 13.5]) {
      const sr = new THREE.Mesh(serviceGeo, asphaltMat);
      sr.position.set(0, 0.02, sz);
      sr.receiveShadow = true;
      g.add(sr);
    }

    // Elevated central deck spanning x = [-54, +54] over Jalaun Chauraha & Box Underpass
    const deck = new THREE.Mesh(new THREE.BoxGeometry(108, 0.9, deckW), concreteMat);
    deck.position.set(0, deckH - 0.45, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    g.add(deck);
    const deckTop = new THREE.Mesh(new THREE.BoxGeometry(108, 0.08, deckW - 1.2), asphaltMat);
    deckTop.position.set(0, deckH + 0.04, 0);
    deckTop.receiveShadow = true;
    g.add(deckTop);
    // Dashed center line markings on deck
    for (let lx = -50; lx <= 50; lx += 8) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.09, 0.24), lineMat);
      dash.position.set(lx, deckH + 0.05, 0);
      g.add(dash);
    }
    // Concrete parapet barriers + tall streetlamp poles on top of deck
    for (const bz of [-deckW * 0.5 + 0.35, deckW * 0.5 - 0.35]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(108, 1.05, 0.55), concreteMat);
      bar.position.set(0, deckH + 0.52, bz);
      bar.castShadow = true;
      g.add(bar);
    }
    for (let lx = -48; lx <= 48; lx += 24) {
      for (const lz of [-deckW * 0.5 + 0.35, deckW * 0.5 - 0.35]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 7.2, 6), railMat);
        pole.position.set(lx, deckH + 4.0, lz);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.5), railMat);
        arm.position.set(lx, deckH + 7.5, lz - Math.sign(lz) * 0.7);
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.12, 0.55), lampMat);
        bulb.position.set(lx, deckH + 7.42, lz - Math.sign(lz) * 1.25);
        g.add(pole, arm, bulb);
      }
    }

    // Thick cylindrical concrete piers & yellow painted civic header beams (Jalaun Chauraha photos #7-9!)
    const pierXs = [-38, -20, 0, 20, 38];
    const headerSign = makeFlyoverSign('JALAUN CHAURAHA • AURAIYA', 'NH-19 OVERPASS  |  DRIVE SAFE', '#eab308', '#111827', '#854d0e');
    for (const px of pierXs) {
      // Leave x=0 clear north-south for crossing road! Offset piers to z=±4.4
      if (px === 0) continue;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.15, deckW + 0.2), yellowBeamMat);
      beam.position.set(px, deckH - 1.2, 0);
      g.add(beam);
      // Yellow signboard wrap on pier cap
      const capS = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.1, 10.2), headerSign);
      capS.position.set(px + 1.24, deckH - 1.2, 0);
      capS.rotation.y = Math.PI * 0.5;
      g.add(capS);
      for (const pz of [-3.6, 3.6]) {
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.86, deckH - 1.6, 12), concreteMat);
        pier.position.set(px, (deckH - 1.6) * 0.5, pz);
        pier.castShadow = true;
        g.add(pier);
        if (this.physics) {
          this.physics.addStaticCylinder({ x: ox + px, y: (deckH - 1.6) * 0.5, z: oz + pz, radius: 0.9, height: deckH - 1.6 });
        }
      }
      // Rounded black-white pier island curb at base
      const island = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.0, 0.32, 16), islandMat);
      island.position.set(px, 0.16, 0);
      g.add(island);
      const curb = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.24, 9.2), curbBlack);
      curb.position.set(px, 0.12, 0);
      g.add(curb);
    }

    // Red direction signboard pointing to Devkali Mandir (matching photo #8!)
    const devkaliBoard = makeFlyoverSign('देवकली मंदिर', 'DEVKALI MANDIR • 4.2 KM SOUTH', '#b91c1c', '#fef3c7', '#f8fafc');
    const boardMesh = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.65, 0.16), devkaliBoard);
    boardMesh.position.set(-10.5, 2.35, 8.2);
    const bPoleL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.6, 6), railMat);
    bPoleL.position.set(-12.2, 1.3, 8.2);
    const bPoleR = bPoleL.clone();
    bPoleR.position.x = -8.8;
    g.add(boardMesh, bPoleL, bPoleR);

    // Retaining wall & East/West solid approach ramps + BOX CULVERT UNDERPASS (Shri Sevadas Porwal Marg photo #10!)
    const rampLen = 46;
    const rampAngle = Math.atan2(deckH, rampLen);
    const rampHyp = Math.hypot(rampLen, deckH);
    for (const dir of [-1, 1]) {
      const startX = dir * 54;
      const midX = startX + dir * (rampLen * 0.5);
      // Solid triangular concrete retaining wall wedge directly beneath sloped ramp (zero floating gap!)
      const wedge = new THREE.Shape();
      if (dir === -1) {
        wedge.moveTo(0, 0);
        wedge.lineTo(rampLen, 0);
        wedge.lineTo(rampLen, deckH - 0.15);
      } else {
        wedge.moveTo(0, 0);
        wedge.lineTo(rampLen, 0);
        wedge.lineTo(0, deckH - 0.15);
      }
      wedge.closePath();
      const wGeo = new THREE.ExtrudeGeometry(wedge, { depth: deckW, bevelEnabled: false });
      wGeo.translate(dir === -1 ? startX - rampLen : startX, 0, -deckW * 0.5);
      const rMesh = new THREE.Mesh(wGeo, wallPanelMat);
      rMesh.receiveShadow = true;
      g.add(rMesh);
      // Sloped drivable ramp deck
      const slope = new THREE.Mesh(new THREE.BoxGeometry(rampHyp, 0.35, deckW), asphaltMat);
      slope.position.set(midX, deckH * 0.5, 0);
      slope.rotation.z = dir === -1 ? rampAngle : -rampAngle;
      slope.receiveShadow = true;
      g.add(slope);

      // Register elevation sampling zone
      this.elevationZones.push({
        minX: Math.min(startX, startX + dir * rampLen),
        maxX: Math.max(startX, startX + dir * rampLen),
        minZ: oz - deckW * 0.5,
        maxZ: oz + deckW * 0.5,
        height: deckH,
        ramp: dir === -1 ? 'east' : 'west',
      });

      // Box culvert underpass sign near Shri Sevadas Porwal Marg opening (x = ±54)
      if (dir === 1) {
        const underSign = makeFlyoverSign('SHRI SEVADAS PORWAL MARG', 'UNDERPASS • MARKET ROAD', '#1e3a8a', '#f8fafc', '#fbbf24');
        const uMesh = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.5, 0.18), underSign);
        uMesh.position.set(49, 4.9, 6.5);
        g.add(uMesh);
      }
    }

    // Elevated flat deck elevation zone
    this.elevationZones.push({ minX: ox - 54, maxX: ox + 54, minZ: oz - deckW * 0.5, maxZ: oz + deckW * 0.5, height: deckH, ramp: 'flat' });

    // Ground pad under flyover
    if (this.physics) {
      this.physics.addGroundRect({ cx: ox, cz: oz, halfW: 120, halfD: 28 });
    }
    this.group.add(g);
  }

  _buildOsmBridgeOverpass(ox, oz, ry, label) {
    const g = new THREE.Group();
    g.position.set(ox, 0, oz);
    g.rotation.y = ry;
    const conc = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.86 });
    const yellow = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.65 });
    const asph = new THREE.MeshStandardMaterial({ color: '#272c35', roughness: 0.9 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(64, 0.9, 12.5), conc);
    deck.position.y = 5.6;
    const top = new THREE.Mesh(new THREE.BoxGeometry(64, 0.1, 11.4), asph);
    top.position.y = 6.1;
    const barL = new THREE.Mesh(new THREE.BoxGeometry(64, 1.0, 0.5), conc);
    barL.position.set(0, 6.5, -6.0);
    const barR = barL.clone();
    barR.position.z = 6.0;
    const sign = makeFlyoverSign(label, 'OSM VERIFIED BRIDGE CORRIDOR', '#eab308', '#111827', '#854d0e');
    const sMesh = new THREE.Mesh(new THREE.BoxGeometry(9.5, 1.8, 0.2), sign);
    sMesh.position.set(0, 4.9, 6.4);
    g.add(deck, top, barL, barR, sMesh);
    for (const px of [-20, 0, 20]) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 12.6), yellow);
      cap.position.set(px, 4.6, 0);
      g.add(cap);
      for (const pz of [-3.6, 3.6]) {
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.78, 4.6, 10), conc);
        pier.position.set(px, 2.3, pz);
        g.add(pier);
      }
    }
    if (this.physics) {
      this.physics.addGroundRect({ cx: ox, cz: oz, halfW: 65, halfD: 45 });
    }
    this.group.add(g);
  }
}
