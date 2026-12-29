import * as THREE from 'three';
import { VEHICLE_CONFIG } from '../config/constants.js';

/**
 * Playable UP 79 GT street hatchback/SUV optimized for Android (Adreno 710 / POCO X6 5G).
 * Uses a Rapier kinematic cuboid collider with character-controller sliding collision,
 * bicycle steering physics, wheel spin/steering animation, body pitch/roll, and glowing brake lights.
 */
export class Vehicle {
  constructor(scene, physics, spawn = VEHICLE_CONFIG.spawn) {
    this.scene = scene;
    this.physics = physics;
    this.spawn = { ...spawn };
    this.name = VEHICLE_CONFIG.name;

    this.position = new THREE.Vector3(spawn.x, spawn.y, spawn.z);
    this.heading = spawn.heading ?? -Math.PI * 0.5;
    this.speed = 0; // m/s (+ forward, - reverse)
    this.steerAngle = 0; // rad (visual + steering angle, + turns left)
    this.wheelSpin = 0;
    this.bodyPitch = 0;
    this.bodyRoll = 0;
    this.isOccupied = false;
    this.isBraking = false;
    this.isReversing = false;

    this.controllerData = this.physics.createVehicleController({
      x: spawn.x,
      y: spawn.y,
      z: spawn.z,
      w: VEHICLE_CONFIG.width,
      h: VEHICLE_CONFIG.height,
      d: VEHICLE_CONFIG.length,
      heading: this.heading,
      stepHeight: VEHICLE_CONFIG.stepHeight,
    });

    this.wheelMeshes = [];
    this.frontWheelPivots = [];
    this.brakeLightMat = null;
    this.reverseLightMat = null;

    this.buildCarMesh();
    this.syncMeshToPhysics();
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
      if (wc.front) this.frontWheelPivots.push(steerPivot);
    }

