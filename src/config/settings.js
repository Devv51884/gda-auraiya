import { DEFAULT_SETTINGS, STORAGE_KEYS } from './constants.js';

export function isMobileDevice() {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const isAndroidOrIOS = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const coarse = typeof window !== 'undefined' ? (window.matchMedia?.('(pointer: coarse)')?.matches ?? false) : false;
  return isAndroidOrIOS || coarse;
}

/**
 * Manages persisted user settings using LocalStorage with safe fallbacks.
 */
export class SettingsManager {
  constructor() {
    this.defaults = {
      ...DEFAULT_SETTINGS,
      graphics: isMobileDevice() ? 'low' : 'medium',
      trafficDensity: isMobileDevice() ? 'low' : 'medium',
    };
    this.values = { ...this.defaults };
    this.listeners = new Set();
    this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.settings);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.values = { ...this.defaults, ...parsed };
      } else {
        this.values = { ...this.defaults };
      }
    } catch {
      this.values = { ...this.defaults };
    }
    return this.values;
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(this.values));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }

  get(key) {
    return this.values[key];
  }

  set(key, value) {
    if (this.values[key] === value) return;
    this.values[key] = value;
    this.save();
    this.emit();
  }

  update(patch) {
    let changed = false;
    for (const [k, v] of Object.entries(patch)) {
      if (this.values[k] !== v) {
        this.values[k] = v;
        changed = true;
      }
    }
    if (changed) {
      this.save();
      this.emit();
    }
  }

  reset() {
    this.values = { ...DEFAULT_SETTINGS };
    this.save();
    this.emit();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    for (const fn of this.listeners) {
      fn(this.values);
    }
  }

  shouldShowTouchControls() {
    if (this.values.touchControls === 'on') return true;
    if (this.values.touchControls === 'off') return false;
    const coarse = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
    const touchCapable = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    return coarse || (touchCapable && window.innerWidth <= 920);
  }
}
