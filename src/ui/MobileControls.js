/**
 * Responsive multi-touch controls overlay for Android / POCO X6 5G landscape
 * upgraded with official Font Awesome Free icons and robust pointer tracking.
 *
 * Walking: Joystick, RUN, JUMP, USE
 * Driving: LEFT/RIGHT steer, GAS, BRAKE, REV, EXIT
 */
export class MobileControls {
  constructor(container, input) {
    this.container = container;
    this.input = input;

    this.joyPointerId = null;
    this.joyOrigin = { x: 0, y: 0 };
    this.joyMaxRadius = 46;

    this.lookPointerId = null;
    this.lookLast = { x: 0, y: 0 };
    this.isDriving = false;

    this.el = document.createElement('div');
    this.el.id = 'mobile-controls';
    this.el.className = 'mobile-controls hidden';
    this.el.innerHTML = `
      <div id="touch-look-zone" class="touch-look-zone" aria-label="Camera swipe area"></div>

      <!-- WALKING CONTROLS -->
      <div id="touch-walk-group" class="touch-mode-group">
        <div id="touch-joystick-base" class="touch-joystick-base" aria-label="Movement joystick">
          <div class="touch-joystick-ring"></div>
          <div id="touch-joystick-knob" class="touch-joystick-knob"></div>
        </div>

        <div class="touch-actions">
          <button id="btn-touch-run" type="button" class="touch-btn touch-btn-sm" aria-label="Toggle Run">
            <i class="fa-solid fa-person-running" aria-hidden="true"></i>
            <span class="touch-btn-label">RUN</span>
          </button>
          <button id="btn-touch-interact" type="button" class="touch-btn touch-btn-sm touch-btn-accent" aria-label="Use or Enter Vehicle">
            <i id="touch-interact-icon" class="fa-solid fa-car" aria-hidden="true"></i>
            <span class="touch-btn-label">USE</span>
          </button>
          <button id="btn-touch-jump" type="button" class="touch-btn touch-btn-lg" aria-label="Jump">
            <i class="fa-solid fa-person-arrow-up-from-line" aria-hidden="true"></i>
            <span class="touch-btn-label">JUMP</span>
          </button>
        </div>
      </div>

      <!-- DRIVING CONTROLS -->
      <div id="touch-drive-group" class="touch-mode-group hidden">
        <div class="touch-steer-pad" aria-label="Steering controls">
          <button id="btn-touch-left" type="button" class="touch-btn touch-steer-btn" aria-label="Steer Left">
            <i class="fa-solid fa-arrow-left" aria-hidden="true"></i>
          </button>
          <button id="btn-touch-right" type="button" class="touch-btn touch-steer-btn" aria-label="Steer Right">
            <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
          </button>
        </div>

        <div class="touch-drive-actions">
          <button id="btn-touch-exit" type="button" class="touch-btn touch-btn-exit touch-btn-accent" aria-label="Exit Vehicle">
            <i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i>
            <span>EXIT</span>
          </button>
          <div class="touch-pedals">
            <button id="btn-touch-rev" type="button" class="touch-btn touch-pedal touch-pedal-rev" aria-label="Reverse">
              <i class="fa-solid fa-backward" aria-hidden="true"></i>
              <span class="touch-btn-label">REV</span>
            </button>
            <button id="btn-touch-brake" type="button" class="touch-btn touch-pedal touch-pedal-brake" aria-label="Brake">
              <i class="fa-solid fa-hand" aria-hidden="true"></i>
              <span class="touch-btn-label">BRAKE</span>
            </button>
            <button id="btn-touch-gas" type="button" class="touch-btn touch-pedal touch-pedal-gas" aria-label="Accelerate">
              <i class="fa-solid fa-gas-pump" aria-hidden="true"></i>
              <span class="touch-btn-label">GAS</span>
            </button>
          </div>
        </div>
      </div>
    `;
    this.container.appendChild(this.el);

    this.walkGroup = this.el.querySelector('#touch-walk-group');
    this.driveGroup = this.el.querySelector('#touch-drive-group');
    this.joyBase = this.el.querySelector('#touch-joystick-base');
    this.joyKnob = this.el.querySelector('#touch-joystick-knob');
    this.lookZone = this.el.querySelector('#touch-look-zone');
    this.btnJump = this.el.querySelector('#btn-touch-jump');
    this.btnRun = this.el.querySelector('#btn-touch-run');
    this.btnInteract = this.el.querySelector('#btn-touch-interact');
    this.btnExit = this.el.querySelector('#btn-touch-exit');

    this.bind();
  }

  setVisible(visible) {
    this.el.classList.toggle('hidden', !visible);
    if (!visible) {
      this.resetJoystick();
      this.input.resetDriveTouch();
      this.lookPointerId = null;
    }
  }

