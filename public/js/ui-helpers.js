export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Disciplined 3-family athletic palette (Deep Pine, Warm Brass/Terracotta, Neutral Stone) — zero violet/rainbow clutter
export const CATEGORY_STYLES = {
  Bodyweight: { dot: '#154A38', bar: '#1E6B51', badge: 'bg-pine-soft text-pine dark:text-[#6EC9A4] border-pine/25' },
  Gym: { dot: '#B07D2E', bar: '#C28E3B', badge: 'bg-gold-soft text-[#8C611D] dark:text-[#DFB468] border-gold/30' },
  Strength: { dot: '#1E6B51', bar: '#2B8366', badge: 'bg-pine-soft text-pine dark:text-[#6EC9A4] border-pine/25' },
  Core: { dot: '#9A5B25', bar: '#B87234', badge: 'bg-gold-soft text-[#8C611D] dark:text-[#DFB468] border-gold/30' },
  Cardio: { dot: '#2E5B4E', bar: '#3D7666', badge: 'bg-elevated text-ink border-borderline' },
  Recovery: { dot: '#6D7670', bar: '#7D8781', badge: 'bg-elevated text-slateink border-borderline' },
  Mobility: { dot: '#6D7670', bar: '#7D8781', badge: 'bg-elevated text-slateink border-borderline' },
  Hybrid: { dot: '#154A38', bar: '#1E6B51', badge: 'bg-pine-soft text-pine dark:text-[#6EC9A4] border-pine/25' },
  Other: { dot: '#6D7670', bar: '#7D8781', badge: 'bg-elevated text-slateink border-borderline' }
};

export function getCategoryStyle(category) {
  return CATEGORY_STYLES[category] || CATEGORY_STYLES.Other;
}

export function showToast(message, variant = 'info') {
  const host = document.getElementById('toastHost');
  if (!host) return;

  const colors = {
    success: 'bg-[#10241D] text-[#F2F6F4] border-[#247257]',
    error: 'bg-[#3A1414] text-[#FDECEC] border-[#B52B2B]',
    info: 'bg-[#18201C] text-[#F2F4F1] border-[#33443C]'
  };

  const el = document.createElement('div');
  el.className = `pointer-events-auto px-4 py-2.5 rounded-lg border text-xs font-semibold shadow-md flex items-center gap-2 modal-enter ${colors[variant] || colors.info}`;
  el.innerHTML = `<span class="w-1.5 h-1.5 rounded-full ${variant === 'error' ? 'bg-red-400' : variant === 'success' ? 'bg-emerald-400' : 'bg-[#DFB468]'} shrink-0"></span><span>${escapeHtml(message)}</span>`;
  host.appendChild(el);

  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(-3px)';
    el.style.transition = 'opacity 0.18s ease, transform 0.18s ease';
    setTimeout(() => el.remove(), 200);
  }, 2800);
}

