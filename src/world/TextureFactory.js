import * as THREE from 'three';
import { getPbrMaps } from './PbrTextures.js';

/**
 * Generates repeatable procedural PBR CanvasTextures for asphalt roads,
 * sidewalks, UP soil/grass terrain, Indian plaster/brick facades,
 * shopfront signage, and NH-19 highway gantries.
 */
export class TextureFactory {
  constructor(maxAnisotropy = 4) {
    this.maxAnisotropy = maxAnisotropy;
    this.cache = new Map();
  }

  _configure(tex, repeatX = 1, repeatY = 1, isSRGB = true) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = this.maxAnisotropy;
    tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  _seededNoise(ctx, w, h, seed, alpha = 0.08) {
    let s = seed >>> 0;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const count = Math.floor((w * h) / 14);
    for (let i = 0; i < count; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const sz = rand() < 0.8 ? 1.5 : 3;
      const shade = rand() < 0.5 ? 0 : 255;
      ctx.fillStyle = `rgba(${shade},${shade},${shade},${alpha * rand()})`;
      ctx.fillRect(x, y, sz, sz);
    }
  }

  getGroundMaterial() {
    if (this.cache.has('ground')) return this.cache.get('ground');

    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    // Warm dry North Indian plains soil + grassy patches
    ctx.fillStyle = '#7e7d5a';
    ctx.fillRect(0, 0, size, size);

    let s = 4219;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < 240; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 14 + rand() * 44;
      const palette = ['#6f754d', '#8c835c', '#6a6e46', '#9a8c67', '#5f6841'];
      ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
      ctx.globalAlpha = 0.28 + rand() * 0.25;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    this._seededNoise(ctx, size, size, 108, 0.14);

    const map = this._configure(new THREE.CanvasTexture(canvas), 26, 26, true);
    const pbr = getPbrMaps('dirt', { color: '#7e7d5a', size: 128, rx: 26, ry: 26, seed: 108 });
    const mat = new THREE.MeshStandardMaterial({
      map,
      normalMap: pbr.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: pbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
    });
    this.cache.set('ground', mat);
    return mat;
  }

