import { GRAPHICS_PRESETS, INITIAL_PLAYER_STATE } from '../config/constants.js';
import { formatCoordinates } from '../world/GeoProjection.js';
import { Minimap } from './Minimap.js';
import { MobileControls } from './MobileControls.js';

/**
 * Manages all game UI screens: Loading screen, Main Menu, active HUD,
 * Pause menu, Settings modal, Controls reference, and interaction toasts.
 */
export class UIManager {
  constructor(root, { settings, input, callbacks }) {
    this.root = root;
    this.settings = settings;
    this.input = input;
    this.callbacks = callbacks;

    this.minimap = null;
    this.mobileControls = null;
    this.toastTimeout = null;
    this.activeModal = null;

    this.renderShell();
    this.cacheRefs();
    this.mobileControls = new MobileControls(this.hudEl, this.input);
    this.bindEvents();
    this.syncSettingsUI();
  }

  renderShell() {
    this.root.innerHTML = `
      <!-- LOADING SCREEN -->
      <section id="screen-loading" class="screen screen-loading">
        <div class="loading-inner">
          <div class="brand-kicker">UTTAR PRADESH &bull; INDIA</div>
          <h1 class="brand-title">GTA AURAIYA</h1>
          <div class="loading-bar-track">
            <div id="loading-bar-fill" class="loading-bar-fill"></div>
          </div>
          <div id="loading-status" class="loading-status">Initializing engine...</div>
        </div>
      </section>

      <!-- MAIN MENU (over live 3D Subhash Chowk orbit) -->
      <section id="screen-menu" class="screen screen-menu hidden">
        <div class="menu-gradient"></div>
        <div class="menu-panel">
          <div class="brand-kicker">UTTAR PRADESH &bull; 26.4660°N 79.5125°E</div>
          <h1 class="menu-title">GTA AURAIYA</h1>
          <p class="menu-subtitle">
            Playable 3D open-world prototype centered on Subhash Chowk &amp; the NH-19 corridor.
          </p>
          <div class="menu-actions">
            <button id="btn-play" type="button" class="btn btn-primary">
              <i class="fa-solid fa-play" aria-hidden="true"></i> PLAY
            </button>
            <button id="btn-open-settings" type="button" class="btn btn-secondary">
              <i class="fa-solid fa-gear" aria-hidden="true"></i> SETTINGS
            </button>
            <button id="btn-open-controls" type="button" class="btn btn-secondary">
              <i class="fa-solid fa-sliders" aria-hidden="true"></i> CONTROLS
            </button>
          </div>
          <div class="menu-meta">
            <span>Milestone 2 &bull; Driving Physics Fix + Font Awesome UI</span>
            <span>Map data planned: &copy; OpenStreetMap contributors</span>
          </div>
        </div>
      </section>

      <!-- ACTIVE GAME HUD -->
      <section id="screen-hud" class="screen screen-hud hidden">
        <div class="hud-top-left">
          <div class="minimap-frame">
            <canvas id="minimap-canvas" width="164" height="164"></canvas>
            <div class="hud-coords-row">
              <i class="fa-solid fa-map" aria-hidden="true"></i>
              <span id="hud-coords" class="hud-coords">26.4660°N  79.5125°E</span>
            </div>
          </div>
        </div>

        <div class="hud-top-right">
          <div class="hud-status-row">
            <div id="hud-fps" class="hud-chip hud-fps">60 FPS</div>
            <button id="btn-toggle-touch" type="button" class="hud-icon-btn" title="Toggle Touch Controls" aria-label="Toggle Touch Controls">
              <i class="fa-solid fa-sliders" aria-hidden="true"></i>
              <span>TOUCH</span>
            </button>
            <button id="btn-pause" type="button" class="hud-icon-btn" title="Pause (Esc)" aria-label="Pause Game">
              <i class="fa-solid fa-pause" aria-hidden="true"></i>
              <span>PAUSE</span>
            </button>
          </div>
          <div id="hud-perf" class="hud-perf hidden" aria-label="Performance diagnostics"></div>
          <div class="hud-wallet-card">
            <i class="fa-solid fa-wallet hud-wallet-icon" aria-hidden="true"></i>
            <span class="hud-wallet-label">WALLET</span>
            <span id="hud-wallet" class="hud-wallet-value">₹ ${INITIAL_PLAYER_STATE.wallet.toLocaleString('en-IN')}</span>
          </div>
          <div class="hud-zone-card">
            <i id="hud-mode-icon" class="fa-solid fa-user hud-mode-icon" aria-hidden="true"></i>
            <span id="hud-zone" class="hud-zone-name">${INITIAL_PLAYER_STATE.zone}</span>
            <span id="hud-state" class="hud-state-tag">IDLE</span>
          </div>
        </div>

        <!-- VEHICLE SPEEDOMETER (shown only while driving) -->
        <div id="hud-speedo" class="hud-speedo hidden" aria-label="Vehicle speedometer">
          <div class="speedo-header">
            <i class="fa-solid fa-gauge-high speedo-icon" aria-hidden="true"></i>
            <span id="speedo-car" class="speedo-car">UP 79 GT</span>
          </div>
          <div class="speedo-main">
            <span id="speedo-value" class="speedo-value">0</span>
            <span class="speedo-unit">KM/H</span>
          </div>
          <div class="speedo-meta">
            <span id="speedo-gear" class="speedo-gear">P</span>
            <span class="speedo-status" id="speedo-status">READY</span>
          </div>
        </div>

        <div id="interact-prompt" class="interact-prompt hidden">
          <span class="keycap">E</span>
          <i class="fa-solid fa-car interact-icon" aria-hidden="true"></i>
          <span id="interact-label">Interact</span>
        </div>

        <div id="hud-toast" class="hud-toast hidden" role="status"></div>

        <div id="pc-hint" class="pc-hint">
          <span><kbd>WASD</kbd> Move</span>
          <span><kbd>Shift</kbd> Run</span>
          <span><kbd>Space</kbd> Jump</span>
          <span><kbd>Drag</kbd> Camera</span>
          <span><kbd>E</kbd> Use / Car</span>
          <span><kbd>Esc</kbd> Pause</span>
        </div>
      </section>

      <!-- PAUSE MENU -->
      <section id="screen-pause" class="screen screen-overlay hidden">
        <div class="modal-card">
          <h2 class="modal-title"><i class="fa-solid fa-pause" aria-hidden="true"></i> PAUSED</h2>
          <p class="modal-sub">Subhash Chowk &bull; Auraiya Starter Sector</p>
          <div class="modal-actions">
            <button id="btn-resume" type="button" class="btn btn-primary">
              <i class="fa-solid fa-play" aria-hidden="true"></i> RESUME
            </button>
            <button id="btn-pause-settings" type="button" class="btn btn-secondary">
              <i class="fa-solid fa-gear" aria-hidden="true"></i> SETTINGS
            </button>
            <button id="btn-respawn" type="button" class="btn btn-secondary">
              <i class="fa-solid fa-rotate-left" aria-hidden="true"></i> RESPAWN AT CHOWK
            </button>
            <button id="btn-main-menu" type="button" class="btn btn-ghost">MAIN MENU</button>
          </div>
        </div>
      </section>

      <!-- SETTINGS MODAL -->
      <section id="screen-settings" class="screen screen-overlay hidden">
        <div class="modal-card modal-wide">
          <div class="modal-header">
            <h2 class="modal-title">SETTINGS</h2>
            <button id="btn-close-settings" type="button" class="btn-close" aria-label="Close settings">&times;</button>
          </div>

          <div class="settings-grid">
            <div class="setting-row">
              <label for="opt-graphics">Graphics Quality</label>
              <div class="segmented" id="opt-graphics">
                ${Object.entries(GRAPHICS_PRESETS)
                  .map(([k, v]) => `<button type="button" data-graphics="${k}" class="seg-btn">${v.label}</button>`)
                  .join('')}
              </div>
            </div>

            <div class="setting-row">
              <label for="opt-touch">Mobile Touch Controls</label>
              <div class="segmented" id="opt-touch">
                <button type="button" data-touch="auto" class="seg-btn">Auto</button>
                <button type="button" data-touch="on" class="seg-btn">On</button>
                <button type="button" data-touch="off" class="seg-btn">Off</button>
              </div>
            </div>

            <div class="setting-row">
              <label for="opt-sens">Camera Sensitivity <span id="val-sens" class="setting-val">1.0x</span></label>
              <input id="opt-sens" type="range" min="0.4" max="2.2" step="0.1" value="1.0" />
            </div>

            <div class="setting-row">
              <label for="opt-fov">Field of View <span id="val-fov" class="setting-val">62°</span></label>
              <input id="opt-fov" type="range" min="50" max="82" step="1" value="62" />
            </div>

            <div class="setting-row setting-toggle">
              <label for="opt-inverty">Invert Camera Y</label>
              <input id="opt-inverty" type="checkbox" />
            </div>

            <div class="setting-row setting-toggle">
              <label for="opt-fps">Show FPS Counter</label>
              <input id="opt-fps" type="checkbox" checked />
            </div>

            <div class="setting-row setting-toggle">
              <label for="opt-perfstats">Show Performance Stats</label>
              <input id="opt-perfstats" type="checkbox" />
            </div>
          </div>

          <div class="modal-footer">
            <button id="btn-reset-settings" type="button" class="btn btn-ghost">RESET DEFAULTS</button>
            <button id="btn-done-settings" type="button" class="btn btn-primary">DONE</button>
          </div>
        </div>
      </section>

      <!-- CONTROLS GUIDE MODAL -->
      <section id="screen-controls" class="screen screen-overlay hidden">
        <div class="modal-card modal-wide">
          <div class="modal-header">
            <h2 class="modal-title">CONTROLS</h2>
            <button id="btn-close-controls" type="button" class="btn-close" aria-label="Close controls">&times;</button>
          </div>
          <div class="controls-columns">
            <div>
              <h3 class="ctrl-heading">PC Keyboard &amp; Mouse</h3>
              <ul class="ctrl-list">
                <li><kbd>W A S D</kbd> <span>Move / Drive &amp; Steer</span></li>
                <li><kbd>Shift</kbd> <span>Sprint / Run</span></li>
                <li><kbd>Space</kbd> <span>Jump / Handbrake</span></li>
                <li><kbd>Mouse Drag</kbd> <span>Rotate camera (double-click to lock)</span></li>
                <li><kbd>E</kbd> <span>Enter/Exit car or Use marker</span></li>
                <li><kbd>Esc</kbd> <span>Pause game</span></li>
              </ul>
            </div>
            <div>
              <h3 class="ctrl-heading">Android &amp; Touch</h3>
              <ul class="ctrl-list">
                <li><kbd>Stick</kbd> <span>Walk in any direction</span></li>
                <li><kbd>Swipe</kbd> <span>Rotate camera (right/upper screen)</span></li>
                <li><kbd>RUN / JUMP</kbd> <span>Sprint &amp; jump on foot</span></li>
                <li><kbd>USE / EXIT</kbd> <span>Enter/Exit car or interact</span></li>
                <li><kbd>◀ ▶ GAS BRK REV</kbd> <span>Drive controls in car</span></li>
              </ul>
            </div>
          </div>
          <div class="modal-footer">
            <button id="btn-done-controls" type="button" class="btn btn-primary">GOT IT</button>
          </div>
        </div>
      </section>
    `;
  }

