import * as THREE from 'three';
import { VEHICLE_CONFIG } from '../config/constants.js';
import { assetLoader } from '../core/AssetLoader.js';

/**
 * Multi-vehicle drivable class powered by Rapier kinematic ball sweep (zero flat-seam snagging).
 * Accepts a data-driven spec from VehicleCatalog.js so WagonR, Alto 800, GSX-R750 motorcycle,
 * Indian City Bus, Town Bus, and sculpted UP Auto-Rickshaw all drive cleanly with unique
 * handling, dimensions, seat anchors, wheel animation, and flyover ramp elevation sampling!
 */
export class Vehicle {
  constructor(scene, physics, spawn = VEHICLE_CONFIG.spawn, sidewalks = [], spec = null, elevationSampler = null) {
    this.scene = scene;
    this.physics = physics;
    this.spec = spec || {
      id: 'wagonr',
      name: 'Suzuki WagonR (UP 79)',
      kind: 'car',
      glbUrl: './models/vehicles/suzuki_wagonr.glb',
      rotateY: Math.PI,
      targetLength: 4.15,
      maxForwardSpeed: VEHICLE_CONFIG.maxForwardSpeed,
      maxReverseSpeed: VEHICLE_CONFIG.maxReverseSpeed,
      acceleration: VEHICLE_CONFIG.acceleration,
      brakeDecel: VEHICLE_CONFIG.brakeDecel,
      wheelbase: VEHICLE_CONFIG.wheelbase,
      wheelRadius: VEHICLE_CONFIG.wheelRadius,
      sweepRadius: 0.96,
      seatOffset: [-0.321, 0.34, 0.06],
      cameraDist: 8.6,
      cameraHeight: 2.05,
    };
    this.id = this.spec.id;
    this.kind = this.spec.kind;
    this.spawn = { ...spawn };
    this.sidewalks = sidewalks;
    this.elevationSampler = elevationSampler;
    this.name = this.spec.name;

    this.position = new THREE.Vector3(spawn.x, spawn.y, spawn.z);
    this.prevPosition = new THREE.Vector3(spawn.x, spawn.y, spawn.z);
    this.heading = spawn.heading ?? -Math.PI * 0.5;
    this.prevHeading = this.heading;
    this.speed = 0;
    this.actualSpeed = 0;
    this.steerAngle = 0;
    this.wheelSpin = 0;
    this.bodyPitch = 0;
    this.bodyRoll = 0;
    this.isOccupied = false;
    this.isBraking = false;
    this.isReversing = false;
    this.collisionState = 'none';
    this.collisionCount = 0;
    this.lastThrottle = 0;
    this.groundY = spawn.y;

    this.controllerData = this.physics.createVehicleController({
      x: spawn.x,
      z: spawn.z,
      radius: this.spec.sweepRadius || 0.96,
      sweepY: 1.25,
    });

    this.wheelMeshes = [];
    this.frontWheelPivots = [];
    this.proceduralWheelPivots = [];
    this.glbWheelMeshes = [];
    this.glbFrontWheelPivots = [];
    this.glbTaillightMats = [];
    this.glbStatus = this.spec.glbUrl ? 'loading' : 'procedural';
    this.glbChassisPivot = null;
    this.driverSeatAnchor = null;
    this.brakeLightMat = new THREE.MeshStandardMaterial({ color: '#7f1d1d', emissive: '#ef4444', emissiveIntensity: 0.3, roughness: 0.25 });
    this.reverseLightMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', emissive: '#f8fafc', emissiveIntensity: 0.0, roughness: 0.2 });

    this._buildRootAndFallback();
    this.syncMeshToPhysics();
    if (this.spec.glbUrl) {
      this._loadVehicleGlb();
    }
  }

  get collider() {
    return this.controllerData.collider;
  }

