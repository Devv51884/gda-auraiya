import { SettingsManager } from '../config/settings.js';
import { SceneManager } from './SceneManager.js';
import { PhysicsWorld } from './PhysicsWorld.js';
import { InputManager } from './InputManager.js';
import { TextureFactory } from '../world/TextureFactory.js';
import { WorldBuilder } from '../world/WorldBuilder.js';
import { Player } from '../entities/Player.js';
import { FollowCamera } from '../entities/FollowCamera.js';
import { Vehicle } from '../vehicles/Vehicle.js';
import { VEHICLE_CONFIG } from '../config/constants.js';
import { UIManager } from '../ui/UIManager.js';

/**
 * Top-level game orchestrator owning lifecycle, state machine,
 * simulation loop, walking <-> driving transitions, and subsystem coordination.
 */
export class Game {
  constructor(canvas, uiRoot) {
    this.canvas = canvas;
    this.uiRoot = uiRoot;
    this.mode = 'loading'; // 'loading' | 'menu' | 'playing' | 'paused'
    this.isDriving = false;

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
    this.vehicle = null;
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
      if (this.followCamera) {
        this.followCamera.setBaseFov(vals.fov);
      }
    });
  }

  async init() {
    this.ui.showScreen('loading');
    this.ui.setLoadingProgress(0.15, 'Starting Three.js renderer...');
    this.sceneManager = new SceneManager(this.canvas, this.settings);

    await this._nextFrame();
    this.ui.setLoadingProgress(0.38, 'Initializing Rapier.js physics WASM...');
    this.physics = new PhysicsWorld();
    await this.physics.init();

    await this._nextFrame();
    this.ui.setLoadingProgress(0.62, 'Generating Auraiya street materials...');
    const maxAniso = Math.min(8, this.sceneManager.renderer.capabilities.getMaxAnisotropy() || 4);
    const textures = new TextureFactory(maxAniso);

    await this._nextFrame();
    this.ui.setLoadingProgress(0.80, 'Building Subhash Chowk & NH-19 corridor...');
    this.worldBuilder = new WorldBuilder(this.sceneManager.scene, this.physics, textures);
    const mapData = this.worldBuilder.build();
    this.ui.initMinimap(mapData);

    this.ui.setLoadingProgress(0.92, 'Spawning player & UP 79 GT vehicle...');
    this.player = new Player(this.sceneManager.scene, this.physics);
    this.vehicle = new Vehicle(this.sceneManager.scene, this.physics);
    this.followCamera = new FollowCamera(this.sceneManager.camera, this.physics);
    this.followCamera.setBaseFov(this.settings.get('fov'));
    this.followCamera.snapToPlayer(this.player.position, this.player.facingYaw);

    // Run one physics tick to settle static broadphase
    this.physics.step(1 / 60);

    // Expose read-only inspection snapshot for debugging/testing
    window.__GTA_AURAIYA__ = {
      getState: () => ({
        mode: this.mode,
        driving: this.isDriving,
        player: {
          x: Number(this.player.position.x.toFixed(2)),
          y: Number(this.player.position.y.toFixed(2)),
          z: Number(this.player.position.z.toFixed(2)),
          state: this.player.state,
          grounded: this.player.isGrounded,
          speed: Number(this.player.horizontalSpeed.toFixed(2)),
        },
        vehicle: {
          name: this.vehicle.name,
          x: Number(this.vehicle.position.x.toFixed(2)),
          y: Number(this.vehicle.position.y.toFixed(2)),
          z: Number(this.vehicle.position.z.toFixed(2)),
          heading: Number(this.vehicle.heading.toFixed(3)),
          speedKmh: this.vehicle.getSpeedKmh(),
          gear: this.vehicle.getGearLabel(),
          occupied: this.vehicle.isOccupied,
        },
        camera: {
          yaw: Number(this.followCamera.yaw.toFixed(3)),
          pitch: Number(this.followCamera.pitch.toFixed(3)),
          distance: Number(this.followCamera.currentDistance.toFixed(2)),
        },
        fps: Math.round(this.fps),
        colliders: this.physics.staticColliders.length,
        zone: this.detectZone(this.isDriving ? this.vehicle.position : this.player.position),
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
    if (this.isDriving) {
      this.followCamera.snapToTarget(this.vehicle.position, this.vehicle.heading + Math.PI, true);
    } else {
      this.followCamera.snapToPlayer(this.player.position, this.player.facingYaw);
    }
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
    this.isDriving = false;
    this.vehicle.isOccupied = false;
    this.vehicle.reset();
    this.player.respawn();
    this.ui.setDrivingMode(false);
    this.followCamera.snapToPlayer(this.player.position, this.player.facingYaw);
    this.ui.showToast('Respawned at Subhash Chowk. Car reset on NH-19.');
    this.resumeGame();
  }

  returnToMenu() {
    this.mode = 'menu';
    this.input.setActive(false);
    this.ui.showScreen('menu');
  }

  enterVehicle() {
    if (this.isDriving) return;
    this.isDriving = true;
    this.vehicle.isOccupied = true;
    this.player.setVisible(false);
    // Park player collider underground safely while seated so it never blocks car collision
    this.player.teleportTo({ x: this.vehicle.position.x, y: -12, z: this.vehicle.position.z });
    this.input.resetDriveTouch();
    this.ui.setDrivingMode(true);
    this.ui.showToast(`Entered ${this.vehicle.name}. W/Gas to drive, S/BRK brake, E/EXIT to leave.`, 3200);
  }

  exitVehicle() {
    if (!this.isDriving) return;
    const exitPos = this.vehicle.getExitPosition(this.player.collider);
    this.isDriving = false;
    this.vehicle.isOccupied = false;
    this.input.resetDriveTouch();
    this.player.setVisible(true);
    this.player.teleportTo(exitPos, this.vehicle.heading);
    this.ui.setDrivingMode(false);
    this.ui.showToast(`Exited ${this.vehicle.name}.`, 1800);
  }

  isPlayerNearVehicle() {
    if (this.isDriving) return false;
    const dx = this.player.position.x - this.vehicle.position.x;
    const dz = this.player.position.z - this.vehicle.position.z;
    return Math.hypot(dx, dz) <= VEHICLE_CONFIG.enterRadius;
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

    if (this.input.consumePause()) {
      this.handleEscape();
    }

    if (this.mode === 'menu') {
      this.worldBuilder.update(dt);
      this.followCamera.updateMenuOrbit(dt);
      this.sceneManager.updateShadowFocus({ x: 0, z: 0 });
    } else if (this.mode === 'playing') {
      const interactPressed = this.input.consumeInteract();

      if (this.isDriving) {
        if (interactPressed) {
          this.exitVehicle();
        } else {
          this.vehicle.update(dt, this.input.getDriveInput());
        }
      } else {
        const nearCar = this.isPlayerNearVehicle();
        if (interactPressed && nearCar) {
          this.enterVehicle();
        } else {
          this.player.update(dt, this.input, this.followCamera.yaw);
          // Let parked car smoothly settle to zero if exiting while moving
          this.vehicle.update(dt, { throttle: 0, brakeOrReverse: 0, handbrake: false, steer: 0, explicitReverse: false });
          this.currentInteractable = this.worldBuilder.findNearestInteractable(this.player.position);
          if (interactPressed && this.currentInteractable) {
            this.ui.showToast(this.currentInteractable.message, 5200);
          }
        }
      }

      this.physics.step(dt);

      const focusPos = this.isDriving ? this.vehicle.position : this.player.position;
      const focusYaw = this.isDriving ? this.vehicle.heading : this.player.facingYaw;

      this.followCamera.update(
        dt,
        {
          targetPos: focusPos,
          isGrounded: this.isDriving ? true : this.player.isGrounded,
          isDriving: this.isDriving,
          vehicle: this.vehicle,
          excludeColliders: [this.player.collider, this.vehicle.collider],
        },
        this.input
      );

      this.worldBuilder.update(dt);
      this.sceneManager.updateShadowFocus(focusPos);

      const nearCarNow = this.isPlayerNearVehicle();
      const prompt = this.isDriving
        ? null
        : nearCarNow
          ? { label: `Enter ${this.vehicle.name}` }
          : this.currentInteractable;

      this.ui.updateHUD({
        focusPos,
        focusYaw,
        cameraYaw: this.followCamera.yaw,
        statusTag: this.isDriving ? 'DRIVING' : this.player.state,
        fps: this.fps,
        zoneName: this.detectZone(focusPos),
        interactable: prompt,
        vehicle: this.vehicle,
        isDriving: this.isDriving,
      });
    }

    const rootEl = this.canvas.parentElement;
    if (rootEl && this.player && this.vehicle && this.followCamera) {
      rootEl.dataset.mode = this.mode;
      rootEl.dataset.driving = String(this.isDriving);
      rootEl.dataset.playerX = this.player.position.x.toFixed(2);
      rootEl.dataset.playerY = this.player.position.y.toFixed(2);
      rootEl.dataset.playerZ = this.player.position.z.toFixed(2);
      rootEl.dataset.playerState = this.isDriving ? 'driving' : this.player.state;
      rootEl.dataset.grounded = String(this.isDriving ? true : this.player.isGrounded);
      rootEl.dataset.vehicleX = this.vehicle.position.x.toFixed(2);
      rootEl.dataset.vehicleZ = this.vehicle.position.z.toFixed(2);
      rootEl.dataset.vehicleHeading = this.vehicle.heading.toFixed(3);
      rootEl.dataset.vehicleSpeed = String(this.vehicle.getSpeedKmh());
      rootEl.dataset.vehicleGear = this.vehicle.getGearLabel();
      rootEl.dataset.cameraYaw = this.followCamera.yaw.toFixed(3);
      rootEl.dataset.cameraDist = this.followCamera.currentDistance.toFixed(2);
      rootEl.dataset.colliders = String(this.physics.staticColliders.length);
    }

    if (this.mode !== 'paused') {
      this.sceneManager.render();
    }
  }
}
