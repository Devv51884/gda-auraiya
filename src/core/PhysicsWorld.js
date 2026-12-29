import RAPIER from '@dimforge/rapier3d-compat';
import { PLAYER_CONFIG } from '../config/constants.js';

/**
 * Wrapper around Rapier3D physics engine providing static world colliders,
 * kinematic character controller support, and camera occlusion raycasts.
 */
export class PhysicsWorld {
  constructor() {
    this.RAPIER = null;
    this.world = null;
    this.staticColliders = [];
  }

  async init() {
    await RAPIER.init();
    this.RAPIER = RAPIER;
    this.world = new RAPIER.World({ x: 0.0, y: PLAYER_CONFIG.gravity, z: 0.0 });
    this.world.timestep = 1 / 60;
    return this;
  }

  addGroundPlane(halfSize) {
    const bodyDesc = this.RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0);
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = this.RAPIER.ColliderDesc.cuboid(halfSize, 0.5, halfSize)
      .setFriction(0.9)
      .setRestitution(0.0);
    const collider = this.world.createCollider(colliderDesc, body);
    this.staticColliders.push(collider);
    return collider;
  }

  /**
   * Add a static axis-aligned or Y-rotated box collider.
   * @param {object} opts { x, y, z, w, h, d, ry }
   */
  addStaticBox({ x, y, z, w, h, d, ry = 0 }) {
    const bodyDesc = this.RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z);
    if (ry !== 0) {
      const half = ry * 0.5;
      bodyDesc.setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) });
    }
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = this.RAPIER.ColliderDesc.cuboid(w * 0.5, h * 0.5, d * 0.5)
      .setFriction(0.75)
      .setRestitution(0.0);
    const collider = this.world.createCollider(colliderDesc, body);
    this.staticColliders.push(collider);
    return collider;
  }

  /**
   * Add a static upright cylinder collider (poles, trunks, bollards).
   */
  addStaticCylinder({ x, y, z, radius, height }) {
    const bodyDesc = this.RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z);
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = this.RAPIER.ColliderDesc.cylinder(height * 0.5, radius)
      .setFriction(0.6)
      .setRestitution(0.0);
    const collider = this.world.createCollider(colliderDesc, body);
    this.staticColliders.push(collider);
    return collider;
  }

  /**
   * Create a kinematic character body + capsule collider + controller.
   */
  createPlayerController(spawn) {
    const halfHeight = PLAYER_CONFIG.capsuleHalfHeight;
    const radius = PLAYER_CONFIG.capsuleRadius;
    const centerY = spawn.y + halfHeight + radius;

    const bodyDesc = this.RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      spawn.x,
      centerY,
      spawn.z
    );
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = this.RAPIER.ColliderDesc.capsule(halfHeight, radius)
      .setFriction(0.0)
      .setRestitution(0.0);
    const collider = this.world.createCollider(colliderDesc, body);

    const controller = this.world.createCharacterController(0.03);
    controller.setUp({ x: 0, y: 1, z: 0 });
    controller.setMaxSlopeClimbAngle((48 * Math.PI) / 180);
    controller.setMinSlopeSlideAngle((52 * Math.PI) / 180);
    controller.enableAutostep(PLAYER_CONFIG.stepHeight, 0.25, false);
    controller.enableSnapToGround(PLAYER_CONFIG.snapToGroundDistance);
    controller.setApplyImpulsesToDynamicBodies(false);

    return { body, collider, controller, halfHeight, radius };
  }

  /**
   * Raycast used by camera occlusion avoidance. Excludes player collider.
   */
  castRay(origin, direction, maxDist, excludeCollider = null) {
    const ray = new this.RAPIER.Ray(origin, direction);
    const hit = this.world.castRay(
      ray,
      maxDist,
      true,
      undefined,
      undefined,
      excludeCollider ?? undefined
    );
    if (!hit) return null;
    return {
      distance: hit.timeOfImpact,
      collider: hit.collider,
    };
  }

  step(dt) {
    this.world.timestep = Math.min(Math.max(dt, 1 / 120), 0.05);
    this.world.step();
  }
}