  getAsphaltMaterial(repeatX = 1, repeatY = 1) {
    const key = `asphalt_${repeatX}_${repeatY}`;
    if (this.cache.has(key)) return this.cache.get(key);

    if (!this.cache.has('asphalt_base')) {
      const size = 512;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#383d46';
      ctx.fillRect(0, 0, size, size);

      // Subtle tire wear bands
      const grad = ctx.createLinearGradient(0, 0, size, 0);
      grad.addColorStop(0.0, 'rgba(18,20,24,0.22)');
      grad.addColorStop(0.25, 'rgba(72,76,84,0.14)');
      grad.addColorStop(0.5, 'rgba(20,22,26,0.16)');
      grad.addColorStop(0.75, 'rgba(72,76,84,0.14)');
      grad.addColorStop(1.0, 'rgba(18,20,24,0.22)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      // Aggregate speckles + micro cracks
      this._seededNoise(ctx, size, size, 991, 0.14);
      ctx.strokeStyle = 'rgba(15,17,20,0.28)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        let x = 40 + i * 78;
        let y = 0;
        ctx.moveTo(x, y);
        while (y < size) {
          y += 28;
          x += ((i * 17 + y) % 13) - 6;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      this.cache.set('asphalt_base', canvas);
    }

    const baseCanvas = this.cache.get('asphalt_base');
    const map = this._configure(new THREE.CanvasTexture(baseCanvas), repeatX, repeatY, true);
    const pbr = getPbrMaps('asphalt', { color: '#383d46', size: 128, rx: repeatX, ry: repeatY, seed: 44 });
    const mat = new THREE.MeshStandardMaterial({
      map,
      normalMap: pbr.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: pbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.cache.set(key, mat);
    return mat;
  }

  getSidewalkMaterial(repeatX = 1, repeatY = 1) {
    const key = `sidewalk_${repeatX}_${repeatY}`;
    if (this.cache.has(key)) return this.cache.get(key);

    if (!this.cache.has('sidewalk_base')) {
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#b4aea3';
      ctx.fillRect(0, 0, size, size);

      // Interlocking concrete paver grid
      const tiles = 4;
      const step = size / tiles;
      for (let gx = 0; gx < tiles; gx++) {
        for (let gy = 0; gy < tiles; gy++) {
          const tint = ((gx + gy) % 2 === 0 ? 6 : -5);
          const v = 172 + tint;
          ctx.fillStyle = `rgb(${v + 4}, ${v}, ${v - 8})`;
          ctx.fillRect(gx * step + 2, gy * step + 2, step - 4, step - 4);
        }
      }
      ctx.strokeStyle = 'rgba(70,66,58,0.32)';
      ctx.lineWidth = 2;
      for (let i = 0; i <= tiles; i++) {
        ctx.beginPath();
        ctx.moveTo(i * step, 0);
        ctx.lineTo(i * step, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i * step);
        ctx.lineTo(size, i * step);
        ctx.stroke();
      }
      this._seededNoise(ctx, size, size, 307, 0.10);
      this.cache.set('sidewalk_base', canvas);
    }

    const baseCanvas = this.cache.get('sidewalk_base');
    const map = this._configure(new THREE.CanvasTexture(baseCanvas), repeatX, repeatY, true);
    const pbr = getPbrMaps('paver', { color: '#b4aea3', size: 128, rx: repeatX, ry: repeatY, seed: 307 });
    const mat = new THREE.MeshStandardMaterial({
      map,
      normalMap: pbr.normalMap,
      normalScale: new THREE.Vector2(0.26, 0.26),
      roughnessMap: pbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
    });
    this.cache.set(key, mat);
    return mat;
  }

  getFacadeMaterial(paletteHex, floors = 3, hasShopGround = true, seed = 1) {
    const key = `facade_${paletteHex}_${floors}_${hasShopGround}_${seed}`;
    if (this.cache.has(key)) return this.cache.get(key);

    const w = 256;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = paletteHex;
    ctx.fillRect(0, 0, w, h);

    // Subtle plaster weathering vertical bands
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, 'rgba(35,28,22,0.18)');
    grad.addColorStop(0.15, 'rgba(255,255,255,0.06)');
    grad.addColorStop(0.82, 'rgba(0,0,0,0.06)');
    grad.addColorStop(1.0, 'rgba(42,34,26,0.28)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const floorH = h / Math.max(floors, 1);

    // Horizontal cornices / slab ledges
    for (let f = 0; f < floors; f++) {
      const y = h - f * floorH;
      ctx.fillStyle = 'rgba(255,250,240,0.24)';
      ctx.fillRect(0, y - floorH, w, 5);
      ctx.fillStyle = 'rgba(30,24,18,0.22)';
      ctx.fillRect(0, y - floorH + 5, w, 4);

      if (f === 0 && hasShopGround) {
        // Ground-floor Indian market rolling shutters + colored shop fascia band
        const fasciaColors = ['#991b1b', '#0f5c4d', '#1e3a8a', '#9a3412', '#3f3f46'];
        ctx.fillStyle = fasciaColors[seed % fasciaColors.length];
        ctx.fillRect(4, y - floorH + 9, w - 8, 12);
        ctx.fillStyle = 'rgba(255,248,220,0.45)';
        ctx.fillRect(16, y - floorH + 13, w - 32, 3);

        const bays = 3;
        const bayW = w / bays;
        for (let b = 0; b < bays; b++) {
          const sx = b * bayW + 10;
          const sw = bayW - 20;
          const sh = floorH * 0.64;
          const sy = y - sh;
          ctx.fillStyle = (b + seed) % 3 === 0 ? '#2b3948' : (b + seed) % 3 === 1 ? '#47525e' : '#35443a';
          ctx.fillRect(sx, sy, sw, sh);
          ctx.strokeStyle = 'rgba(0,0,0,0.34)';
          ctx.lineWidth = 1.5;
          for (let ry = sy + 6; ry < y; ry += 6) {
            ctx.beginPath();
            ctx.moveTo(sx, ry);
            ctx.lineTo(sx + sw, ry);
            ctx.stroke();
          }
          // Shutter lock strip & header shadow
          ctx.fillStyle = 'rgba(245,158,11,0.35)';
          ctx.fillRect(sx + sw * 0.5 - 6, y - 10, 12, 4);
          ctx.fillStyle = 'rgba(0,0,0,0.4)';
          ctx.fillRect(sx - 2, sy - 4, sw + 4, 6);
        }
      } else if (f === 0 && !hasShopGround) {
        // Ground-floor UP residential entrance door + flanking barred windows + plinth
        ctx.fillStyle = 'rgba(72,62,50,0.45)';
        ctx.fillRect(0, y - 8, w, 8);
        const dx = w * 0.5 - 22;
        const dw = 44;
        const dh = floorH * 0.72;
        const dy = y - dh;
        ctx.fillStyle = '#4a3222';
        ctx.fillRect(dx - 4, dy - 4, dw + 8, dh + 4);
        ctx.fillStyle = '#6b4226';
        ctx.fillRect(dx, dy, dw, dh);
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(dx + dw * 0.5, dy);
        ctx.lineTo(dx + dw * 0.5, y);
        ctx.stroke();
        // Door lintel chhajja
        ctx.fillStyle = 'rgba(235,228,214,0.85)';
        ctx.fillRect(dx - 10, dy - 9, dw + 20, 6);

        // Two ground-floor barred residential windows
        for (const wx of [24, w - 66]) {
          const wy = y - floorH * 0.66;
          const ww = 42;
          const wh = floorH * 0.4;
          ctx.fillStyle = '#3a3430';
          ctx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
          ctx.fillStyle = '#263a4d';
          ctx.fillRect(wx, wy, ww, wh);
          ctx.fillStyle = 'rgba(220,225,230,0.4)';
          ctx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
          ctx.fillRect(wx, wy + wh * 0.5 - 1, ww, 2);
          ctx.fillStyle = 'rgba(240,234,224,0.75)';
          ctx.fillRect(wx - 5, wy + wh + 2, ww + 10, 4);
        }
      } else {
        // Upper floor recessed windows & grill bars (+ subtle balcony rail on middle floor)
        const cols = 3;
        const colW = w / cols;
        for (let c = 0; c < cols; c++) {
          const wx = c * colW + 22;
          const wy = y - floorH * 0.72;
          const ww = colW - 44;
          const wh = floorH * 0.44;
          ctx.fillStyle = '#3a3430';
          ctx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
          const wGrad = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
          wGrad.addColorStop(0, '#2a3d52');
          wGrad.addColorStop(0.5, '#3e5e7a');
          wGrad.addColorStop(1, '#1d2834');
          ctx.fillStyle = wGrad;
          ctx.fillRect(wx, wy, ww, wh);
          ctx.fillStyle = 'rgba(220,225,230,0.38)';
          ctx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
          ctx.fillRect(wx, wy + wh * 0.5 - 1, ww, 2);
          ctx.fillStyle = 'rgba(240,234,224,0.72)';
          ctx.fillRect(wx - 5, wy + wh + 2, ww + 10, 4);
        }
        if (f === 1 && floors >= 2 && seed % 2 === 0) {
          ctx.fillStyle = 'rgba(30,41,59,0.55)';
          ctx.fillRect(14, y - 16, w - 28, 3);
          for (let bx = 18; bx < w - 16; bx += 14) {
            ctx.fillRect(bx, y - 16, 2, 16);
          }
        }
      }
    }

    this._seededNoise(ctx, w, h, seed * 73 + 11, 0.11);

    const map = this._configure(new THREE.CanvasTexture(canvas), 1, 1, true);
    const pbr = getPbrMaps(hasShopGround ? 'facade_shop' : 'facade_res', { color: paletteHex, size: 128, seed });
    const mat = new THREE.MeshStandardMaterial({
      map,
      normalMap: pbr.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: pbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
    });
    this.cache.set(key, mat);
    return mat;
  }

  getSignboardMaterial(text, subText, bgHex = '#9e2a2b', fgHex = '#fff8e7') {
    const key = `sign_${text}_${bgHex}`;
    if (this.cache.has(key)) return this.cache.get(key);

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = fgHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 112);

    ctx.fillStyle = fgHex;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 44px "Rajdhani", "Inter", sans-serif';
    ctx.fillText(text, 256, subText ? 49 : 66);

    if (subText) {
      ctx.font = '600 22px "Inter", sans-serif';
      ctx.fillStyle = 'rgba(255,248,231,0.88)';
      ctx.fillText(subText, 256, 89);
    }

    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = this.maxAnisotropy;
    const mat = new THREE.MeshStandardMaterial({
      map,
      roughness: 0.45,
      metalness: 0.1,
    });
    this.cache.set(key, mat);
    return mat;
  }

  getHighwayGantryMaterial(leftText, rightText, centerTitle) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    // Authentic Indian NH green highway signage
    ctx.fillStyle = '#0d6844';
    ctx.fillRect(0, 0, 1024, 256);
    ctx.strokeStyle = '#f4f6f4';
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, 1000, 232);

    ctx.fillStyle = '#f8faf8';
    ctx.textAlign = 'center';
    ctx.font = 'bold 46px "Rajdhani", "Inter", sans-serif';
    ctx.fillText(centerTitle, 512, 68);

    ctx.font = 'bold 54px "Rajdhani", "Inter", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(leftText, 48, 168);

    ctx.textAlign = 'right';
    ctx.fillText(rightText, 976, 168);

    // Center NH-19 shield badge
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(442, 128, 140, 74);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 4;
    ctx.strokeRect(442, 128, 140, 74);
    ctx.fillStyle = '#111827';
    ctx.textAlign = 'center';
    ctx.font = 'bold 40px "Rajdhani", sans-serif';
    ctx.fillText('NH-19', 512, 179);

    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = this.maxAnisotropy;
    return new THREE.MeshStandardMaterial({
      map,
      roughness: 0.35,
      metalness: 0.12,
    });
  }
}
