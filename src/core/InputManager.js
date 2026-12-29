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
    this.lookDelta = { x: 0, y: 0 };

    this.runHeld = false;
    this.runToggled = false;
    this.jumpQueued = false;
    this.interactQueued = false;
    this.pauseQueued = false;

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
      this.moveVector.x = 0;
      this.moveVector.y = 0;
      this.runHeld = false;
      this.jumpQueued = false;
      this.interactQueued = false;
      this.isDragging = false;
      this.releasePointerLock();
    }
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
        if (e.code === 'KeyC') {
          // Optional quick pointer lock toggle / camera reset not conflicting with movement
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.isDragging = false;
    });

    document.addEventListener('pointerlockchange', () => {
      this.isPointerLocked = document.pointerLockElement === this.canvas;
    });

    document.addEventListener('pointerlockerror', () => {
      this.isPointerLocked = false;
    });

    // Mouse look: supports BOTH Pointer Lock and click-drag fallback (great in webviews/sandboxes)
    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.active) return;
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
        this.lookDelta.x += e.movementX * sens;
        this.lookDelta.y += e.movementY * sens * invert;
      } else if (this.isDragging) {
        const dx = e.clientX - this.lastPointer.x;
        const dy = e.clientY - this.lastPointer.y;
        this.lastPointer.x = e.clientX;
        this.lastPointer.y = e.clientY;
        this.lookDelta.x += dx * sens * 1.15;
        this.lookDelta.y += dy * sens * 1.15 * invert;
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

  /** Called by MobileControls camera swipe pad. */
  addTouchLook(dx, dy) {
    if (!this.active) return;
    const sens = this.settings.get('mouseSensitivity') ?? 1.0;
    const invert = this.settings.get('invertY') ? -1 : 1;
    this.lookDelta.x += dx * sens;
    this.lookDelta.y += dy * sens * invert;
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

  isRunning() {
    return (
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.runHeld ||
      this.runToggled
    );
  }

  consumeLookDelta() {
    const out = { x: this.lookDelta.x, y: this.lookDelta.y };
    this.lookDelta.x = 0;
    this.lookDelta.y = 0;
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

  consumePause() {
    const q = this.pauseQueued;
    this.pauseQueued = false;
    return q;
  }
}
