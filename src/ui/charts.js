// Minimal canvas line charts for the History panel and inspector sparklines.
import { fmtYear } from '../core/util.js';

/**
 * series: [{ label, color, points: [[x, y], ...] }]
 * opts: { log, fmt(y), min, max, legend, span (smallest y range shown), ticks (explicit y values) }
 */
export function lineChart(canvas, series, opts = {}) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || 300, h = canvas.clientHeight || 120;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const pts = series.flatMap((s) => s.points);
  if (pts.length < 2) {
    g.fillStyle = '#646b76'; g.font = '12px Inter, system-ui, sans-serif'; g.fillText('Not enough history yet.', 8, h / 2);
    return;
  }
  const tf = opts.log ? (v) => Math.log10(Math.max(1, v)) : (v) => v;
  let x0 = Infinity, x1 = -Infinity, y0 = opts.min ?? Infinity, y1 = opts.max ?? -Infinity;
  for (const [x, y] of pts) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    if (opts.min == null) y0 = Math.min(y0, tf(y));
    if (opts.max == null) y1 = Math.max(y1, tf(y));
  }
  if (opts.min != null) y0 = tf(opts.min);
  const span = opts.span || 1e-9;
  if (y1 - y0 < span) {
    const grow = span - (y1 - y0);
    if (opts.min != null) y1 += grow; else { y0 -= grow / 2; y1 += grow / 2; }
  }
  const pad = { l: 44, r: 8, t: opts.legend ? 16 : 6, b: 16 };
  const X = (x) => pad.l + ((x - x0) / Math.max(1, x1 - x0)) * (w - pad.l - pad.r);
  const Y = (y) => h - pad.b - ((tf(y) - y0) / (y1 - y0)) * (h - pad.t - pad.b);
  g.strokeStyle = '#0000001a'; g.fillStyle = '#646b76'; g.font = '10px Inter, system-ui, sans-serif'; g.lineWidth = 1;
  let ticks = opts.ticks ? opts.ticks.filter((v) => v >= y0 && v <= y1) : [0, 1, 2, 3].map((k) => y0 + ((y1 - y0) * k) / 3);
  if (ticks.length > 5) { const step = Math.ceil(ticks.length / 5); ticks = ticks.filter((_, k) => k % step === 0); }
  for (const v of ticks) {
    const yy = h - pad.b - ((v - y0) / (y1 - y0)) * (h - pad.t - pad.b);
    g.beginPath(); g.moveTo(pad.l, yy); g.lineTo(w - pad.r, yy); g.stroke();
    const real = opts.log ? Math.pow(10, v) : v;
    g.textAlign = 'right';
    g.fillText(opts.fmt ? opts.fmt(real) : real.toFixed(1), pad.l - 4, yy + 3);
  }
  g.textAlign = 'left'; g.fillText(fmtYear(Math.round(x0)), pad.l, h - 3);
  g.textAlign = 'right'; g.fillText(fmtYear(Math.round(x1)), w - pad.r, h - 3);
  for (const s of series) {
    if (s.points.length < 2) continue;
    g.strokeStyle = s.color; g.lineWidth = 1.6;
    g.beginPath();
    s.points.forEach(([x, y], k) => (k ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))));
    g.stroke();
  }
  if (opts.legend) {
    let lx = pad.l;
    g.textAlign = 'left';
    for (const s of series) {
      g.fillStyle = s.color; g.fillRect(lx, 4, 8, 8);
      g.fillStyle = '#14171c'; g.fillText(s.label, lx + 11, 12);
      lx += g.measureText(s.label).width + 24;
      if (lx > w - 40) break;
    }
  }
}