  setDrivingMode(driving) {
    if (this.isDriving === driving) return;
    this.isDriving = driving;
    this.walkGroup.classList.toggle('hidden', driving);
    this.driveGroup.classList.toggle('hidden', !driving);
    this.resetJoystick();
    this.input.resetDriveTouch();
  }

  setInteractHighlight(active) {
    this.btnInteract.classList.toggle('is-highlight', active);
  }

  resetJoystick() {
    this.joyPointerId = null;
    this.joyKnob.style.transform = 'translate(0px, 0px)';
    this.input.setVirtualMove(0, 0);
  }

  _bindHoldButton(btn, controlKey) {
    const activePointers = new Set();

    const syncState = () => {
      const pressed = activePointers.size > 0;
      btn.classList.toggle('is-active', pressed);
      this.input.setDriveTouchControl(controlKey, pressed);
    };

    const down = (e) => {
      e.preventDefault();
      e.stopPropagation();
      activePointers.add(e.pointerId);
      syncState();
    };

    const up = (e) => {
      if (activePointers.delete(e.pointerId)) {
        syncState();
      }
    };

    // Intentionally avoid setPointerCapture / lostpointercapture drop bugs on multi-touch Android Chrome
    btn.addEventListener('pointerdown', down, { passive: false });
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('blur', () => {
      activePointers.clear();
      syncState();
    });
  }

  bind() {
    // Virtual joystick
    this.joyBase.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.joyPointerId = e.pointerId;
      try {
        this.joyBase.setPointerCapture?.(e.pointerId);
      } catch {
        // Safe fallback
      }
      const rect = this.joyBase.getBoundingClientRect();
      this.joyOrigin.x = rect.left + rect.width * 0.5;
      this.joyOrigin.y = rect.top + rect.height * 0.5;
      this.updateJoystick(e.clientX, e.clientY);
    }, { passive: false });

    this.joyBase.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      e.preventDefault();
      this.updateJoystick(e.clientX, e.clientY);
    }, { passive: false });

    const endJoy = (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      this.resetJoystick();
    };
    this.joyBase.addEventListener('pointerup', endJoy);
    this.joyBase.addEventListener('pointercancel', endJoy);
    window.addEventListener('pointerup', endJoy);

    // Camera swipe area on upper/right viewport
    this.lookZone.addEventListener('pointerdown', (e) => {
      if (this.lookPointerId !== null) return;
      e.preventDefault();
      this.lookPointerId = e.pointerId;
      this.lookLast.x = e.clientX;
      this.lookLast.y = e.clientY;
    }, { passive: false });

    this.lookZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.lookPointerId) return;
      e.preventDefault();
      const dx = e.clientX - this.lookLast.x;
      const dy = e.clientY - this.lookLast.y;
      this.lookLast.x = e.clientX;
      this.lookLast.y = e.clientY;
      this.input.addTouchLook(dx, dy);
    }, { passive: false });

    const endLook = (e) => {
      if (e.pointerId !== this.lookPointerId) return;
      this.lookPointerId = null;
    };
    this.lookZone.addEventListener('pointerup', endLook);
    this.lookZone.addEventListener('pointercancel', endLook);
    window.addEventListener('pointerup', endLook);

    // Walking buttons
    this.btnJump.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.input.triggerJump();
    }, { passive: false });

    this.btnInteract.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.input.triggerInteract();
    }, { passive: false });

    this.btnRun.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const active = this.input.toggleTouchRun();
      this.btnRun.classList.toggle('is-active', active);
    }, { passive: false });

    // Multi-touch safe driving controls
    this._bindHoldButton(this.el.querySelector('#btn-touch-left'), 'left');
    this._bindHoldButton(this.el.querySelector('#btn-touch-right'), 'right');
    this._bindHoldButton(this.el.querySelector('#btn-touch-gas'), 'gas');
    this._bindHoldButton(this.el.querySelector('#btn-touch-brake'), 'brake');
    this._bindHoldButton(this.el.querySelector('#btn-touch-rev'), 'reverse');

    this.btnExit.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.input.triggerInteract();
    }, { passive: false });
  }

  updateJoystick(clientX, clientY) {
    let dx = clientX - this.joyOrigin.x;
    let dy = clientY - this.joyOrigin.y;
    const dist = Math.hypot(dx, dy);
    if (dist > this.joyMaxRadius) {
      dx = (dx / dist) * this.joyMaxRadius;
      dy = (dy / dist) * this.joyMaxRadius;
    }
    this.joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    this.input.setVirtualMove(dx / this.joyMaxRadius, -dy / this.joyMaxRadius);
  }
}
