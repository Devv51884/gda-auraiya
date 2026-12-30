import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { assetLoader } from '../core/AssetLoader.js';

/**
 * Loads remaining non-drivable Google Drive NPC showcase assets (Police officer & NPC4).
 * Drivable cars, buses, and motorcycles are now spawned as live interactive Vehicle instances
 * via VehicleCatalog.js + Game.js (no duplicate static vehicle props!).
 */
export class GlbSceneManager {
  constructor(scene, physics) {
    this.scene = scene;
    this.physics = physics;
    this.group = new THREE.Group();
    this.group.name = 'drive_glb_npcs';
    this.scene.add(this.group);

    this.loadedAssets = [];
    this.failedAssets = [];
    this.animatedNpcs = [];
    this.phase = 0;
  }

  async loadAllProgressively() {
    const queue = [
      {
        id: 'police_officer',
        url: './models/npc/police_officer.glb',
        targetHeight: 1.78,
        x: 9.8, z: 8.6, ry: -2.4,
      },
      {
        id: 'npc_humanoid_4',
        url: './models/npc/npc_humanoid_4.glb',
        targetHeight: 1.74,
        x: 19.2, z: 19.5, ry: -2.8,
        rigged: true,
      },
    ];

    for (const item of queue) {
      try {
        const gltf = await assetLoader.loadGLB(item.url);
        const raw = item.rigged ? SkeletonUtils.clone(gltf.scene) : gltf.scene.clone(true);
        const holder = new THREE.Group();
        holder.name = `glb_${item.id}`;
        holder.add(raw);

        raw.traverse((obj) => {
          if (obj.isMesh || obj.isSkinnedMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            if (obj.isSkinnedMesh) obj.frustumCulled = false;
          }
        });

        holder.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(holder);
        const size = box.getSize(new THREE.Vector3());
        if (item.targetHeight && size.y > 0.05) raw.scale.setScalar(item.targetHeight / size.y);

        holder.updateMatrixWorld(true);
        const sBox = new THREE.Box3().setFromObject(holder);
        const sCenter = sBox.getCenter(new THREE.Vector3());
        raw.position.x -= sCenter.x;
        raw.position.z -= sCenter.z;
        raw.position.y -= sBox.min.y;

        holder.position.set(item.x, 0.16, item.z);
        holder.rotation.y = item.ry;
        this.group.add(holder);

        if (item.rigged) {
          let spine = null;
          raw.traverse((n) => {
            if (!spine && n.isBone && n.name && n.name.startsWith('Spine')) spine = n;
          });
          this.animatedNpcs.push({ spine, spineRestQ: spine ? spine.quaternion.clone() : null, phase: 0 });
        }
        this.loadedAssets.push(item.id);
      } catch (err) {
        console.warn(`[GlbSceneManager] Failed to load ${item.id}:`, err);
        this.failedAssets.push({ id: item.id, error: String(err?.message || err) });
      }
    }
  }

  update(dt) {
    this.phase += dt;
    for (let i = 0; i < this.animatedNpcs.length; i++) {
      const npc = this.animatedNpcs[i];
      if (npc.spine && npc.spineRestQ) {
        npc.spine.quaternion.copy(npc.spineRestQ);
        npc.spine.rotateX(Math.sin(this.phase * 1.8 + npc.phase) * 0.035);
      }
    }
  }

  getStats() {
    return {
      loaded: this.loadedAssets.length,
      failed: this.failedAssets.length,
      names: this.loadedAssets,
    };
  }
}
