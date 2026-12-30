import * as THREE from 'three';

/**
 * Procedural PBR texture engine generating tileable fBM value noise,
 * albedo (sRGB), Sobel tangent-space normal maps, and roughness maps.
 * All maps are cached per key to keep GPU memory low on Adreno 710.
 */
const _cache = new Map();

function _hash2(ix, iy, period, seed) {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function _smooth(t) {
  return t * t * (3 - 2 * t);
}

/** Tileable 2D value noise in [0, 1]. */
function _valueNoise(u, v, freq, seed) {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = _smooth(x - ix);
  const fy = _smooth(y - iy);
  const a = _hash2(ix, iy, freq, seed);
  const b = _hash2(ix + 1, iy, freq, seed);
  const c = _hash2(ix, iy + 1, freq, seed);
  const d = _hash2(ix + 1, iy + 1, freq, seed);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}

/** Tileable 4-octave fractal Brownian motion in [0, 1]. */
export function fbmTileable(u, v, baseFreq = 4, octaves = 4, seed = 1) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let o = 0; o < octaves; o++) {
    sum += _valueNoise(u, v, freq, seed + o * 31) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function _clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function _hexToRgb(hex) {
  const c = new THREE.Color(hex);
  return [c.r * 255, c.g * 255, c.b * 255];
}

function _makeNormalTexture(heightField, size, strength, rx, ry) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const at = (x, y) => heightField[(((y % size) + size) % size) * size + (((x % size) + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Sobel filter for smooth, crisp tangent-space normals
      const tl = at(x - 1, y - 1);
      const l = at(x - 1, y);
      const bl = at(x - 1, y + 1);
      const t = at(x, y - 1);
      const b = at(x, y + 1);
      const tr = at(x + 1, y - 1);
      const r = at(x + 1, y);
      const br = at(x + 1, y + 1);
      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      const idx = (y * size + x) * 4;
      d[idx] = _clampByte((nx * invLen * 0.5 + 0.5) * 255);
      d[idx + 1] = _clampByte((ny * invLen * 0.5 + 0.5) * 255);
      d[idx + 2] = _clampByte((nz * invLen * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function _makeGrayTexture(field, size, rx, ry) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < size * size; i++) {
    const g = _clampByte(field[i] * 255);
    const idx = i * 4;
    d[idx] = g;
    d[idx + 1] = g;
    d[idx + 2] = g;
    d[idx + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function _makeColorTexture(rgbBytes, size, rx, ry) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  img.data.set(rgbBytes);
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates and caches a complete PBR texture triad { map, normalMap, roughnessMap }.
 * Supported kinds: plaster, asphalt, concrete, marble, brick, paver, dirt, lawn,
 * sandstone, metal_ribbed, facade_shop, facade_res.
 */
export function getPbrMaps(kind, opts = {}) {
  const {
    color = '#d8d0c2',
    accent = '#9a3412',
    size = 128,
    rx = 1,
    ry = 1,
    seed = 7,
    normalStrength = 1.8,
  } = opts;
  const key = `${kind}|${color}|${accent}|${size}|${rx}|${ry}|${seed}`;
  if (_cache.has(key)) return _cache.get(key);

  const count = size * size;
  const albedo = new Uint8ClampedArray(count * 4);
  const height = new Float32Array(count);
  const rough = new Float32Array(count);
  const [br, bg, bb] = _hexToRgb(color);
  const [ar, ag, ab] = _hexToRgb(accent);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = y * size + x;
      const p = i * 4;
      const n1 = fbmTileable(u, v, 4, 4, seed);
      const n2 = fbmTileable(u, v, 16, 2, seed + 19);
      let r = br;
      let g = bg;
      let b = bb;
      let h = n1 * 0.65 + n2 * 0.35;
      let rg = 0.85;

      if (kind === 'asphalt') {
        const wear = Math.sin(u * Math.PI * 2) * 0.04 + 0.02;
        const speck = (n2 - 0.5) * 26;
        const mult = 0.88 + n1 * 0.18 + wear;
        r = br * mult + speck;
        g = bg * mult + speck;
        b = bb * mult + speck;
        h = 0.5 + (n2 - 0.5) * 0.18;
        rg = THREE.MathUtils.clamp(0.92 + n1 * 0.07, 0.88, 0.99);
      } else if (kind === 'concrete') {
        const seamX = (x % Math.floor(size / 2)) < 2 ? -0.14 : 0;
        const seamY = (y % Math.floor(size / 4)) < 2 ? -0.09 : 0;
        const streak = fbmTileable(u * 4, v * 0.5, 4, 3, seed + 13) * 0.08;
        const mult = 0.94 + (n1 - 0.5) * 0.14 - streak + seamX * 0.5 + seamY * 0.4;
        r = br * mult + (n2 - 0.5) * 8;
        g = bg * mult + (n2 - 0.5) * 8;
        b = bb * mult + (n2 - 0.5) * 7;
        h = 0.52 + (n1 - 0.5) * 0.14 + (n2 - 0.5) * 0.1 + seamX + seamY;
        rg = THREE.MathUtils.clamp(0.88 + (1 - n1) * 0.1, 0.82, 0.98);
      } else if (kind === 'marble') {
        const cell = size / 4;
        const gx = x % cell;
        const gy = y % cell;
        const joint = gx < 2 || gy < 2;
        const dx = Math.min(gx, cell - gx);
        const dy = Math.min(gy, cell - gy);
        const diamond = dx + dy < cell * 0.14;
        const vein = Math.sin((u * 3.5 + v * 2.2 + n1 * 1.8) * Math.PI * 2) * 0.5 + 0.5;
        if (diamond) {
          r = 52; g = 58; b = 68;
          h = 0.52; rg = 0.24;
        } else if (joint) {
          r = 128; g = 124; b = 118;
          h = 0.2; rg = 0.85;
        } else {
          const vm = vein > 0.82 ? 0.84 : 0.94 + n1 * 0.09;
          r = br * vm; g = bg * vm; b = bb * vm;
          h = 0.62 + n2 * 0.05; rg = THREE.MathUtils.clamp(0.22 + (1 - vein) * 0.18, 0.15, 0.45);
        }
      } else if (kind === 'brick') {
        const rows = 8;
        const cols = 4;
        const row = Math.floor(v * rows);
        const ryFrac = (v * rows) - row;
        const uOff = u + (row % 2) * (0.5 / cols);
        const col = Math.floor(uOff * cols);
        const rxFrac = (uOff * cols) - col;
        const mortar = ryFrac < 0.12 || rxFrac < 0.07;
        if (mortar) {
          r = 165 + n2 * 22; g = 158 + n2 * 20; b = 148 + n2 * 18;
          h = 0.15 + n2 * 0.1;
          rg = 0.96;
        } else {
          const tint = 0.78 + _hash2(col, row, 16, seed) * 0.34;
          r = br * tint + (n1 - 0.5) * 26;
          g = bg * tint + (n1 - 0.5) * 18;
          b = bb * tint + (n1 - 0.5) * 16;
          h = 0.68 + n2 * 0.24;
          rg = THREE.MathUtils.clamp(0.84 + n2 * 0.12, 0.72, 0.98);
        }
      } else if (kind === 'paver') {
        const cells = 8;
        const row = Math.floor(v * cells);
        const col = Math.floor(u * cells);
        const fx = (u * cells) - col;
        const fy = (v * cells) - row;
        const joint = fx < 0.045 || fx > 0.955 || fy < 0.045 || fy > 0.955;
        if (joint) {
          r = 132; g = 128; b = 120; h = 0.38; rg = 0.96;
        } else {
          const tint = ((row + col) % 2 === 0 ? 1.03 : 0.95) + (n1 - 0.5) * 0.1;
          r = br * tint; g = bg * tint; b = bb * tint;
          h = 0.56 + n2 * 0.06;
          rg = THREE.MathUtils.clamp(0.90 + n1 * 0.08, 0.85, 0.98);
        }
      } else if (kind === 'dirt') {
        const pebble = n2 > 0.84 ? 0.1 : 0;
        const mult = 0.90 + (n1 - 0.5) * 0.2 + pebble;
        r = br * mult; g = bg * mult * 0.98; b = bb * mult * 0.96;
        h = 0.5 + (n1 - 0.5) * 0.14 + (n2 - 0.5) * 0.1;
        rg = THREE.MathUtils.clamp(0.95 + (1 - n2) * 0.04, 0.92, 1.0);
      } else if (kind === 'lawn') {
        const patch = n1 > 0.55 ? 1.12 : 0.84;
        r = br * patch + (n2 - 0.5) * 18;
        g = bg * patch + (n2 - 0.5) * 28;
        b = bb * patch + (n2 - 0.5) * 12;
        h = n1 * 0.45 + n2 * 0.55;
        rg = THREE.MathUtils.clamp(0.86 + n2 * 0.12, 0.76, 0.98);
      } else if (kind === 'sandstone') {
        const band = Math.sin(v * Math.PI * 10 + n1 * 1.2) * 0.06;
        const seam = (y % Math.floor(size / 4)) < 2 ? -0.22 : 0;
        const mult = 0.90 + (n1 - 0.5) * 0.22 + band + seam * 0.5;
        r = br * mult; g = bg * mult; b = bb * mult;
        h = 0.55 + n2 * 0.28 + seam;
        rg = THREE.MathUtils.clamp(0.78 + n1 * 0.18, 0.62, 0.96);
      } else if (kind === 'metal_ribbed') {
        const rib = Math.sin(u * Math.PI * 24) * 0.5 + 0.5;
        const mult = 0.76 + rib * 0.28 + (n1 - 0.5) * 0.14;
        r = br * mult; g = bg * mult; b = bb * mult;
        h = rib * 0.8 + n2 * 0.12;
        rg = THREE.MathUtils.clamp(0.32 + (1 - rib) * 0.22 + n1 * 0.12, 0.22, 0.62);
      } else if (kind === 'facade_shop' || kind === 'facade_res') {
        // Multi-storey PBR Indian facade with recessed windows, raised slab ledges, glossy glass & rolling shutters
        const floors = kind === 'facade_shop' ? 3 : 3;
        const fy = ((1 - v) * floors) % 1;
        const floorIdx = Math.floor((1 - v) * floors);
        const fx = (u * 3) % 1;
        const isLedge = fy > 0.90;
        const damp = v > 0.86 ? 0.78 : v < 0.08 ? 0.84 : 1.0;

        if (isLedge) {
          r = 212 * damp; g = 202 * damp; b = 186 * damp;
          h = 0.92; rg = 0.82;
        } else if (floorIdx === 0 && kind === 'facade_shop') {
          if (fy > 0.72 && fy <= 0.90) {
            // Shop signage fascia band
            r = ar; g = ag; b = ab;
            h = 0.82; rg = 0.48;
          } else if (fx > 0.10 && fx < 0.90 && fy < 0.70) {
            // Corrugated steel rolling shutter
            const slat = Math.sin(fy * Math.PI * 28) * 0.5 + 0.5;
            r = (66 + slat * 26); g = (76 + slat * 26); b = (88 + slat * 28);
            h = 0.26 + slat * 0.12; rg = 0.42 + (1 - slat) * 0.18;
          } else {
            const mult = (0.9 + (n1 - 0.5) * 0.18) * damp;
            r = br * mult; g = bg * mult; b = bb * mult;
            h = 0.62 + n2 * 0.1; rg = 0.88;
          }
        } else {
          // Upper floors: recessed reflective glass windows with dark frames & chhajja sill
          const inWin = fx > 0.22 && fx < 0.78 && fy > 0.24 && fy < 0.74;
          const isFrame = fx > 0.19 && fx < 0.81 && fy > 0.20 && fy < 0.78 && !inWin;
          const isChhajja = fx > 0.16 && fx < 0.84 && fy >= 0.74 && fy <= 0.82;
          if (isChhajja) {
            r = 224; g = 216; b = 202; h = 0.95; rg = 0.80;
          } else if (inWin) {
            const crossBar = Math.abs(fx - 0.5) < 0.025 || Math.abs(fy - 0.49) < 0.025;
            if (crossBar) {
              r = 45; g = 52; b = 60; h = 0.35; rg = 0.55;
            } else {
              const ref = 0.75 + (1 - fy) * 0.4;
              r = 32 * ref; g = 58 * ref; b = 78 * ref;
              h = 0.08; rg = 0.12; // Smooth reflective glass!
            }
          } else if (isFrame) {
            r = 236; g = 230; b = 220; h = 0.78; rg = 0.70;
          } else {
            const streak = fbmTileable(u * 4, v, 4, 2, seed + 41) * 0.09;
            const mult = (0.93 + (n1 - 0.5) * 0.16 - streak) * damp;
            r = br * mult + (n2 - 0.5) * 10;
            g = bg * mult + (n2 - 0.5) * 10;
            b = bb * mult + (n2 - 0.5) * 10;
            h = 0.62 + n1 * 0.08 + n2 * 0.06;
            rg = THREE.MathUtils.clamp(0.84 + n1 * 0.12, 0.72, 0.96);
          }
        }
      } else {
        // Default: weathered Indian plaster / stucco with fBM noise & vertical rain streaks
        const streak = fbmTileable(u * 5, v * 0.6, 4, 3, seed + 17) * 0.14;
        const mult = 0.90 + (n1 - 0.5) * 0.24 - streak;
        r = br * mult + (n2 - 0.5) * 12;
        g = bg * mult + (n2 - 0.5) * 12;
        b = bb * mult + (n2 - 0.5) * 12;
        h = 0.5 + (n1 - 0.5) * 0.42 + (n2 - 0.5) * 0.26;
        rg = THREE.MathUtils.clamp(0.80 + (1 - n1) * 0.18, 0.62, 0.98);
      }

      albedo[p] = _clampByte(r);
      albedo[p + 1] = _clampByte(g);
      albedo[p + 2] = _clampByte(b);
      albedo[p + 3] = 255;
      height[i] = h;
      rough[i] = rg;
    }
  }

  const maps = {
    map: _makeColorTexture(albedo, size, rx, ry),
    normalMap: _makeNormalTexture(height, size, normalStrength, rx, ry),
    roughnessMap: _makeGrayTexture(rough, size, rx, ry),
  };
  _cache.set(key, maps);
  return maps;
}

/** Convenience helper returning a MeshStandardMaterial wired with albedo, normal, and roughness maps. */
export function makePbrMaterial(kind, opts = {}) {
  const {
    metalness = 0.0,
    roughness = 1.0, // Multiplied by roughnessMap! Keep 1.0 so map drives actual PBR roughness.
    normalScale = 0.85,
    side = THREE.FrontSide,
    transparent = false,
    opacity = 1.0,
    polygonOffset = false,
    polygonOffsetFactor = 0,
  } = opts;
  const maps = getPbrMaps(kind, opts);
  return new THREE.MeshStandardMaterial({
    map: maps.map,
    normalMap: maps.normalMap,
    normalScale: new THREE.Vector2(normalScale, normalScale),
    roughnessMap: maps.roughnessMap,
    roughness,
    metalness,
    side,
    transparent,
    opacity,
    polygonOffset,
    polygonOffsetFactor,
  });
}
