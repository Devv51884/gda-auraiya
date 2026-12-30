import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { PLAYER_CONFIG } from '../config/constants.js';
import { assetLoader } from '../core/AssetLoader.js';

const PLAYER_GLB_URL = './models/characters/player_indian_male.glb';
const _axisX = new THREE.Vector3(1, 0, 0);
const _axisZ = new THREE.Vector3(0, 0, 1);
const _tmpQ1 = new THREE.Quaternion();
const _tmpQ2 = new THREE.Quaternion();
const _tmpParentQ = new THREE.Quaternion();
const _tmpInvParentQ = new THREE.Quaternion();
const _tmpRootQ = new THREE.Quaternion();
const _ikS = new THREE.Vector3();
const _ikE = new THREE.Vector3();
const _ikH = new THREE.Vector3();
const _ikDir = new THREE.Vector3();
const _ikCur = new THREE.Vector3();
const _ikPole = new THREE.Vector3();
const _ikOrtho = new THREE.Vector3();
const _ikWant = new THREE.Vector3();
const _ikWorldQ = new THREE.Quaternion();
const _ikDeltaQ = new THREE.Quaternion();
const _ikParQ = new THREE.Quaternion();
const _ikGripL = new THREE.Vector3();
const _ikGripR = new THREE.Vector3();

