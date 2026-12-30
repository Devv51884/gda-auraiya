import * as THREE from 'three';
import { GRAPHICS_PRESETS } from '../config/constants.js';

/**
 * Manages the Three.js renderer, lighting rig, procedural sky dome,
 * atmospheric fog, environment reflections, and mobile-tuned graphics presets.
 */
export class SceneManager {
  constructor(canvas, settings) {
    this.canvas = canvas;
    this.settings = settings;

    const preset = this.getPreset();
    this.currentPresetKey = this.settings.get('graphics') || 'medium';
    this.envTexture = null;
    this.lastShadowFocusX = 9999;
    this.lastShadowFocusZ = 9999;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false, // MSAA is expensive on tile-based mobile GPUs (Adreno 710)
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.type = THREE.PCFShadowMap; // Faster than PCFSoftShadowMap on mobile
    this.renderer.shadowMap.autoUpdate = false; // Manual dirty update saves huge GPU time

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#c8d9e8');
    this.fog = new THREE.FogExp2('#cfdbe6', preset.fogDensity);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(
      this.settings.get('fov') || preset.fov,
      window.innerWidth / Math.max(window.innerHeight, 1),
      0.25,
      Math.max(preset.farPlane || 760, 760)
    );

    this.sunDirection = new THREE.Vector3(0.58, 0.44, 0.68).normalize();
    this.setupSkyAndEnvironment();
    this.setupLights(preset);
    this.applyGraphicsPreset(this.currentPresetKey, this.settings.get('fov'));
    this.resize();

    this.onResize = () => this.resize();
    window.addEventListener('resize', this.onResize);
  }

  getPreset() {
    const key = this.settings.get('graphics') || 'medium';
    return GRAPHICS_PRESETS[key] || GRAPHICS_PRESETS.medium;
  }

  setupSkyAndEnvironment() {
    const skyGeo = new THREE.SphereGeometry(720, 20, 12);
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
          vec3 col = h >= 0.0
            ? mix(mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.24, h)), uTopColor, smoothstep(0.18, 0.85, h))
            : mix(uHorizonColor, uGroundColor, smoothstep(0.0, -0.3, h));
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          col += uSunColor * (pow(sunDot, 24.0) * 0.42 + pow(sunDot, 320.0) * 1.2);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.skyMesh.frustumCulled = false;
    this.scene.add(this.skyMesh);

    // Build sky reflection map once and toggle scene.environment per preset
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      const envSkyGeo = new THREE.SphereGeometry(20, 12, 8);
      const envSkyMat = skyMat.clone();
      const envSky = new THREE.Mesh(envSkyGeo, envSkyMat);
      envScene.add(envSky);
      const envRT = pmrem.fromScene(envScene, 0.04);
      this.envTexture = envRT.texture;
      envSkyGeo.dispose();
      envSkyMat.dispose();
      pmrem.dispose();
    } catch {
      this.envTexture = null;
    }
  }

  setupLights(preset) {
    // Cool sky / warm UP plains bounce
    this.hemiLight = new THREE.HemisphereLight('#b8d7f5', '#9d8565', 0.92);
    this.hemiLight.position.set(0, 80, 0);
    this.scene.add(this.hemiLight);

    // Primary sun light
    this.sunLight = new THREE.DirectionalLight('#fff1d6', 2.05);
    this.sunLight.position.copy(this.sunDirection).multiplyScalar(95);
    this.sunLight.castShadow = preset.shadowsEnabled;
    const mapSize = preset.shadowMapSize || 512;
    this.sunLight.shadow.mapSize.set(mapSize, mapSize);
    this.sunLight.shadow.camera.near = 15;
    this.sunLight.shadow.camera.far = 210;
    const d = 48;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0008;
    this.sunLight.shadow.normalBias = 0.05;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Optional fill light (disabled on LOW preset for lower fragment shader cost)
    this.fillLight = new THREE.DirectionalLight('#a9c8e8', 0.4);
    this.fillLight.position.set(-55, 32, -48);
    this.fillLight.visible = Boolean(preset.fillLightEnabled);
    this.scene.add(this.fillLight);
  }

  /** Only re-render the shadow map when the focus moves significantly. */
  updateShadowFocus(targetPos) {
    if (!this.sunLight.castShadow) return;
    const preset = this.getPreset();
    const threshold = preset.shadowMoveThreshold ?? 2.5;
    const tx = Math.round(targetPos.x / threshold) * threshold;
    const tz = Math.round(targetPos.z / threshold) * threshold;
    if (tx !== this.lastShadowFocusX || tz !== this.lastShadowFocusZ) {
      this.lastShadowFocusX = tx;
      this.lastShadowFocusZ = tz;
      this.sunLight.target.position.set(tx, 0, tz);
      this.sunLight.position.set(
        tx + this.sunDirection.x * 95,
        this.sunDirection.y * 95,
        tz + this.sunDirection.z * 95
      );
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  applyGraphicsPreset(presetKey, fovOverride) {
    this.currentPresetKey = presetKey || 'medium';
    const preset = GRAPHICS_PRESETS[this.currentPresetKey] || GRAPHICS_PRESETS.medium;
    const nativeDpr = window.devicePixelRatio || 1;
    // Allow sub-1.0 resolution scale on LOW preset for high-DPI mobile screens
    const dpr = preset.maxPixelRatio < 1
      ? preset.maxPixelRatio
      : Math.min(nativeDpr, preset.maxPixelRatio);
    this.renderer.setPixelRatio(dpr);

    this.renderer.shadowMap.enabled = preset.shadowsEnabled;
    this.sunLight.castShadow = preset.shadowsEnabled;
    if (preset.shadowsEnabled && preset.shadowMapSize > 0) {
      if (this.sunLight.shadow.mapSize.x !== preset.shadowMapSize) {
        this.sunLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
        if (this.sunLight.shadow.map) {
          this.sunLight.shadow.map.dispose();
          this.sunLight.shadow.map = null;
        }
      }
      this.lastShadowFocusX = 9999; // Force fresh shadow bake next frame
      this.renderer.shadowMap.needsUpdate = true;
    }

    this.fillLight.visible = Boolean(preset.fillLightEnabled);
    this.hemiLight.intensity = preset.fillLightEnabled ? 0.9 : 1.15;
    this.scene.environment = preset.envEnabled ? this.envTexture : null;
    this.scene.environmentIntensity = preset.envEnabled ? 0.52 : 0.0;

    this.fog.density = preset.fogDensity;
    this.camera.far = preset.farPlane || 420;
    const targetFov = fovOverride ?? this.settings.get('fov') ?? preset.fov;
    this.camera.fov = targetFov;
    this.camera.updateProjectionMatrix();
    this.resize();
  }

  getRenderStats() {
    return {
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      pixelRatio: Number(this.renderer.getPixelRatio().toFixed(2)),
    };
  }

  resize() {
    const w = Math.max(window.innerWidth, 1);
    const h = Math.max(window.innerHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  render() {
    if (this.skyMesh) {
      this.skyMesh.position.copy(this.camera.position);
    }
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    window.removeEventListener('resize', this.onResize);
    if (this.envTexture) this.envTexture.dispose();
    this.renderer.dispose();
  }
}