  cacheRefs() {
    this.loadingEl = this.root.querySelector('#screen-loading');
    this.loadingFill = this.root.querySelector('#loading-bar-fill');
    this.loadingStatus = this.root.querySelector('#loading-status');
    this.menuEl = this.root.querySelector('#screen-menu');
    this.hudEl = this.root.querySelector('#screen-hud');
    this.pauseEl = this.root.querySelector('#screen-pause');
    this.settingsEl = this.root.querySelector('#screen-settings');
    this.controlsEl = this.root.querySelector('#screen-controls');

    this.minimapCanvas = this.root.querySelector('#minimap-canvas');
    this.coordsEl = this.root.querySelector('#hud-coords');
    this.fpsEl = this.root.querySelector('#hud-fps');
    this.perfEl = this.root.querySelector('#hud-perf');
    this.zoneEl = this.root.querySelector('#hud-zone');
    this.modeIconEl = this.root.querySelector('#hud-mode-icon');
    this.stateEl = this.root.querySelector('#hud-state');
    this.speedoEl = this.root.querySelector('#hud-speedo');
    this.speedoValEl = this.root.querySelector('#speedo-value');
    this.speedoGearEl = this.root.querySelector('#speedo-gear');
    this.speedoStatusEl = this.root.querySelector('#speedo-status');
    this.speedoCarEl = this.root.querySelector('#speedo-car');
    this.interactPrompt = this.root.querySelector('#interact-prompt');
    this.interactLabel = this.root.querySelector('#interact-label');
    this.toastEl = this.root.querySelector('#hud-toast');
    this.pcHintEl = this.root.querySelector('#pc-hint');
    this.touchToggleBtn = this.root.querySelector('#btn-toggle-touch');

    this.sensSlider = this.root.querySelector('#opt-sens');
    this.sensVal = this.root.querySelector('#val-sens');
    this.fovSlider = this.root.querySelector('#opt-fov');
    this.fovVal = this.root.querySelector('#val-fov');
    this.invertCheck = this.root.querySelector('#opt-inverty');
    this.fpsCheck = this.root.querySelector('#opt-fps');
    this.perfCheck = this.root.querySelector('#opt-perfstats');
  }

