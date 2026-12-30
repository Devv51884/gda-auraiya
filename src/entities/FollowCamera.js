import * as THREE from 'three';
import { CAMERA_CONFIG } from '../config/constants.js';

/**
 * Smooth third-person orbit follow camera with:
 * - Separate XZ vs vertical damping (stable framing during jumps)
 * - 5-probe Rapier raycast collision avoidance (zero clipping through walls/props)
 * - Proper PC mouse vs mobile touch sensitivity & spike clamping (zero snapping)
 * - Smooth walk <-> driving distance/height/FOV transitions & gentle auto-chase
 */
export class FollowCamera {
  constructor(camera, physics) {
    this.camera = camera;
    this.physics = physics;

    this.yaw = CAMERA_CONFIG.defaultYaw;
    this.pitch = CAMERA_CONFIG.defaultPitch;
    this.currentDistance = CAMERA_CONFIG.defaultDistance;
    this.targetDistance = CAMERA_CONFIG.defaultDistance;
    this.currentHeightOffset = CAMERA_CONFIG.targetHeightOffset;
    this.baseFov = camera.fov || 62;

    this.currentTarget = new THREE.Vector3();
    this.goalTarget = new THREE.Vector3();
    this.desiredPos = new THREE.Vector3();
    this.rayDir = new THREE.Vector3();
    this.rightVec = new THREE.Vector3();
    this.upVec = new THREE.Vector3();
    this.probeOrigin = { x: 0, y: 0, z: 0 };
    this.probeDir = { x: 0, y: 0, z: 0 };

    this.menuOrbitAngle = 0.42;
    this.manualLookTimer = 99;
    this.driveView = 'rear'; // 'rear' | 'front'
    this.initialized = false;
  }

  setBaseFov(fov) {
    this.baseFov = fov;
  }

  snapToTarget(pos, yaw = CAMERA_CONFIG.defaultYaw, isDriving = false) {
    this.yaw = yaw;
    this.pitch = isDriving ? CAMERA_CONFIG.drivePitch : CAMERA_CONFIG.defaultPitch;
    this.currentHeightOffset = isDriving
      ? CAMERA_CONFIG.driveHeightOffset
      : CAMERA_CONFIG.targetHeightOffset;
    this.targetDistance = isDriving ? CAMERA_CONFIG.driveDistance : CAMERA_CONFIG.defaultDistance;
    this.currentDistance = this.targetDistance;

    this.currentTarget.set(pos.x, pos.y + this.currentHeightOffset, pos.z);
    this.initialized = true;
    this.manualLookTimer = 99;
    this._applyOrbitPosition(this.currentTarget, this.currentDistance, isDriving);
  }

  // Backward-compatible alias used by existing Game.js paths
  snapToPlayer(playerPos, playerFacingYaw = Math.PI) {
    this.snapToTarget(playerPos, this._wrapAngle(playerFacingYaw + Math.PI), false);
  }

  updateMenuOrbit(dt) {
    this.menuOrbitAngle += dt * 0.1;
    const radius = 32;
    const camX = Math.sin(this.menuOrbitAngle) * radius;
    const camZ = Math.cos(this.menuOrbitAngle) * radius;
    this.camera.position.set(camX, 13.5, camZ);
    this.camera.lookAt(0, 2.8, 0);
  }

  _wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  _angleLerp(current, target, alpha) {
    const diff = this._wrapAngle(target - current);
    return current + diff * alpha;
  }

  setDriveView(view) {
    this.driveView = view === 'front' ? 'front' : 'rear';
    return this.driveView;
  }

  toggleDriveView() {
    this.driveView = this.driveView === 'front' ? 'rear' : 'front';
    return this.driveView;
  }

