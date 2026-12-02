// Built-in Workout Timers: Web Audio synthesizer, Haptics, Screen Wake Lock,
// Timestamp-accurate Rest Countdown, Inline Hold Stopwatch, and Tempo Pacer.

class AudioEngine {
  constructor() {
    this.ctx = null;
  }

  ensureContext() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  tone(freq, durationMs = 110, gainLevel = 0.16, type = 'sine', startDelaySec = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + startDelaySec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainLevel, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durationMs / 1000 + 0.02);
    } catch {
      // Ignore audio errors on restricted devices
    }
  }

  playSetCheck(soundEnabled, vibrateEnabled) {
    if (soundEnabled) {
      this.tone(587.33, 75, 0.12, 'triangle', 0);
      this.tone(880, 95, 0.13, 'triangle', 0.065);
    }
    if (vibrateEnabled && navigator.vibrate) {
      navigator.vibrate(25);
    }
  }

  playCountdownTick(soundEnabled) {
    if (soundEnabled) {
      this.tone(520, 65, 0.09, 'sine', 0);
    }
  }

  playRestDone(soundEnabled, vibrateEnabled) {
    if (soundEnabled) {
      this.tone(659.25, 130, 0.18, 'triangle', 0);
      this.tone(880, 140, 0.19, 'triangle', 0.14);
      this.tone(1046.5, 260, 0.2, 'triangle', 0.28);
    }
    if (vibrateEnabled && navigator.vibrate) {
      navigator.vibrate([120, 80, 140, 80, 220]);
    }
  }

  playTargetHit(soundEnabled, vibrateEnabled) {
    if (soundEnabled) {
      this.tone(784, 110, 0.15, 'sine', 0);
      this.tone(1046.5, 160, 0.16, 'sine', 0.11);
    }
    if (vibrateEnabled && navigator.vibrate) {
      navigator.vibrate([70, 50, 100]);
    }
  }

  playTempoBeat(phase, soundEnabled) {
    if (!soundEnabled) return;
    if (phase === 'lower') {
      this.tone(360, 65, 0.12, 'sine', 0);
    } else if (phase === 'pause') {
      this.tone(520, 90, 0.14, 'triangle', 0);
    } else if (phase === 'push') {
      this.tone(820, 110, 0.17, 'triangle', 0);
    } else {
      this.tone(440, 55, 0.08, 'sine', 0);
    }
  }
}

export const audioEngine = new AudioEngine();

export class WakeLockController {
  constructor() {
    this.sentinel = null;
    this.desired = false;
    this.onStatusChange = null;
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && this.desired) {
          this.acquire();
        }
      });
    }
  }

  isSupported() {
    return typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  }

  isActive() {
    return Boolean(this.sentinel && !this.sentinel.released);
  }

  async setDesired(flag) {
    this.desired = Boolean(flag);
    if (this.desired) {
      await this.acquire();
    } else {
      await this.release();
    }
  }

  async acquire() {
    if (!this.isSupported() || this.isActive()) {
      this.onStatusChange?.(this.isActive());
      return;
    }
    try {
      this.sentinel = await navigator.wakeLock.request('screen');
      this.sentinel.addEventListener('release', () => {
        this.sentinel = null;
        this.onStatusChange?.(false);
      });
      this.onStatusChange?.(true);
    } catch {
      this.onStatusChange?.(false);
    }
  }

  async release() {
    if (this.sentinel) {
      try {
        await this.sentinel.release();
      } catch {
        // Ignore release error
      }
      this.sentinel = null;
    }
    this.onStatusChange?.(false);
  }
}

export const wakeLock = new WakeLockController();

