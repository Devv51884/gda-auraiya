import { SettingsManager } from '../config/settings.js';
import { SceneManager } from './SceneManager.js';
import { PhysicsWorld } from './PhysicsWorld.js';
import { InputManager } from './InputManager.js';
import { TextureFactory } from '../world/TextureFactory.js';
import { WorldBuilder } from '../world/WorldBuilder.js';
import { Player } from '../entities/Player.js';
import { FollowCamera } from '../entities/FollowCamera.js';
import { UIManager } from '../ui/UIManager.js';

/**
 * Top-level game orchestrator owning lifecycle, state machine,
 * simulation loop, and subsystem coordination.
 */
export class Game {
  constructor(canvas, uiRoot) {
    this.canvas = canvas;
    this.uiRoot = uiRoot;
    this.mode = 'loading'; // 'loading' | 'menu' | 'playing' | 'paused'

    this.settings = new SettingsManager();
    this.input = new InputManager(this.canvas, this.settings);
    this.input.onPauseKey = () => this.handleEscape();
    this.ui = new UIManager(this.uiRoot, {
      settings: this.settings,
      input: this.input,
      callbacks: {
        onPlay: () => this.startGame(),
        onPause: () => this.pauseGame(),
        onResume: () => this.resumeGame(),
        onRespawn: () => this.respawnPlayer(),
        onMainMenu: () => this.returnToMenu(),
      },
    });

    this.sceneManager = null;
    this.physics = null;
    this.worldBuilder = null;
    this.player = null;
    this.followCamera = null;

    this.lastTime = 0;
    this.rafId = null;
    this.fps = 60;
    this.fpsAccum = 0;
    this.fpsFrames = 0;
    this.currentInteractable = null;

    this.settings.subscribe((vals) => {
      if (this.sceneManager) {
        this.sceneManager.applyGraphicsPreset(vals.graphics, vals.fov);
      }
    });
  }

