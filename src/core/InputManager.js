/**
 * Unified input handler for PC (keyboard + Pointer Lock / drag mouse look)
 * and Mobile (virtual joystick, camera swipe zone, action buttons).
 */
export class InputManager {
  constructor(canvas, settings) {
    this.canvas = canvas;
    this.settings = settings;

    this.keys = new Set();
    this.moveVector = { x: 0, y: 0 }; // Touch joystick (-1..1)
    this.lookDelta = { x: 0, y: 0, isTouch: false };

    this.runHeld = false;
    this.runToggled = false;
    this.jumpQueued = false;
    this.interactQueued = false;
    this.cameraToggleQueued = false;
    this.pauseQueued = false;

    // Dedicated mobile driving touch state (multi-touch safe)
    this.driveTouch = {
      gas: false,
      brake: false,
      reverse: false,
      left: false,
      right: false,
    };

    this.isPointerLocked = false;
    this.isDragging = false;
    this.lastPointer = { x: 0, y: 0 };
    this.active = false; // Enabled only during active gameplay

    this.bindEvents();
  }

  setActive(active) {
    this.active = active;
    if (!active) {
      this.keys.clear();
      this.resetWalkState();
      this.lookDelta.x = 0;
      this.lookDelta.y = 0;
      this.interactQueued = false;
      this.cameraToggleQueued = false;
      this.resetDriveTouch();
      this.isDragging = false;
      this.releasePointerLock();
    }
  }

  resetWalkState() {
    this.moveVector.x = 0;
    this.moveVector.y = 0;
    this.runHeld = false;
    this.runToggled = false;
    this.jumpQueued = false;
  }

  resetDriveTouch() {
    this.driveTouch.gas = false;
    this.driveTouch.brake = false;
    this.driveTouch.reverse = false;
    this.driveTouch.left = false;
    this.driveTouch.right = false;
  }

  bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' || e.key === 'Escape') {
        if (e.repeat) return;
        e.preventDefault();
        if (this.onPauseKey) {
          this.onPauseKey();
        } else {
          this.pauseQueued = true;
        }
        return;
      }
      if (!this.active) return;

      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      const wasDown = this.keys.has(e.code);
      this.keys.add(e.code);

      if (!wasDown) {
        if (e.code === 'Space') this.jumpQueued = true;
        if (e.code === 'KeyE') this.interactQueued = true;
        if (e.code === 'KeyC') this.cameraToggleQueued = true;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.resetDriveTouch();
      this.isDragging = false;
    });

    document.addEventListener('pointerlockchange', () => {
      this.isPointerLocked = document.pointerLockElement === this.canvas;
    });

    document.addEventListener('pointerlockerror', () => {
      this.isPointerLocked = false;
    });

    // Mouse look: supports BOTH Pointer Lock and click-drag fallback
    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.active || e.button !== 0) return;
      this.isDragging = true;
      this.lastPointer.x = e.clientX;
      this.lastPointer.y = e.clientY;
    });

    window.addEventListener('mouseup', () => {
      this.isDragging = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.active) return;
      const sens = this.settings.get('mouseSensitivity') ?? 1.0;
      const invert = this.settings.get('invertY') ? -1 : 1;

      if (this.isPointerLocked) {
        const dx = Math.max(-85, Math.min(85, e.movementX || 0));
        const dy = Math.max(-85, Math.min(85, e.movementY || 0));
        this.lookDelta.x += dx * sens;
        this.lookDelta.y += dy * sens * invert;
        this.lookDelta.isTouch = false;
      } else if (this.isDragging) {
        const dx = Math.max(-85, Math.min(85, e.clientX - this.lastPointer.x));
        const dy = Math.max(-85, Math.min(85, e.clientY - this.lastPointer.y));
        this.lastPointer.x = e.clientX;
        this.lastPointer.y = e.clientY;
        this.lookDelta.x += dx * sens;
        this.lookDelta.y += dy * sens * invert;
        this.lookDelta.isTouch = false;
      }
    });

    // Request Pointer Lock on double-click of canvas (never throws unhandled errors)
    this.canvas.addEventListener('dblclick', () => {
      if (!this.active || this.settings.shouldShowTouchControls()) return;
      this.requestPointerLock();
    });
  }

  requestPointerLock() {
    try {
      if (this.canvas.requestPointerLock) {
        const res = this.canvas.requestPointerLock();
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
    } catch {
      // Fallback drag look remains active
    }
  }

  releasePointerLock() {
    try {
      if (document.pointerLockElement === this.canvas && document.exitPointerLock) {
        document.exitPointerLock();
      }
    } catch {
      // Ignore
    }
  }

  /** Called by MobileControls joystick (-1..1). */
  setVirtualMove(x, y) {
    this.moveVector.x = x;
    this.moveVector.y = y;
  }

  /** Called by MobileControls driving buttons. */
  setDriveTouchControl(control, pressed) {
    if (control in this.driveTouch) {
      this.driveTouch[control] = Boolean(pressed);
    }
  }

  /** Called by MobileControls camera swipe pad. */
  addTouchLook(dx, dy) {
    if (!this.active) return;
    const sens = this.settings.get('mouseSensitivity') ?? 1.0;
    const invert = this.settings.get('invertY') ? -1 : 1;
    const cx = Math.max(-75, Math.min(75, dx));
    const cy = Math.max(-75, Math.min(75, dy));
    this.lookDelta.x += cx * sens;
    this.lookDelta.y += cy * sens * invert;
    this.lookDelta.isTouch = true;
  }

  triggerJump() {
    if (this.active) this.jumpQueued = true;
  }

  triggerInteract() {
    if (this.active) this.interactQueued = true;
  }

  setTouchRun(held) {
    this.runHeld = held;
  }

  toggleTouchRun() {
    this.runToggled = !this.runToggled;
    return this.runToggled;
  }

  /** Returns normalized movement intent in camera-local XZ space: x = right, y = forward. */
  getMoveInput() {
    let x = this.moveVector.x;
    let y = this.moveVector.y;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;

    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  /** Returns unified PC + mobile driving input. */
  getDriveInput() {
    const accel = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.driveTouch.gas;
    const brakeKey = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    const handbrake = this.keys.has('Space') || this.driveTouch.brake;
    const reverse = brakeKey || this.driveTouch.reverse;

    let steer = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.driveTouch.left) steer -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.driveTouch.right) steer += 1;

    return {
      throttle: accel ? 1 : 0,
      brakeOrReverse: reverse ? 1 : 0,
      handbrake,
      steer,
      explicitReverse: this.driveTouch.reverse,
    };
  }

  isRunning() {
    return (
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.runHeld ||
      this.runToggled
    );
  }

  consumeLookDelta() {
    const out = {
      x: this.lookDelta.x,
      y: this.lookDelta.y,
      isTouch: this.lookDelta.isTouch,
    };
    this.lookDelta.x = 0;
    this.lookDelta.y = 0;
    this.lookDelta.isTouch = false;
    return out;
  }

  consumeJump() {
    const q = this.jumpQueued;
    this.jumpQueued = false;
    return q;
  }

  consumeInteract() {
    const q = this.interactQueued;
    this.interactQueued = false;
    return q;
  }

  consumeCameraToggle() {
    const q = this.cameraToggleQueued;
    this.cameraToggleQueued = false;
    return q;
  }

  consumePause() {
    const q = this.pauseQueued;
    this.pauseQueued = false;
    return q;
  }
}
