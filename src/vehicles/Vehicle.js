import * as THREE from 'three';
import { VEHICLE_CONFIG } from '../config/constants.js';
import { assetLoader } from '../core/AssetLoader.js';

const VEHICLE_GLB_URL = './models/vehicles/suzuki_wagonr.glb';

/**
 * Playable Suzuki WagonR / UP 79 GT street car optimized for Android (Adreno 710 / POCO X6 5G).
 * Loads the real optimized 2013 Suzuki WagonR GLB asynchronously (falling back cleanly to the
 * procedural UP 79 GT mesh while loading or on error). Re-parents all 4 real wheel meshes onto
 * axle-centered steer/spin pivots and drives headlights/taillights emissive states.
 */
export class Vehicle {
  constructor(scene, physics, spawn = VEHICLE_CONFIG.spawn, sidewalks = []) {
    this.scene = scene;
    this.physics = physics;
    this.spawn = { ...spawn };
    this.sidewalks = sidewalks;
    this.name = VEHICLE_CONFIG.name;

    this.position = new THREE.Vector3(spawn.x, spawn.y, spawn.z);
    this.prevPosition = new THREE.Vector3(spawn.x, spawn.y, spawn.z);
    this.heading = spawn.heading ?? -Math.PI * 0.5;
    this.prevHeading = this.heading;
    this.speed = 0; // m/s (+ forward, - reverse)
    this.actualSpeed = 0; // m/s measured displacement speed
    this.steerAngle = 0; // rad (+ turns left)
    this.wheelSpin = 0;
    this.bodyPitch = 0;
    this.bodyRoll = 0;
    this.isOccupied = false;
    this.isBraking = false;
    this.isReversing = false;
    this.collisionState = 'none'; // 'none' | 'scrape' | 'impact'
    this.collisionCount = 0;
    this.lastThrottle = 0;
    this.groundY = spawn.y;

    this.controllerData = this.physics.createVehicleController({
      x: spawn.x,
      z: spawn.z,
      radius: 0.96,
      sweepY: 1.25,
    });

    this.wheelMeshes = [];
    this.frontWheelPivots = [];
    this.proceduralWheelPivots = [];
    this.glbWheelMeshes = [];
    this.glbFrontWheelPivots = [];
    this.glbTaillightMats = [];
    this.glbStatus = 'loading'; // 'loading' | 'loaded' | 'error'
    this.glbBodyGroup = null;
    this.glbWheelsRoot = null;
    this.brakeLightMat = null;
    this.reverseLightMat = null;

    this.buildCarMesh();
    this.syncMeshToPhysics();
    this._loadVehicleGlb();
  }

  get collider() {
    return this.controllerData.collider;
  }

