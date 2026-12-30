import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { assetLoader } from '../core/AssetLoader.js';

/**
 * Progressively streams optimized Google Drive GLB vehicles and NPCs into Subhash Chowk
 * and along the NH-19 corridor one asset at a time so mobile WebGL RAM stays safe.
 * Note: No auto-rickshaw GLB exists in the Drive folder; autos remain procedural in TrafficManager.
 */
export class GlbSceneManager {
  constructor(scene, physics) {
    this.scene = scene;
    this.physics = physics;
    this.group = new THREE.Group();
    this.group.name = 'drive_glb_world_assets';
    this.scene.add(this.group);

    this.loadedAssets = [];
    this.failedAssets = [];
    this.animatedNpcs = [];
    this.phase = 0;
  }

  async loadAllProgressively() {
    const queue = [
      {
        id: 'suzuki_gsxr750',
        category: 'motorcycle',
        url: './models/vehicles/motorcycles/suzuki_gsxr750.glb',
        targetLength: 2.1,
        x: 11.2, z: 18.8, ry: 0.35,
        collide: { w: 0.85, h: 1.2, d: 2.1 },
      },
      {
        id: 'police_officer',
        category: 'npc',
        url: './models/npc/police_officer.glb',
        targetHeight: 1.78,
        x: 9.8, z: 8.6, ry: -2.4,
        collide: { w: 0.65, h: 1.8, d: 0.65 },
      },
      {
        id: 'indian_blue_bus',
        category: 'bus',
        url: './models/vehicles/buses/indian_blue_bus.glb',
        targetLength: 9.2,
        x: 34.0, z: 10.6, ry: -Math.PI * 0.5,
        collide: { w: 2.6, h: 3.1, d: 9.2 },
      },
      {
        id: 'town_bus',
        category: 'bus',
        url: './models/vehicles/buses/town_bus.glb',
        targetLength: 9.5,
        x: -36.0, z: -10.8, ry: Math.PI * 0.5,
        collide: { w: 2.6, h: 3.0, d: 9.5 },
      },
      {
        id: 'maruti_alto800',
        category: 'car',
        url: './models/vehicles/cars/maruti_alto800.glb',
        targetLength: 3.55,
        x: -22.0, z: 10.2, ry: Math.PI * 0.5,
        collide: { w: 1.7, h: 1.5, d: 3.55 },
      },
      {
        id: 'npc_humanoid_4',
        category: 'npc',
        url: './models/npc/npc_humanoid_4.glb',
        targetHeight: 1.74,
        x: 19.2, z: 19.5, ry: -2.8,
        rigged: true,
        collide: { w: 0.65, h: 1.75, d: 0.65 },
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
        let scale = 1;
        if (item.targetHeight && size.y > 0.05) {
          scale = item.targetHeight / size.y;
        } else if (item.targetLength) {
          const maxHoriz = Math.max(size.x, size.z);
          if (maxHoriz > 0.05) scale = item.targetLength / maxHoriz;
        }
        raw.scale.setScalar(scale);

        // If a vehicle is wider than long in raw local axes (X > Z), rotate 90° so length aligns with Z
        if (!item.targetHeight && size.x > size.z * 1.35) {
          raw.rotation.y = Math.PI * 0.5;
        }

        holder.updateMatrixWorld(true);
        const sBox = new THREE.Box3().setFromObject(holder);
        const sCenter = sBox.getCenter(new THREE.Vector3());
        raw.position.x -= sCenter.x;
        raw.position.z -= sCenter.z;
        raw.position.y -= sBox.min.y;

        holder.position.set(item.x, item.category === 'npc' ? 0.08 : 0.0, item.z);
        holder.rotation.y = item.ry;
        this.group.add(holder);

        if (item.collide && this.physics) {
          this.physics.addStaticBox({
            x: item.x,
            y: item.collide.h * 0.5,
            z: item.z,
            w: item.collide.w,
            h: item.collide.h,
            d: item.collide.d,
            ry: item.ry,
          });
        }

        if (item.rigged) {
          const spine = this._findBone(raw, 'Spine');
          this.animatedNpcs.push({
            holder,
            spine,
            spineRestQ: spine ? spine.quaternion.clone() : null,
            phase: Math.random() * Math.PI * 2,
          });
        }

        this.loadedAssets.push(item.id);
      } catch (err) {
        console.warn(`[GlbSceneManager] Failed to load ${item.id}:`, err);
        this.failedAssets.push({ id: item.id, error: String(err?.message || err) });
      }
    }
  }

  _findBone(rootObj, prefix) {
    let found = null;
    rootObj.traverse((n) => {
      if (!found && n.isBone && n.name && n.name.startsWith(prefix)) found = n;
    });
    return found;
  }

  update(dt) {
    this.phase += dt;
    for (let i = 0; i < this.animatedNpcs.length; i++) {
      const npc = this.animatedNpcs[i];
      if (npc.spine && npc.spineRestQ) {
        const sway = Math.sin(this.phase * 1.8 + npc.phase) * 0.035;
        npc.spine.quaternion.copy(npc.spineRestQ);
        npc.spine.rotateX(sway);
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
