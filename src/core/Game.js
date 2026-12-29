import { SettingsManager } from '../config/settings.js';
import { SceneManager } from './SceneManager.js';
import { PhysicsWorld } from './PhysicsWorld.js';
import { InputManager } from './InputManager.js';
import { TextureFactory } from '../world/TextureFactory.js';
import { WorldBuilder } from '../world/WorldBuilder.js';
import { ChunkManager } from '../world/ChunkManager.js';
import { Player } from '../entities/Player.js';
import { FollowCamera } from '../entities/FollowCamera.js';
import { Vehicle } from '../vehicles/Vehicle.js';
import { PHYSICS_CONFIG, VEHICLE_CONFIG } from '../config/constants.js';
import { UIManager } from '../ui/UIManager.js';

/**
 * Top-level game orchestrator owning fixed-timestep physics accumulator,
 * chunk-based OSM world streaming, visual interpolation, throttled HUD/minimap
 * updates, and live perf diagnostics.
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
        onTeleport: (x, z, label, yaw) => this.teleportToLocation(x, z, label, yaw),
        onToggleCamera: () => this.toggleDriveCamera(),
      },
    });

    this.sceneManager = null;
    this.physics = null;
    this.worldBuilder = null;
    this.chunkManager = null;
    this.player = null;
    this.vehicle = null;
    this.followCamera = null;

    this.lastTime = 0;
    this.rafId = null;
    this.accumulator = 0;

    // Real rolling performance diagnostics
    this.fps = 60;
    this.frameMs = 16.6;
    this.physicsMs = 0;
    this.renderMs = 0;
    this.lastSubSteps = 0;
    this.fpsAccum = 0;
    this.fpsFrames = 0;
    this.hudSlowTimer = 0;
    this.minimapTimer = 0;
    this.telemetryTimer = 0;
    this.lastDataMode = '';

    this.currentInteractable = null;

    this.settings.subscribe((vals) => {
      if (this.sceneManager) {
        this.sceneManager.applyGraphicsPreset(vals.graphics, vals.fov);
      }
      if (this.followCamera) {
        this.followCamera.setBaseFov(vals.fov);
      }
      if (this.chunkManager && this.player && this.vehicle) {
        const focus = this.isDriving ? this.vehicle.position : this.player.position;
        this.chunkManager.update(focus, vals.graphics);
      }
    });
  }

  async init() {
    this.ui.showScreen('loading');
    this.ui.setLoadingProgress(0.15, 'Starting Three.js renderer...');
    this.sceneManager = new SceneManager(this.canvas, this.settings);

    await this._nextFrame();
    this.ui.setLoadingProgress(0.35, 'Initializing Rapier.js physics WASM...');
    this.physics = new PhysicsWorld();
    await this.physics.init();

    await this._nextFrame();
    this.ui.setLoadingProgress(0.56, 'Generating Auraiya street materials...');
    const maxAniso = Math.min(4, this.sceneManager.renderer.capabilities.getMaxAnisotropy() || 2);
    const textures = new TextureFactory(maxAniso);

    await this._nextFrame();
    this.ui.setLoadingProgress(0.72, 'Building Subhash Chowk hub...');
    this.worldBuilder = new WorldBuilder(this.sceneManager.scene, this.physics, textures);
    const mapData = this.worldBuilder.build();

    await this._nextFrame();
    this.ui.setLoadingProgress(0.84, 'Indexing real OpenStreetMap Auraiya chunks...');
    this.chunkManager = new ChunkManager(this.sceneManager.scene, this.physics, textures);
    this.ui.initMinimap(mapData, this.chunkManager);
    this.ui.setCityData(this.chunkManager.getOsmData(), this.chunkManager.getCityPois());

    this.ui.setLoadingProgress(0.93, 'Spawning player & UP 79 GT vehicle...');
    this.player = new Player(this.sceneManager.scene, this.physics);
    this.vehicle = new Vehicle(this.sceneManager.scene, this.physics, undefined, mapData.sidewalks || []);
    this.followCamera = new FollowCamera(this.sceneManager.camera, this.physics);
    this.followCamera.setBaseFov(this.settings.get('fov'));
    this.followCamera.snapToPlayer(this.player.position, this.player.facingYaw);

    this.chunkManager.update(this.player.position, this.settings.get('graphics'));
    this.physics.step(PHYSICS_CONFIG.fixedDt);

    // Expose read-only inspection snapshot for debugging/testing
    window.__GTA_AURAIYA__ = {
      getState: () => {
        const rs = this.sceneManager.getRenderStats();
        return {
          mode: this.mode,
          driving: this.isDriving,
          preset: this.settings.get('graphics'),
          player: {
            x: Number(this.player.position.x.toFixed(2)),
            y: Number(this.player.position.y.toFixed(2)),
            z: Number(this.player.position.z.toFixed(2)),
            visible: this.player.root.visible,
            state: this.player.state,
            grounded: this.player.isGrounded,
          },
          vehicle: {
            name: this.vehicle.name,
            x: Number(this.vehicle.position.x.toFixed(2)),
            z: Number(this.vehicle.position.z.toFixed(2)),
            heading: Number(this.vehicle.heading.toFixed(3)),
            speedKmh: this.vehicle.getSpeedKmh(),
            gear: this.vehicle.getGearLabel(),
            throttle: this.vehicle.lastThrottle,
            collision: this.vehicle.collisionState,
            collisionCount: this.vehicle.collisionCount,
            occupied: this.vehicle.isOccupied,
          },
          camera: {
            yaw: Number(this.followCamera.yaw.toFixed(3)),
            pitch: Number(this.followCamera.pitch.toFixed(3)),
            distance: Number(this.followCamera.currentDistance.toFixed(2)),
            driveView: this.followCamera.driveView,
          },
          perf: {
            fps: Math.round(this.fps),
            frameMs: Number(this.frameMs.toFixed(1)),
            physicsMs: Number(this.physicsMs.toFixed(2)),
            renderMs: Number(this.renderMs.toFixed(2)),
            subSteps: this.lastSubSteps,
            drawCalls: rs.calls,
            triangles: rs.triangles,
            pixelRatio: rs.pixelRatio,
          },
          colliders: this.physics.staticColliders.length,
          chunks: this.chunkManager ? this.chunkManager.getChunkStats() : null,
        };
      },
    };

    this.ui.setLoadingProgress(1.0, 'Ready.');
    await this._nextFrame();

    this.mode = 'menu';
    this.input.setActive(false);
    this.ui.showScreen('menu');
    this._syncTelemetryAttrs(true);

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  _nextFrame() {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }

  startGame() {
    this.mode = 'playing';
    this.accumulator = 0;
    this.lastTime = performance.now();
    this.input.setActive(true);
    if (this.isDriving) {
      this.followCamera.snapToTarget(this.vehicle.position, this.vehicle.heading + Math.PI, true);
    } else {
      this.followCamera.snapToPlayer(this.player.position, this.player.facingYaw);
    }
    this.ui.showScreen('playing');
    this._syncTelemetryAttrs(true);
    this.canvas.focus();
  }

  pauseGame() {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.accumulator = 0;
    this.input.setActive(false);
    this.ui.showScreen('paused');
    this._syncTelemetryAttrs(true);
  }

  resumeGame() {
    if (this.mode !== 'paused') return;
    this.mode = 'playing';
    this.accumulator = 0;
    this.lastTime = performance.now();
    this.input.setActive(true);
    this.ui.showScreen('playing');
    this._syncTelemetryAttrs(true);
    this.canvas.focus();
  }

  respawnPlayer() {
    this.isDriving = false;
    this.vehicle.isOccupied = false;
    this.vehicle.reset();
    this.player.setVisible(true);
    this.player.respawn();
    this.input.resetWalkState();
    this.input.resetDriveTouch();
    this.followCamera.setDriveView('rear');
    this.ui.setDriveCameraLabel('rear');
    this.accumulator = 0;
    this.ui.setDrivingMode(false);
    this.followCamera.snapToPlayer(this.player.position, this.player.facingYaw);
    this.ui.showToast('Respawned at Subhash Chowk. Car reset on NH-19.');
    this.resumeGame();
  }

  returnToMenu() {
    this.mode = 'menu';
    this.accumulator = 0;
    this.input.setActive(false);
    this.ui.showScreen('menu');
    this._syncTelemetryAttrs(true);
  }

  toggleDriveCamera() {
    if (!this.isDriving || !this.followCamera) return;
    const next = this.followCamera.toggleDriveView();
    this.ui.setDriveCameraLabel(next);
    this.ui.showToast(next === 'front' ? 'Front / Hood Camera' : 'Rear Chase Camera', 1300);
    this._syncTelemetryAttrs(true);
  }

  enterVehicle() {
    if (this.isDriving) return;
    this.isDriving = true;
    this.vehicle.isOccupied = true;
    this.input.resetWalkState();
    this.input.resetDriveTouch();
    this.player.setVisible(false);
    this.player.resetPose();
    this.player.teleportTo({ x: this.vehicle.position.x, y: -12, z: this.vehicle.position.z });
    this.followCamera.manualLookTimer = 99;
    this.followCamera.setDriveView('rear');
    this.ui.setDriveCameraLabel('rear');
    this.ui.setDrivingMode(true);
    this.ui.showToast(`Entered ${this.vehicle.name}. W/Gas drive, C/CAM view, E/EXIT leave.`, 3200);
    this._syncTelemetryAttrs(true);
  }

  exitVehicle() {
    if (!this.isDriving) return;
    const exitPos = this.vehicle.getExitPosition(this.player.collider);
    this.isDriving = false;
    this.vehicle.isOccupied = false;
    this.input.resetDriveTouch();
    this.input.resetWalkState();
    this.followCamera.setDriveView('rear');
    this.ui.setDriveCameraLabel('rear');
    this.player.setVisible(true);
    this.player.teleportTo(exitPos, this.vehicle.heading);
    this.followCamera.manualLookTimer = 99;
    this.ui.setDrivingMode(false);
    this.ui.showToast(`Exited ${this.vehicle.name}.`, 1800);
    this._syncTelemetryAttrs(true);
  }

  isPlayerNearVehicle() {
    if (this.isDriving) return false;
    const dx = this.player.position.x - this.vehicle.position.x;
    const dz = this.player.position.z - this.vehicle.position.z;
    return Math.hypot(dx, dz) <= VEHICLE_CONFIG.enterRadius;
  }

  teleportToLocation(x, z, label = 'Location', yaw = 0) {
    if (!this.player || !this.vehicle) return;
    const targetPos = { x, y: 0.06, z };
    this.chunkManager.update(targetPos, this.settings.get('graphics'));
    if (this.isDriving) {
      this.vehicle.speed = 0;
      this.vehicle.actualSpeed = 0;
      this.vehicle.heading = yaw;
      this.vehicle.prevHeading = yaw;
      this.vehicle.position.set(x, 0.02, z);
      this.vehicle.prevPosition.copy(this.vehicle.position);
      this.vehicle.controllerData.body.setTranslation({ x, y: this.vehicle.controllerData.sweepY, z }, true);
      this.vehicle.syncMeshToPhysics();
      this.followCamera.snapToTarget(this.vehicle.position, yaw + Math.PI, true);
    } else {
      this.player.teleportTo(targetPos, yaw);
      this.followCamera.snapToPlayer(this.player.position, yaw);
    }
    this.physics.step(PHYSICS_CONFIG.fixedDt);
    this.ui.closeModal();
    if (this.mode === 'paused') this.resumeGame();
    this.ui.showToast(`Arrived at ${label}.`, 2800);
    this._syncTelemetryAttrs(true);
  }

  detectZone(pos) {
    if (this.chunkManager) return this.chunkManager.detectZone(pos);
    return 'Subhash Chowk Hub';
  }

  handleEscape() {
    if (this.ui.activeModal) {
      this.ui.closeModal();
    } else if (this.mode === 'playing') {
      this.pauseGame();
    } else if (this.mode === 'paused') {
      this.resumeGame();
    }
    this._syncTelemetryAttrs(true);
  }

  _syncTelemetryAttrs(force = false) {
    const rootEl = this.canvas.parentElement;
    if (!rootEl || !this.player || !this.vehicle || !this.followCamera) return;
    const d = rootEl.dataset;
    const rs = this.sceneManager.getRenderStats();
    const cs = this.chunkManager ? this.chunkManager.getChunkStats() : null;
    if (force || d.mode !== this.mode) d.mode = this.mode;
    d.driving = String(this.isDriving);
    d.preset = this.settings.get('graphics');
    d.playerX = this.player.position.x.toFixed(2);
    d.playerY = this.player.position.y.toFixed(2);
    d.playerZ = this.player.position.z.toFixed(2);
    d.playerState = this.isDriving ? 'driving' : this.player.state;
    d.playerVisible = String(this.player.root.visible);
    d.grounded = String(this.isDriving ? true : this.player.isGrounded);
    d.vehicleX = this.vehicle.position.x.toFixed(2);
    d.vehicleZ = this.vehicle.position.z.toFixed(2);
    d.vehicleHeading = this.vehicle.heading.toFixed(3);
    d.vehicleSpeed = String(this.vehicle.getSpeedKmh());
    d.vehicleGear = this.vehicle.getGearLabel();
    d.vehicleCollision = this.vehicle.collisionState;
    d.vehicleThrottle = String(this.vehicle.lastThrottle);
    d.vehicleCols = String(this.vehicle.collisionCount);
    d.cameraYaw = this.followCamera.yaw.toFixed(3);
    d.cameraDist = this.followCamera.currentDistance.toFixed(2);
    d.cameraView = this.followCamera.driveView;
    d.colliders = String(this.physics.staticColliders.length);
    if (cs) {
      d.chunksLoaded = String(cs.loaded);
      d.chunksTotal = String(cs.totalIndexed);
      d.lodHigh = String(cs.lodHigh);
      d.lodLow = String(cs.lodLow);
      d.chunkColliders = String(cs.chunkColliders);
    }
    d.fps = String(Math.round(this.fps));
    d.drawCalls = String(rs.calls);
    d.triangles = String(rs.triangles);
    d.pixelRatio = String(rs.pixelRatio);
    d.subSteps = String(this.lastSubSteps);
    d.physicsMs = this.physicsMs.toFixed(2);
    d.renderMs = this.renderMs.toFixed(2);
  }

  loop(now) {
    this.rafId = requestAnimationFrame((t) => this.loop(t));
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), PHYSICS_CONFIG.maxFrameDt);

    // Smooth rolling frame time & FPS
    this.frameMs = this.frameMs * 0.88 + rawDt * 1000 * 0.12;
    this.fpsAccum += rawDt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.35) {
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
      if (this.input.consumeCameraToggle()) {
        this.toggleDriveCamera();
      }
      const interactPressed = this.input.consumeInteract();

      if (interactPressed) {
        if (this.isDriving) {
          this.exitVehicle();
        } else if (this.isPlayerNearVehicle()) {
          this.enterVehicle();
        } else if (this.currentInteractable) {
          this.ui.showToast(this.currentInteractable.message, 5200);
        }
      }

      // Fixed-timestep physics accumulator (prevents speed stutter & spiral-of-death)
      const fixedDt = PHYSICS_CONFIG.fixedDt;
      this.accumulator = Math.min(this.accumulator + dt, fixedDt * PHYSICS_CONFIG.maxSubSteps);
      const driveInput = this.isDriving ? this.input.getDriveInput() : null;

      const tPhysStart = performance.now();
      let subSteps = 0;
      let needsPhysicsStep = false;
      while (this.accumulator >= fixedDt && subSteps < PHYSICS_CONFIG.maxSubSteps) {
        if (this.isDriving) {
          this.vehicle.update(fixedDt, driveInput);
          needsPhysicsStep = true;
        } else {
          this.player.update(fixedDt, this.input, this.followCamera.yaw);
          if (Math.abs(this.vehicle.speed) >= 0.01) {
            this.vehicle.update(fixedDt, { throttle: 0, brakeOrReverse: 0, handbrake: false, steer: 0, explicitReverse: false });
          }
          needsPhysicsStep = true;
        }
        this.accumulator -= fixedDt;
        subSteps += 1;
      }
      if (needsPhysicsStep && subSteps > 0) {
        // Step Rapier once per frame after kinematic updates (prevents redundant multi-step overhead)
        this.physics.step(fixedDt);
      }
      this.physicsMs = this.physicsMs * 0.8 + (performance.now() - tPhysStart) * 0.2;
      this.lastSubSteps = subSteps;

      // Interpolate visual vehicle mesh cleanly between physics ticks
      const alpha = this.accumulator / fixedDt;
      this.vehicle.syncVisual(alpha);

      const focusPos = this.isDriving ? this.vehicle.root.position : this.player.position;
      const focusYaw = this.isDriving ? this.vehicle.root.rotation.y : this.player.facingYaw;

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
      if (this.chunkManager) {
        this.chunkManager.update(focusPos, this.settings.get('graphics'));
      }
      this.sceneManager.updateShadowFocus(focusPos);

      // Update fast HUD values (speedometer / interact prompt) smoothly
      this.currentInteractable = this.isDriving ? null : this.worldBuilder.findNearestInteractable(this.player.position);
      const nearCarNow = this.isPlayerNearVehicle();
      const prompt = this.isDriving
        ? null
        : nearCarNow
          ? { label: `Enter ${this.vehicle.name}` }
          : this.currentInteractable;

      this.minimapTimer += dt;
      const updateMinimap = this.minimapTimer >= 0.065; // ~15 Hz saves CPU on Android
      if (updateMinimap) this.minimapTimer = 0;

      this.hudSlowTimer += dt;
      const updateStats = this.hudSlowTimer >= 0.2; // ~5 Hz for text stats / FPS
      if (updateStats) this.hudSlowTimer = 0;

      this.ui.updateHUD({
        focusPos,
        focusYaw,
        cameraYaw: this.followCamera.yaw,
        statusTag: this.isDriving ? 'DRIVING' : this.player.state,
        fps: this.fps,
        frameMs: this.frameMs,
        physicsMs: this.physicsMs,
        renderMs: this.renderMs,
        subSteps: this.lastSubSteps,
        renderStats: updateStats ? this.sceneManager.getRenderStats() : null,
        chunkStats: updateStats && this.chunkManager ? this.chunkManager.getChunkStats() : null,
        presetLabel: this.settings.get('graphics').toUpperCase(),
        zoneName: this.detectZone(focusPos),
        interactable: prompt,
        vehicle: this.vehicle,
        isDriving: this.isDriving,
        updateMinimap,
        updateStats,
      });
    }

    if (this.mode !== 'paused') {
      const tRenderStart = performance.now();
      this.sceneManager.render();
      this.renderMs = this.renderMs * 0.8 + (performance.now() - tRenderStart) * 0.2;
    }

    // Throttle DOM dataset attribute writes to ~10 Hz (eliminates per-frame DOM thrashing)
    this.telemetryTimer += dt;
    if (this.telemetryTimer >= 0.1) {
      this.telemetryTimer = 0;
      this._syncTelemetryAttrs();
    }
  }
}