  /**
   * Unified update for both walking and driving states (supports Rear Chase & optional Front/Hood driving view).
   */
  update(dt, { targetPos, isGrounded = true, isDriving = false, vehicle = null, excludeColliders = null }, input) {
    const look = input.consumeLookDelta();
    const hasManualLook = look.x !== 0 || look.y !== 0;

    // Optional Front / Hood Driving Camera (keeps crimson hood nose visible in frame!)
    if (isDriving && vehicle && this.driveView === 'front') {
      const fwdX = Math.sin(vehicle.heading);
      const fwdZ = Math.cos(vehicle.heading);
      const desiredX = targetPos.x + fwdX * 0.42;
      const desiredY = targetPos.y + 1.54;
      const desiredZ = targetPos.z + fwdZ * 0.42;
      const blend = 1 - Math.exp(-16.0 * dt);
      this.camera.position.x += (desiredX - this.camera.position.x) * blend;
      this.camera.position.y += (desiredY - this.camera.position.y) * blend;
      this.camera.position.z += (desiredZ - this.camera.position.z) * blend;
      this.camera.lookAt(
        targetPos.x + fwdX * 18,
        targetPos.y + 1.15,
        targetPos.z + fwdZ * 18
      );
      const speedBoost = Math.min(Math.abs(vehicle.speed) / 24, 1) * 7.5;
      const targetFov = this.baseFov + 4 + speedBoost;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-6.0 * dt));
        this.camera.updateProjectionMatrix();
      }
      this.currentTarget.set(targetPos.x, targetPos.y + 1.5, targetPos.z);
      this.yaw = this._wrapAngle(vehicle.heading + Math.PI);
      return;
    }

    if (hasManualLook) {
      const sensScale = look.isTouch
        ? CAMERA_CONFIG.touchSensitivity
        : CAMERA_CONFIG.mouseSensitivity;
      const dx = THREE.MathUtils.clamp(look.x, -CAMERA_CONFIG.maxLookDelta, CAMERA_CONFIG.maxLookDelta);
      const dy = THREE.MathUtils.clamp(look.y, -CAMERA_CONFIG.maxLookDelta, CAMERA_CONFIG.maxLookDelta);

      this.yaw -= dx * sensScale;
      this.pitch += dy * sensScale;
      this.pitch = THREE.MathUtils.clamp(this.pitch, CAMERA_CONFIG.minPitch, CAMERA_CONFIG.maxPitch);
      this.manualLookTimer = 0;
    } else {
      this.manualLookTimer += dt;
    }

    // Gentle auto-chase alignment behind a moving vehicle after brief inactivity
    if (isDriving && vehicle && Math.abs(vehicle.speed) > 1.2 && this.manualLookTimer > CAMERA_CONFIG.driveAutoAlignDelay) {
      const chaseHeading = vehicle.speed >= 0 ? vehicle.heading + Math.PI : vehicle.heading;
      const alignAlpha = 1 - Math.exp(-CAMERA_CONFIG.driveAutoAlignSpeed * dt);
      this.yaw = this._angleLerp(this.yaw, chaseHeading, alignAlpha);
      this.pitch = THREE.MathUtils.lerp(this.pitch, CAMERA_CONFIG.drivePitch, alignAlpha * 0.65);
    }

    // Smooth mode transition for target height and chase distance (per vehicle type!)
    const goalHeight = isDriving
      ? (vehicle?.spec?.cameraHeight || CAMERA_CONFIG.driveHeightOffset)
      : CAMERA_CONFIG.targetHeightOffset;
    const goalDist = isDriving
      ? (vehicle?.spec?.cameraDist || CAMERA_CONFIG.driveDistance)
      : CAMERA_CONFIG.defaultDistance;
    const modeBlend = 1 - Math.exp(-6.5 * dt);
    this.currentHeightOffset += (goalHeight - this.currentHeightOffset) * modeBlend;
    this.targetDistance += (goalDist - this.targetDistance) * modeBlend;

    // Subtle speed-based FOV kick when driving fast
    const speedBoost = isDriving && vehicle ? Math.min(Math.abs(vehicle.speed) / 24, 1) * 6.0 : 0;
    const targetFov = this.baseFov + speedBoost;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-5.0 * dt));
      this.camera.updateProjectionMatrix();
    }

    // Slight forward look-ahead when driving so road turns stay clearly visible
    const lookAhead = isDriving && vehicle ? Math.min(Math.abs(vehicle.speed) * 0.08, 1.35) * Math.sign(vehicle.speed || 1) : 0;
    const aheadX = vehicle ? Math.sin(vehicle.heading) * lookAhead : 0;
    const aheadZ = vehicle ? Math.cos(vehicle.heading) * lookAhead : 0;

    this.goalTarget.set(
      targetPos.x + aheadX,
      targetPos.y + this.currentHeightOffset,
      targetPos.z + aheadZ
    );

    if (!this.initialized) {
      this.currentTarget.copy(this.goalTarget);
      this.initialized = true;
    } else {
      // Separate XZ and Y damping eliminates jump camera whiplash
      const xzAlpha = 1 - Math.exp(-(isDriving ? 13.0 : CAMERA_CONFIG.xzSmoothing) * dt);
      const yRate = isGrounded || isDriving ? CAMERA_CONFIG.ySmoothing : CAMERA_CONFIG.jumpYSmoothing;
      const yAlpha = 1 - Math.exp(-yRate * dt);

      this.currentTarget.x += (this.goalTarget.x - this.currentTarget.x) * xzAlpha;
      this.currentTarget.z += (this.goalTarget.z - this.currentTarget.z) * xzAlpha;
      this.currentTarget.y += (this.goalTarget.y - this.currentTarget.y) * yAlpha;
    }

    // Compute camera orbit ray direction
    const cosPitch = Math.cos(this.pitch);
    this.rayDir.set(
      Math.sin(this.yaw) * cosPitch,
      Math.sin(this.pitch),
      Math.cos(this.yaw) * cosPitch
    ).normalize();

    // Multi-probe raycast around near-plane to prevent wall corner clipping
    const hitDist = this._castCameraProbes(this.currentTarget, this.rayDir, this.targetDistance, excludeColliders);
    const minDist = isDriving ? 3.4 : CAMERA_CONFIG.minDistance;
    const safeDist = hitDist !== null
      ? Math.max(minDist, hitDist - CAMERA_CONFIG.collisionPadding)
      : this.targetDistance;

    // Fast pull-in when occluded, smooth ease-out when clear (never pops)
    const distRate = hitDist !== null && safeDist < this.currentDistance ? 24.0 : 6.5;
    this.currentDistance += (safeDist - this.currentDistance) * (1 - Math.exp(-distRate * dt));

    this._applyOrbitPosition(this.currentTarget, this.currentDistance, isDriving);
  }

  _castCameraProbes(target, dir, maxDist, excludeColliders) {
    // Build orthonormal basis perpendicular to ray direction
    this.rightVec.set(dir.z, 0, -dir.x);
    if (this.rightVec.lengthSq() < 1e-4) {
      this.rightVec.set(1, 0, 0);
    } else {
      this.rightVec.normalize();
    }
    this.upVec.crossVectors(this.rightVec, dir).normalize();

    const probeRadius = 0.28;
    const offsets = [
      [0, 0],
      [probeRadius, 0],
      [-probeRadius, 0],
      [0, probeRadius],
      [0, -probeRadius * 0.7],
    ];

    this.probeDir.x = dir.x;
    this.probeDir.y = dir.y;
    this.probeDir.z = dir.z;

    let closest = null;
    for (let i = 0; i < offsets.length; i++) {
      const ox = offsets[i][0];
      const oy = offsets[i][1];
      this.probeOrigin.x = target.x + this.rightVec.x * ox + this.upVec.x * oy;
      this.probeOrigin.y = target.y + this.rightVec.y * ox + this.upVec.y * oy;
      this.probeOrigin.z = target.z + this.rightVec.z * ox + this.upVec.z * oy;

      const hit = this.physics.castRay(this.probeOrigin, this.probeDir, maxDist, excludeColliders);
      if (hit && (closest === null || hit.distance < closest)) {
        closest = hit.distance;
      }
    }
    return closest;
  }

  _applyOrbitPosition(target, dist, isDriving) {
    const cosPitch = Math.cos(this.pitch);
    this.desiredPos.set(
      target.x + Math.sin(this.yaw) * cosPitch * dist,
      target.y + Math.sin(this.pitch) * dist,
      target.z + Math.cos(this.yaw) * cosPitch * dist
    );

    const floorY = isDriving ? 1.25 : 0.9;
    if (this.desiredPos.y < floorY) {
      this.desiredPos.y = floorY;
    }

    this.camera.position.copy(this.desiredPos);
    this.camera.lookAt(target);
  }
}