  bindEvents() {
    this.root.querySelector('#btn-play').addEventListener('click', () => this.callbacks.onPlay());
    this.root.querySelector('#btn-open-settings').addEventListener('click', () => this.openModal('settings'));
    this.root.querySelector('#btn-open-controls').addEventListener('click', () => this.openModal('controls'));
    this.root.querySelector('#btn-pause').addEventListener('click', () => this.callbacks.onPause());
    this.root.querySelector('#btn-resume').addEventListener('click', () => this.callbacks.onResume());
    this.root.querySelector('#btn-pause-settings').addEventListener('click', () => this.openModal('settings'));
    this.root.querySelector('#btn-respawn').addEventListener('click', () => this.callbacks.onRespawn());
    this.root.querySelector('#btn-main-menu').addEventListener('click', () => this.callbacks.onMainMenu());

    this.root.querySelector('#btn-close-settings').addEventListener('click', () => this.closeModal());
    this.root.querySelector('#btn-done-settings').addEventListener('click', () => this.closeModal());
    this.root.querySelector('#btn-close-controls').addEventListener('click', () => this.closeModal());
    this.root.querySelector('#btn-done-controls').addEventListener('click', () => this.closeModal());

    this.touchToggleBtn.addEventListener('click', () => {
      const currentlyOn = this.settings.shouldShowTouchControls();
      this.settings.set('touchControls', currentlyOn ? 'off' : 'on');
    });

    this.root.querySelectorAll('[data-graphics]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.settings.set('graphics', btn.dataset.graphics);
      });
    });

    this.root.querySelectorAll('[data-touch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.settings.set('touchControls', btn.dataset.touch);
      });
    });

    this.sensSlider.addEventListener('input', () => {
      this.settings.set('mouseSensitivity', parseFloat(this.sensSlider.value));
    });

    this.fovSlider.addEventListener('input', () => {
      this.settings.set('fov', parseInt(this.fovSlider.value, 10));
    });

    this.invertCheck.addEventListener('change', () => {
      this.settings.set('invertY', this.invertCheck.checked);
    });

    this.fpsCheck.addEventListener('change', () => {
      this.settings.set('showFps', this.fpsCheck.checked);
    });

    this.perfCheck.addEventListener('change', () => {
      this.settings.set('showPerfStats', this.perfCheck.checked);
    });

    this.root.querySelector('#btn-reset-settings').addEventListener('click', () => {
      this.settings.reset();
    });

    this.settings.subscribe(() => this.syncSettingsUI());
  }

  initMinimap(mapData) {
    this.minimap = new Minimap(this.minimapCanvas, mapData);
  }

  setLoadingProgress(pct, statusText) {
    this.loadingFill.style.width = `${Math.round(pct * 100)}%`;
    this.loadingStatus.textContent = statusText;
  }

  showScreen(mode) {
    this.loadingEl.classList.toggle('hidden', mode !== 'loading');
    this.menuEl.classList.toggle('hidden', mode !== 'menu');
    this.hudEl.classList.toggle('hidden', mode !== 'playing' && mode !== 'paused');
    this.pauseEl.classList.toggle('hidden', mode !== 'paused');
    this.closeModal();

    const showTouch = mode === 'playing' && this.settings.shouldShowTouchControls();
    this.hudEl.classList.toggle('touch-enabled', showTouch);
    this.mobileControls.setVisible(showTouch);
    this.pcHintEl.classList.toggle('hidden', showTouch);
  }

  openModal(name) {
    this.activeModal = name;
    this.settingsEl.classList.toggle('hidden', name !== 'settings');
    this.controlsEl.classList.toggle('hidden', name !== 'controls');
  }

  closeModal() {
    this.activeModal = null;
    this.settingsEl.classList.add('hidden');
    this.controlsEl.classList.add('hidden');
  }

  syncSettingsUI() {
    const gfx = this.settings.get('graphics');
    this.root.querySelectorAll('[data-graphics]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.graphics === gfx);
    });

    const touchMode = this.settings.get('touchControls');
    this.root.querySelectorAll('[data-touch]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.touch === touchMode);
    });

    const sens = this.settings.get('mouseSensitivity');
    this.sensSlider.value = String(sens);
    this.sensVal.textContent = `${sens.toFixed(1)}x`;

    const fov = this.settings.get('fov');
    this.fovSlider.value = String(fov);
    this.fovVal.textContent = `${fov}°`;

    this.invertCheck.checked = Boolean(this.settings.get('invertY'));
    const showFps = Boolean(this.settings.get('showFps'));
    this.fpsCheck.checked = showFps;
    this.fpsEl.classList.toggle('hidden', !showFps);

    const showPerf = Boolean(this.settings.get('showPerfStats'));
    this.perfCheck.checked = showPerf;
    this.perfEl.classList.toggle('hidden', !showPerf);

    const isTouchOn = this.settings.shouldShowTouchControls();
    this.touchToggleBtn.classList.toggle('is-active', isTouchOn);
    this.hudEl.classList.toggle('touch-enabled', isTouchOn);
    if (!this.hudEl.classList.contains('hidden') && this.pauseEl.classList.contains('hidden')) {
      this.mobileControls.setVisible(isTouchOn);
      this.pcHintEl.classList.toggle('hidden', isTouchOn);
    }
  }

  setDrivingMode(isDriving) {
    this.mobileControls.setDrivingMode(isDriving);
    this.speedoEl.classList.toggle('hidden', !isDriving);
    if (isDriving) {
      this.pcHintEl.innerHTML = `
        <span><kbd>W</kbd> Accel</span>
        <span><kbd>S</kbd> Brake/Rev</span>
        <span><kbd>A/D</kbd> Steer</span>
        <span><kbd>Space</kbd> Handbrake</span>
        <span><kbd>Drag</kbd> Camera</span>
        <span><kbd>E</kbd> Exit</span>
      `;
    } else {
      this.pcHintEl.innerHTML = `
        <span><kbd>WASD</kbd> Move</span>
        <span><kbd>Shift</kbd> Run</span>
        <span><kbd>Space</kbd> Jump</span>
        <span><kbd>Drag</kbd> Camera</span>
        <span><kbd>E</kbd> Use / Car</span>
        <span><kbd>Esc</kbd> Pause</span>
      `;
    }
  }

  updateHUD({
    focusPos,
    focusYaw,
    cameraYaw,
    statusTag,
    fps,
    frameMs = 16.6,
    physicsMs = 0,
    renderMs = 0,
    subSteps = 0,
    renderStats = null,
    presetLabel = 'LOW',
    zoneName,
    interactable,
    vehicle,
    isDriving,
    updateMinimap = true,
    updateStats = true,
  }) {
    if (updateMinimap && this.minimap) {
      this.minimap.render(focusPos, focusYaw, cameraYaw, vehicle, isDriving);
    }

    if (updateStats) {
      const coords = formatCoordinates(focusPos.x, focusPos.z);
      if (this._lastCoords !== coords) {
        this._lastCoords = coords;
        this.coordsEl.textContent = coords;
      }
      const fpsText = `${Math.round(fps)} FPS`;
      if (this._lastFps !== fpsText) {
        this._lastFps = fpsText;
        this.fpsEl.textContent = fpsText;
      }
      if (renderStats && !this.perfEl.classList.contains('hidden')) {
        let text =
          `${presetLabel}  DPR ${renderStats.pixelRatio}  ${frameMs.toFixed(1)}ms\n` +
          `Phys ${physicsMs.toFixed(2)}ms (${subSteps})  Rnd ${renderMs.toFixed(2)}ms\n` +
          `Draws ${renderStats.calls}  Tris ${(renderStats.triangles / 1000).toFixed(1)}k`;
        if (isDriving && vehicle) {
          text +=
            `\nSpd ${vehicle.getSpeedKmh()}  Thr ${vehicle.lastThrottle}  G:${vehicle.getGearLabel()}\n` +
            `Col ${vehicle.collisionState} (${vehicle.collisionCount})  ${vehicle.position.x.toFixed(1)},${vehicle.position.z.toFixed(1)}`;
        }
        this.perfEl.textContent = text;
      }
    }

    if (this._lastDrivingIcon !== isDriving) {
      this._lastDrivingIcon = isDriving;
      this.modeIconEl.className = isDriving
        ? 'fa-solid fa-car hud-mode-icon'
        : 'fa-solid fa-user hud-mode-icon';
    }

    if (this._lastZone !== zoneName) {
      this._lastZone = zoneName;
      this.zoneEl.textContent = zoneName;
    }

    const upperState = statusTag.toUpperCase();
    if (this._lastState !== upperState) {
      this._lastState = upperState;
      this.stateEl.textContent = upperState;
    }

    if (isDriving && vehicle) {
      const spd = String(vehicle.getSpeedKmh());
      if (this._lastSpd !== spd) {
        this._lastSpd = spd;
        this.speedoValEl.textContent = spd;
      }
      const gear = vehicle.getGearLabel();
      if (this._lastGear !== gear) {
        this._lastGear = gear;
        this.speedoGearEl.textContent = gear;
        this.speedoGearEl.dataset.gear = gear;
      }
      const colLabel = vehicle.isBraking
        ? 'BRAKE'
        : vehicle.collisionState === 'impact'
          ? 'IMPACT'
          : vehicle.collisionState === 'scrape'
            ? 'SLIDE'
            : vehicle.lastThrottle > 0
              ? 'ACCEL'
              : gear === 'R'
                ? 'REV'
                : 'READY';
      if (this._lastSpdStatus !== colLabel) {
        this._lastSpdStatus = colLabel;
        this.speedoStatusEl.textContent = colLabel;
      }
    }

    const hasInteract = Boolean(interactable);
    if (this._lastHasInteract !== hasInteract) {
      this._lastHasInteract = hasInteract;
      this.mobileControls.setInteractHighlight(hasInteract);
      this.interactPrompt.classList.toggle('hidden', !hasInteract);
    }
    if (interactable && this._lastInteractLabel !== interactable.label) {
      this._lastInteractLabel = interactable.label;
      this.interactLabel.textContent = interactable.label;
    }
  }

  showToast(message, durationMs = 4200) {
    this.toastEl.textContent = message;
    this.toastEl.classList.remove('hidden');
    if (this.toastTimeout) clearTimeout(this.toastTimeout);
    this.toastTimeout = setTimeout(() => {
      this.toastEl.classList.add('hidden');
    }, durationMs);
  }
}
