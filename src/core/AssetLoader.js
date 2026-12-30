import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Shared GLB loader with promise caching, safe error fallback, and load telemetry.
 * Prevents duplicate network fetches and decoding on mobile WebGL (Adreno 710).
 */
class AssetLoaderService {
  constructor() {
    this.loader = new GLTFLoader();
    this.cache = new Map();
    this.stats = {
      loaded: 0,
      failed: 0,
      assets: {},
    };
  }

  loadGLB(url) {
    if (this.cache.has(url)) {
      return this.cache.get(url);
    }

    this.stats.assets[url] = { status: 'loading' };
    const t0 = performance.now();

    const promise = new Promise((resolve, reject) => {
      this.loader.load(
        url,
        (gltf) => {
          const ms = Math.round(performance.now() - t0);
          this.stats.loaded += 1;
          this.stats.assets[url] = {
            status: 'loaded',
            loadMs: ms,
            animations: gltf.animations?.length || 0,
          };
          resolve(gltf);
        },
        undefined,
        (err) => {
          this.stats.failed += 1;
          this.stats.assets[url] = {
            status: 'error',
            error: String(err?.message || err),
          };
          this.cache.delete(url);
          reject(err);
        }
      );
    });

    this.cache.set(url, promise);
    return promise;
  }

  getStats() {
    return this.stats;
  }
}

export const assetLoader = new AssetLoaderService();