export function openModal(html, { maxWidthClass = 'sm:max-w-2xl' } = {}) {
  const backdrop = document.getElementById('modalBackdrop');
  const container = document.getElementById('modalContainer');
  if (!backdrop || !container) return;

  container.className = `ledger-card w-full ${maxWidthClass} max-h-[92dvh] sm:max-h-[88dvh] rounded-t-2xl sm:rounded-xl overflow-hidden flex flex-col modal-enter`;
  container.innerHTML = html;
  backdrop.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

export function closeModal() {
  const backdrop = document.getElementById('modalBackdrop');
  const container = document.getElementById('modalContainer');
  if (!backdrop || !container) return;
  backdrop.classList.add('hidden');
  container.innerHTML = '';
  document.body.style.overflow = '';
}

export function formatRestBadge(seconds) {
  const s = Number(seconds || 0);
  if (s <= 0) return 'No rest';
  if (s >= 60) {
    const m = Math.floor(s / 60);
    const r = s % 60;
    return r ? `${m}m ${r}s` : `${m} min`;
  }
  return `${s} sec`;
}

export function renderDailySparkBarsSvg(daysData) {
  const maxVal = Math.max(1, ...daysData.map((d) => d.sets || (d.sessionsCount ? 2 : 0)));
  const n = daysData.length;
  const barWidth = 10;
  const gap = 4;
  const width = n * (barWidth + gap) + gap;
  const height = 104;
  const bottomPad = 20;
  const chartHeight = height - bottomPad - 8;

  const bars = daysData
    .map((d, idx) => {
      const val = d.sets || (d.sessionsCount ? 2 : 0);
      const h = val > 0 ? Math.max(8, Math.round((val / maxVal) * chartHeight)) : 3;
      const x = gap + idx * (barWidth + gap);
      const y = height - bottomPad - h;
      const fill = d.sessionsCount > 0 ? (d.isRestOnly ? '#7D8781' : '#1E6B51') : 'var(--border-subtle)';
      const opacity = d.sessionsCount > 0 ? '0.92' : '0.45';
      const showLabel = d.day === 1 || d.day % 5 === 0 || d.day === n;

      return `
        <g class="cursor-pointer" data-spark-day="${d.iso}" data-spark-sets="${d.sets}" data-spark-min="${d.minutes}" data-spark-count="${d.sessionsCount}" data-spark-title="${escapeHtml(d.titles)}">
          <rect x="${x}" y="${y}" width="${barWidth}" height="${h}" rx="2" fill="${fill}" opacity="${opacity}" class="spark-bar" />
          ${showLabel ? `<text x="${x + barWidth / 2}" y="${height - 4}" text-anchor="middle" font-size="8.5" fill="var(--text-muted)" font-family="JetBrains Mono, monospace">${d.day}</text>` : ''}
        </g>
      `;
    })
    .join('');

  return `<svg viewBox="0 0 ${width} ${height}" class="w-full h-full overflow-visible" preserveAspectRatio="none">${bars}</svg>`;
}

export function renderProgressionChartSvg(points, unitLabel) {
  if (!points || points.length === 0) {
    return `<div class="text-xs text-slateink py-10 text-center">Log a session with this exercise to see your progression curve.</div>`;
  }

  const width = 560;
  const height = 176;
  const padL = 36;
  const padR = 18;
  const padT = 18;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const vals = points.map((p) => p.primaryMetric);
  const minV = Math.min(...vals);
  const maxV = Math.max(...vals);
  const range = maxV - minV || Math.max(1, maxV * 0.25);
  const yMin = Math.max(0, minV - range * 0.15);
  const yMax = maxV + range * 0.15;

  const coords = points.map((p, i) => {
    const x = points.length === 1 ? padL + plotW / 2 : padL + (i / (points.length - 1)) * plotW;
    const y = padT + plotH - ((p.primaryMetric - yMin) / (yMax - yMin || 1)) * plotH;
    return { x, y, p };
  });

  const pathD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const areaD =
    coords.length > 1
      ? `${pathD} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const gridLines = [0, 0.5, 1]
    .map((frac) => {
      const y = padT + plotH * (1 - frac);
      const val = Math.round((yMin + (yMax - yMin) * frac) * 10) / 10;
      return `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="var(--border-subtle)" stroke-dasharray="3 3" stroke-width="1" />
        <text x="${padL - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="9.5" fill="var(--text-muted)" font-family="JetBrains Mono, monospace">${val}</text>
      `;
    })
    .join('');

  const dots = coords
    .map((c, idx) => {
      const shortDate = c.p.date.slice(5);
      const showDate = points.length <= 8 || idx === 0 || idx === points.length - 1 || idx % Math.ceil(points.length / 6) === 0;
      return `
        <g>
          <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4.5" fill="#154A38" stroke="#DFB468" stroke-width="2">
            <title>${escapeHtml(c.p.date)}: ${c.p.primaryMetric} ${escapeHtml(unitLabel)}</title>
          </circle>
          ${showDate ? `<text x="${c.x.toFixed(1)}" y="${height - 7}" text-anchor="middle" font-size="9" fill="var(--text-muted)" font-family="JetBrains Mono, monospace">${shortDate}</text>` : ''}
        </g>
      `;
    })
    .join('');

  return `
    <svg viewBox="0 0 ${width} ${height}" class="w-full h-44 sm:h-48 overflow-visible">
      <defs>
        <linearGradient id="progGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#1E6B51" stop-opacity="0.22" />
          <stop offset="100%" stop-color="#1E6B51" stop-opacity="0.0" />
        </linearGradient>
      </defs>
      ${gridLines}
      ${areaD ? `<path d="${areaD}" fill="url(#progGrad)" />` : ''}
      ${coords.length > 1 ? `<path d="${pathD}" fill="none" stroke="#1E6B51" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" />` : ''}
      ${dots}
    </svg>
  `;
}
