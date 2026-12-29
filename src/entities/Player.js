import * as THREE from 'three';
import { PLAYER_CONFIG } from '../config/constants.js';

/**
 * Third-person articulated player entity powered by Rapier's KinematicCharacterController.
 * Includes procedural idle, walk, run, and jump animations plus smooth facing rotation.
 */
export class Player {
  constructor(scene, physics) {
    this.scene = scene;
    this.physics = physics;

    this.spawn = { ...PLAYER_CONFIG.spawn };
    this.position = new THREE.Vector3(this.spawn.x, this.spawn.y, this.spawn.z);
    this.facingYaw = Math.PI; // Facing north toward Subhash Chowk & NH-19
    this.velocityY = 0;
    this.horizontalSpeed = 0;
    this.isGrounded = true;
    this.coyoteTimer = 0;
    this.animPhase = 0;
    this.state = 'idle'; // 'idle' | 'walk' | 'run' | 'jump'

    this.controllerData = this.physics.createPlayerController(this.spawn);
    this.buildCharacterMesh();
    this.syncMeshToPhysics();
  }

  buildCharacterMesh() {
    this.root = new THREE.Group();
    this.root.name = 'player_character';

    // Materials tailored for realistic readable daylight contrast
    const skinMat = new THREE.MeshStandardMaterial({ color: '#b57f59', roughness: 0.68 });
    const hairMat = new THREE.MeshStandardMaterial({ color: '#1b1613', roughness: 0.85 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.15, metalness: 0.7 });
    const jacketMat = new THREE.MeshStandardMaterial({ color: '#1e3a4c', roughness: 0.72 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: '#f3ede2', roughness: 0.85 });
    const accentMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.58 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: '#272c36', roughness: 0.86 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.6 });
    const soleMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.9 });

    // Body container used for subtle bob / landing squash
    this.bodyGroup = new THREE.Group();
    this.root.add(this.bodyGroup);

    // Subtle ground contact shadow blob so feet feel grounded even on Low graphics
    const contactShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 20),
      new THREE.MeshBasicMaterial({
        color: '#000000',
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.03;
    this.root.add(contactShadow);
    this.contactShadow = contactShadow;

    // Pelvis / hips
    const hips = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.22), pantsMat);
    hips.position.y = 0.86;
    hips.castShadow = true;
    this.bodyGroup.add(hips);

    // Torso (layered open jacket over off-white tee)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.24), jacketMat);
    torso.position.y = 1.16;
    torso.castShadow = true;
    this.bodyGroup.add(torso);

    const innerShirt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.45, 0.252), shirtMat);
    innerShirt.position.y = 1.15;
    this.bodyGroup.add(innerShirt);

    // Warm amber collar / shoulder stripe detail
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.07, 0.255), accentMat);
    collar.position.y = 1.38;
    collar.castShadow = true;
    this.bodyGroup.add(collar);

    // Neck + Head
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.12, 10), skinMat);
    neck.position.y = 1.44;
    this.bodyGroup.add(neck);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.59, 0);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), skinMat);
    head.castShadow = true;
    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.11, 0.26), hairMat);
    hair.position.set(0, 0.1, -0.01);
    hair.castShadow = true;
    const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.18, 0.08), hairMat);
    backHair.position.set(0, 0.03, -0.1);
    // Sunglasses facing +Z (character forward)
    const shades = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.055, 0.03), glassMat);
    shades.position.set(0, 0.02, 0.12);
    this.headGroup.add(head, hair, backHair, shades);
    this.bodyGroup.add(this.headGroup);

    // Articulated arms
    const buildArm = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.27, 1.34, 0);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.30, 0.13), jacketMat);
      upper.position.y = -0.14;
      upper.castShadow = true;
      const forearm = new THREE.Group();
      forearm.position.set(0, -0.28, 0);
      const lower = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.26, 0.11), skinMat);
      lower.position.y = -0.12;
      lower.castShadow = true;
      const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.05, 0.12), accentMat);
      cuff.position.y = -0.01;
      forearm.add(lower, cuff);
      pivot.add(upper, forearm);
      this.bodyGroup.add(pivot);
      return { pivot, forearm };
    };

    this.leftArm = buildArm(-1);
    this.rightArm = buildArm(1);

    // Articulated legs
    const buildLeg = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.11, 0.82, 0);
      const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.39, 0.16), pantsMat);
      thigh.position.y = -0.19;
      thigh.castShadow = true;

      const shinGroup = new THREE.Group();
      shinGroup.position.set(0, -0.39, 0);
      const calf = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.35, 0.145), pantsMat);
      calf.position.y = -0.175;
      calf.castShadow = true;
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.25), shoeMat);
      shoe.position.set(0, -0.38, 0.045);
      shoe.castShadow = true;
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.03, 0.26), soleMat);
      sole.position.set(0, -0.415, 0.045);

      shinGroup.add(calf, shoe, sole);
      pivot.add(thigh, shinGroup);
      this.bodyGroup.add(pivot);
      return { pivot, shinGroup };
    };

    this.leftLeg = buildLeg(-1);
    this.rightLeg = buildLeg(1);

    this.scene.add(this.root);
  }

  get collider() {
    return this.controllerData.collider;
  }

  respawn() {
    const { body, halfHeight, radius } = this.controllerData;
    const centerY = this.spawn.y + halfHeight + radius;
    body.setTranslation({ x: this.spawn.x, y: centerY, z: this.spawn.z }, true);
    this.velocityY = 0;
    this.horizontalSpeed = 0;
    this.isGrounded = true;
    this.facingYaw = Math.PI;
    this.root.visible = true;
    this.syncMeshToPhysics();
  }

  setVisible(visible) {
    this.root.visible = visible;
  }

  resetPose() {
    this.state = 'idle';
    this.animPhase = 0;
    this.bodyGroup.position.y = 0;
    this.bodyGroup.rotation.x = 0;
    this.leftLeg.pivot.rotation.x = 0;
    this.rightLeg.pivot.rotation.x = 0;
    this.leftLeg.shinGroup.rotation.x = 0;
    this.rightLeg.shinGroup.rotation.x = 0;
    this.leftArm.pivot.rotation.x = 0.04;
    this.rightArm.pivot.rotation.x = -0.04;
    this.leftArm.forearm.rotation.x = -0.12;
    this.rightArm.forearm.rotation.x = -0.12;
    if (this.contactShadow && this.contactShadow.material) {
      this.contactShadow.material.opacity = 0.28;
    }
  }

  teleportTo(pos, facingYaw = null) {
    const { body, halfHeight, radius } = this.controllerData;
    const centerY = pos.y + halfHeight + radius;
    body.setTranslation({ x: pos.x, y: centerY, z: pos.z }, true);
    body.setNextKinematicTranslation({ x: pos.x, y: centerY, z: pos.z });
    this.position.set(pos.x, pos.y, pos.z);
    this.velocityY = 0;
    this.horizontalSpeed = 0;
    this.isGrounded = true;
    if (facingYaw !== null) this.facingYaw = facingYaw;
    this.resetPose();
    this.syncMeshToPhysics();
  }

  update(dt, input, cameraYaw) {
    const { body, collider, controller, halfHeight, radius } = this.controllerData;
    const move = input.getMoveInput();
    const hasInput = Math.hypot(move.x, move.y) > 0.05;
    const running = input.isRunning();
    const targetSpeed = hasInput ? (running ? PLAYER_CONFIG.runSpeed : PLAYER_CONFIG.walkSpeed) : 0;

    // Camera-relative world movement direction:
    // Camera looks toward (-sin(yaw), -cos(yaw)); right is (cos(yaw), -sin(yaw)).
    const fwdX = -Math.sin(cameraYaw);
    const fwdZ = -Math.cos(cameraYaw);
    const rightX = Math.cos(cameraYaw);
    const rightZ = -Math.sin(cameraYaw);

    let dirX = rightX * move.x + fwdX * move.y;
    let dirZ = rightZ * move.x + fwdZ * move.y;
    const dirLen = Math.hypot(dirX, dirZ);
    if (dirLen > 1e-4) {
      dirX /= dirLen;
      dirZ /= dirLen;
    }

    // Smooth horizontal velocity ramp for responsive AAA feel
    const accel = hasInput ? 16.0 : 18.0;
    this.horizontalSpeed += (targetSpeed - this.horizontalSpeed) * Math.min(1, accel * dt);

    // Coyote time + Jump handling
    if (this.isGrounded) {
      this.coyoteTimer = PLAYER_CONFIG.coyoteTime;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (input.consumeJump() && this.coyoteTimer > 0) {
      this.velocityY = PLAYER_CONFIG.jumpSpeed;
      this.isGrounded = false;
      this.coyoteTimer = 0;
    }

    // Gravity
    this.velocityY += PLAYER_CONFIG.gravity * dt;
    if (this.velocityY < -28) this.velocityY = -28;

    const desired = {
      x: dirX * this.horizontalSpeed * dt,
      y: this.velocityY * dt,
      z: dirZ * this.horizontalSpeed * dt,
    };

    // Rapier kinematic collision solve
    controller.computeColliderMovement(collider, desired);
    const corrected = controller.computedMovement();
    const groundedNow = controller.computedGrounded();

    const cur = body.translation();
    const nextPos = {
      x: cur.x + corrected.x,
      y: cur.y + corrected.y,
      z: cur.z + corrected.z,
    };
    // Single clean kinematic position write
    body.setTranslation(nextPos, true);

    if (groundedNow && this.velocityY <= 0) {
      this.isGrounded = true;
      this.velocityY = -1.2; // Gentle downward stickiness for snap-to-ground
    } else {
      this.isGrounded = groundedNow;
    }

    // Smooth facing rotation toward movement direction
    if (hasInput && dirLen > 0.05) {
      const targetYaw = Math.atan2(dirX, dirZ);
      let diff = targetYaw - this.facingYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.facingYaw += diff * Math.min(1, PLAYER_CONFIG.turnSpeed * dt);
    }

    this.position.set(nextPos.x, nextPos.y - (halfHeight + radius), nextPos.z);

    // Safety respawn if somehow fallen below ground
    if (this.position.y < -15) {
      this.respawn();
    }

    this.updateAnimation(dt, running && hasInput);
    this.syncMeshToPhysics();
  }

  updateAnimation(dt, isRunning) {
    if (!this.isGrounded) {
      this.state = 'jump';
    } else if (this.horizontalSpeed > 5.5 && isRunning) {
      this.state = 'run';
    } else if (this.horizontalSpeed > 0.45) {
      this.state = 'walk';
    } else {
      this.state = 'idle';
    }

    const blend = Math.min(1, dt * 12);

    if (this.state === 'idle') {
      this.animPhase += dt * 2.1;
      const breath = Math.sin(this.animPhase) * 0.014;
      this.bodyGroup.position.y += (breath - this.bodyGroup.position.y) * blend;
      this.bodyGroup.rotation.x += (0 - this.bodyGroup.rotation.x) * blend;

      this.leftLeg.pivot.rotation.x += (0 - this.leftLeg.pivot.rotation.x) * blend;
      this.rightLeg.pivot.rotation.x += (0 - this.rightLeg.pivot.rotation.x) * blend;
      this.leftLeg.shinGroup.rotation.x += (0 - this.leftLeg.shinGroup.rotation.x) * blend;
      this.rightLeg.shinGroup.rotation.x += (0 - this.rightLeg.shinGroup.rotation.x) * blend;

      this.leftArm.pivot.rotation.x += (0.04 - this.leftArm.pivot.rotation.x) * blend;
      this.rightArm.pivot.rotation.x += (-0.04 - this.rightArm.pivot.rotation.x) * blend;
      this.leftArm.forearm.rotation.x += (-0.12 - this.leftArm.forearm.rotation.x) * blend;
      this.rightArm.forearm.rotation.x += (-0.12 - this.rightArm.forearm.rotation.x) * blend;
    } else if (this.state === 'walk' || this.state === 'run') {
      const freq = this.state === 'run' ? 12.8 : 7.8;
      const stride = this.state === 'run' ? 0.92 : 0.56;
      const armSwing = this.state === 'run' ? 0.85 : 0.46;
      const bobAmp = this.state === 'run' ? 0.095 : 0.045;
      const lean = this.state === 'run' ? 0.14 : 0.04;

      this.animPhase += dt * freq;
      const s = Math.sin(this.animPhase);
      const bob = Math.abs(Math.cos(this.animPhase)) * bobAmp;

      this.bodyGroup.position.y += (bob - this.bodyGroup.position.y) * blend;
      this.bodyGroup.rotation.x += (lean - this.bodyGroup.rotation.x) * blend;

      this.leftLeg.pivot.rotation.x = s * stride;
      this.rightLeg.pivot.rotation.x = -s * stride;
      this.leftLeg.shinGroup.rotation.x = Math.max(0, -s) * (this.state === 'run' ? 0.95 : 0.45);
      this.rightLeg.shinGroup.rotation.x = Math.max(0, s) * (this.state === 'run' ? 0.95 : 0.45);

      this.leftArm.pivot.rotation.x = -s * armSwing;
      this.rightArm.pivot.rotation.x = s * armSwing;
      const elbow = this.state === 'run' ? -0.95 : -0.35;
      this.leftArm.forearm.rotation.x = elbow;
      this.rightArm.forearm.rotation.x = elbow;
    } else {
      // Jump / airborne pose
      this.bodyGroup.rotation.x += (0.08 - this.bodyGroup.rotation.x) * blend;
      this.leftLeg.pivot.rotation.x += (-0.42 - this.leftLeg.pivot.rotation.x) * blend;
      this.rightLeg.pivot.rotation.x += (0.34 - this.rightLeg.pivot.rotation.x) * blend;
      this.leftLeg.shinGroup.rotation.x += (0.55 - this.leftLeg.shinGroup.rotation.x) * blend;
      this.rightLeg.shinGroup.rotation.x += (0.35 - this.rightLeg.shinGroup.rotation.x) * blend;
      this.leftArm.pivot.rotation.x += (-0.65 - this.leftArm.pivot.rotation.x) * blend;
      this.rightArm.pivot.rotation.x += (0.42 - this.rightArm.pivot.rotation.x) * blend;
    }

    // Fade ground contact shadow lightly when jumping high
    const airFade = this.isGrounded ? 0.28 : 0.14;
    this.contactShadow.material.opacity += (airFade - this.contactShadow.material.opacity) * blend;
  }

  syncMeshToPhysics() {
    this.root.position.copy(this.position);
    this.root.rotation.y = this.facingYaw;
  }
}
