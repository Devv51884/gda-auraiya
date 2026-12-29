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
  defaultDistance: 6.0,
  driveDistance: 8.6,
  minDistance: 2.6,
  maxDistance: 12.0,
  targetHeightOffset: 1.56,
  driveHeightOffset: 2.05,
  minPitch: -0.22, // Slight upward look without going under ground
  maxPitch: 1.05,  // Overhead view
  defaultPitch: 0.24,
  drivePitch: 0.27,
  defaultYaw: 0.0, // Behind player facing north (-Z) toward Subhash Chowk
  xzSmoothing: 11.0,
  ySmoothing: 9.0,
  jumpYSmoothing: 2.8, // Gentle vertical tracking during jumps
  driveAutoAlignSpeed: 2.8,
  driveAutoAlignDelay: 1.05, // Seconds after manual drag before gentle re-center
  mouseSensitivity: 0.0032,
  touchSensitivity: 0.0052,
  maxLookDelta: 85, // Clamp single-frame delta to prevent sudden snapping
  collisionPadding: 0.34,
};

export const VEHICLE_CONFIG = {
  spawn: { x: 22.5, y: 0.02, z: 5.0, heading: -Math.PI * 0.5 }, // South NH-19 lane facing West
  width: 1.92,
  height: 1.42,
  length: 4.38,
  wheelRadius: 0.36,
  wheelWidth: 0.26,
  wheelbase: 2.68,
  maxForwardSpeed: 24.0, // ~86 km/h
  maxReverseSpeed: 9.5,  // ~34 km/h
  acceleration: 12.0,
  reverseAcceleration: 8.5,
  brakeDecel: 20.0,
  handbrakeDecel: 26.0,
  coastDrag: 4.2,
  maxSteerAngle: 0.54, // radians (~31 deg)
  steerSpeed: 5.8,
  enterRadius: 4.4,
  stepHeight: 0.24,
  name: 'UP 79 GT',
};

export const PHYSICS_CONFIG = {
  fixedDt: 1 / 60,
  maxFrameDt: 0.1, // Cap raw frame delta to prevent spiral-of-death after tab switch
  maxSubSteps: 3,  // Allow up to 3 fixed steps at ~20 FPS for consistent driving speed
};

export const GRAPHICS_PRESETS = {
  low: {
    label: 'Low',
    maxPixelRatio: 0.9,
    shadowsEnabled: false,
    shadowMapSize: 0,
    envEnabled: false,
    fillLightEnabled: false,
    shadowMoveThreshold: 999,
    fogDensity: 0.0046,
    fov: 65,
    farPlane: 340,
  },
  medium: {
    label: 'Medium',
    maxPixelRatio: 1.25,
    shadowsEnabled: true,
    shadowMapSize: 512,
    envEnabled: false,
    fillLightEnabled: true,
    shadowMoveThreshold: 2.5,
    fogDensity: 0.0038,
    fov: 62,
    farPlane: 440,
  },
  high: {
    label: 'High',
    maxPixelRatio: 1.75,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    envEnabled: true,
    fillLightEnabled: true,
    shadowMoveThreshold: 1.5,
    fogDensity: 0.0029,
    fov: 60,
    farPlane: 520,
  },
};

export const DEFAULT_SETTINGS = {
  graphics: 'medium', // Overridden to 'low' on Android/mobile when no saved preference exists
  mouseSensitivity: 1.0,
  invertY: false,
  touchControls: 'auto', // 'auto' | 'on' | 'off'
  showFps: true,
  showPerfStats: false,
  fov: 62,
};

export const STORAGE_KEYS = {
  settings: 'gta_auraiya_settings_v2', // Bump once so Android devices receive LOW default
  save: 'gta_auraiya_save_v1',
};

export const INITIAL_PLAYER_STATE = {
  wallet: 1500,
  zone: 'Subhash Chowk',
  milestone: 'Milestone 2 Perf',
};