    this.scene.add(this.root);
  }

  getSpeedKmh() {
    return Math.round(Math.abs(this.speed) * 3.6);
  }

  getGearLabel() {
    if (Math.abs(this.speed) < 0.25) return 'P';
    return this.speed < 0 ? 'R' : 'D';
  }

  /** Find a safe collision-free exit position beside the car door. */
  getExitPosition(playerCollider) {
    const fwdX = Math.sin(this.heading);
    const fwdZ = Math.cos(this.heading);
    const rightX = -fwdZ;
    const rightZ = fwdX;

    const candidates = [
      { x: -rightX, z: -rightZ, dist: 1.95 }, // Driver side (left)
      { x: rightX, z: rightZ, dist: 1.95 },   // Passenger side (right)
      { x: -fwdX, z: -fwdZ, dist: 3.1 },      // Rear fallback
      { x: fwdX, z: fwdZ, dist: 3.1 },        // Front fallback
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
        return {
          x: this.position.x + c.x * c.dist,
          y: this.position.y + 0.08,
          z: this.position.z + c.z * c.dist,
        };
      }
    }
    return {
      x: this.position.x,
      y: this.position.y + 2.0,
      z: this.position.z,
    };
  }

  reset() {
    const { body, halfH } = this.controllerData;
    this.heading = this.spawn.heading ?? -Math.PI * 0.5;
    this.speed = 0;
    this.steerAngle = 0;
    this.bodyPitch = 0;
    this.bodyRoll = 0;
    this.position.set(this.spawn.x, this.spawn.y, this.spawn.z);
    const half = this.heading * 0.5;
    body.setTranslation({ x: this.spawn.x, y: this.spawn.y + halfH, z: this.spawn.z }, true);
    body.setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) }, true);
    this.syncMeshToPhysics();
  }

  update(dt, driveInput) {
    const { body, collider, controller, halfH } = this.controllerData;
    const prevSpeed = this.speed;

    const throttle = this.isOccupied ? driveInput.throttle : 0;
    const brakeOrRev = this.isOccupied ? driveInput.brakeOrReverse : 0;
    const handbrake = this.isOccupied ? driveInput.handbrake : false;
    const explicitRev = this.isOccupied ? driveInput.explicitReverse : false;
    const steerInput = this.isOccupied ? driveInput.steer : 0;

    this.isBraking = false;
    this.isReversing = false;

    if (!this.isOccupied) {
      // Gently coast to a stop when parked / empty
      const decel = VEHICLE_CONFIG.brakeDecel * 0.65 * dt;
      if (Math.abs(this.speed) <= decel) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * decel;
    } else if (handbrake) {
      this.isBraking = true;
      const decel = VEHICLE_CONFIG.handbrakeDecel * dt;
      if (Math.abs(this.speed) <= decel) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * decel;
    } else if (explicitRev && throttle === 0) {
      if (this.speed > 0.6) {
        this.isBraking = true;
        this.speed = Math.max(0, this.speed - VEHICLE_CONFIG.brakeDecel * dt);
      } else {
        this.isReversing = true;
        this.speed = Math.max(
          -VEHICLE_CONFIG.maxReverseSpeed,
          this.speed - VEHICLE_CONFIG.reverseAcceleration * dt
        );
      }
    } else if (throttle > 0 && brakeOrRev === 0) {
      if (this.speed < -0.5) {
        this.isBraking = true;
        this.speed = Math.min(0, this.speed + VEHICLE_CONFIG.brakeDecel * dt);
      } else {
        // Gentle torque curve tapers acceleration near top speed
        const ratio = Math.abs(this.speed) / VEHICLE_CONFIG.maxForwardSpeed;
        const accel = VEHICLE_CONFIG.acceleration * (1 - 0.35 * ratio);
        this.speed = Math.min(VEHICLE_CONFIG.maxForwardSpeed, this.speed + accel * dt);
      }
    } else if (brakeOrRev > 0) {
      if (this.speed > 0.6) {
        this.isBraking = true;
        this.speed = Math.max(0, this.speed - VEHICLE_CONFIG.brakeDecel * dt);
      } else {
        this.isReversing = true;
        this.speed = Math.max(
          -VEHICLE_CONFIG.maxReverseSpeed,
          this.speed - VEHICLE_CONFIG.reverseAcceleration * dt
        );
      }
    } else {
      // Natural rolling resistance
      const drag = VEHICLE_CONFIG.coastDrag * dt;
      if (Math.abs(this.speed) <= drag) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * drag;
    }

    // Speed-sensitive steering (full angle at low speed, calmer at highway speed)
    const speedFactor = 1.0 - Math.min(Math.abs(this.speed) / VEHICLE_CONFIG.maxForwardSpeed, 1) * 0.42;
    const targetSteer = -steerInput * VEHICLE_CONFIG.maxSteerAngle * speedFactor;
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, VEHICLE_CONFIG.steerSpeed * dt);

    // Bicycle kinematics heading update (naturally reverses steering in reverse gear)
    if (Math.abs(this.speed) > 0.12) {
      const angularVel = (this.speed / VEHICLE_CONFIG.wheelbase) * Math.tan(this.steerAngle);
      this.heading += angularVel * dt;
    }

    const fwdX = Math.sin(this.heading);
    const fwdZ = Math.cos(this.heading);
    const desiredX = fwdX * this.speed * dt;
    const desiredZ = fwdZ * this.speed * dt;
    const desired = { x: desiredX, y: -6.0 * dt, z: desiredZ };

    // Rotate chassis collider BEFORE solving sweep so cuboid faces walls accurately
    const halfYaw = this.heading * 0.5;
    body.setRotation({ x: 0, y: Math.sin(halfYaw), z: 0, w: Math.cos(halfYaw) }, true);

    controller.computeColliderMovement(collider, desired);
    const corrected = controller.computedMovement();

    // Dampen speed cleanly if blocked by a building, median, roundabout, or guardrail
    const desiredHoriz = Math.hypot(desiredX, desiredZ);
    const actualHoriz = Math.hypot(corrected.x, corrected.z);
    if (desiredHoriz > 0.005 && actualHoriz < desiredHoriz * 0.72) {
      const factor = actualHoriz / desiredHoriz;
      this.speed *= Math.max(0, factor * 0.65);
    }

    const cur = body.translation();
    const nextPos = {
      x: cur.x + corrected.x,
      y: Math.max(halfH + 0.01, cur.y + corrected.y),
      z: cur.z + corrected.z,
    };
    body.setNextKinematicTranslation(nextPos);
    body.setTranslation(nextPos, true);

    this.position.set(nextPos.x, Math.max(0.02, nextPos.y - halfH), nextPos.z);

    // Visual wheel spin + front steering
    this.wheelSpin += (this.speed * dt) / VEHICLE_CONFIG.wheelRadius;
    for (const p of this.frontWheelPivots) {
      p.rotation.y = this.steerAngle;
    }
    for (const wm of this.wheelMeshes) {
      wm.rotation.x = this.wheelSpin;
    }

    // Subtle chassis pitch (squat/dive) & roll (corner lean)
    const accelApprox = THREE.MathUtils.clamp((this.speed - prevSpeed) / Math.max(dt, 0.008), -20, 20);
    const targetPitch = -accelApprox * 0.0032;
    const targetRoll = -steerInput * Math.min(Math.abs(this.speed) / 14, 1) * 0.048 * Math.sign(this.speed || 1);
    const bodyBlend = Math.min(1, dt * 8.5);
    this.bodyPitch += (targetPitch - this.bodyPitch) * bodyBlend;
    this.bodyRoll += (targetRoll - this.bodyRoll) * bodyBlend;

    // Brake & reverse lights
    this.brakeLightMat.emissiveIntensity = this.isBraking ? 2.4 : 0.35;
    this.reverseLightMat.emissiveIntensity = this.speed < -0.25 ? 2.0 : 0.0;

    this.syncMeshToPhysics();
  }

  syncMeshToPhysics() {
    this.root.position.copy(this.position);
    this.root.rotation.y = this.heading;
    this.chassisGroup.rotation.x = this.bodyPitch;
    this.chassisGroup.rotation.z = this.bodyRoll;
  }
}
