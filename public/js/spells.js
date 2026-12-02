// Design Spells micro-interaction engine for Workout Ledger:
// - Live browser tab title & SVG favicon progress ring during active Rest/Hold timers
// - Lightweight pine & brass completion celebration canvas (prefers-reduced-motion safe)
// - Spring-gliding segmented navigation indicator
// - Inline live PR detector for sets during active workouts
// - Things-style circular SVG progress ring generator

const DEFAULT_TITLE = 'Workout Ledger';
const DEFAULT_FAVICON = '/favicon.svg';
let lastFaviconKey = '';
let lastTitleText = DEFAULT_TITLE;

export function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Updates browser tab title and generates a live circular progress favicon
 * whenever a Rest or Hold timer is active. Restores defaults when dismissed.
 */
export function syncTabAndFaviconTimer({ mode, clockText, progressPct, isDone }) {
  if (typeof document === 'undefined') return;
  const link = document.querySelector('link[rel="icon"][type="image/svg+xml"]');

  if (!mode) {
    if (lastTitleText !== DEFAULT_TITLE) {
      document.title = DEFAULT_TITLE;
      lastTitleText = DEFAULT_TITLE;
    }
    if (link && lastFaviconKey !== 'default') {
      link.href = DEFAULT_FAVICON;
      lastFaviconKey = 'default';
    }
    return;
  }

  const nextTitle = isDone
    ? 'Go! Next Set · Workout Ledger'
    : `${clockText} · ${mode === 'hold' ? 'Hold' : 'Rest'} · Workout Ledger`;
  if (lastTitleText !== nextTitle) {
    document.title = nextTitle;
    lastTitleText = nextTitle;
  }

  if (!link) return;
  // Quantize arc into 24 steps so we don't thrash favicon data URLs unnecessarily
  const step = isDone ? 24 : Math.max(0, Math.min(24, Math.round((progressPct / 100) * 24)));
  const key = `${mode}-${step}-${isDone ? 1 : 0}`;
  if (key === lastFaviconKey) return;
  lastFaviconKey = key;

  const r = 24;
  const circ = 2 * Math.PI * r;
  const frac = step / 24;
  const offset = circ * (1 - frac);
  const ringColor = isDone ? '#6EC9A4' : mode === 'hold' ? '#DFB468' : '#6EC9A4';
  const bg = isDone ? '#154A38' : '#10241D';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <rect x="2" y="2" width="60" height="60" rx="16" fill="${bg}"/>
    <circle cx="32" cy="32" r="${r}" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="6"/>
    <circle cx="32" cy="32" r="${r}" fill="none" stroke="${ringColor}" stroke-width="6"
      stroke-linecap="round" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"
      transform="rotate(-90 32 32)"/>
    <circle cx="32" cy="32" r="5" fill="${ringColor}"/>
  </svg>`;

  link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/**
 * Renders a crisp Things-style miniature circular progress ring SVG.
 */
export function renderMiniProgressRing(done, total, size = 18) {
  const safeTotal = Math.max(1, Number(total) || 1);
  const pct = Math.max(0, Math.min(1, (Number(done) || 0) / safeTotal));
  const stroke = 2.4;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - pct);
  const complete = pct >= 1 && total > 0;

  return `
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" class="shrink-0 overflow-visible" aria-hidden="true">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r.toFixed(2)}" fill="none" stroke="var(--border-subtle)" stroke-width="${stroke}" />
      <circle
        cx="${size / 2}" cy="${size / 2}" r="${r.toFixed(2)}"
        fill="none"
        stroke="${complete ? 'var(--gold)' : 'var(--pine-bright)'}"
        stroke-width="${stroke}"
        stroke-linecap="round"
        stroke-dasharray="${circ.toFixed(2)}"
        stroke-dashoffset="${offset.toFixed(2)}"
        transform="rotate(-90 ${size / 2} ${size / 2})"
        class="ring-progress-stroke"
      />
      ${complete ? `<circle cx="${size / 2}" cy="${size / 2}" r="${(r * 0.42).toFixed(2)}" fill="var(--gold)" />` : ''}
    </svg>
  `;
}

/**
 * Checks whether a single completed set beats the all-time historical best
 * for that exercise across past saved sessions.
 */
export function isSetPersonalRecord(sessions, exerciseName, setObj, trackingType, excludeSessionId = null) {
  if (!setObj || !setObj.done) return false;
  const target = String(exerciseName || '').trim().toLowerCase();
  if (!target) return false;

  let prevBest = 0;
  let hasHistory = false;

  for (const s of sessions || []) {
    if (s.id === excludeSessionId || s.status === 'rest') continue;
    for (const ex of s.exercises || []) {
      if (String(ex.name || '').trim().toLowerCase() !== target) continue;
      for (const st of ex.sets || []) {
        if (st.done === false) continue;
        hasHistory = true;
        if (trackingType === 'time') {
          prevBest = Math.max(prevBest, Number(st.durationSec || 0));
        } else if (trackingType === 'weight_reps') {
          const w = Number(st.weight || 0);
          const r = Number(st.reps || 0);
          const score = w > 0 && r > 0 ? w * (1 + r / 30) : w || r;
          prevBest = Math.max(prevBest, score);
        } else {
          prevBest = Math.max(prevBest, Number(st.reps || 0));
        }
      }
    }
  }

  if (!hasHistory || prevBest <= 0) return false;

  if (trackingType === 'time') {
    return Number(setObj.durationSec || 0) > prevBest;
  }
  if (trackingType === 'weight_reps') {
    const w = Number(setObj.weight || 0);
    const r = Number(setObj.reps || 0);
    const score = w > 0 && r > 0 ? w * (1 + r / 30) : w || r;
    return score > prevBest + 0.01;
  }
  return Number(setObj.reps || 0) > prevBest;
}

/**
 * Positions the spring-gliding active pill inside #desktopNav.
 */
export function updateDesktopNavGlider(activeTab) {
  const nav = document.getElementById('desktopNav');
  const glider = document.getElementById('desktopNavGlider');
  if (!nav || !glider) return;

  const activeBtn = nav.querySelector(`.nav-tab-btn[data-nav-tab="${activeTab}"]`);
  if (!activeBtn) return;

  const navRect = nav.getBoundingClientRect();
  const btnRect = activeBtn.getBoundingClientRect();
  if (btnRect.width === 0) return;

  const left = btnRect.left - navRect.left;
  glider.style.width = `${btnRect.width}px`;
  glider.style.transform = `translate3d(${left}px, 0, 0)`;
  glider.style.opacity = '1';
}

/**
 * Tasteful 900ms pine & brass micro-celebration burst on workout save.
 * Zero external dependencies, auto-removes canvas, respects prefers-reduced-motion.
 */
export function celebrateWorkoutSaved() {
  if (typeof window === 'undefined' || prefersReducedMotion()) return;

  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:90;';
  document.body.appendChild(canvas);

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return;
  }
  ctx.scale(dpr, dpr);

  const palette = ['#154A38', '#247257', '#6EC9A4', '#C28E3B', '#DFB468', '#F2F4F1'];
  const originX = w / 2;
  const originY = Math.min(h * 0.62, h - 140);

  const particles = Array.from({ length: 38 }, () => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.65;
    const speed = 5 + Math.random() * 8.5;
    return {
      x: originX + (Math.random() - 0.5) * 40,
      y: originY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1.5,
      size: 4 + Math.random() * 4.5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.25,
      color: palette[Math.floor(Math.random() * palette.length)],
      isCircle: Math.random() > 0.65
    };
  });

  const start = performance.now();
  const duration = 950;

  function frame(now) {
    const t = Math.min(1, (now - start) / duration);
    ctx.clearRect(0, 0, w, h);

    const alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
    ctx.globalAlpha = Math.max(0, alpha);

    for (const p of particles) {
      p.vy += 0.28; // gentle gravity
      p.vx *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vrot;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.isCircle) {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.size / 2, -p.size * 0.32, p.size, p.size * 0.64);
      }
      ctx.restore();
    }

    if (t < 1) {
      requestAnimationFrame(frame);
    } else {
      canvas.remove();
    }
  }

  requestAnimationFrame(frame);
}
