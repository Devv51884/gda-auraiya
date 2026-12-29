/**
 * Responsive touch controls overlay for Android / mobile viewports
 * (also previewable on desktop via Settings or HUD toggle).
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

    this.el = document.createElement('div');
    this.el.id = 'mobile-controls';
    this.el.className = 'mobile-controls hidden';
    this.el.innerHTML = `
      <div id="touch-look-zone" class="touch-look-zone" aria-label="Camera swipe area"></div>

      <div id="touch-joystick-base" class="touch-joystick-base" aria-label="Movement joystick">
        <div class="touch-joystick-ring"></div>
        <div id="touch-joystick-knob" class="touch-joystick-knob"></div>
      </div>

      <div class="touch-actions">
        <button id="btn-touch-run" type="button" class="touch-btn touch-btn-sm" aria-label="Toggle Run">
          RUN
        </button>
        <button id="btn-touch-interact" type="button" class="touch-btn touch-btn-sm touch-btn-accent" aria-label="Interact">
          USE
        </button>
        <button id="btn-touch-jump" type="button" class="touch-btn touch-btn-lg" aria-label="Jump">
          JUMP
        </button>
      </div>
    `;
    this.container.appendChild(this.el);

    this.joyBase = this.el.querySelector('#touch-joystick-base');
    this.joyKnob = this.el.querySelector('#touch-joystick-knob');
    this.lookZone = this.el.querySelector('#touch-look-zone');
    this.btnJump = this.el.querySelector('#btn-touch-jump');
    this.btnRun = this.el.querySelector('#btn-touch-run');
    this.btnInteract = this.el.querySelector('#btn-touch-interact');

    this.bind();
  }

  setVisible(visible) {
    this.el.classList.toggle('hidden', !visible);
    if (!visible) {
      this.resetJoystick();
      this.lookPointerId = null;
    }
  }

  resetJoystick() {
    this.joyPointerId = null;
    this.joyKnob.style.transform = 'translate(0px, 0px)';
    this.input.setVirtualMove(0, 0);
  }

  bind() {
    // Virtual joystick (pointer events handle both touch and mouse testing)
    this.joyBase.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.joyPointerId = e.pointerId;
      this.joyBase.setPointerCapture(e.pointerId);
      const rect = this.joyBase.getBoundingClientRect();
      this.joyOrigin.x = rect.left + rect.width * 0.5;
      this.joyOrigin.y = rect.top + rect.height * 0.5;
      this.updateJoystick(e.clientX, e.clientY);
    });

    this.joyBase.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      e.preventDefault();
      this.updateJoystick(e.clientX, e.clientY);
    });

    const endJoy = (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      this.resetJoystick();
    };
    this.joyBase.addEventListener('pointerup', endJoy);
    this.joyBase.addEventListener('pointercancel', endJoy);

    // Camera swipe area on right side of screen
    this.lookZone.addEventListener('pointerdown', (e) => {
      if (this.lookPointerId !== null) return;
      e.preventDefault();
      this.lookPointerId = e.pointerId;
      this.lookZone.setPointerCapture(e.pointerId);
      this.lookLast.x = e.clientX;
      this.lookLast.y = e.clientY;
    });

    this.lookZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.lookPointerId) return;
      e.preventDefault();
      const dx = e.clientX - this.lookLast.x;
      const dy = e.clientY - this.lookLast.y;
      this.lookLast.x = e.clientX;
      this.lookLast.y = e.clientY;
      this.input.addTouchLook(dx * 1.6, dy * 1.6);
    });

    const endLook = (e) => {
      if (e.pointerId !== this.lookPointerId) return;
      this.lookPointerId = null;
    };
    this.lookZone.addEventListener('pointerup', endLook);
    this.lookZone.addEventListener('pointercancel', endLook);

    // Action buttons
    this.btnJump.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.input.triggerJump();
    });

    this.btnInteract.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.input.triggerInteract();
    });

    this.btnRun.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const active = this.input.toggleTouchRun();
      this.btnRun.classList.toggle('is-active', active);
    });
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