  async init() {
    this.ui.showScreen('loading');
    this.ui.setLoadingProgress(0.15, 'Starting Three.js renderer...');
    this.sceneManager = new SceneManager(this.canvas, this.settings);

    await this._nextFrame();
    this.ui.setLoadingProgress(0.4, 'Initializing Rapier.js physics WASM...');
    this.physics = new PhysicsWorld();
    await this.physics.init();

    await this._nextFrame();
    this.ui.setLoadingProgress(0.65, 'Generating Auraiya street materials...');
    const maxAniso = Math.min(8, this.sceneManager.renderer.capabilities.getMaxAnisotropy() || 4);
    const textures = new TextureFactory(maxAniso);

    await this._nextFrame();
    this.ui.setLoadingProgress(0.84, 'Building Subhash Chowk & NH-19 corridor...');
    this.worldBuilder = new WorldBuilder(this.sceneManager.scene, this.physics, textures);
    const mapData = this.worldBuilder.build();
    this.ui.initMinimap(mapData);

    this.player = new Player(this.sceneManager.scene, this.physics);
    this.followCamera = new FollowCamera(this.sceneManager.camera, this.physics);
    this.followCamera.snapToPlayer(this.player.position);

    // Run one physics tick to settle static broadphase
    this.physics.step(1 / 60);

    // Expose read-only inspection snapshot for debugging/testing
    window.__GTA_AURAIYA__ = {
      getState: () => ({
        mode: this.mode,
        player: {
          x: Number(this.player.position.x.toFixed(2)),
          y: Number(this.player.position.y.toFixed(2)),
          z: Number(this.player.position.z.toFixed(2)),
          state: this.player.state,
          grounded: this.player.isGrounded,
          speed: Number(this.player.horizontalSpeed.toFixed(2)),
        },
        camera: {
          yaw: Number(this.followCamera.yaw.toFixed(3)),
          pitch: Number(this.followCamera.pitch.toFixed(3)),
        },
        fps: Math.round(this.fps),
        colliders: this.physics.staticColliders.length,
        zone: this.detectZone(this.player.position),
      }),
    };

    this.ui.setLoadingProgress(1.0, 'Ready.');
    await this._nextFrame();

    this.mode = 'menu';
    this.input.setActive(false);
    this.ui.showScreen('menu');

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  _nextFrame() {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }

  startGame() {
    this.mode = 'playing';
    this.input.setActive(true);
    this.followCamera.snapToPlayer(this.player.position);
    this.ui.showScreen('playing');
    this.canvas.focus();
  }

  pauseGame() {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.input.setActive(false);
    this.ui.showScreen('paused');
  }

  resumeGame() {
    if (this.mode !== 'paused') return;
    this.mode = 'playing';
    this.input.setActive(true);
    this.ui.showScreen('playing');
    this.canvas.focus();
  }

  respawnPlayer() {
    this.player.respawn();
    this.followCamera.snapToPlayer(this.player.position);
    this.ui.showToast('Respawned at Subhash Chowk, Auraiya.');
    this.resumeGame();
  }

  returnToMenu() {
    this.mode = 'menu';
    this.input.setActive(false);
    this.ui.showScreen('menu');
  }

  detectZone(pos) {
    const r = Math.hypot(pos.x, pos.z);
    if (r < 21) return 'Subhash Chowk';
    if (Math.abs(pos.z) < 12) return 'NH-19 Corridor';
    if (pos.z < -42) return 'Sadar Bazaar';
    if (pos.z > 42) return 'Station Road';
    if (pos.x > 0 && pos.z < 0) return 'NE Market Block';
    if (pos.x < 0 && pos.z < 0) return 'Main Chowk Plaza';
    if (pos.x > 0 && pos.z > 0) return 'Chai Point Corner';
    return 'Kisan Market';
  }

  handleEscape() {
    if (this.ui.activeModal) {
      this.ui.closeModal();
    } else if (this.mode === 'playing') {
      this.pauseGame();
    } else if (this.mode === 'paused') {
      this.resumeGame();
    }
    const rootEl = this.canvas.parentElement;
    if (rootEl) rootEl.dataset.mode = this.mode;
  }

  loop(now) {
    this.rafId = requestAnimationFrame((t) => this.loop(t));
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    // Smooth FPS counter
    this.fpsAccum += rawDt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.4) {
      this.fps = this.fpsFrames / this.fpsAccum;
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    // Fallback pause toggle if queued without direct callback
    if (this.input.consumePause()) {
      this.handleEscape();
    }

    if (this.mode === 'menu') {
      this.worldBuilder.update(dt);
      this.followCamera.updateMenuOrbit(dt);
      this.sceneManager.updateShadowFocus({ x: 0, z: 0 });
    } else if (this.mode === 'playing') {
      this.player.update(dt, this.input, this.followCamera.yaw);
      this.physics.step(dt);
      this.followCamera.update(dt, this.player, this.input);
      this.worldBuilder.update(dt);
      this.sceneManager.updateShadowFocus(this.player.position);

      this.currentInteractable = this.worldBuilder.findNearestInteractable(this.player.position);
      if (this.input.consumeInteract() && this.currentInteractable) {
        this.ui.showToast(this.currentInteractable.message, 5200);
      }

      this.ui.updateHUD({
        playerPos: this.player.position,
        playerYaw: this.player.facingYaw,
        cameraYaw: this.followCamera.yaw,
        playerState: this.player.state,
        fps: this.fps,
        zoneName: this.detectZone(this.player.position),
        interactable: this.currentInteractable,
      });
    } else if (this.mode === 'paused') {
      // Keep rendering the current paused frame cleanly
    }

    const rootEl = this.canvas.parentElement;
    if (rootEl && this.player && this.followCamera) {
      rootEl.dataset.mode = this.mode;
      rootEl.dataset.playerX = this.player.position.x.toFixed(2);
      rootEl.dataset.playerY = this.player.position.y.toFixed(2);
      rootEl.dataset.playerZ = this.player.position.z.toFixed(2);
      rootEl.dataset.playerState = this.player.state;
      rootEl.dataset.grounded = String(this.player.isGrounded);
      rootEl.dataset.cameraYaw = this.followCamera.yaw.toFixed(3);
      rootEl.dataset.colliders = String(this.physics.staticColliders.length);
    }

    if (this.mode !== 'paused') {
      this.sceneManager.render();
    }
  }
}
