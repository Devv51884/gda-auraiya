import { GRAPHICS_PRESETS, TRAFFIC_DENSITY_PRESETS, INITIAL_PLAYER_STATE } from '../config/constants.js';
import { formatCoordinates } from '../world/GeoProjection.js';
import { Minimap } from './Minimap.js';
import { MobileControls } from './MobileControls.js';

/**
 * Manages all game UI screens: Loading screen, Main Menu, active HUD,
 * Pause menu, Settings modal, Controls reference, NPC dialogue, mission card,
 * and interaction toasts.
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
    this.dialogueNpc = null;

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
            <span>Milestone 4 &bull; Living City: AI Traffic, NPCs &amp; Missions</span>
            <span>Data &copy; OpenStreetMap contributors (ODbL 1.0)</span>
          </div>
        </div>
      </section>

      <!-- ACTIVE GAME HUD -->
      <section id="screen-hud" class="screen screen-hud hidden">
        <div class="hud-top-left">
          <div class="minimap-frame">
            <canvas id="minimap-canvas" width="164" height="164"></canvas>
            <div class="minimap-toolbar">
              <button id="btn-map-zoom-out" type="button" class="mini-btn" title="Zoom Out Minimap" aria-label="Zoom Out Minimap">
                <i class="fa-solid fa-magnifying-glass-minus" aria-hidden="true"></i>
              </button>
              <button id="btn-map-zoom-in" type="button" class="mini-btn" title="Zoom In Minimap" aria-label="Zoom In Minimap">
                <i class="fa-solid fa-magnifying-glass-plus" aria-hidden="true"></i>
              </button>
              <button id="btn-open-locations" type="button" class="mini-btn mini-btn-wide" title="Auraiya Map & Locations" aria-label="Open Auraiya Map and Locations">
                <i class="fa-solid fa-map-location-dot" aria-hidden="true"></i>
                <span>MAP</span>
              </button>
            </div>
            <div class="hud-coords-row">
              <i class="fa-solid fa-location-dot" aria-hidden="true"></i>
              <span id="hud-coords" class="hud-coords">26.4660°N  79.5125°E</span>
            </div>
          </div>

          <div id="hud-mission" class="hud-mission hidden" aria-label="Active mission">
            <div class="mission-head">
              <i class="fa-solid fa-flag-checkered" aria-hidden="true"></i>
              <span id="mission-title">Hospital Drop-Off</span>
              <button id="btn-cancel-mission" type="button" class="mission-cancel" title="Cancel Mission" aria-label="Cancel Mission">
                <i class="fa-solid fa-xmark" aria-hidden="true"></i>
              </button>
            </div>
            <div id="mission-dest" class="mission-dest">Drop Sunita at District Hospital</div>
            <div class="mission-meta">
              <span id="mission-dist">480 m</span>
              <span id="mission-reward" class="mission-reward">+ ₹ 350</span>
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
            <button id="btn-drive-cam" type="button" class="speedo-cam-btn" title="Switch Camera View (C)" aria-label="Switch Driving Camera View">
              <i class="fa-solid fa-eye" aria-hidden="true"></i>
              <span id="speedo-cam-label">REAR</span>
            </button>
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

        <!-- NPC DIALOGUE PANEL -->
        <div id="hud-dialogue" class="hud-dialogue hidden" role="dialog" aria-label="NPC Dialogue">
          <div class="dlg-header">
            <i class="fa-solid fa-comments dlg-icon" aria-hidden="true"></i>
            <div>
              <div id="dlg-name" class="dlg-name">Sunita</div>
              <div id="dlg-role" class="dlg-role">Commuter</div>
            </div>
          </div>
          <p id="dlg-text" class="dlg-text"></p>
          <div class="dlg-actions">
            <button id="btn-dlg-accept" type="button" class="btn btn-primary dlg-btn hidden">
              <i class="fa-solid fa-flag-checkered" aria-hidden="true"></i> ACCEPT RIDE
            </button>
            <button id="btn-dlg-close" type="button" class="btn btn-secondary dlg-btn">CLOSE</button>
          </div>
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
              <label for="opt-traffic">Traffic &amp; NPC Density</label>
              <div class="segmented" id="opt-traffic">
                ${Object.entries(TRAFFIC_DENSITY_PRESETS)
                  .map(([k, v]) => `<button type="button" data-traffic="${k}" class="seg-btn">${v.label}</button>`)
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

      <!-- AURAIYA MAP & LOCATIONS MODAL -->
      <section id="screen-locations" class="screen screen-overlay hidden">
        <div class="modal-card modal-wide modal-scroll">
          <div class="modal-header">
            <h2 class="modal-title"><i class="fa-solid fa-map-location-dot" aria-hidden="true"></i> AURAIYA CITY MAP</h2>
            <button id="btn-close-locations" type="button" class="btn-close" aria-label="Close map">&times;</button>
          </div>

          <div class="loc-grid">
            <div class="loc-map-col">
              <div id="regional-map-svg-wrap" class="regional-map-wrap"></div>
              <div class="map-legend">
                <span><i class="fa-solid fa-road legend-nh" aria-hidden="true"></i> NH-19</span>
                <span><i class="fa-solid fa-road legend-sh" aria-hidden="true"></i> SH-21</span>
                <span><i class="fa-solid fa-water legend-river" aria-hidden="true"></i> Yamuna</span>
                <span><i class="fa-solid fa-building legend-hosp" aria-hidden="true"></i> Hospital</span>
                <span><i class="fa-solid fa-gas-pump legend-fuel" aria-hidden="true"></i> Fuel</span>
                <span><i class="fa-solid fa-bus legend-bus" aria-hidden="true"></i> Bus</span>
                <span><i class="fa-solid fa-square-parking legend-park" aria-hidden="true"></i> Parking</span>
              </div>
              <div class="osm-attr-box">
                <i class="fa-solid fa-circle-info" aria-hidden="true"></i>
                <span>Road geometry, District Hospital, Arya Clinic, Yamuna river &amp; town pins: <strong>Data &copy; OpenStreetMap contributors (ODbL 1.0)</strong>. Subhash Chowk central block &amp; extra UP shops/stations are clearly marked gameplay placeholders.</span>
              </div>
              <div class="mission-preview-box">
                <div class="mission-preview-head">
                  <i class="fa-solid fa-flag-checkered" aria-hidden="true"></i> PASSENGER RIDES (LIVE)
                </div>
                <div class="mission-preview-item">Sunita &rarr; District Hospital <span>+₹ 350</span></div>
                <div class="mission-preview-item">Vikram &rarr; Arya Clinic <span>+₹ 280</span></div>
                <div class="mission-preview-item">Dr. Mehta &rarr; Subhash Chowk <span>+₹ 400</span></div>
              </div>
            </div>

            <div class="loc-list-col">
              <h3 class="ctrl-heading"><i class="fa-solid fa-location-dot" aria-hidden="true"></i> PLAYABLE CITY ZONES</h3>
              <div id="loc-list-playable" class="loc-list"></div>
              <h3 class="ctrl-heading loc-sub-head"><i class="fa-solid fa-compass" aria-hidden="true"></i> REGIONAL ANCHORS</h3>
              <div id="loc-list-regional" class="loc-list"></div>
            </div>
          </div>

          <div class="modal-footer">
            <button id="btn-done-locations" type="button" class="btn btn-primary">CLOSE</button>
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
    this.locationsEl = this.root.querySelector('#screen-locations');
    this.regionalMapWrap = this.root.querySelector('#regional-map-svg-wrap');
    this.playableListEl = this.root.querySelector('#loc-list-playable');
    this.regionalListEl = this.root.querySelector('#loc-list-regional');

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
    this.speedoCamLabelEl = this.root.querySelector('#speedo-cam-label');
    this.walletEl = this.root.querySelector('#hud-wallet');
    this.missionEl = this.root.querySelector('#hud-mission');
    this.missionTitleEl = this.root.querySelector('#mission-title');
    this.missionDestEl = this.root.querySelector('#mission-dest');
    this.missionDistEl = this.root.querySelector('#mission-dist');
    this.missionRewardEl = this.root.querySelector('#mission-reward');
    this.dialogueEl = this.root.querySelector('#hud-dialogue');
    this.dlgNameEl = this.root.querySelector('#dlg-name');
    this.dlgRoleEl = this.root.querySelector('#dlg-role');
    this.dlgTextEl = this.root.querySelector('#dlg-text');
    this.dlgAcceptBtn = this.root.querySelector('#btn-dlg-accept');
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
    this._lastFocusPos = { x: 0, z: 0 };
    this._osmData = null;
    this._cityPois = [];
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
    this.root.querySelector('#btn-close-locations').addEventListener('click', () => this.closeModal());
    this.root.querySelector('#btn-done-locations').addEventListener('click', () => this.closeModal());

    this.root.querySelector('#btn-dlg-close').addEventListener('click', () => this.closeDialogue());
    this.dlgAcceptBtn.addEventListener('click', () => {
      if (this.dialogueNpc && this.dialogueNpc.mission && this.callbacks.onAcceptMission) {
        this.callbacks.onAcceptMission(this.dialogueNpc.mission);
      }
      this.closeDialogue();
    });
    this.root.querySelector('#btn-cancel-mission').addEventListener('click', () => {
      if (this.callbacks.onCancelMission) this.callbacks.onCancelMission();
    });

    const camBtn = this.root.querySelector('#btn-drive-cam');
    if (camBtn) {
      camBtn.addEventListener('click', () => {
        if (this.callbacks.onToggleCamera) this.callbacks.onToggleCamera();
      });
    }

    this.root.querySelector('#btn-map-zoom-in').addEventListener('click', () => {
      if (this.minimap) this.minimap.zoomIn();
    });
    this.root.querySelector('#btn-map-zoom-out').addEventListener('click', () => {
      if (this.minimap) this.minimap.zoomOut();
    });
    this.root.querySelector('#btn-open-locations').addEventListener('click', () => {
      this._renderLocationsModal(this._lastFocusPos);
      this.openModal('locations');
    });

    this.touchToggleBtn.addEventListener('click', () => {
      const currentlyOn = this.settings.shouldShowTouchControls();
      this.settings.set('touchControls', currentlyOn ? 'off' : 'on');
    });

    this.root.querySelectorAll('[data-graphics]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.settings.set('graphics', btn.dataset.graphics);
      });
    });

    this.root.querySelectorAll('[data-traffic]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.settings.set('trafficDensity', btn.dataset.traffic);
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

  initMinimap(mapData, cityExpansion = null) {
    this.minimap = new Minimap(this.minimapCanvas, mapData, cityExpansion);
  }

  setCityData(osmData, cityPois = []) {
    this._osmData = osmData;
    this._cityPois = cityPois;
  }

  _bearingLabel(dx, dz) {
    const deg = (Math.atan2(dx, -dz) * 180) / Math.PI;
    const norm = (deg + 360) % 360;
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return dirs[Math.round(norm / 45) % 8];
  }

  _formatDist(m) {
    return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
  }

  _renderLocationsModal(focusPos) {
    if (!this._osmData) return;
    const osm = this._osmData;

    // 1. Render lightweight SVG Regional Overview directly from real OSM NH-19 + Yamuna polylines
    const vw = 340;
    const vh = 220;
    // Regional bbox covering Sarai Ajitmal (W), Dibiyapur (NE), Yamuna (S)
    const minX = -21000;
    const maxX = 11000;
    const minZ = -20500;
    const maxZ = 8000;
    const sx = (x) => (((x - minX) / (maxX - minX)) * (vw - 24) + 12).toFixed(1);
    const sy = (z) => (((z - minZ) / (maxZ - minZ)) * (vh - 24) + 12).toFixed(1);

    const makePaths = (lines, color, width) =>
      lines
        .map((pts) => {
          const d = pts.map(([px, pz], i) => `${i === 0 ? 'M' : 'L'}${sx(px)},${sy(pz)}`).join(' ');
          return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
        })
        .join('');

    const pins = osm.anchors
      .filter((a) => ['subhash_chowk', 'dibiyapur', 'phaphund', 'muradganj', 'sarai_ajitmal', 'yamuna_river'].includes(a.id))
      .map((a) => {
        const px = sx(a.x);
        const py = sy(a.z);
        const col = a.id === 'subhash_chowk' ? '#f59e0b' : a.id === 'yamuna_river' ? '#38bdf8' : '#e2e8f0';
        const short = a.id === 'subhash_chowk' ? 'Auraiya' : a.id === 'sarai_ajitmal' ? 'Ajitmal' : a.id === 'yamuna_river' ? 'Yamuna' : a.name;
        return `<g><circle cx="${px}" cy="${py}" r="${a.id === 'subhash_chowk' ? 4.5 : 3}" fill="${col}" stroke="#0b0f14" stroke-width="1"/><text x="${Number(px) + 5}" y="${Number(py) + 3}" fill="${col}" font-size="9" font-weight="700">${short}</text></g>`;
      })
      .join('');

    this.regionalMapWrap.innerHTML = `
      <svg viewBox="0 0 ${vw} ${vh}" class="regional-svg" role="img" aria-label="Auraiya district OpenStreetMap overview">
        <rect width="${vw}" height="${vh}" rx="8" fill="#101820"/>
        ${makePaths(osm.regional.yamuna || [], '#0ea5e9', 2.4)}
        ${makePaths(osm.regional.nh19 || [], '#f59e0b', 2.0)}
        ${pins}
        <text x="${vw - 10}" y="16" text-anchor="end" fill="#94a3b8" font-size="9" font-weight="700">N ▲</text>
        <text x="10" y="${vh - 8}" fill="#64748b" font-size="8">Real OSM corridor • © OpenStreetMap contributors</text>
      </svg>
    `;

    // 2. Playable City Locations (with safe offset fast-travel GO button facing the landmark!)
    const playableItems = [
      ...osm.anchors.filter((a) => a.playable).map((a) => {
        const spawnX = a.id === 'district_hospital' ? a.x + 18 : a.id === 'arya_clinic' ? a.x + 18 : a.id === 'subhash_chowk' ? 14 : a.x;
        const spawnZ = a.id === 'district_hospital' ? a.z + 16 : a.id === 'arya_clinic' ? a.z + 16 : a.id === 'subhash_chowk' ? 22 : a.z;
        const yaw = a.id === 'subhash_chowk' ? Math.PI : Math.atan2(a.x - spawnX, a.z - spawnZ);
        return {
          name: a.name,
          x: spawnX,
          z: spawnZ,
          yaw,
          verified: a.verified,
          note: a.sourceNote,
          icon: a.category === 'hospital' || a.category === 'clinic' ? 'fa-building' : a.category === 'highway' ? 'fa-road' : 'fa-location-dot',
        };
      }),
      ...this._cityPois
        .filter((p) => p.type === 'fuel')
        .map((p) => {
          const sx = p.x + 14;
          const sz = p.z + 12;
          return {
            name: p.name.replace(' (Placeholder)', ''),
            x: sx,
            z: sz,
            yaw: Math.atan2(p.x - sx, p.z - sz),
            verified: false,
            note: 'UP-style placeholder petrol station near real corridor',
            icon: 'fa-gas-pump',
          };
        }),
    ];

    this.playableListEl.innerHTML = '';
    for (const item of playableItems) {
      const dx = item.x - focusPos.x;
      const dz = item.z - focusPos.z;
      const row = document.createElement('div');
      row.className = 'loc-row';
      row.innerHTML = `
        <div class="loc-row-main">
          <i class="fa-solid ${item.icon} loc-icon" aria-hidden="true"></i>
          <div>
            <div class="loc-name">${item.name} <span class="loc-badge ${item.verified ? 'is-osm' : 'is-ph'}">${item.verified ? 'OSM' : 'HUB/PH'}</span></div>
            <div class="loc-meta">${this._formatDist(Math.hypot(dx, dz))} ${this._bearingLabel(dx, dz)} &bull; ${item.note}</div>
          </div>
        </div>
        <button type="button" class="loc-go-btn" aria-label="Go to ${item.name}">GO</button>
      `;
      row.querySelector('.loc-go-btn').addEventListener('click', () => {
        if (this.callbacks.onTeleport) {
          this.callbacks.onTeleport(item.x, item.z, item.name, item.yaw);
        }
      });
      this.playableListEl.appendChild(row);
    }

    // 3. Regional Anchors (outside starter chunked playable box — real verified distances & coords!)
    const regAnchors = osm.anchors.filter((a) => !a.playable);
    this.regionalListEl.innerHTML = regAnchors
      .map((a) => {
        const dx = a.x - focusPos.x;
        const dz = a.z - focusPos.z;
        const icon = a.category === 'river' ? 'fa-water' : 'fa-compass';
        return `
          <div class="loc-row">
            <div class="loc-row-main">
              <i class="fa-solid ${icon} loc-icon loc-icon-muted" aria-hidden="true"></i>
              <div>
                <div class="loc-name">${a.name} <span class="loc-badge is-osm">VERIFIED</span></div>
                <div class="loc-meta">${a.lat.toFixed(4)}°N ${a.lon.toFixed(4)}°E &bull; ${this._formatDist(Math.hypot(dx, dz))} ${this._bearingLabel(dx, dz)}</div>
              </div>
            </div>
            <span class="loc-future">M4+</span>
          </div>
        `;
      })
      .join('');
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
    this.locationsEl.classList.toggle('hidden', name !== 'locations');
  }

  closeModal() {
    this.activeModal = null;
    this.settingsEl.classList.add('hidden');
    this.controlsEl.classList.add('hidden');
    this.locationsEl.classList.add('hidden');
  }

  syncSettingsUI() {
    const gfx = this.settings.get('graphics');
    this.root.querySelectorAll('[data-graphics]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.graphics === gfx);
    });

    const traffic = this.settings.get('trafficDensity');
    this.root.querySelectorAll('[data-traffic]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.traffic === traffic);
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

  setWallet(amount) {
    if (this.walletEl) {
      this.walletEl.textContent = `₹ ${Math.round(amount).toLocaleString('en-IN')}`;
    }
  }

  openDialogue(npc) {
    this.dialogueNpc = npc;
    this.dlgNameEl.textContent = npc.name;
    this.dlgRoleEl.textContent = npc.role;
    this.dlgTextEl.textContent = npc.dialogue;
    this.dlgAcceptBtn.classList.toggle('hidden', !npc.mission);
    if (npc.mission) {
      this.dlgAcceptBtn.innerHTML = `<i class="fa-solid fa-flag-checkered" aria-hidden="true"></i> ACCEPT RIDE (+₹ ${npc.mission.reward})`;
    }
    this.dialogueEl.classList.remove('hidden');
  }

  closeDialogue() {
    this.dialogueNpc = null;
    if (this.dialogueEl) this.dialogueEl.classList.add('hidden');
  }

  setDriveCameraLabel(view) {
    if (this.speedoCamLabelEl) {
      this.speedoCamLabelEl.textContent = view === 'front' ? 'FRONT' : 'REAR';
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
        <span><kbd>Space</kbd> Brake</span>
        <span><kbd>C</kbd> Cam</span>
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
    chunkStats = null,
    trafficStats = null,
    pedStats = null,
    mapExtra = null,
    activeMission = null,
    missionDistance = null,
    presetLabel = 'LOW',
    zoneName,
    interactable,
    vehicle,
    isDriving,
    updateMinimap = true,
    updateStats = true,
  }) {
    this._lastFocusPos = focusPos;
    if (updateMinimap && this.minimap) {
      this.minimap.render(focusPos, focusYaw, cameraYaw, vehicle, isDriving, mapExtra);
    }

    // Active passenger mission card
    if (this.missionEl) {
      this.missionEl.classList.toggle('hidden', !activeMission);
      if (activeMission) {
        this.missionTitleEl.textContent = activeMission.title;
        this.missionDestEl.textContent = `Drop ${activeMission.passenger} at ${activeMission.destName}`;
        this.missionRewardEl.textContent = `+ ₹ ${activeMission.reward}`;
        if (missionDistance !== null) {
          this.missionDistEl.textContent = this._formatDist(missionDistance);
        }
      }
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
        if (chunkStats) {
          text += `\nChk ${chunkStats.loaded}/${chunkStats.totalIndexed}  LOD ${chunkStats.lodHigh}/${chunkStats.lodLow}  Col ${chunkStats.chunkColliders}`;
        }
        if (trafficStats || pedStats) {
          text += `\nAI ${trafficStats ? trafficStats.active : 0}V  ${pedStats ? pedStats.active : 0}P`;
        }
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
      if (this.speedoCarEl && this._lastCarName !== vehicle.name) {
        this._lastCarName = vehicle.name;
        this.speedoCarEl.textContent = vehicle.name;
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
