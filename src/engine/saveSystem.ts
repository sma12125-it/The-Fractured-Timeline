import type { GameSettings, GraphicsQuality, WorldSnapshot } from '../types/game';
import { DEFAULT_TIMELINE_FLAGS } from './butterflyEngine';
import { LANDMARKS } from './terrain';

const SAVE_KEY = 'fractured_timeline_save_v1';
const SETTINGS_KEY = 'fractured_timeline_settings_v1';

export function detectDefaultQuality(): GraphicsQuality {
  try {
    const isMobile = /iPhone|iPad|Android/i.test(navigator.userAgent);
    if (isMobile) return 'low';
    const cores = navigator.hardwareConcurrency || 4;
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu)) {
        return 'medium';
      }
    }
    if (cores >= 8) return 'high';
    if (cores >= 4) return 'medium';
    return 'low';
  } catch {
    return 'medium';
  }
}

export function createDefaultSettings(): GameSettings {
  return {
    language: 'en',
    quality: detectDefaultQuality(),
    resolutionScale: 1.0,
    mouseSensitivity: 1.0,
    invertY: false,
    showTouchControls: 'auto',
    reducedShake: false,
    highContrastHud: false,
    dayCycleSpeed: 0.7,
    audio: {
      master: 0.7,
      ambience: 0.65,
      sfx: 0.85,
      muted: false,
    },
  };
}

export function createInitialSnapshot(): WorldSnapshot {
  return {
    era: 'present',
    timeOfDay: 14.5,
    weather: 'mist',
    temporalEnergy: 100,
    playerPos: {
      x: LANDMARKS.PLAYER_SPAWN.x,
      y: 0.25,
      z: LANDMARKS.PLAYER_SPAWN.z,
      yaw: Math.PI,
    },
    flags: { ...DEFAULT_TIMELINE_FLAGS },
    inventory: ['chrono_astrolabe'],
    clues: [],
    decisions: [],
    unlockedLocations: ['Sabzeh Meydan, Qazvin'],
    missionStage: 0,
    npcMemories: {},
  };
}

export function hasSavedGame(): boolean {
  try {
    return Boolean(localStorage.getItem(SAVE_KEY));
  } catch {
    return false;
  }
}

export function saveGameSnapshot(snapshot: WorldSnapshot): boolean {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ version: 1, savedAt: Date.now(), snapshot }));
    return true;
  } catch {
    return false;
  }
}

export function loadGameSnapshot(): WorldSnapshot | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.snapshot) return null;
    const base = createInitialSnapshot();
    return {
      ...base,
      ...parsed.snapshot,
      flags: { ...DEFAULT_TIMELINE_FLAGS, ...(parsed.snapshot.flags || {}) },
    };
  } catch {
    return null;
  }
}

export function resetSavedGame(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return createDefaultSettings();
    const parsed = JSON.parse(raw);
    const def = createDefaultSettings();
    return {
      ...def,
      ...parsed,
      audio: { ...def.audio, ...(parsed.audio || {}) },
    };
  } catch {
    return createDefaultSettings();
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}
