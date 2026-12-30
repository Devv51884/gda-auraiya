import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { assetLoader } from '../core/AssetLoader.js';

const BASE_HUMAN_GLB = './models/characters/player_indian_male.glb';
const _axisX = new THREE.Vector3(1, 0, 0);
const _axisZ = new THREE.Vector3(0, 0, 1);
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _pq = new THREE.Quaternion();
const _outQ = new THREE.Quaternion();
const _rootQ = new THREE.Quaternion();

// Diverse Indian clothing tint palettes applied to cloned rigged human GLB materials
export const OUTFIT_PALETTES = [
  { name: 'Saffron Kurta', top: '#ea580c', bottom: '#f8fafc', shoe: '#451a03' },
  { name: 'Royal Blue', top: '#1d4ed8', bottom: '#1e293b', shoe: '#111827' },
  { name: 'Crimson Tunic', top: '#be123c', bottom: '#3f3f46', shoe: '#1c1917' },
  { name: 'White Kurta', top: '#f1f5f9', bottom: '#475569', shoe: '#292524' },
  { name: 'Teal Shirt', top: '#0f766e', bottom: '#1f2937', shoe: '#18181b' },
  { name: 'Mustard Shirt', top: '#ca8a04', bottom: '#27272a', shoe: '#1c1917' },
  { name: 'UP Police Khaki', top: '#a68b5b', bottom: '#8c7348', shoe: '#0f172a' },
  { name: 'Maroon Ethnic', top: '#7f1d1d', bottom: '#d6d3d1', shoe: '#292524' },
];

/**
 * Spawns realistic rigged 68-joint humanoid GLB characters cloned via SkeletonUtils
 * from the already-cached 0.84 MB Indian male GLB (zero extra network downloads!).
 * Applies diverse clothing palettes and exposes smooth model-space bone animation.
 */
export async function createRiggedHumanoid({ paletteIndex = 0, height = 1.74 } = {}) {
  const gltf = await assetLoader.loadGLB(BASE_HUMAN_GLB);
  const model = SkeletonUtils.clone(gltf.scene);
  const palette = OUTFIT_PALETTES[paletteIndex % OUTFIT_PALETTES.length];

  model.traverse((obj) => {
    if (obj.isMesh || obj.isSkinnedMesh) {
      obj.castShadow = false;
      obj.receiveShadow = true;
      if (obj.isSkinnedMesh) obj.frustumCulled = false;
      const mat = obj.material;
      if (mat && mat.name) {
        const mn = mat.name.toLowerCase();
        if (mn.includes('outfit_top')) {
          const m = mat.clone();
          m.color = new THREE.Color(palette.top);
          obj.material = m;
        } else if (mn.includes('outfit_bottom')) {
          const m = mat.clone();
          m.color = new THREE.Color(palette.bottom);
          obj.material = m;
        } else if (mn.includes('outfit_footwear')) {
          const m = mat.clone();
          m.color = new THREE.Color(palette.shoe);
          obj.material = m;
        }
      }
    }
  });

  const wrapper = new THREE.Group();
  wrapper.add(model);
  wrapper.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(wrapper);
  const size = box.getSize(new THREE.Vector3());
  const scale = size.y > 0.2 && size.y < 10 ? height / size.y : 1;
  model.scale.setScalar(scale);

  wrapper.updateMatrixWorld(true);
  const sb = new THREE.Box3().setFromObject(wrapper);
  if (Number.isFinite(sb.min.y)) {
    const c = sb.getCenter(new THREE.Vector3());
    model.position.x -= c.x;
    model.position.z -= c.z;
    model.position.y -= sb.min.y;
  }
  wrapper.updateMatrixWorld(true);

  const findBone = (prefix) => {
    let found = null;
    model.traverse((n) => {
      if (!found && n.isBone && n.name && n.name.startsWith(prefix)) found = n;
    });
    return found;
  };

  const bones = {
    spine: findBone('Spine_'),
    leftArm: findBone('LeftArm'),
    leftForeArm: findBone('LeftForeArm'),
    rightArm: findBone('RightArm'),
    rightForeArm: findBone('RightForeArm'),
    leftUpLeg: findBone('LeftUpLeg'),
    leftLeg: findBone('LeftLeg'),
    rightUpLeg: findBone('RightUpLeg'),
    rightLeg: findBone('RightLeg'),
  };

  const invRoot = wrapper.getWorldQuaternion(_rootQ).invert();
  const rest = {};
  for (const [k, b] of Object.entries(bones)) {
    if (!b) continue;
    const parentQ = b.parent
      ? b.parent.getWorldQuaternion(new THREE.Quaternion()).premultiply(invRoot)
      : new THREE.Quaternion();
    rest[k] = {
      localQ: b.quaternion.clone(),
      parentModelQ: parentQ.clone(),
      invParentModelQ: parentQ.clone().invert(),
    };
  }

  const applyBone = (k, ax, az = 0) => {
    const b = bones[k];
    const r = rest[k];
    if (!b || !r) return;
    _q1.setFromAxisAngle(_axisX, ax);
    if (az !== 0) {
      _q2.setFromAxisAngle(_axisZ, az);
      _q1.multiply(_q2);
    }
    _pq.copy(r.invParentModelQ).multiply(_q1).multiply(r.parentModelQ);
    _outQ.copy(_pq).multiply(r.localQ);
    b.quaternion.copy(_outQ);
  };

  // Start in relaxed arms-down stance (never T-pose!)
  const setPose = (mode, phase = 0) => {
    if (mode === 'walk') {
      const s = Math.sin(phase);
      applyBone('spine', 0.03, s * 0.03);
      applyBone('leftUpLeg', -s * 0.42, 0);
      applyBone('rightUpLeg', s * 0.42, 0);
      applyBone('leftLeg', Math.max(0, -s) * 0.42, 0);
      applyBone('rightLeg', Math.max(0, s) * 0.42, 0);
      applyBone('leftArm', s * 0.34, -0.22);
      applyBone('rightArm', -s * 0.34, 0.22);
      applyBone('leftForeArm', -0.26, 0);
      applyBone('rightForeArm', -0.26, 0);
    } else {
      const b = Math.sin(phase) * 0.025;
      applyBone('spine', b, 0);
      applyBone('leftUpLeg', 0, 0);
      applyBone('rightUpLeg', 0, 0);
      applyBone('leftLeg', 0, 0);
      applyBone('rightLeg', 0, 0);
      applyBone('leftArm', 0.04 + b, -0.22);
      applyBone('rightArm', -0.02 + b, 0.22);
      applyBone('leftForeArm', -0.16, 0);
      applyBone('rightForeArm', -0.16, 0);
    }
  };
  setPose('idle', 0);

  return { group: wrapper, setPose };
}
