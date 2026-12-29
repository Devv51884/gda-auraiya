import * as THREE from 'three';
import { GRAPHICS_PRESETS } from '../config/constants.js';

/**
 * Manages the Three.js renderer, lighting rig, procedural sky dome,
 * atmospheric fog, environment reflections, and live graphics quality presets.
 */
export class SceneManager {
  constructor(canvas, settings) {
    this.canvas = canvas;
    this.settings = settings;

    const preset = this.getPreset();
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#c8d9e8');
    this.fog = new THREE.FogExp2('#cfdbe6', preset.fogDensity);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(
      this.settings.get('fov') || preset.fov,
      window.innerWidth / Math.max(window.innerHeight, 1),
      0.15,
      550
    );

    this.sunDirection = new THREE.Vector3(0.58, 0.44, 0.68).normalize();
    this.setupSkyAndEnvironment();
    this.setupLights(preset);
    this.applyGraphicsPreset(this.settings.get('graphics'), this.settings.get('fov'));
    this.resize();

    this.onResize = () => this.resize();
    window.addEventListener('resize', this.onResize);
  }

  getPreset() {
    const key = this.settings.get('graphics') || 'medium';
    return GRAPHICS_PRESETS[key] || GRAPHICS_PRESETS.medium;
  }

  setupSkyAndEnvironment() {
    // Procedural golden late-afternoon North Indian sky dome
    const skyGeo = new THREE.SphereGeometry(380, 32, 18);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color('#2c63a6') },
        uMidColor: { value: new THREE.Color('#86b2d8') },
        uHorizonColor: { value: new THREE.Color('#ead9c5') },
        uGroundColor: { value: new THREE.Color('#b6a58e') },
        uSunDir: { value: this.sunDirection.clone() },
        uSunColor: { value: new THREE.Color('#fff2d2') },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uGroundColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = dir.y;
          vec3 col;
          if (h >= 0.0) {
            float t1 = smoothstep(0.0, 0.24, h);
            float t2 = smoothstep(0.18, 0.85, h);
            col = mix(uHorizonColor, uMidColor, t1);
            col = mix(col, uTopColor, t2);
          } else {
            col = mix(uHorizonColor, uGroundColor, smoothstep(0.0, -0.3, h));
          }
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float sunGlow = pow(sunDot, 24.0) * 0.45 + pow(sunDot, 420.0) * 1.4;
          col += uSunColor * sunGlow;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyMesh);

    // Generate lightweight environment reflection map from the sky shader
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      const envSky = new THREE.Mesh(new THREE.SphereGeometry(30, 16, 12), skyMat.clone());
      envScene.add(envSky);
      const envRT = pmrem.fromScene(envScene, 0.04);
      this.scene.environment = envRT.texture;
      this.scene.environmentIntensity = 0.55;
      envSky.geometry.dispose();
      envSky.material.dispose();
      pmrem.dispose();
    } catch {
      // Non-fatal on constrained WebGL contexts
    }
  }

  setupLights(preset) {
    // Cool sky / warm dusty plains bounce
    this.hemiLight = new THREE.HemisphereLight('#b8d7f5', '#9d8565', 0.85);
    this.hemiLight.position.set(0, 80, 0);
    this.scene.add(this.hemiLight);

    // Warm primary sun light
    this.sunLight = new THREE.DirectionalLight('#fff1d6', 2.15);
    this.sunLight.position.copy(this.sunDirection).multiplyScalar(95);
    this.sunLight.castShadow = preset.shadowsEnabled;
    this.sunLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 230;
    const d = 58;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.04;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Subtle cool back rim/fill light so shaded building faces stay readable
    this.fillLight = new THREE.DirectionalLight('#a9c8e8', 0.42);
    this.fillLight.position.set(-55, 32, -48);
    this.scene.add(this.fillLight);
  }

  /** Keep shadow frustum centered around the player for crisp nearby shadows. */
  updateShadowFocus(targetPos) {
    if (!this.sunLight.castShadow) return;
    // Snap to 1m grid to minimize shadow shimmering
    const tx = Math.round(targetPos.x);
    const tz = Math.round(targetPos.z);
    this.sunLight.target.position.set(tx, 0, tz);
    this.sunLight.position.set(
      tx + this.sunDirection.x * 95,
      this.sunDirection.y * 95,
      tz + this.sunDirection.z * 95
    );
  }

  applyGraphicsPreset(presetKey, fovOverride) {
    const preset = GRAPHICS_PRESETS[presetKey] || GRAPHICS_PRESETS.medium;
    const dpr = Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio);
    this.renderer.setPixelRatio(dpr);

    this.renderer.shadowMap.enabled = preset.shadowsEnabled;
    this.sunLight.castShadow = preset.shadowsEnabled;
    if (this.sunLight.shadow.mapSize.x !== preset.shadowMapSize) {
      this.sunLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
    this.renderer.shadowMap.needsUpdate = true;

    this.fog.density = preset.fogDensity;
    const targetFov = fovOverride ?? this.settings.get('fov') ?? preset.fov;
    this.camera.fov = targetFov;
    this.camera.updateProjectionMatrix();
    this.resize();
  }

  resize() {
    const w = Math.max(window.innerWidth, 1);
    const h = Math.max(window.innerHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    window.removeEventListener('resize', this.onResize);
    this.renderer.dispose();
  }
}