  _buildRootAndFallback() {
    this.root = new THREE.Group();
    this.root.name = `vehicle_${this.id}`;

    const shadowW = this.kind === 'motorcycle' ? 0.58 : this.kind === 'bus' ? 2.65 : 2.1;
    const shadowL = this.spec.targetLength + (this.kind === 'motorcycle' ? 0.15 : 0.45);
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(shadowW, shadowL),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.32, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.035;
    this.root.add(shadow);
    this.steeringPivot = null;
    this.steeringCenterLocal = this.spec.steeringFallback ? new THREE.Vector3(...this.spec.steeringFallback.pos) : null;
    this.steeringRadius = this.spec.steeringFallback?.radius || 0.19;
    this.driveSide = this.spec.driveSide || 'RHD';
    this.autoBarPivot = null;
    this._gripTmpL = new THREE.Vector3();
    this._gripTmpR = new THREE.Vector3();

    this.chassisGroup = new THREE.Group();
    this.root.add(this.chassisGroup);

    if (this.kind === 'auto') {
      this._buildSculptedAutoRickshaw(this.chassisGroup);
    } else if (this.kind === 'bus') {
      this._buildBusFallback(this.chassisGroup);
    } else if (this.kind === 'motorcycle') {
      this._buildBikeFallback(this.chassisGroup);
    } else {
      this._buildCarFallback(this.chassisGroup);
    }

    this.scene.add(this.root);
  }

