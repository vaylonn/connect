// Value-over-time chart in SVG, no dependencies.
import { eur, signedEur, signedPct, dateLong } from './format.js';
import { t } from './i18n.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

let gid = 0;
// area: the home chart (Juice direction), with a soft fill under the line, the amount invested
// marked at its end, and a tooltip that follows the finger with both figures.
export function lineChart(host, points, { onHover, area = false, height } = {}) {
  host.innerHTML = '';
  if (points.length < 2) { host.innerHTML = `<p class="chart-empty">${t('Pas encore assez d’historique pour tracer une courbe.')}</p>`; return; }
  const W = Math.max(280, host.clientWidth || 600), H = height || Math.round(Math.min(260, Math.max(170, W * 0.42)));
  const pad = area ? { l: 16, r: 16, t: 24, b: 14 } : { l: 2, r: 8, t: 12, b: 12 };
  const vals = points.flatMap(p => [p.value, p.invested]);
  let min = Math.min(...vals), max = Math.max(...vals);
  // A nearly flat series (a single snapshot, savings): at least 2 % of height, so it does not look like a cliff
  const mid = (min + max) / 2, least = Math.max(Math.abs(mid) * 0.02, 1);
  if (max - min < least) { min = mid - least / 2; max = mid + least / 2; }
  const room = (max - min) * 0.06; min -= room; max += room;
  const t0 = new Date(points[0].d).getTime(), t1 = new Date(points[points.length - 1].d).getTime();
  const x = d => pad.l + (W - pad.l - pad.r) * ((new Date(d).getTime() - t0) / ((t1 - t0) || 1));
  const y = v => pad.t + (H - pad.t - pad.b) * (1 - (v - min) / ((max - min) || 1));
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'chart', role: 'img', 'aria-label': t('Évolution du patrimoine') });
  // No grid, axes or fill: the line, the amount invested, and a dotted level where the period starts.
  // Dates and amounts show on hover (onHover).
  const path = key => points.map((p, i) => (i ? 'L' : 'M') + x(p.d).toFixed(1) + ' ' + y(p[key]).toFixed(1)).join(' ');
  const last = points[points.length - 1];
  if (area) {
    const id = 'area-' + (++gid);
    const grad = el('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 });
    grad.append(el('stop', { offset: '0%', class: 'area-top' }), el('stop', { offset: '100%', class: 'area-bottom' }));
    const defs = el('defs'); defs.append(grad); svg.append(defs);
    svg.append(el('path', { d: `${path('value')} L${x(last.d).toFixed(1)} ${H} L${x(points[0].d).toFixed(1)} ${H} Z`, fill: `url(#${id})`, class: 'area' }));
  } else svg.append(el('line', { x1: pad.l, x2: W - pad.r, y1: y(points[0].value), y2: y(points[0].value), class: 'baseline' }));
  svg.append(el('path', { d: path('invested'), class: 'line-invested', fill: 'none' }));
  svg.append(el('path', { d: path('value'), class: 'line-value', fill: 'none' }));
  if (area) svg.append(el('circle', { cx: x(last.d), cy: y(last.invested), r: 2.5, class: 'dot-invested' }));
  svg.append(el('circle', { cx: x(last.d), cy: y(last.value), r: area ? 3.5 : 4.5, class: 'dot' }));
  const cursor = el('line', { x1: 0, x2: 0, y1: area ? 10 : pad.t, y2: H - (area ? 8 : pad.b), class: 'cursor', visibility: 'hidden' });
  const cinv = area ? el('circle', { r: 3.5, class: 'cdot-invested', visibility: 'hidden' }) : null;
  const cdot = el('circle', { r: area ? 4.5 : 4, class: area ? 'cdot' : 'dot', visibility: 'hidden' });
  svg.append(cursor, ...(cinv ? [cinv] : []), cdot);
  host.append(svg);
  let tip = null;
  if (area) {
    tip = document.createElement('div');
    tip.className = 'chart-tip';
    tip.innerHTML = `<div class="tip-d"></div><div class="tip-r"><span>${t('Patrimoine')}</span><b class="tip-v"></b></div><div class="tip-r"><span>${t('Investi')}</span><span class="tip-i"></span></div><div class="tip-r"><span>${t('Plus-value')}</span><span class="tip-g"></span></div>`;
    host.append(tip);
  }

  const pick = ev => {
    const r = svg.getBoundingClientRect();
    const px = (ev.clientX - r.left) * (W / r.width);
    let best = 0, bd = Infinity;
    for (let i = 0; i < points.length; i++) { const dd = Math.abs(x(points[i].d) - px); if (dd < bd) { bd = dd; best = i; } }
    const p = points[best];
    cursor.setAttribute('x1', x(p.d)); cursor.setAttribute('x2', x(p.d)); cursor.setAttribute('visibility', 'visible');
    cdot.setAttribute('cx', x(p.d)); cdot.setAttribute('cy', y(p.value)); cdot.setAttribute('visibility', 'visible');
    if (cinv) { cinv.setAttribute('cx', x(p.d)); cinv.setAttribute('cy', y(p.invested)); cinv.setAttribute('visibility', 'visible'); }
    if (tip) {
      tip.querySelector('.tip-d').textContent = dateLong(p.d);
      tip.querySelector('.tip-v').textContent = eur(p.value);
      tip.querySelector('.tip-i').textContent = eur(p.invested, 0);
      // Gain at that date: value against the money put in, in euros and relative to it
      const g = p.value - p.invested, gEl = tip.querySelector('.tip-g');
      gEl.textContent = p.invested > 0 ? `${signedEur(g, 0)} (${signedPct(g / p.invested)})` : '—';
      gEl.className = 'tip-g' + (p.invested > 0 && Math.abs(g) >= 0.5 ? (g > 0 ? ' pos' : ' neg') : '');
      const tw = tip.offsetWidth || 150, at = x(p.d) / W * r.width;
      tip.style.left = Math.max(16, Math.min(r.width - tw - 16, at - tw / 2)) + 'px';
      tip.classList.add('on');
    }
    onHover && onHover(p);
  };
  const leave = () => { cursor.setAttribute('visibility', 'hidden'); cdot.setAttribute('visibility', 'hidden'); cinv?.setAttribute('visibility', 'hidden'); tip?.classList.remove('on'); onHover && onHover(null); };
  svg.addEventListener('pointermove', pick);
  svg.addEventListener('pointerdown', pick);
  svg.addEventListener('pointerleave', leave);
  svg.addEventListener('pointercancel', leave);
  if (area) svg.addEventListener('pointerup', ev => { if (ev.pointerType !== 'mouse') leave(); });
}

export function hoverText(p) { return p ? `${dateLong(p.d)} · ${eur(p.value, 0)} (${t('investi {x}', { x: eur(p.invested, 0) })})` : ''; }
