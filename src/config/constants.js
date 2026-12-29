/**
 * Global configuration and geographical anchors for GTA Auraiya.
 * Origin sits near Subhash Chowk / NH-19 corridor in Auraiya, Uttar Pradesh, India.
 */
export const WORLD_ORIGIN = {
  lat: 26.4660,
  lon: 79.5125,
  name: 'Subhash Chowk, Auraiya',
  region: 'Uttar Pradesh, India',
};

/** Real regional reference coordinates for future chunk streaming (Milestone 4). */
export const AURAIYA_LANDMARKS = [
  { id: 'auraiya', name: 'Auraiya City', lat: 26.4660, lon: 79.5125, milestone: 1 },
  { id: 'dibiyapur', name: 'Dibiyapur', lat: 26.6258, lon: 79.5750, milestone: 4 },
  { id: 'phaphund', name: 'Phaphund', lat: 26.5973, lon: 79.4614, milestone: 4 },
  { id: 'babarpur', name: 'Babarpur Ajitmal', lat: 26.4694, lon: 79.3547, milestone: 4 },
  { id: 'muradganj', name: 'Muradganj', lat: 26.4301, lon: 79.4765, milestone: 4 },
  { id: 'yamuna', name: 'Yamuna River', lat: 26.4160, lon: 79.4500, milestone: 4 },
];

export const WORLD_BOUNDS = {
  halfSize: 160, // 320m x 320m starter playable city sector
  roadElevation: 0.02,
  sidewalkHeight: 0.16,
};

export const PLAYER_CONFIG = {
  capsuleHalfHeight: 0.48,
  capsuleRadius: 0.30,
  eyeHeight: 1.56,
  walkSpeed: 4.8,
  runSpeed: 8.6,
  jumpSpeed: 8.2,
  gravity: -22.0,
  turnSpeed: 12.0,
  stepHeight: 0.34,
  snapToGroundDistance: 0.38,
  coyoteTime: 0.14,
  spawn: { x: 14, y: 0.05, z: 22 }, // Facing Subhash Chowk & NH-19 corridor
};

export const CAMERA_CONFIG = {
  defaultDistance: 6.2,
  minDistance: 2.8,
  maxDistance: 10.5,
  targetHeightOffset: 1.48,
  minPitch: -0.35, // Looking slightly up
  maxPitch: 1.05,  // Looking down from above
  defaultPitch: 0.24,
  defaultYaw: Math.PI * 0.22,
  smoothing: 10.0,
  mouseSensitivity: 0.0026,
  touchSensitivity: 0.0055,
  collisionPadding: 0.32,
};

export const GRAPHICS_PRESETS = {
  low: {
    label: 'Low',
    maxPixelRatio: 1.0,
    shadowsEnabled: false,
    shadowMapSize: 512,
    fogDensity: 0.0052,
    fov: 65,
    antialias: false,
  },
  medium: {
    label: 'Medium',
    maxPixelRatio: 1.5,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    fogDensity: 0.0038,
    fov: 62,
    antialias: true,
  },
  high: {
    label: 'High',
    maxPixelRatio: 2.0,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    fogDensity: 0.0029,
    fov: 60,
    antialias: true,
  },
};

export const DEFAULT_SETTINGS = {
  graphics: 'medium',
  mouseSensitivity: 1.0,
  invertY: false,
  touchControls: 'auto', // 'auto' | 'on' | 'off'
  showFps: true,
  fov: 62,
};

export const STORAGE_KEYS = {
  settings: 'gta_auraiya_settings_v1',
  save: 'gta_auraiya_save_v1',
};

export const INITIAL_PLAYER_STATE = {
  wallet: 1500,
  zone: 'Subhash Chowk',
  milestone: 'Milestone 1',
};