  /** Sculpted Indian green/yellow Bajaj-style Auto-Rickshaw (no auto GLB exists in Drive!) */
  _buildSculptedAutoRickshaw(parent) {
    const greenMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.42, metalness: 0.22 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.42, metalness: 0.12 });
    const canvasMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.92 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.85, roughness: 0.2 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#bae6fd', transparent: true, opacity: 0.42, roughness: 0.1, depthWrite: false });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.92 });
    const headMat = new THREE.MeshStandardMaterial({ color: '#fffbeb', emissive: '#fde68a', emissiveIntensity: 0.9 });

    // Lower rounded body tub
    const rearBody = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.56, 1.55), greenMat);
    rearBody.position.set(0, 0.52, -0.52);
    rearBody.castShadow = true;
    const yellowBelt = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.24, 1.58), yellowMat);
    yellowBelt.position.set(0, 0.88, -0.52);
    const frontCowl = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.62, 0.82, 12, 1, false, -Math.PI * 0.5, Math.PI), greenMat);
    frontCowl.position.set(0, 0.66, 0.52);
    const noseCap = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.24, 0.56), yellowMat);
    noseCap.position.set(0, 0.94, 0.68);
    // Curved canopy roof
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 2.02, 12, 1, false, 0, Math.PI), canvasMat);
    canopy.rotation.z = Math.PI * 0.5;
    canopy.rotation.y = Math.PI * 0.5;
    canopy.position.set(0, 1.48, -0.18);
    canopy.scale.set(1.0, 0.52, 1.0);
    // Glass windshield + chrome frame poles
    const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 0.58), glassMat);
    windshield.position.set(0, 1.28, 0.82);
    windshield.rotation.x = -0.18;
    for (const sx of [-0.56, 0.56]) {
      const fPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.92, 6), chromeMat);
      fPole.position.set(sx, 1.22, 0.76);
      const rPole = fPole.clone();
      rPole.position.set(sx, 1.22, -1.16);
      parent.add(fPole, rPole);
    }
    // Single round front headlight + dual rear taillights
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12), headMat);
    hl.rotation.x = Math.PI * 0.5;
    hl.position.set(0, 0.68, 1.12);
    for (const sx of [-0.46, 0.46]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.06), this.brakeLightMat);
      tl.position.set(sx, 0.66, -1.31);
      parent.add(tl);
    }
    // Steerable handlebar
    this.autoBarPivot = new THREE.Group();
    this.autoBarPivot.position.set(0, 0.98, 0.65);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.62, 6), chromeMat);
    bar.rotation.z = Math.PI * 0.5;
    this.autoBarPivot.add(bar);
    parent.add(this.autoBarPivot);

    // 3 real spinning wheels (1 front steerable, 2 rear)
    const wheelGeo = new THREE.CylinderGeometry(0.23, 0.23, 0.14, 14);
    wheelGeo.rotateZ(Math.PI * 0.5);
    const wheels = [
      { x: 0, z: 0.95, front: true },
      { x: -0.60, z: -0.95, front: false },
      { x: 0.60, z: -0.95, front: false },
    ];
    for (const wc of wheels) {
      const sp = new THREE.Group();
      sp.position.set(wc.x, 0.23, wc.z);
      const spin = new THREE.Mesh(wheelGeo, tireMat);
      spin.castShadow = true;
      sp.add(spin);
      this.root.add(sp);
      this.wheelMeshes.push(spin);
      this.proceduralWheelPivots.push(sp);
      if (wc.front) this.frontWheelPivots.push(sp);
    }

    parent.add(rearBody, yellowBelt, frontCowl, noseCap, canopy, windshield, hl);
  }

  _buildCarFallback(parent) {
    const paint = new THREE.MeshStandardMaterial({ color: this.id === 'alto800' ? '#e5e7eb' : '#b91c1c', roughness: 0.3, metalness: 0.6 });
    const glass = new THREE.MeshStandardMaterial({ color: '#1e293b', transparent: true, opacity: 0.45 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.72, this.spec.targetLength), paint);
    body.position.y = 0.66;
    body.castShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.58, this.spec.targetLength * 0.54), glass);
    cabin.position.set(0, 1.24, -0.2);
    parent.add(body, cabin);
  }

  _buildBusFallback(parent) {
    const blue = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.55 });
    const cream = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.45, 2.5, this.spec.targetLength), blue);
    body.position.y = 1.65;
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.7, this.spec.targetLength), cream);
    top.position.y = 2.6;
    parent.add(body, top);
  }

  _buildBikeFallback(parent) {
    const red = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35, metalness: 0.6 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.65, 1.9), red);
    body.position.y = 0.72;
    parent.add(body);
  }

  _loadVehicleGlb() {
    assetLoader
      .loadGLB(this.spec.glbUrl)
      .then((gltf) => {
        const mount = new THREE.Group();
        const modelRotate = new THREE.Group();
        const model = gltf.scene.clone(true);
        modelRotate.add(model);
        mount.add(modelRotate);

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

        // Auto-orient vehicle so longest horizontal axis runs along Z (skip if already fixed by rotateY!)
        modelRotate.rotation.y = this.spec.rotateY || 0;
        mount.updateMatrixWorld(true);
        const rawBox = new THREE.Box3().setFromObject(mount);
        const rawSize = rawBox.getSize(new THREE.Vector3());
        if (rawSize.x > rawSize.z * 1.35) {
          modelRotate.rotation.y += Math.PI * 0.5;
          mount.updateMatrixWorld(true);
        }

        // Normalize scale cleanly to vehicle spec length
        const b2 = new THREE.Box3().setFromObject(mount);
        const s2 = b2.getSize(new THREE.Vector3());
        if (this.spec.targetLength && s2.z > 0.05) {
          const sc = this.spec.targetLength / s2.z;
          model.scale.multiplyScalar(sc);
        }
        mount.updateMatrixWorld(true);
        const b3 = new THREE.Box3().setFromObject(mount);
        const c3 = b3.getCenter(new THREE.Vector3());
        modelRotate.position.x -= c3.x;
        modelRotate.position.z -= c3.z;
        modelRotate.position.y -= b3.min.y;
        mount.updateMatrixWorld(true);

        // Bind real GLB wheel pivots across ALL 5 vehicles!
        const glbWheelsRoot = new THREE.Group();
        const glbWheelMeshes = [];
        const glbFrontWheelPivots = [];
        const attachWheelGroup = (nodes, center, isFront) => {
          const sp = new THREE.Group();
          sp.position.copy(center);
          const spin = new THREE.Group();
          sp.add(spin);
          glbWheelsRoot.add(sp);
          glbWheelsRoot.updateMatrixWorld(true);
          for (const n of nodes) spin.attach(n);
          glbWheelMeshes.push(spin);
          if (isFront) glbFrontWheelPivots.push(sp);
        };

        if (this.id === 'gsxr750') {
          const frontParts = [];
          const rearParts = [];
          model.traverse((n) => {
            if (/^Wheel_F_(tyres|rims)$/i.test(n.name || '')) frontParts.push(n);
            else if (/^Wheel_B_(tyres|rims)$/i.test(n.name || '')) rearParts.push(n);
          });
          if (frontParts.length) {
            const fb = new THREE.Box3();
            frontParts.forEach((p) => fb.union(new THREE.Box3().setFromObject(p)));
            attachWheelGroup(frontParts, fb.getCenter(new THREE.Vector3()), true);
          }
          if (rearParts.length) {
            const rb = new THREE.Box3();
            rearParts.forEach((p) => rb.union(new THREE.Box3().setFromObject(p)));
            attachWheelGroup(rearParts, rb.getCenter(new THREE.Vector3()), false);
          }
        } else if (this.id === 'indian_blue_bus') {
          const names = ['Wheel_FL_Steer_5', 'Wheel_FR_Steer_7', 'Wheel_RL_8', 'Wheel_RR_9'];
          for (const targetName of names) {
            const wn = model.getObjectByName(targetName);
            if (wn) {
              const wc = new THREE.Box3().setFromObject(wn).getCenter(new THREE.Vector3());
              attachWheelGroup([wn], wc, wc.z > 0);
            }
          }
        } else if (this.id === 'town_bus') {
          // Single front axle (Object_10/11) and dual rear axle (Object_12/13/14/15)
          for (const name of ['Object_10', 'Object_11']) {
            const wn = model.getObjectByName(name);
            if (wn) {
              const wc = new THREE.Box3().setFromObject(wn).getCenter(new THREE.Vector3());
              attachWheelGroup([wn], wc, wc.z > 0);
            }
          }
          const rearParts = ['Object_12', 'Object_13', 'Object_14', 'Object_15']
            .map((nm) => model.getObjectByName(nm))
            .filter(Boolean);
          if (rearParts.length) {
            const rb = new THREE.Box3();
            rearParts.forEach((p) => rb.union(new THREE.Box3().setFromObject(p)));
            attachWheelGroup(rearParts, rb.getCenter(new THREE.Vector3()), false);
          }
        } else {
          // WagonR & Alto 800 (/^wheel(\.?\d{3})?$/i)
          const wheelNodes = [];
          model.traverse((n) => {
            const nm = n.name || '';
            if (/^wheel(\.?\d{3})?$/i.test(nm) && n.children && n.children.length > 0) {
              wheelNodes.push(n);
            }
          });
          if (wheelNodes.length === 4) {
            for (const wn of wheelNodes) {
              const wCenter = new THREE.Box3().setFromObject(wn).getCenter(new THREE.Vector3());
              attachWheelGroup([wn], wCenter, wCenter.z > 0);
            }
          }
        }

        // Auto-detect real steering wheel node for WagonR, Alto 800 & Indian Blue Bus (supports BOTH RHD & LHD!)
        let seatPos = new THREE.Vector3(...(this.spec.seatOffset || [-0.32, 0.34, -0.06]));
        let steeringNode = null;
        model.traverse((n) => {
          if (steeringNode) return;
          const nm = n.name || '';
          if (
            (this.id === 'wagonr' && (nm === 'steering_ok' || nm === 'steeringok')) ||
            (this.id === 'alto800' && nm === 'steering') ||
            (this.id === 'indian_blue_bus' && nm === 'SteeringWheel_Pivot_11') ||
            (this.kind === 'car' && /^steering(_ok|ok|_wheel)?$/i.test(nm) && n.children?.length > 0)
          ) {
            steeringNode = n;
          }
        });

        if (steeringNode) {
          const sb = new THREE.Box3().setFromObject(steeringNode);
          if (!sb.isEmpty()) {
            const sc = sb.getCenter(new THREE.Vector3());
            const sz = sb.getSize(new THREE.Vector3());
            // Auto-detect RHD (x < 0 in +Z-forward local space) vs LHD (x > 0)!
            this.driveSide = sc.x < -0.05 ? 'RHD' : sc.x > 0.05 ? 'LHD' : 'CENTER';
            this.steeringCenterLocal = sc.clone();
            this.steeringRadius = THREE.MathUtils.clamp(Math.max(sz.x, sz.y) * 0.44, 0.16, 0.28);
            const seatBack = this.kind === 'bus' ? 0.50 : 0.44;
            const seatDrop = this.kind === 'bus' ? 0.72 : 0.71;
            seatPos.set(sc.x, sc.y - seatDrop, sc.z - seatBack);

            // Wrap real GLB steering wheel in a centered pivot so it rotates smoothly with steerAngle!
            const sPivot = new THREE.Group();
            sPivot.name = `steering_pivot_${this.id}`;
            sPivot.position.copy(sc);
            // Tilt steering column roughly toward driver face (~26° on cars, ~36° on buses)
            sPivot.rotation.x = this.kind === 'bus' ? 0.62 : 0.46;
            mount.add(sPivot);
            mount.updateMatrixWorld(true);
            sPivot.attach(steeringNode);
            this.steeringPivot = sPivot;
          }
        }

        this.glbWheelMeshes = glbWheelMeshes;
        this.glbFrontWheelPivots = glbFrontWheelPivots;
        this.glbTaillightMats = taillightMats;

        this.chassisGroup.visible = false;
        for (const p of this.proceduralWheelPivots) p.visible = false;

        this.glbChassisPivot = new THREE.Group();
        this.glbChassisPivot.add(mount);
        const anchor = new THREE.Group();
        anchor.name = `seat_anchor_${this.id}`;
        anchor.position.copy(seatPos);
        this.glbChassisPivot.add(anchor);
        this.driverSeatAnchor = anchor;

        this.root.add(this.glbChassisPivot);
        this.root.add(glbWheelsRoot);
        this.glbStatus = 'loaded';
      })
      .catch((err) => {
        console.warn(`[Vehicle:${this.id}] GLB fallback active:`, err);
        this.glbStatus = 'error';
      });
  }

  getDriverSeatAnchor() {
    if (this.driverSeatAnchor) return this.driverSeatAnchor;
    if (!this.fallbackSeatAnchor) {
      this.fallbackSeatAnchor = new THREE.Group();
      this.fallbackSeatAnchor.position.set(...(this.spec.seatOffset || [-0.32, 0.30, -0.06]));
      this.chassisGroup.add(this.fallbackSeatAnchor);
    }
    return this.fallbackSeatAnchor;
  }

  /**
   * Returns LIVE world-space target positions for player's LEFT and RIGHT hands
   * (rotating steering wheel rim for RHD/LHD cars & buses, or steering handlebar grips
   * for GSX-R750 motorcycle and UP auto-rickshaw!).
   */
  getHandGripTargetsWorld(outLeft, outRight) {
    const parent = this.glbChassisPivot || this.chassisGroup;
    parent.updateMatrixWorld(true);

    if (this.kind === 'motorcycle' || this.kind === 'auto') {
      const hg = this.spec.handGrips || { left: [0.27, 0.92, 0.32], right: [-0.27, 0.92, 0.32], pivot: [0, 0.92, 0.36] };
      const px = hg.pivot[0];
      const py = hg.pivot[1];
      const pz = hg.pivot[2];
      const ang = this.steerAngle * 0.72;
      const cs = Math.cos(ang);
      const sn = Math.sin(ang);
      const rotPt = (pt, out) => {
        const dx = pt[0] - px;
        const dz = pt[2] - pz;
        out.set(px + dx * cs + dz * sn, pt[1], pz - dx * sn + dz * cs);
        parent.localToWorld(out);
      };
      rotPt(hg.left, outLeft);
      rotPt(hg.right, outRight);
      return true;
    }

    if (this.steeringCenterLocal) {
      const c = this.steeringCenterLocal;
      const r = this.steeringRadius || 0.19;
      // Rotate left (+X) & right (-X) grip points on tilted steering wheel plane by steerAngle!
      const wheelRot = this.steerAngle * 2.1;
      const tilt = this.kind === 'bus' ? 0.62 : 0.46;
      const cs = Math.cos(wheelRot);
      const sn = Math.sin(wheelRot);
      const sinT = Math.sin(tilt);
      const cosT = Math.cos(tilt);
      const rimPt = (sideSign, out) => {
        // Rim local vector before tilt: (sideSign * r * cos, sideSign * r * sin, 0)
        const lx = sideSign * r * cs;
        const ly = sideSign * r * sn;
        // Tilt around X so top of steering wheel tilts toward driver (-Z)
        out.set(c.x + lx, c.y + ly * cosT, c.z - ly * sinT);
        parent.localToWorld(out);
      };
      rimPt(1, outLeft);   // Left hand grips +X side of wheel (facing +Z)
      rimPt(-1, outRight); // Right hand grips -X side of wheel (facing +Z)
      return true;
    }
    return false;
  }

  getSpeedKmh() {
    return Math.round(Math.abs(this.actualSpeed) * 3.6);
  }

  getGearLabel() {
    if (Math.abs(this.actualSpeed) < 0.25 && Math.abs(this.speed) < 0.25) return 'P';
    const dir = Math.abs(this.actualSpeed) >= 0.15 ? this.actualSpeed : this.speed;
    return dir < 0 ? 'R' : 'D';
  }

  _sampleGroundY(x, z) {
    let baseY = 0;
    if (this.elevationSampler) {
      const fy = this.elevationSampler(x, z);
      if (fy > 0.02) return fy;
    }
    for (let i = 0; i < this.sidewalks.length; i++) {
      const s = this.sidewalks[i];
      if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) {
        baseY = s.h;
        break;
      }
    }
    return baseY;
  }

  getExitPosition(playerCollider) {
    const fwdX = Math.sin(this.heading);
    const fwdZ = Math.cos(this.heading);
    const rightX = -fwdZ;
    const rightZ = fwdX;
    const sideDist = this.kind === 'bus' ? 2.65 : this.kind === 'motorcycle' ? 1.35 : 2.15;

    const candidates = [
      { x: -rightX, z: -rightZ, dist: sideDist },
      { x: rightX, z: rightZ, dist: sideDist },
      { x: (-rightX - fwdX) * 0.707, z: (-rightZ - fwdZ) * 0.707, dist: sideDist + 0.5 },
      { x: (rightX - fwdX) * 0.707, z: (rightZ - fwdZ) * 0.707, dist: sideDist + 0.5 },
      { x: -fwdX, z: -fwdZ, dist: this.spec.targetLength * 0.65 + 1.0 },
      { x: fwdX, z: fwdZ, dist: this.spec.targetLength * 0.65 + 1.0 },
    ];
    const origin = { x: this.position.x, y: this.position.y + 0.95, z: this.position.z };
    for (const c of candidates) {
      if (!this.physics.castRay(origin, { x: c.x, y: 0, z: c.z }, c.dist + 0.4, [this.collider, playerCollider])) {
        const ex = this.position.x + c.x * c.dist;
        const ez = this.position.z + c.z * c.dist;
        return { x: ex, y: this._sampleGroundY(ex, ez) + 0.04, z: ez };
      }
    }
    const ex = this.position.x - rightX * sideDist;
    const ez = this.position.z - rightZ * sideDist;
    return { x: ex, y: this._sampleGroundY(ex, ez) + 0.08, z: ez };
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

  update(fixedDt, driveInput) {
    this.prevPosition.copy(this.position);
    this.prevHeading = this.heading;

    const { body, collider, controller, sweepY } = this.controllerData;
    const prevSpeed = this.speed;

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
      for (let i = 0; i < this.glbTaillightMats.length; i++) this.glbTaillightMats[i].emissiveIntensity = 0.25;
      this.reverseLightMat.emissiveIntensity = 0.0;
      return;
    }

    const maxF = this.spec.maxForwardSpeed || VEHICLE_CONFIG.maxForwardSpeed;
    const maxR = this.spec.maxReverseSpeed || VEHICLE_CONFIG.maxReverseSpeed;
    const accelRate = this.spec.acceleration || VEHICLE_CONFIG.acceleration;
    const brakeRate = this.spec.brakeDecel || VEHICLE_CONFIG.brakeDecel;
    const wb = this.spec.wheelbase || VEHICLE_CONFIG.wheelbase;
    const wr = this.spec.wheelRadius || VEHICLE_CONFIG.wheelRadius;

    const throttle = this.isOccupied ? driveInput.throttle : 0;
    const brakeOrRev = this.isOccupied ? driveInput.brakeOrReverse : 0;
    const handbrake = this.isOccupied ? driveInput.handbrake : false;
    const explicitRev = this.isOccupied ? driveInput.explicitReverse : false;
    const steerInput = this.isOccupied ? driveInput.steer : 0;

    this.lastThrottle = handbrake ? -2 : explicitRev ? -1 : throttle > 0 ? 1 : brakeOrRev > 0 ? -1 : 0;
    this.isBraking = false;
    this.isReversing = false;

    if (!this.isOccupied) {
      const decel = brakeRate * 0.65 * fixedDt;
      this.speed = Math.abs(this.speed) <= decel ? 0 : this.speed - Math.sign(this.speed) * decel;
    } else if (handbrake) {
      this.isBraking = true;
      const decel = VEHICLE_CONFIG.handbrakeDecel * fixedDt;
      this.speed = Math.abs(this.speed) <= decel ? 0 : this.speed - Math.sign(this.speed) * decel;
    } else if (explicitRev && throttle === 0) {
      if (this.speed > 0.6) {
        this.isBraking = true;
        this.speed = Math.max(0, this.speed - brakeRate * fixedDt);
      } else {
        this.isReversing = true;
        this.speed = Math.max(-maxR, this.speed - VEHICLE_CONFIG.reverseAcceleration * fixedDt);
      }
    } else if (throttle > 0 && !explicitRev) {
      if (this.speed < -0.4) {
        this.isBraking = true;
        this.speed = Math.min(0, this.speed + brakeRate * fixedDt);
      } else {
        const ratio = Math.abs(this.speed) / maxF;
        this.speed = Math.min(maxF, this.speed + accelRate * (1 - 0.35 * ratio) * fixedDt);
      }
    } else if (brakeOrRev > 0) {
      if (this.speed > 0.6) {
        this.isBraking = true;
        this.speed = Math.max(0, this.speed - brakeRate * fixedDt);
      } else {
        this.isReversing = true;
        this.speed = Math.max(-maxR, this.speed - VEHICLE_CONFIG.reverseAcceleration * fixedDt);
      }
    } else {
      const drag = VEHICLE_CONFIG.coastDrag * fixedDt;
      this.speed = Math.abs(this.speed) <= drag ? 0 : this.speed - Math.sign(this.speed) * drag;
    }

    const speedFactor = 1.0 - Math.min(Math.abs(this.speed) / maxF, 1) * 0.42;
    const targetSteer = -steerInput * VEHICLE_CONFIG.maxSteerAngle * speedFactor;
    this.steerAngle += (targetSteer - this.steerAngle) * (1 - Math.exp(-VEHICLE_CONFIG.steerSpeed * fixedDt));

    if (Math.abs(this.speed) > 0.12) {
      this.heading += (this.speed / wb) * Math.tan(this.steerAngle) * fixedDt;
    }

    const fwdX = Math.sin(this.heading);
    const fwdZ = Math.cos(this.heading);
    controller.computeColliderMovement(collider, { x: fwdX * this.speed * fixedDt, y: 0, z: fwdZ * this.speed * fixedDt });
    const corrected = controller.computedMovement();
    const numCols = controller.numComputedCollisions();
    this.collisionCount = numCols;
    this.collisionState = 'none';

    const dispHoriz = Math.hypot(corrected.x, corrected.z);
    const signedDispSpeed = (corrected.x * fwdX + corrected.z * fwdZ) / fixedDt;

    if (numCols > 0 && Math.abs(this.speed) > 0.05) {
      const col = controller.computedCollision(0);
      const nLen = Math.hypot(col.normal1.x, col.normal1.z);
      if (nLen > 0.01) {
        const travelSign = this.speed >= 0 ? 1 : -1;
        const cosImpact = -(fwdX * travelSign * (col.normal1.x / nLen) + fwdZ * travelSign * (col.normal1.z / nLen));
        if (cosImpact > 0.80) {
          this.collisionState = 'impact';
          this.speed = Math.abs(signedDispSpeed) < Math.abs(this.speed) ? signedDispSpeed : this.speed * 0.25;
        } else if (cosImpact > 0.05) {
          this.collisionState = 'scrape';
          const scrapeLoss = 3.2 * fixedDt;
          if (Math.abs(this.speed) > scrapeLoss) this.speed -= Math.sign(this.speed) * scrapeLoss;
        }
      }
    }

    this.actualSpeed = dispHoriz > 1e-5 ? Math.sign(signedDispSpeed || this.speed || 1) * (dispHoriz / fixedDt) : 0;

    const cur = body.translation();
    const nextX = cur.x + corrected.x;
    const nextZ = cur.z + corrected.z;
    body.setTranslation({ x: nextX, y: sweepY, z: nextZ }, true);

    const targetGroundY = this._sampleGroundY(nextX, nextZ);
    this.groundY += (targetGroundY - this.groundY) * (1 - Math.exp(-12 * fixedDt));
    this.position.set(nextX, this.groundY, nextZ);

    this.wheelSpin += (this.actualSpeed * fixedDt) / wr;

    const accelApprox = THREE.MathUtils.clamp((this.speed - prevSpeed) / fixedDt, -16, 16);
    const targetPitch = -accelApprox * 0.0026;
    const targetRoll = -steerInput * Math.min(Math.abs(this.actualSpeed) / 14, 1) * (this.kind === 'motorcycle' ? 0.14 : 0.042) * Math.sign(this.actualSpeed || 1);
    const bodyBlend = 1 - Math.exp(-8.5 * fixedDt);
    this.bodyPitch += (targetPitch - this.bodyPitch) * bodyBlend;
    this.bodyRoll += (targetRoll - this.bodyRoll) * bodyBlend;

    const brakeGlow = this.isBraking ? 2.4 : 0.3;
    this.brakeLightMat.emissiveIntensity = brakeGlow;
    for (let i = 0; i < this.glbTaillightMats.length; i++) this.glbTaillightMats[i].emissiveIntensity = brakeGlow;
    this.reverseLightMat.emissiveIntensity = this.actualSpeed < -0.25 ? 2.0 : 0.0;
  }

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
    for (let i = 0; i < frontPivots.length; i++) frontPivots[i].rotation.y = this.steerAngle;
    for (let i = 0; i < spinMeshes.length; i++) spinMeshes[i].rotation.x = this.wheelSpin;
    if (this.steeringPivot) {
      this.steeringPivot.rotation.z = -this.steerAngle * 2.1;
    }
    if (this.autoBarPivot) {
      this.autoBarPivot.rotation.y = this.steerAngle * 0.72;
    }
  }

  syncMeshToPhysics() {
    this.syncVisual(1);
  }
}