  _createLicensePlateMaterial(text) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, 28, 64);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 60);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('IND', 14, 42);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 30px "Rajdhani", sans-serif';
    ctx.fillText(text, 142, 43);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 });
  }

  buildCarMesh() {
    this.root = new THREE.Group();
    this.root.name = 'vehicle_up79_gt';

    // Ground contact shadow plane (stays anchored right under chassis)
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(VEHICLE_CONFIG.width + 0.65, VEHICLE_CONFIG.length + 0.7),
      new THREE.MeshBasicMaterial({
        color: '#000000',
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.04;
    this.root.add(shadow);

    // Suspended chassis container for subtle acceleration pitch & turn roll
    this.chassisGroup = new THREE.Group();
    this.root.add(this.chassisGroup);

    // Shared low-overhead PBR materials
    const paintMat = new THREE.MeshStandardMaterial({
      color: '#b91c1c',
      roughness: 0.28,
      metalness: 0.62,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#1e232b',
      roughness: 0.72,
      metalness: 0.15,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#d4dae2',
      roughness: 0.2,
      metalness: 0.9,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#111c2d',
      roughness: 0.1,
      metalness: 0.78,
      transparent: true,
      opacity: 0.88,
    });
    const headlightMat = new THREE.MeshStandardMaterial({
      color: '#fffbeb',
      emissive: '#fef3c7',
      emissiveIntensity: 0.9,
      roughness: 0.15,
    });
    this.brakeLightMat = new THREE.MeshStandardMaterial({
      color: '#7f1d1d',
      emissive: '#ef4444',
      emissiveIntensity: 0.35,
      roughness: 0.25,
    });
    this.reverseLightMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      emissive: '#f8fafc',
      emissiveIntensity: 0.0,
      roughness: 0.2,
    });
    const plateMat = this._createLicensePlateMaterial('UP 79 GT');

    // Lower body skirt / cladding
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.24, 4.32), trimMat);
    skirt.position.set(0, 0.44, 0);
    skirt.castShadow = true;
    this.chassisGroup.add(skirt);

    // Main sculpted lower body
    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.56, 4.24), paintMat);
    lowerBody.position.set(0, 0.76, 0);
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;
    this.chassisGroup.add(lowerBody);

    // Slightly tapered front hood for sporty silhouette
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.14, 1.38), paintMat);
    hood.position.set(0, 1.04, 1.32);
    hood.rotation.x = 0.06;
    hood.castShadow = true;
    this.chassisGroup.add(hood);

    // Cabin / greenhouse
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.56, 2.25), paintMat);
    cabin.position.set(0, 1.30, -0.22);
    cabin.castShadow = true;
    this.chassisGroup.add(cabin);

    // Roof rails
    for (const sx of [-0.68, 0.68]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 1.7), chromeMat);
      rail.position.set(sx, 1.61, -0.25);
      this.chassisGroup.add(rail);
    }

    // Rear roof spoiler lip
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.06, 0.28), trimMat);
    spoiler.position.set(0, 1.56, -1.36);
    spoiler.rotation.x = -0.15;
    this.chassisGroup.add(spoiler);

    // Sloped front windshield (+Z)
    const frontWindshield = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.54, 0.08), glassMat);
    frontWindshield.position.set(0, 1.28, 0.94);
    frontWindshield.rotation.x = -0.46;
    this.chassisGroup.add(frontWindshield);

    // Rear window (-Z)
    const rearWindshield = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.50, 0.08), glassMat);
    rearWindshield.position.set(0, 1.29, -1.36);
    rearWindshield.rotation.x = 0.34;
    this.chassisGroup.add(rearWindshield);

    // Side windows
    for (const sx of [-0.825, 0.825]) {
      const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.40, 1.92), glassMat);
      sideGlass.position.set(sx, 1.32, -0.22);
      this.chassisGroup.add(sideGlass);

      // Door B-pillar divider
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.1), trimMat);
      pillar.position.set(sx, 1.32, -0.22);
      this.chassisGroup.add(pillar);

      // Side mirror
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.14), paintMat);
      mirror.position.set(sx + Math.sign(sx) * 0.12, 1.12, 0.72);
      mirror.castShadow = true;
      this.chassisGroup.add(mirror);
    }

    // Front bumper, chrome grille, LED DRL headlights, plate (+Z)
    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.28, 0.18), trimMat);
    fBumper.position.set(0, 0.48, 2.13);
    this.chassisGroup.add(fBumper);

    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.22, 0.08), trimMat);
    grille.position.set(0, 0.76, 2.14);
    const grilleBar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.05, 0.09), chromeMat);
    grilleBar.position.set(0, 0.80, 2.15);
    this.chassisGroup.add(grille, grilleBar);

    for (const sx of [-0.68, 0.68]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.08), headlightMat);
      hl.position.set(sx, 0.81, 2.14);
      this.chassisGroup.add(hl);
    }

    const fPlate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.04), plateMat);
    fPlate.position.set(0, 0.50, 2.22);
    this.chassisGroup.add(fPlate);

    // Rear bumper, brake lamps, reverse lamp, plate (-Z)
    const rBumper = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.28, 0.18), trimMat);
    rBumper.position.set(0, 0.48, -2.13);
    this.chassisGroup.add(rBumper);

    for (const sx of [-0.68, 0.68]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.08), this.brakeLightMat);
      tl.position.set(sx, 0.85, -2.13);
      this.chassisGroup.add(tl);
    }
    const revLamp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.08), this.reverseLightMat);
    revLamp.position.set(0, 0.85, -2.13);
    this.chassisGroup.add(revLamp);

    const rPlate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.04), plateMat);
    rPlate.position.set(0, 0.62, -2.16);
    rPlate.rotation.y = Math.PI;
    this.chassisGroup.add(rPlate);

    // Build 4 articulated wheels (shared geometries/materials for Adreno 710 efficiency)
    const tireGeo = new THREE.CylinderGeometry(
      VEHICLE_CONFIG.wheelRadius,
      VEHICLE_CONFIG.wheelRadius,
      VEHICLE_CONFIG.wheelWidth,
      18
    );
    tireGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(
      VEHICLE_CONFIG.wheelRadius * 0.6,
      VEHICLE_CONFIG.wheelRadius * 0.6,
      VEHICLE_CONFIG.wheelWidth + 0.02,
      10
    );
    rimGeo.rotateZ(Math.PI / 2);
    const spokeGeo = new THREE.BoxGeometry(
      VEHICLE_CONFIG.wheelWidth + 0.04,
      VEHICLE_CONFIG.wheelRadius * 0.92,
      0.06
    );
    const tireMat = new THREE.MeshStandardMaterial({ color: '#171a1f', roughness: 0.9 });
    const rimMat = new THREE.MeshStandardMaterial({ color: '#d1d5db', roughness: 0.25, metalness: 0.82 });

    const wheelCoords = [
      { x: -0.92, z: 1.34, front: true },
      { x: 0.92, z: 1.34, front: true },
      { x: -0.92, z: -1.34, front: false },
      { x: 0.92, z: -1.34, front: false },
    ];

    for (const wc of wheelCoords) {
      const steerPivot = new THREE.Group();
      steerPivot.position.set(wc.x, VEHICLE_CONFIG.wheelRadius, wc.z);

      const spinGroup = new THREE.Group();
      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.castShadow = true;
      const rim = new THREE.Mesh(rimGeo, rimMat);
      const spoke1 = new THREE.Mesh(spokeGeo, rimMat);
      const spoke2 = new THREE.Mesh(spokeGeo, rimMat);
      spoke2.rotation.x = Math.PI * 0.5;
      spinGroup.add(tire, rim, spoke1, spoke2);

      steerPivot.add(spinGroup);
      this.root.add(steerPivot);

      this.wheelMeshes.push(spinGroup);
      this.proceduralWheelPivots.push(steerPivot);
      if (wc.front) this.frontWheelPivots.push(steerPivot);
    }

    this.scene.add(this.root);
  }

  _loadVehicleGlb() {
    assetLoader
      .loadGLB(VEHICLE_GLB_URL)
      .then((gltf) => {
        // Normalize in an isolated origin-space group so attach() matrices are exact
        const mount = new THREE.Group();
        const modelRotate = new THREE.Group();
        // Verified: WagonR headlights are at -Z; rotate π so front matches game +Z
        modelRotate.rotation.y = Math.PI;
        const model = gltf.scene.clone(true);
        modelRotate.add(model);
        mount.add(modelRotate);

        // Configure shadows and clone headlight/taillight materials for dynamic glow
        const taillightMats = [];
        model.traverse((obj) => {
          if (!obj.isMesh) return;
          obj.castShadow = true;
          obj.receiveShadow = true;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          const nodeName = (obj.name || '').toLowerCase();
          for (let i = 0; i < mats.length; i++) {
            const m = mats[i];
            if (!m) continue;
            const mName = (m.name || '').toLowerCase();
            if (mName.includes('taillight') || nodeName.includes('taillight')) {
              if (!m.userData._clonedForBrake) {
                const cloned = m.clone();
                cloned.userData._clonedForBrake = true;
                cloned.emissive = new THREE.Color('#ef4444');
                cloned.emissiveIntensity = 0.25;
                if (Array.isArray(obj.material)) obj.material[i] = cloned;
                else obj.material = cloned;
                taillightMats.push(cloned);
              }
            } else if (mName.includes('front light') || nodeName.includes('headlight')) {
              m.emissive = new THREE.Color('#fef3c7');
              m.emissiveIntensity = 0.65;
            } else if (mName.includes('glass') || nodeName.includes('glass') || nodeName.includes('windscreen')) {
              // Make cabin glass clearer so the seated player driver is visible from exterior cameras
              if (!m.userData._clonedForGlass) {
                const gm = m.clone();
                gm.userData._clonedForGlass = true;
                gm.transparent = true;
                gm.opacity = 0.36;
                gm.depthWrite = false;
                if (Array.isArray(obj.material)) obj.material[i] = gm;
                else obj.material = gm;
              }
            }
          }
        });

        // Ground tires cleanly at y=0 and center X/Z footprint
        mount.updateMatrixWorld(true);
        const rawBox = new THREE.Box3().setFromObject(mount);
        const rawCenter = rawBox.getCenter(new THREE.Vector3());
        modelRotate.position.x -= rawCenter.x;
        modelRotate.position.z -= rawCenter.z;
        modelRotate.position.y -= rawBox.min.y;
        mount.updateMatrixWorld(true);

        // Locate exact Indian RHD steering wheel center (verified: [-0.321, 1.127, +0.481])
        let steerPos = new THREE.Vector3(-0.321, 1.127, 0.481);
        model.traverse((n) => {
          if (n.name === 'steering_ok' || n.name === 'steeringok') {
            const sb = new THREE.Box3().setFromObject(n);
            if (!sb.isEmpty()) steerPos = sb.getCenter(new THREE.Vector3());
          }
        });

        // Find the 4 real wheel sub-groups (GLTFLoader strips dots: wheel, wheel001..wheel003)
        const wheelNodes = [];
        model.traverse((n) => {
          const nm = n.name || '';
          if (/^wheel(\.?\d{3})?$/i.test(nm) && n.children && n.children.length > 0) {
            wheelNodes.push(n);
          }
        });

        const glbWheelsRoot = new THREE.Group();
        glbWheelsRoot.name = 'wagonr_glb_wheels';
        const glbWheelMeshes = [];
        const glbFrontWheelPivots = [];

        if (wheelNodes.length === 4) {
          for (const wn of wheelNodes) {
            const wBox = new THREE.Box3().setFromObject(wn);
            const wCenter = wBox.getCenter(new THREE.Vector3());

            const steerPivot = new THREE.Group();
            steerPivot.position.copy(wCenter);
            const spinGroup = new THREE.Group();
            steerPivot.add(spinGroup);
            glbWheelsRoot.add(steerPivot);
            glbWheelsRoot.updateMatrixWorld(true);

            // attach() preserves exact world transform while reparenting onto axle center
            spinGroup.attach(wn);
            glbWheelMeshes.push(spinGroup);
            if (wCenter.z > 0) {
              glbFrontWheelPivots.push(steerPivot);
            }
          }
        }

        // Attach body inside chassisGroup (gets subtle pitch/roll) and wheels inside root
        this.glbBodyGroup = mount;
        this.glbWheelsRoot = glbWheelsRoot;
        this.glbWheelMeshes = glbWheelMeshes;
        this.glbFrontWheelPivots = glbFrontWheelPivots;
        this.glbTaillightMats = taillightMats;

        // Swap out procedural placeholder mesh seamlessly
        this.chassisGroup.visible = false;
        for (const p of this.proceduralWheelPivots) p.visible = false;

        // Create a dedicated suspended wrapper for GLB body pitch/roll + RHD driver seat anchor
        this.glbChassisPivot = new THREE.Group();
        this.glbChassisPivot.name = 'wagonr_glb_chassis';
        this.glbChassisPivot.add(mount);

        const seatAnchor = new THREE.Group();
        seatAnchor.name = 'driver_seat_anchor_rhd';
        // Position driver directly behind steering wheel with hips on seat cushion (~0.34m base)
        seatAnchor.position.set(steerPos.x, 0.34, steerPos.z - 0.42);
        this.glbChassisPivot.add(seatAnchor);
        this.driverSeatAnchor = seatAnchor;

        this.root.add(this.glbChassisPivot);
        this.root.add(glbWheelsRoot);

        this.name = 'Suzuki WagonR (UP 79)';
        this.glbStatus = 'loaded';
      })
      .catch((err) => {
        console.warn('[Vehicle] WagonR GLB fallback active:', err);
        this.glbStatus = 'error';
      });
  }

  getDriverSeatAnchor() {
    if (this.driverSeatAnchor) return this.driverSeatAnchor;
    if (!this.fallbackSeatAnchor) {
      this.fallbackSeatAnchor = new THREE.Group();
      this.fallbackSeatAnchor.position.set(-0.38, 0.32, -0.02);
      this.chassisGroup.add(this.fallbackSeatAnchor);
    }
    return this.fallbackSeatAnchor;
  }

  getSpeedKmh() {
    // Report actual measured displacement velocity (never artificially forced)
    return Math.round(Math.abs(this.actualSpeed) * 3.6);
  }

  getGearLabel() {
    if (Math.abs(this.actualSpeed) < 0.25 && Math.abs(this.speed) < 0.25) return 'P';
    const dir = Math.abs(this.actualSpeed) >= 0.15 ? this.actualSpeed : this.speed;
    return dir < 0 ? 'R' : 'D';
  }

  _sampleGroundY(x, z) {
    for (let i = 0; i < this.sidewalks.length; i++) {
      const s = this.sidewalks[i];
      if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) {
        return s.h;
      }
    }
    return VEHICLE_CONFIG.spawn.y;
  }

  /** Find a safe collision-free exit position beside the car door. */
  getExitPosition(playerCollider) {
    const fwdX = Math.sin(this.heading);
    const fwdZ = Math.cos(this.heading);
    const rightX = -fwdZ;
    const rightZ = fwdX;

    const candidates = [
      { x: -rightX, z: -rightZ, dist: 2.15 }, // Driver side (left)
      { x: rightX, z: rightZ, dist: 2.15 },   // Passenger side (right)
      { x: (-rightX - fwdX) * 0.707, z: (-rightZ - fwdZ) * 0.707, dist: 2.65 }, // Rear-left
      { x: (rightX - fwdX) * 0.707, z: (rightZ - fwdZ) * 0.707, dist: 2.65 },   // Rear-right
      { x: (-rightX + fwdX) * 0.707, z: (-rightZ + fwdZ) * 0.707, dist: 2.65 }, // Front-left
      { x: (rightX + fwdX) * 0.707, z: (rightZ + fwdZ) * 0.707, dist: 2.65 },   // Front-right
      { x: -fwdX, z: -fwdZ, dist: 3.25 },     // Rear fallback
      { x: fwdX, z: fwdZ, dist: 3.25 },       // Front fallback
    ];

    const origin = { x: this.position.x, y: this.position.y + 0.95, z: this.position.z };
    for (const c of candidates) {
      const hit = this.physics.castRay(
        origin,
        { x: c.x, y: 0, z: c.z },
        c.dist + 0.45,
        [this.collider, playerCollider]
      );
      if (!hit) {
        const ex = this.position.x + c.x * c.dist;
        const ez = this.position.z + c.z * c.dist;
        return { x: ex, y: this._sampleGroundY(ex, ez) + 0.04, z: ez };
      }
    }
    // Last-resort safe offset beside vehicle (prevents mesh overlap!)
    const ex = this.position.x - rightX * 2.15;
    const ez = this.position.z - rightZ * 2.15;
    return {
      x: ex,
      y: this._sampleGroundY(ex, ez) + 0.12,
      z: ez,
    };
  }

  reset() {
    const { body, sweepY } = this.controllerData;
    this.heading = this.spawn.heading ?? -Math.PI * 0.5;
    this.prevHeading = this.heading;
    this.speed = 0;
    this.actualSpeed = 0;
    this.steerAngle = 0;
    this.bodyPitch = 0;
    this.bodyRoll = 0;
    this.collisionState = 'none';
    this.collisionCount = 0;
    this.lastThrottle = 0;
    this.groundY = this.spawn.y;
    this.position.set(this.spawn.x, this.spawn.y, this.spawn.z);
    this.prevPosition.copy(this.position);
    body.setTranslation({ x: this.spawn.x, y: sweepY, z: this.spawn.z }, true);
    this.syncMeshToPhysics();
  }

  /**
   * Fixed-timestep physics update (always called with constant fixedDt = 1/60).
   */
  update(fixedDt, driveInput) {
    this.prevPosition.copy(this.position);
    this.prevHeading = this.heading;

    const { body, collider, controller, sweepY } = this.controllerData;
    const prevSpeed = this.speed;

    // Skip Rapier sweep completely when car is empty and parked
    if (!this.isOccupied && Math.abs(this.speed) < 0.01) {
      this.speed = 0;
      this.actualSpeed = 0;
      this.isBraking = false;
      this.isReversing = false;
      this.collisionState = 'none';
      this.collisionCount = 0;
      this.lastThrottle = 0;
      const bodyBlend = Math.min(1, fixedDt * 8.5);
      this.bodyPitch *= 1 - bodyBlend;
      this.bodyRoll *= 1 - bodyBlend;
      this.steerAngle *= 1 - bodyBlend;
      this.brakeLightMat.emissiveIntensity = 0.25;
      for (let i = 0; i < this.glbTaillightMats.length; i++) {
        this.glbTaillightMats[i].emissiveIntensity = 0.25;
      }
      this.reverseLightMat.emissiveIntensity = 0.0;
      return;
    }

    const throttle = this.isOccupied ? driveInput.throttle : 0;
    const brakeOrRev = this.isOccupied ? driveInput.brakeOrReverse : 0;
    const handbrake = this.isOccupied ? driveInput.handbrake : false;
    const explicitRev = this.isOccupied ? driveInput.explicitReverse : false;
    const steerInput = this.isOccupied ? driveInput.steer : 0;
    this.lastThrottle = handbrake ? -2 : explicitRev ? -1 : throttle > 0 ? 1 : brakeOrRev > 0 ? -1 : 0;

    this.isBraking = false;
    this.isReversing = false;

    // Continuous acceleration / braking / reverse priority
    if (!this.isOccupied) {
      const decel = VEHICLE_CONFIG.brakeDecel * 0.65 * fixedDt;
      if (Math.abs(this.speed) <= decel) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * decel;
    } else if (handbrake) {
      this.isBraking = true;
      const decel = VEHICLE_CONFIG.handbrakeDecel * fixedDt;
      if (Math.abs(this.speed) <= decel) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * decel;
    } else if (explicitRev && throttle === 0) {
      if (this.speed > 0.6) {
        this.isBraking = true;
        this.speed = Math.max(0, this.speed - VEHICLE_CONFIG.brakeDecel * fixedDt);
      } else {
        this.isReversing = true;
        this.speed = Math.max(
          -VEHICLE_CONFIG.maxReverseSpeed,
          this.speed - VEHICLE_CONFIG.reverseAcceleration * fixedDt
        );
      }
    } else if (throttle > 0 && !explicitRev) {
      if (this.speed < -0.4) {
        this.isBraking = true;
        this.speed = Math.min(0, this.speed + VEHICLE_CONFIG.brakeDecel * fixedDt);
      } else {
        const ratio = Math.abs(this.speed) / VEHICLE_CONFIG.maxForwardSpeed;
        const accel = VEHICLE_CONFIG.acceleration * (1 - 0.35 * ratio);
        this.speed = Math.min(VEHICLE_CONFIG.maxForwardSpeed, this.speed + accel * fixedDt);
      }
    } else if (brakeOrRev > 0) {
      if (this.speed > 0.6) {
        this.isBraking = true;
        this.speed = Math.max(0, this.speed - VEHICLE_CONFIG.brakeDecel * fixedDt);
      } else {
        this.isReversing = true;
        this.speed = Math.max(
          -VEHICLE_CONFIG.maxReverseSpeed,
          this.speed - VEHICLE_CONFIG.reverseAcceleration * fixedDt
        );
      }
    } else {
      const drag = VEHICLE_CONFIG.coastDrag * fixedDt;
      if (Math.abs(this.speed) <= drag) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * drag;
    }

    // Smooth speed-sensitive steering
    const speedFactor = 1.0 - Math.min(Math.abs(this.speed) / VEHICLE_CONFIG.maxForwardSpeed, 1) * 0.42;
    const targetSteer = -steerInput * VEHICLE_CONFIG.maxSteerAngle * speedFactor;
    this.steerAngle += (targetSteer - this.steerAngle) * (1 - Math.exp(-VEHICLE_CONFIG.steerSpeed * fixedDt));

    if (Math.abs(this.speed) > 0.12) {
      const angularVel = (this.speed / VEHICLE_CONFIG.wheelbase) * Math.tan(this.steerAngle);
      this.heading += angularVel * fixedDt;
    }

    const fwdX = Math.sin(this.heading);
    const fwdZ = Math.cos(this.heading);
    const desiredX = fwdX * this.speed * fixedDt;
    const desiredZ = fwdZ * this.speed * fixedDt;

    // Pure horizontal sweep at elevated sphere height (y=1.25m, radius=0.96m)
    // ZERO flat-seam snagging, ZERO cuboid corner lockups!
    controller.computeColliderMovement(collider, { x: desiredX, y: 0, z: desiredZ });
    const corrected = controller.computedMovement();
    const numCols = controller.numComputedCollisions();
    this.collisionCount = numCols;
    this.collisionState = 'none';

    // True actual displacement velocity (used by speedometer & impact detection)
    const dispHoriz = Math.hypot(corrected.x, corrected.z);
    const signedDispSpeed = (corrected.x * fwdX + corrected.z * fwdZ) / fixedDt;

    if (numCols > 0 && Math.abs(this.speed) > 0.05) {
      const col = controller.computedCollision(0);
      const nx = col.normal1.x;
      const nz = col.normal1.z;
      const nLen = Math.hypot(nx, nz);

      if (nLen > 0.01) {
        const unx = nx / nLen;
        const unz = nz / nLen;
        // Dot of normalized travel direction with outward wall normal
        const travelSign = this.speed >= 0 ? 1 : -1;
        const cosImpact = -(fwdX * travelSign * unx + fwdZ * travelSign * unz);

        if (cosImpact > 0.80) {
          // Dead-on crash into a building, tree, or barrier: stop cleanly without sticking on reverse
          this.collisionState = 'impact';
          this.speed = Math.abs(signedDispSpeed) < Math.abs(this.speed) ? signedDispSpeed : this.speed * 0.25;
        } else if (cosImpact > 0.05) {
          // Glancing scrape: apply mild steady friction so the car SLIDES smoothly instead of stalling at 0!
          this.collisionState = 'scrape';
          const scrapeLoss = 3.2 * fixedDt;
          if (Math.abs(this.speed) > scrapeLoss) {
            this.speed -= Math.sign(this.speed) * scrapeLoss;
          }
        }
      }
    }

    this.actualSpeed = dispHoriz > 1e-5 ? Math.sign(signedDispSpeed || this.speed || 1) * (dispHoriz / fixedDt) : 0;

    const cur = body.translation();
    const nextX = cur.x + corrected.x;
    const nextZ = cur.z + corrected.z;
    body.setTranslation({ x: nextX, y: sweepY, z: nextZ }, true);

    // Smooth visual road <-> sidewalk elevation ramp
    const targetGroundY = this._sampleGroundY(nextX, nextZ);
    this.groundY += (targetGroundY - this.groundY) * (1 - Math.exp(-14 * fixedDt));
    this.position.set(nextX, this.groundY, nextZ);

    // Spin wheels proportionally to REAL displacement velocity
    this.wheelSpin += (this.actualSpeed * fixedDt) / VEHICLE_CONFIG.wheelRadius;

    // Subtle chassis pitch & roll
    const accelApprox = THREE.MathUtils.clamp((this.speed - prevSpeed) / fixedDt, -16, 16);
    const targetPitch = -accelApprox * 0.0026;
    const targetRoll = -steerInput * Math.min(Math.abs(this.actualSpeed) / 14, 1) * 0.042 * Math.sign(this.actualSpeed || 1);
    const bodyBlend = 1 - Math.exp(-8.5 * fixedDt);
    this.bodyPitch += (targetPitch - this.bodyPitch) * bodyBlend;
    this.bodyRoll += (targetRoll - this.bodyRoll) * bodyBlend;

    // Brake & reverse lights (procedural + real GLB taillights)
    const brakeGlow = this.isBraking ? 2.4 : 0.3;
    this.brakeLightMat.emissiveIntensity = brakeGlow;
    for (let i = 0; i < this.glbTaillightMats.length; i++) {
      this.glbTaillightMats[i].emissiveIntensity = brakeGlow;
    }
    this.reverseLightMat.emissiveIntensity = this.actualSpeed < -0.25 ? 2.0 : 0.0;
  }

  /**
   * Smoothly interpolate visual mesh between previous and current fixed-physics states.
   */
  syncVisual(alpha = 1) {
    const a = THREE.MathUtils.clamp(alpha, 0, 1);
    this.root.position.set(
      this.prevPosition.x + (this.position.x - this.prevPosition.x) * a,
      this.prevPosition.y + (this.position.y - this.prevPosition.y) * a,
      this.prevPosition.z + (this.position.z - this.prevPosition.z) * a
    );
    let diff = this.heading - this.prevHeading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.root.rotation.y = this.prevHeading + diff * a;

    this.chassisGroup.rotation.x = this.bodyPitch;
    this.chassisGroup.rotation.z = this.bodyRoll;
    if (this.glbChassisPivot) {
      this.glbChassisPivot.rotation.x = this.bodyPitch;
      this.glbChassisPivot.rotation.z = this.bodyRoll;
    }

    const frontPivots = this.glbFrontWheelPivots.length > 0 ? this.glbFrontWheelPivots : this.frontWheelPivots;
    const spinMeshes = this.glbWheelMeshes.length > 0 ? this.glbWheelMeshes : this.wheelMeshes;
    for (let i = 0; i < frontPivots.length; i++) {
      frontPivots[i].rotation.y = this.steerAngle;
    }
    for (let i = 0; i < spinMeshes.length; i++) {
      spinMeshes[i].rotation.x = this.wheelSpin;
    }
  }

  syncMeshToPhysics() {
    this.syncVisual(1);
  }
}
