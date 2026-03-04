const STORAGE_KEY = 'adminSoundEnabled';

let audioContext = null;

function getContext() {
  if (!audioContext && typeof window !== 'undefined') {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
  }
  return audioContext;
}

/**
 * Toca um tom com envelope suave (ataque e release) para soar mais natural.
 */
function tone(options = {}) {
  const ctx = getContext();
  if (!ctx) return;
  const {
    frequency = 800,
    duration = 0.15,
    type = 'sine',
    volume = 0.35,
    startTime = 0,
    attack = 0.02,
    release = 0.06,
  } = options;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.frequency.value = frequency;
  osc.type = type;
  const t = ctx.currentTime + startTime;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(volume, t + attack);
  gain.gain.setValueAtTime(volume, t + duration - release);
  gain.gain.linearRampToValueAtTime(0.001, t + duration);
  osc.start(t);
  osc.stop(t + duration);
}

/** Novo pedido: alerta claro e marcante (dois tons ascendentes, estilo “sino”) */
export function playNewOrder() {
  if (!isSoundEnabled()) return;
  const ctx = getContext();
  if (!ctx) return;
  tone({ frequency: 784, duration: 0.22, volume: 0.4, type: 'sine', attack: 0.03, release: 0.08 });
  tone({ frequency: 1047, duration: 0.28, volume: 0.38, type: 'sine', startTime: 0.28, attack: 0.02, release: 0.12 });
}

/** Atualização: toque curto e discreto */
export function playUpdate() {
  if (!isSoundEnabled()) return;
  tone({ frequency: 680, duration: 0.08, volume: 0.22, type: 'sine', attack: 0.01, release: 0.04 });
}

/** Sucesso: melodia curta ascendente (C–E–G), satisfatória */
export function playSuccess() {
  if (!isSoundEnabled()) return;
  const ctx = getContext();
  if (!ctx) return;
  tone({ frequency: 523, duration: 0.12, volume: 0.3, type: 'sine', attack: 0.015, release: 0.05 });
  tone({ frequency: 659, duration: 0.12, volume: 0.28, type: 'sine', startTime: 0.14, attack: 0.01, release: 0.05 });
  tone({ frequency: 784, duration: 0.18, volume: 0.28, type: 'sine', startTime: 0.28, attack: 0.01, release: 0.08 });
}

/** Erro: dois tons graves descendentes, “alerta” */
export function playError() {
  if (!isSoundEnabled()) return;
  const ctx = getContext();
  if (!ctx) return;
  tone({ frequency: 220, duration: 0.18, volume: 0.28, type: 'triangle', attack: 0.02, release: 0.08 });
  tone({ frequency: 165, duration: 0.2, volume: 0.25, type: 'triangle', startTime: 0.15, attack: 0.01, release: 0.1 });
}

/** Info: toque neutro e suave */
export function playInfo() {
  if (!isSoundEnabled()) return;
  tone({ frequency: 440, duration: 0.1, volume: 0.2, type: 'sine', attack: 0.01, release: 0.05 });
}

export function isSoundEnabled() {
  if (typeof window === 'undefined') return true;
  const stored = localStorage.getItem(STORAGE_KEY);
  return stored === null || stored === 'true';
}

export function setSoundEnabled(enabled) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, String(enabled));
}
