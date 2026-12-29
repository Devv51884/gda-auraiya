import * as THREE from 'three';
import { CAMERA_CONFIG } from '../config/constants.js';

/**
 * Smooth third-person orbit follow camera with Rapier wall collision avoidance
 * and a cinematic Subhash Chowk orbit mode for the main menu background.
 */
export class FollowCamera {
  constructor(camera, physics) {
    this.camera = camera;
    this.physics = physics;

    this.yaw = CAMERA_CONFIG.defaultYaw;
    this.pitch = CAMERA_CONFIG.defaultPitch;
    this.distance = CAMERA_CONFIG.defaultDistance;
    this.currentDistance = this.distance;

    this.currentTarget = new THREE.Vector3();
    this.desiredPos = new THREE.Vector3();
    this.menuOrbitAngle = 0.55;
    this.initialized = false;
  }

  snapToPlayer(playerPos) {
    this.currentTarget.set(
      playerPos.x,
      playerPos.y + CAMERA_CONFIG.targetHeightOffset,
      playerPos.z
    );
    this.initialized = true;
    this._applyOrbitPosition(this.currentTarget, this.distance);
  }

  updateMenuOrbit(dt) {
    this.menuOrbitAngle += dt * 0.11;
    const radius = 32;
    const camX = Math.sin(this.menuOrbitAngle) * radius;
    const camZ = Math.cos(this.menuOrbitAngle) * radius;
    this.camera.position.set(camX, 13.5, camZ);
    this.camera.lookAt(0, 2.8, 0);
  }

  update(dt, player, input) {
    const look = input.consumeLookDelta();
    if (look.x !== 0 || look.y !== 0) {
      this.yaw -= look.x * CAMERA_CONFIG.mouseSensitivity;
      this.pitch += look.y * CAMERA_CONFIG.mouseSensitivity;
      this.pitch = THREE.MathUtils.clamp(this.pitch, CAMERA_CONFIG.minPitch, CAMERA_CONFIG.maxPitch);
    }

    const goalTarget = new THREE.Vector3(
      player.position.x,
      player.position.y + CAMERA_CONFIG.targetHeightOffset,
      player.position.z
    );

    if (!this.initialized) {
      this.currentTarget.copy(goalTarget);
      this.initialized = true;
    } else {
      const alpha = 1 - Math.exp(-CAMERA_CONFIG.smoothing * dt);
      this.currentTarget.lerp(goalTarget, alpha);
    }

    // Raycast from target back toward desired camera position to avoid clipping inside walls
    const cosPitch = Math.cos(this.pitch);
    const dir = new THREE.Vector3(
      Math.sin(this.yaw) * cosPitch,
      Math.sin(this.pitch),
      Math.cos(this.yaw) * cosPitch
    ).normalize();

    const origin = {
      x: this.currentTarget.x,
      y: this.currentTarget.y,
      z: this.currentTarget.z,
    };
    const hit = this.physics.castRay(
      origin,
      { x: dir.x, y: dir.y, z: dir.z },
      this.distance,
      player.collider
    );

    const targetDist = hit
      ? Math.max(CAMERA_CONFIG.minDistance, hit.distance - CAMERA_CONFIG.collisionPadding)
      : this.distance;

    const distBlend = hit ? 1 - Math.exp(-22 * dt) : 1 - Math.exp(-8 * dt);
    this.currentDistance += (targetDist - this.currentDistance) * distBlend;

    this._applyOrbitPosition(this.currentTarget, this.currentDistance);
  }

  _applyOrbitPosition(target, dist) {
    const cosPitch = Math.cos(this.pitch);
    this.desiredPos.set(
      target.x + Math.sin(this.yaw) * cosPitch * dist,
      target.y + Math.sin(this.pitch) * dist,
      target.z + Math.cos(this.yaw) * cosPitch * dist
    );
    // Prevent camera from dipping below street level
    if (this.desiredPos.y < 0.85) this.desiredPos.y = 0.85;

    this.camera.position.copy(this.desiredPos);
    this.camera.lookAt(target);
  }
}