/**
 * Third-person articulated player entity powered by Rapier's KinematicCharacterController.
 * Loads the rigged Indian male GLB avatar asynchronously (falling back cleanly to the
 * procedural mesh while loading or on error). Uses THREE.AnimationMixer automatically
 * if embedded clips exist, otherwise drives the real humanoid skeleton joints around
 * model-space axes relative to their exact rest quaternions.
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

    // GLB integration state
    this.glbStatus = 'loading'; // 'loading' | 'loaded' | 'error'
    this.animMode = 'procedural-fallback'; // 'mixer' | 'bone-procedural' | 'procedural-fallback'
    this.glbGroup = null;
    this.mixer = null;
    this.bones = null;
    this.boneRest = {};
    this.isSeated = false;
    this.seatPhase = 0;

    this.controllerData = this.physics.createPlayerController(this.spawn);
    this.buildCharacterMesh();
    this.syncMeshToPhysics();
    this._loadPlayerGlb();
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

  _findBone(rootObj, prefix) {
    let found = null;
    rootObj.traverse((node) => {
      if (!found && node.isBone && node.name && node.name.startsWith(prefix)) {
        found = node;
      }
    });
    return found;
  }

  _loadPlayerGlb() {
    assetLoader
      .loadGLB(PLAYER_GLB_URL)
      .then((gltf) => {
        const model = SkeletonUtils.clone(gltf.scene);
        const wrapper = new THREE.Group();
        wrapper.name = 'player_glb_wrapper';
        wrapper.add(model);

        // Ensure shadows work cleanly and skinned meshes never disappear from frustum culling
        model.traverse((obj) => {
          if (obj.isMesh || obj.isSkinnedMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            if (obj.isSkinnedMesh) {
              obj.frustumCulled = false;
            }
          }
        });

        // Compute bounds and normalize to ~1.80 m height with feet grounded at y=0
        wrapper.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(wrapper);
        const size = box.getSize(new THREE.Vector3());
        const targetHeight = 1.80;
        const scale = size.y > 0.2 && size.y < 10 ? targetHeight / size.y : 1;
        model.scale.setScalar(scale);

        wrapper.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(wrapper);
        if (Number.isFinite(scaledBox.min.y) && Math.abs(scaledBox.min.y) < 10) {
          const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
          model.position.x -= scaledCenter.x;
          model.position.z -= scaledCenter.z;
          model.position.y -= scaledBox.min.y;
        }
        wrapper.updateMatrixWorld(true);

        // Check for embedded AnimationClips first
        if (gltf.animations && gltf.animations.length > 0) {
          this.mixer = new THREE.AnimationMixer(model);
          const first = gltf.animations[0];
          this.mixer.clipAction(first).play();
          this.animMode = 'mixer';
        } else {
          // Bind real humanoid skeleton joints and capture rest poses in model space
          const boneMap = {
            hips: this._findBone(model, 'Hips'),
            spine: this._findBone(model, 'Spine_'),
            spine1: this._findBone(model, 'Spine1'),
            head: this._findBone(model, 'Head_'),
            leftArm: this._findBone(model, 'LeftArm'),
            leftForeArm: this._findBone(model, 'LeftForeArm'),
            leftHand: this._findBone(model, 'LeftHand_'),
            rightArm: this._findBone(model, 'RightArm'),
            rightForeArm: this._findBone(model, 'RightForeArm'),
            rightHand: this._findBone(model, 'RightHand_'),
            leftUpLeg: this._findBone(model, 'LeftUpLeg'),
            leftLeg: this._findBone(model, 'LeftLeg'),
            rightUpLeg: this._findBone(model, 'RightUpLeg'),
            rightLeg: this._findBone(model, 'RightLeg'),
          };
          if (boneMap.hips && boneMap.leftUpLeg && boneMap.rightUpLeg) {
            this.bones = boneMap;
            this.boneRest = {};
            const invRoot = wrapper.getWorldQuaternion(_tmpRootQ).invert();
            for (const [k, b] of Object.entries(boneMap)) {
              if (!b) continue;
              const parentQ = b.parent
                ? b.parent.getWorldQuaternion(new THREE.Quaternion()).premultiply(invRoot)
                : new THREE.Quaternion();
              this.boneRest[k] = {
                localQ: b.quaternion.clone(),
                parentModelQ: parentQ.clone(),
                invParentModelQ: parentQ.clone().invert(),
              };
            }
            this.animMode = 'bone-procedural';
          }
        }

        this.glbGroup = wrapper;
        this.root.add(wrapper);
        // Hide procedural fallback body while preserving contact shadow
        this.bodyGroup.visible = false;
        this.glbStatus = 'loaded';
        this.resetPose();
      })
      .catch((err) => {
        console.warn('[Player] GLB fallback active:', err);
        this.glbStatus = 'error';
        this.animMode = 'procedural-fallback';
      });
  }

  _applyBoneDelta(key, angleX, angleZ = 0, blend = 1.0) {
    const bone = this.bones?.[key];
    const rest = this.boneRest?.[key];
    if (!bone || !rest) return;

    _tmpQ1.setFromAxisAngle(_axisX, angleX);
    if (angleZ !== 0) {
      _tmpQ2.setFromAxisAngle(_axisZ, angleZ);
      _tmpQ1.multiply(_tmpQ2);
    }
    // Transform model-space delta into bone parent's frame: inv(Mp) * delta * Mp * restLocal
    _tmpParentQ.copy(rest.invParentModelQ).multiply(_tmpQ1).multiply(rest.parentModelQ);
    _tmpInvParentQ.copy(_tmpParentQ).multiply(rest.localQ);
    if (blend >= 0.999) {
      bone.quaternion.copy(_tmpInvParentQ);
    } else {
      bone.quaternion.slerp(_tmpInvParentQ, blend);
    }
  }

  _aimBoneDirWorld(bone, child, desiredWorldDir) {
    if (!bone || !child || !bone.parent) return;
    bone.updateMatrixWorld(true);
    bone.getWorldPosition(_ikS);
    child.getWorldPosition(_ikE);
    _ikCur.subVectors(_ikE, _ikS);
    if (_ikCur.lengthSq() < 1e-6 || desiredWorldDir.lengthSq() < 1e-6) return;
    _ikCur.normalize();
    _ikWant.copy(desiredWorldDir).normalize();
    _ikDeltaQ.setFromUnitVectors(_ikCur, _ikWant);
    bone.getWorldQuaternion(_ikWorldQ);
    _ikWorldQ.premultiply(_ikDeltaQ);
    bone.parent.getWorldQuaternion(_ikParQ).invert();
    bone.quaternion.copy(_ikParQ.multiply(_ikWorldQ));
    bone.updateMatrixWorld(true);
  }

  _solveArmIK(upper, fore, hand, targetWorld, poleWorldDir) {
    if (!upper || !fore || !hand) return;
    upper.updateMatrixWorld(true);
    upper.getWorldPosition(_ikS);
    fore.getWorldPosition(_ikE);
    hand.getWorldPosition(_ikH);
    const L1 = _ikE.distanceTo(_ikS);
    const L2 = _ikH.distanceTo(_ikE);
    if (L1 < 0.05 || L2 < 0.05) return;

    _ikDir.subVectors(targetWorld, _ikS);
    const rawD = _ikDir.length();
    if (rawD < 1e-4) return;
    const D = THREE.MathUtils.clamp(rawD, Math.abs(L1 - L2) + 0.01, L1 + L2 - 0.004);
    _ikDir.divideScalar(rawD);

    // Law of cosines angle for upper arm deflection toward pole vector (elbows down & slightly out!)
    const cosA = THREE.MathUtils.clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    _ikOrtho.copy(poleWorldDir).addScaledVector(_ikDir, -poleWorldDir.dot(_ikDir));
    if (_ikOrtho.lengthSq() < 1e-5) _ikOrtho.set(0, -1, 0);
    _ikOrtho.normalize();

    _ikWant.copy(_ikDir).multiplyScalar(cosA).addScaledVector(_ikOrtho, sinA);
    this._aimBoneDirWorld(upper, fore, _ikWant);

    // Re-read elbow & aim forearm directly at target grip!
    fore.getWorldPosition(_ikE);
    _ikWant.subVectors(targetWorld, _ikE);
    this._aimBoneDirWorld(fore, hand, _ikWant);
  }

  setSeated(seated, vehicleKind = 'car') {
    this.isSeated = seated;
    this.seatedKind = vehicleKind || 'car';
    if (this.contactShadow) {
      this.contactShadow.visible = !seated;
    }
    if (seated) {
      this.state = 'driving';
      this.root.visible = true;
      this.updateSeated(1.0, 0, this.seatedKind, null);
    } else {
      this.root.position.set(this.position.x, this.position.y, this.position.z);
      this.root.rotation.set(0, this.facingYaw, 0);
      this.resetPose();
    }
  }

  updateSeated(dt, steerAngle = 0, vehicleKind = this.seatedKind || 'car', vehicle = null) {
    if (!this.isSeated) return;
    this.seatPhase += dt * 1.8;
    const idleBreath = Math.sin(this.seatPhase) * 0.014;
    const steerTurn = THREE.MathUtils.clamp(steerAngle * 0.55, -0.28, 0.28);
    const isMoto = vehicleKind === 'motorcycle';

    if (this.glbGroup && this.bones) {
      const b = Math.min(1, dt * 10);
      if (isMoto) {
        // Sport-bike crouch: lean forward over fuel tank, straddle seat, thighs gripping tank
        this.glbGroup.position.set(0, -0.34, -0.04);
        this.glbGroup.rotation.set(0, 0, 0);
        this._applyBoneDelta('spine', 0.26 + idleBreath, steerTurn * 0.30, b);
        this._applyBoneDelta('spine1', 0.14, steerTurn * 0.20, b);
        this._applyBoneDelta('leftUpLeg', -0.96, 0.24, b);
        this._applyBoneDelta('rightUpLeg', -0.96, -0.24, b);
        this._applyBoneDelta('leftLeg', 1.42, 0, b);
        this._applyBoneDelta('rightLeg', 1.42, 0, b);
        this._applyBoneDelta('leftArm', -1.00 - steerTurn * 0.18, -0.32, b);
        this._applyBoneDelta('rightArm', -1.00 + steerTurn * 0.18, 0.32, b);
        this._applyBoneDelta('leftForeArm', -0.10, 0, b);
        this._applyBoneDelta('rightForeArm', -0.10, 0, b);
      } else {
        // Lower GLB slightly so hips sit directly on car/bus/auto seat cushion
        this.glbGroup.position.set(0, -0.32, 0);
        this.glbGroup.rotation.set(0, 0, 0);
        this._applyBoneDelta('spine', -0.06 + idleBreath, steerTurn * 0.18, b);
        this._applyBoneDelta('spine1', -0.02, steerTurn * 0.16, b);
        this._applyBoneDelta('leftUpLeg', -1.48, 0.08, b);
        this._applyBoneDelta('rightUpLeg', -1.48, -0.08, b);
        this._applyBoneDelta('leftLeg', 1.44, 0, b);
        this._applyBoneDelta('rightLeg', 1.44, 0, b);
        this._applyBoneDelta('leftArm', -0.92 - steerTurn * 0.22, -0.26, b);
        this._applyBoneDelta('rightArm', -0.92 + steerTurn * 0.22, 0.26, b);
        this._applyBoneDelta('leftForeArm', -0.35, 0, b);
        this._applyBoneDelta('rightForeArm', -0.35, 0, b);
      }

      // Live 2-bone analytical IK: lock BOTH hands mathematically onto the exact rotating
      // RHD/LHD steering wheel rim OR GSX-R750 / auto-rickshaw handlebar grips!
      if (vehicle && this.bones.leftHand && this.bones.rightHand) {
        if (vehicle.getHandGripTargetsWorld(_ikGripL, _ikGripR)) {
          this.root.updateMatrixWorld(true);
          this.root.getWorldQuaternion(_ikParQ);
          // Elbow pole vectors point downward & slightly outward in vehicle/player local space
          _ikPole.set(0.45, -1.0, -0.1).applyQuaternion(_ikParQ);
          this._solveArmIK(this.bones.leftArm, this.bones.leftForeArm, this.bones.leftHand, _ikGripL, _ikPole);
          _ikPole.set(-0.45, -1.0, -0.1).applyQuaternion(_ikParQ);
          this._solveArmIK(this.bones.rightArm, this.bones.rightForeArm, this.bones.rightHand, _ikGripR, _ikPole);
        }
      }
    } else if (this.bodyGroup) {
      // Fallback procedural seated pose
      this.bodyGroup.position.y = isMoto ? -0.34 : -0.32;
      this.bodyGroup.rotation.x = isMoto ? 0.32 : -0.06;
      this.leftLeg.pivot.rotation.x = isMoto ? -0.98 : -1.45;
      this.rightLeg.pivot.rotation.x = isMoto ? -0.98 : -1.45;
      this.leftLeg.shinGroup.rotation.x = 1.4;
      this.rightLeg.shinGroup.rotation.x = 1.4;
      this.leftArm.pivot.rotation.x = isMoto ? -0.88 : -1.0;
      this.rightArm.pivot.rotation.x = isMoto ? -0.88 : -1.0;
      this.leftArm.forearm.rotation.x = isMoto ? -0.10 : -0.4;
      this.rightArm.forearm.rotation.x = isMoto ? -0.10 : -0.4;
    }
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
    this.resetPose();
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
    if (this.glbGroup && this.bones) {
      this.glbGroup.position.y = 0;
      this.glbGroup.rotation.x = 0;
      this._applyBoneDelta('spine', 0, 0);
      this._applyBoneDelta('spine1', 0, 0);
      this._applyBoneDelta('leftUpLeg', 0, 0);
      this._applyBoneDelta('rightUpLeg', 0, 0);
      this._applyBoneDelta('leftLeg', 0, 0);
      this._applyBoneDelta('rightLeg', 0, 0);
      this._applyBoneDelta('leftArm', 0, -0.18);
      this._applyBoneDelta('rightArm', 0, 0.18);
      this._applyBoneDelta('leftForeArm', -0.14, 0);
      this._applyBoneDelta('rightForeArm', -0.14, 0);
    }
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
    // Prevent shoes from sinking below the asphalt road plane (y = 0)
    const minCenterY = halfHeight + radius;
    if (nextPos.y < minCenterY) {
      nextPos.y = minCenterY;
      if (this.velocityY < 0) this.velocityY = -0.4;
      this.isGrounded = true;
    }
    // Single clean kinematic position write
    body.setTranslation(nextPos, true);

    if (groundedNow && this.velocityY <= 0) {
      this.isGrounded = true;
      this.velocityY = -1.2; // Gentle downward stickiness for snap-to-ground
    } else if (nextPos.y > minCenterY + 0.02) {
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

    this.position.set(nextPos.x, Math.max(0, nextPos.y - (halfHeight + radius)), nextPos.z);

    // Safety respawn if somehow fallen below ground
    if (this.position.y < -15) {
      this.respawn();
    }

    this.updateAnimation(dt, running && hasInput);
    this.syncMeshToPhysics();
  }

  updateAnimation(dt, isRunning) {
    if (this.isSeated) return;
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

    if (this.mixer && this.glbGroup) {
      this.mixer.update(dt);
    } else if (this.glbGroup && this.bones) {
      // Drive real 68-joint humanoid skeleton around character-root axes
      if (this.state === 'idle') {
        this.animPhase += dt * 2.1;
        const breath = Math.sin(this.animPhase);
        this.glbGroup.position.y += (0 - this.glbGroup.position.y) * blend;
        this.glbGroup.rotation.x += (0 - this.glbGroup.rotation.x) * blend;
        this._applyBoneDelta('spine', breath * 0.025, 0);
        this._applyBoneDelta('spine1', -breath * 0.015, 0);
        this._applyBoneDelta('leftUpLeg', 0, 0);
        this._applyBoneDelta('rightUpLeg', 0, 0);
        this._applyBoneDelta('leftLeg', 0, 0);
        this._applyBoneDelta('rightLeg', 0, 0);
        // Natural relaxed arms-down stance (avoid stiff T-pose)
        this._applyBoneDelta('leftArm', 0.03 + breath * 0.015, -0.18);
        this._applyBoneDelta('rightArm', -0.02 + breath * 0.015, 0.18);
        this._applyBoneDelta('leftForeArm', -0.14, 0);
        this._applyBoneDelta('rightForeArm', -0.14, 0);
      } else if (this.state === 'walk' || this.state === 'run') {
        const isRun = this.state === 'run';
        const freq = isRun ? 12.8 : 7.8;
        const stride = isRun ? 0.78 : 0.48;
        const armSwing = isRun ? 0.72 : 0.38;
        const bobAmp = isRun ? 0.08 : 0.035;
        const lean = isRun ? 0.13 : 0.04;

        this.animPhase += dt * freq;
        const s = Math.sin(this.animPhase);
        const bob = Math.abs(Math.cos(this.animPhase)) * bobAmp;
        this.glbGroup.position.y += (bob - this.glbGroup.position.y) * blend;
        this.glbGroup.rotation.x += (lean - this.glbGroup.rotation.x) * blend;

        this._applyBoneDelta('spine', isRun ? 0.08 : 0.02, -s * 0.04);
        this._applyBoneDelta('spine1', 0, s * 0.06);
        // Negative X rotates downward leg forward (+Z); positive bends knee backward
        this._applyBoneDelta('leftUpLeg', -s * stride, 0);
        this._applyBoneDelta('rightUpLeg', s * stride, 0);
        this._applyBoneDelta('leftLeg', Math.max(0, -s) * (isRun ? 0.95 : 0.48), 0);
        this._applyBoneDelta('rightLeg', Math.max(0, s) * (isRun ? 0.95 : 0.48), 0);
        // Opposite arm swing + gentle elbow bend
        this._applyBoneDelta('leftArm', s * armSwing, -0.15);
        this._applyBoneDelta('rightArm', -s * armSwing, 0.15);
        this._applyBoneDelta('leftForeArm', isRun ? -0.88 : -0.32, 0);
        this._applyBoneDelta('rightForeArm', isRun ? -0.88 : -0.32, 0);
      } else {
        // Airborne / jump tuck
        this.glbGroup.rotation.x += (0.07 - this.glbGroup.rotation.x) * blend;
        this._applyBoneDelta('spine', 0.08, 0);
        this._applyBoneDelta('leftUpLeg', -0.45, 0);
        this._applyBoneDelta('rightUpLeg', 0.28, 0);
        this._applyBoneDelta('leftLeg', 0.65, 0);
        this._applyBoneDelta('rightLeg', 0.32, 0);
        this._applyBoneDelta('leftArm', -0.58, -0.25);
        this._applyBoneDelta('rightArm', 0.36, 0.25);
        this._applyBoneDelta('leftForeArm', -0.45, 0);
        this._applyBoneDelta('rightForeArm', -0.35, 0);
      }
    } else if (this.state === 'idle') {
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