export function formatClock(totalSeconds) {
  const safe = Math.max(0, Math.round(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Parse target hold ranges like "20–40 sec" or "15–20 min" into { minSec, maxSec }.
 */
export function parseTargetDurationRange(targetStr = '') {
  const s = String(targetStr || '').toLowerCase();
  const isMin = /\bmin/.test(s);
  const nums = s.match(/\d+(?:\.\d+)?/g);
  if (!nums || nums.length === 0) return { minSec: null, maxSec: null };
  const mult = isMin ? 60 : 1;
  const first = Math.round(Number(nums[0]) * mult);
  const second = nums.length > 1 ? Math.round(Number(nums[1]) * mult) : null;
  return {
    minSec: Number.isFinite(first) && first > 0 ? first : null,
    maxSec: Number.isFinite(second) && second > 0 ? second : null
  };
}

export class TimerController {
  constructor(getPrefs, onChange) {
    this.getPrefs = getPrefs;
    this.onChange = onChange;

    // Active dock mode: null | 'rest' | 'hold'
    this.mode = null;

    // Rest countdown state
    this.restLabel = '';
    this.restTotalSec = 90;
    this.restRemainingMs = 0;
    this.restEndAt = null;
    this.restPaused = false;
    this.restDone = false;
    this.lastBeepSec = null;

    // Hold stopwatch state (attached optionally to a set in active workout)
    this.holdLabel = '';
    this.holdContext = null; // { exIdx, setIdx, minSec, maxSec, restAfterSec }
    this.holdStartAt = null;
    this.holdAccumMs = 0;
    this.holdPaused = false;
    this.holdHitMin = false;
    this.holdHitMax = false;

    // Tempo pacer state (inside Timer Studio)
    this.tempoRunning = false;
    this.tempoLowerSec = 3;
    this.tempoPauseSec = 1;
    this.tempoPushSec = 1;
    this.tempoTopSec = 0;
    this.tempoPhase = 'ready'; // 'lower' | 'pause' | 'push' | 'top' | 'ready'
    this.tempoPhaseSecLeft = 0;
    this.tempoRepCount = 0;
    this._tempoInterval = null;
    this._tempoStepIdx = 0;

    // Standalone Studio Stopwatch
    this.studioSwStartAt = null;
    this.studioSwAccumMs = 0;
    this.studioSwRunning = false;

    this._tickHandle = null;
  }

  _ensureTick() {
    if (this._tickHandle) return;
    this._tickHandle = setInterval(() => this._tick(), 100);
  }

  _stopTickIfIdle() {
    const busy =
      (this.mode === 'rest' && !this.restPaused && !this.restDone) ||
      (this.mode === 'hold' && !this.holdPaused) ||
      this.studioSwRunning;
    if (!busy && this._tickHandle) {
      clearInterval(this._tickHandle);
      this._tickHandle = null;
    }
  }

  _tick() {
    const now = Date.now();
    const prefs = this.getPrefs();

    if (this.mode === 'rest' && !this.restPaused && !this.restDone && this.restEndAt) {
      const rem = this.restEndAt - now;
      this.restRemainingMs = Math.max(0, rem);
      const secLeft = Math.ceil(this.restRemainingMs / 1000);

      if (secLeft > 0 && secLeft <= 3 && this.lastBeepSec !== secLeft) {
        this.lastBeepSec = secLeft;
        audioEngine.playCountdownTick(prefs.timerSound);
      }

      if (this.restRemainingMs <= 0) {
        this.restDone = true;
        this.restEndAt = null;
        audioEngine.playRestDone(prefs.timerSound, prefs.timerVibrate);
      }
    }

    if (this.mode === 'hold' && !this.holdPaused && this.holdStartAt) {
      const elapsedSec = this.getHoldElapsedSec();
      const ctx = this.holdContext;
      if (ctx?.minSec && !this.holdHitMin && elapsedSec >= ctx.minSec) {
        this.holdHitMin = true;
        audioEngine.playTargetHit(prefs.timerSound, prefs.timerVibrate);
      }
      if (ctx?.maxSec && !this.holdHitMax && elapsedSec >= ctx.maxSec) {
        this.holdHitMax = true;
        audioEngine.playRestDone(prefs.timerSound, prefs.timerVibrate);
      }
    }

    this.onChange();
    this._stopTickIfIdle();
  }

  // --- Rest Countdown ---
  startRest(seconds, label = 'Rest') {
    audioEngine.ensureContext();
    const safeSec = Math.max(5, Math.round(seconds || 90));
    this.mode = 'rest';
    this.restLabel = label;
    this.restTotalSec = safeSec;
    this.restRemainingMs = safeSec * 1000;
    this.restEndAt = Date.now() + this.restRemainingMs;
    this.restPaused = false;
    this.restDone = false;
    this.lastBeepSec = null;
    this._ensureTick();
    this.onChange();
  }

  adjustRest(deltaSec) {
    if (this.mode !== 'rest') return;
    const currentMs = this.restPaused || this.restDone
      ? this.restRemainingMs
      : Math.max(0, (this.restEndAt || Date.now()) - Date.now());
    const nextMs = Math.max(0, currentMs + deltaSec * 1000);
    this.restRemainingMs = nextMs;
    this.restTotalSec = Math.max(this.restTotalSec, Math.ceil(nextMs / 1000));
    if (nextMs > 0) {
      this.restDone = false;
      this.lastBeepSec = null;
      if (!this.restPaused) {
        this.restEndAt = Date.now() + nextMs;
        this._ensureTick();
      }
    } else {
      this.restDone = true;
      this.restEndAt = null;
    }
    this.onChange();
  }

  toggleRestPause() {
    if (this.mode !== 'rest' || this.restDone) return;
    audioEngine.ensureContext();
    if (this.restPaused) {
      this.restPaused = false;
      this.restEndAt = Date.now() + this.restRemainingMs;
      this._ensureTick();
    } else {
      this.restRemainingMs = Math.max(0, (this.restEndAt || Date.now()) - Date.now());
      this.restPaused = true;
      this.restEndAt = null;
      this._stopTickIfIdle();
    }
    this.onChange();
  }

  // --- Hold Stopwatch ---
  startHold(label = 'Hold Timer', context = null) {
    audioEngine.ensureContext();
    this.mode = 'hold';
    this.holdLabel = label;
    this.holdContext = context;
    this.holdAccumMs = 0;
    this.holdStartAt = Date.now();
    this.holdPaused = false;
    this.holdHitMin = false;
    this.holdHitMax = false;
    this._ensureTick();
    this.onChange();
  }

  toggleHoldPause() {
    if (this.mode !== 'hold') return;
    audioEngine.ensureContext();
    if (this.holdPaused) {
      this.holdPaused = false;
      this.holdStartAt = Date.now();
      this._ensureTick();
    } else {
      this.holdAccumMs += Date.now() - (this.holdStartAt || Date.now());
      this.holdStartAt = null;
      this.holdPaused = true;
      this._stopTickIfIdle();
    }
    this.onChange();
  }

  resetHold() {
    if (this.mode !== 'hold') return;
    this.holdAccumMs = 0;
    this.holdStartAt = this.holdPaused ? null : Date.now();
    this.holdHitMin = false;
    this.holdHitMax = false;
    this.onChange();
  }

  getHoldElapsedSec() {
    const live = this.holdPaused || !this.holdStartAt ? 0 : Date.now() - this.holdStartAt;
    return Math.floor((this.holdAccumMs + live) / 1000);
  }

  getHoldElapsedMs() {
    const live = this.holdPaused || !this.holdStartAt ? 0 : Date.now() - this.holdStartAt;
    return this.holdAccumMs + live;
  }

  dismissDock() {
    this.mode = null;
    this.restEndAt = null;
    this.holdStartAt = null;
    this.holdContext = null;
    this._stopTickIfIdle();
    this.onChange();
  }

  // --- Standalone Studio Stopwatch ---
  toggleStudioStopwatch() {
    audioEngine.ensureContext();
    if (this.studioSwRunning) {
      this.studioSwAccumMs += Date.now() - (this.studioSwStartAt || Date.now());
      this.studioSwStartAt = null;
      this.studioSwRunning = false;
      this._stopTickIfIdle();
    } else {
      this.studioSwStartAt = Date.now();
      this.studioSwRunning = true;
      this._ensureTick();
    }
    this.onChange();
  }

  resetStudioStopwatch() {
    this.studioSwAccumMs = 0;
    this.studioSwStartAt = this.studioSwRunning ? Date.now() : null;
    this.onChange();
  }

  getStudioStopwatchSec() {
    const live = this.studioSwRunning && this.studioSwStartAt ? Date.now() - this.studioSwStartAt : 0;
    return Math.floor((this.studioSwAccumMs + live) / 1000);
  }

  // --- Tempo Pacer (e.g., 3s Lower · 1s Pause · 1s Push) ---
  configureTempo(lower, pause, push, top = 0) {
    this.tempoLowerSec = Math.max(1, Math.min(8, Number(lower) || 3));
    this.tempoPauseSec = Math.max(0, Math.min(5, Number(pause) || 0));
    this.tempoPushSec = Math.max(1, Math.min(6, Number(push) || 1));
    this.tempoTopSec = Math.max(0, Math.min(5, Number(top) || 0));
    if (this.tempoRunning) {
      this.stopTempo();
      this.startTempo();
    } else {
      this.onChange();
    }
  }

  startTempo() {
    audioEngine.ensureContext();
    this.stopTempo(true);
    const steps = [];
    for (let i = this.tempoLowerSec; i >= 1; i--) steps.push({ phase: 'lower', count: i });
    for (let i = this.tempoPauseSec; i >= 1; i--) steps.push({ phase: 'pause', count: i });
    for (let i = this.tempoPushSec; i >= 1; i--) steps.push({ phase: 'push', count: i });
    for (let i = this.tempoTopSec; i >= 1; i--) steps.push({ phase: 'top', count: i });
    if (steps.length === 0) return;

    this.tempoRunning = true;
    this.tempoRepCount = 1;
    this._tempoStepIdx = 0;

    const fireStep = () => {
      const step = steps[this._tempoStepIdx];
      this.tempoPhase = step.phase;
      this.tempoPhaseSecLeft = step.count;
      audioEngine.playTempoBeat(step.phase, this.getPrefs().timerSound);
      this.onChange();

      this._tempoStepIdx += 1;
      if (this._tempoStepIdx >= steps.length) {
        this._tempoStepIdx = 0;
        this.tempoRepCount += 1;
      }
    };

    fireStep();
    this._tempoInterval = setInterval(fireStep, 1000);
  }

  stopTempo(silent = false) {
    if (this._tempoInterval) {
      clearInterval(this._tempoInterval);
      this._tempoInterval = null;
    }
    this.tempoRunning = false;
    this.tempoPhase = 'ready';
    this.tempoPhaseSecLeft = 0;
    if (!silent) {
      this.onChange();
    }
  }

  hasActiveTimer() {
    return (
      (this.mode === 'rest' && !this.restPaused && !this.restDone) ||
      (this.mode === 'hold' && !this.holdPaused) ||
      this.tempoRunning ||
      this.studioSwRunning
    );
  }
}
