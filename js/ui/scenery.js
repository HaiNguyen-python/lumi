/**
 * The Finnish winter behind the app: sky, a fell and a spruce forest around a frozen lake, a red cottage on the
 * shore, a snowbank in front and gently falling snow. The colours follow the theme (CSS in "scenery"):
 * day is a frosty sunny day ("pakkaspäivä"), night is the blue hour of the polar night ("sininen hetki").
 * The snow is a small canvas animation; it stands still when the learner asks for less motion.
 */
import { h } from '../lib/dom.js';

/** Tiny deterministic random numbers, so the forest is the same on every visit. */
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/** A snowy spruce: three tiers of branches, each with a snow cap. Returns [tree path, snow path]. */
function spruce(x, base, ht) {
  const w = ht * 0.42;
  let tree = `M${x - 1.5} ${base}h3v${-ht * 0.12}h-3z`;
  let snow = '';
  const tiers = [[0.12, 0.55, 1], [0.38, 0.78, 0.78], [0.62, 1, 0.52]];
  for (const [b, t, s] of tiers) {
    const yb = base - ht * b;
    const yt = base - ht * t;
    const hw = (w * s) / 2;
    tree += `M${x - hw} ${yb}L${x} ${yt}L${x + hw} ${yb}Q${x} ${yb - ht * 0.05} ${x - hw} ${yb}z`;
    const sy = yt + (yb - yt) * 0.42;
    const sw = hw * 0.42;
    snow += `M${x - sw} ${sy + 2}L${x} ${yt}L${x + sw} ${sy + 2}Q${x} ${sy - 3} ${x - sw} ${sy + 2}z`;
  }
  return [tree, snow];
}

/** A row of spruces along a ground line, leaving the lake open. */
function forest(seed, from, to, step, baseAt, size, skip) {
  const r = rng(seed);
  let tree = '';
  let snow = '';
  for (let x = from; x < to; x += step * (0.6 + r() * 0.8)) {
    if (skip && x > skip[0] && x < skip[1]) continue;
    const [t, s] = spruce(x, baseAt(x) + r() * 4, size * (0.7 + r() * 0.6));
    tree += t;
    snow += s;
  }
  return [tree, snow];
}

/** The landscape as one SVG (1440 × 420, anchored to the bottom and centred). */
export function landscapeSvg() {
  const farBase = (x) => 262 + Math.sin(x / 140) * 8;
  const nearBase = (x) => 318 + Math.sin(x / 90 + 1) * 6;
  const [farT, farS] = forest(7, -20, 1470, 16, farBase, 46, null);
  const [nearT, nearS] = forest(11, -30, 1480, 30, nearBase, 96, [470, 1010]);
  // The red cottage on the right shore: walls, white trim, a snowy roof, a warm window, a chimney with smoke.
  const cottage = `<g class="sc-cottage" transform="translate(842 254) scale(1.3)">
<rect x="0" y="18" width="62" height="34" class="sc-red"/>
<rect x="8" y="28" width="12" height="12" class="sc-window"/><rect x="38" y="28" width="12" height="12" class="sc-window"/>
<path d="M-6 20L31 -4L68 20z" class="sc-roof"/><path d="M-8 21L31 -6L70 21L66 23L31 0L-4 23z" class="sc-roofsnow"/>
<rect x="46" y="-6" width="7" height="14" class="sc-red"/><rect x="45" y="-9" width="9" height="4" class="sc-roofsnow"/>
<path d="M50 -12c-6 -8 6 -12 0 -20s6 -12 2 -18" class="sc-smoke"/>
<rect x="-2" y="50" width="66" height="5" rx="2.5" class="sc-roofsnow"/>
</g>`;
  return `<svg class="sc-land" viewBox="0 0 1440 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
<path class="sc-fell" d="M0 250C120 190 220 160 330 178S520 230 640 214S860 140 980 150S1240 220 1440 196V420H0z"/>
<path class="sc-fell2" d="M0 262C160 236 300 226 430 240S700 262 860 250S1180 228 1440 244V420H0z"/>
<path class="sc-far" d="${farT}"/><path class="sc-farsnow" d="${farS}"/>
<path class="sc-lake" d="M0 286C300 276 520 272 760 276S1200 284 1440 280V420H0z"/>
<path class="sc-ice" d="M380 300h260M700 312h200M520 326h300M840 296h140" />
${cottage}
<path class="sc-near" d="${nearT}"/><path class="sc-nearsnow" d="${nearS}"/>
<path class="sc-bank" d="M0 338C200 318 360 330 520 346S860 370 1060 352S1320 322 1440 330V420H0z"/>
<path class="sc-bank2" d="M0 378C240 360 460 372 700 384S1160 396 1440 372V420H0z"/>
</svg>`;
}

/** Falling snow on a canvas. Returns a function that stops it. */
export function startSnow(canvas, { always = false } = {}) {
  const ctx = canvas.getContext && canvas.getContext('2d');
  if (!ctx) return () => {};
  const root = document.documentElement;
  const still = () => root.dataset.motion === 'reduce' || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let flakes = [];
  let w = 0;
  let ht = 0;
  let running = true;
  let last = 0;
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth || window.innerWidth;
    ht = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(ht * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(160, Math.max(40, (w * ht) / 11000)));
    const r = rng(42);
    flakes = Array.from({ length: n }, () => {
      const size = 0.8 + r() ** 2 * 2.8;
      return { x: r() * w, y: r() * ht, r: size, v: 12 + size * 14, sway: 10 + r() * 22, ph: r() * 6.28, a: 0.45 + r() * 0.5 };
    });
  };
  const draw = (dt, t) => {
    ctx.clearRect(0, 0, w, ht);
    const day = (canvas.closest('[data-theme]') || root).dataset.theme === 'day';
    for (const f of flakes) {
      f.y += f.v * dt;
      if (f.y > ht + 6) { f.y = -6; f.x = Math.random() * w; }
      const x = f.x + Math.sin(t / 1600 + f.ph) * f.sway;
      if (day) { ctx.fillStyle = `rgba(92, 128, 176, ${f.a * 0.22})`; ctx.beginPath(); ctx.arc(x, f.y + 0.6, f.r + 0.9, 0, 6.283); ctx.fill(); }
      ctx.fillStyle = `rgba(255, 255, 255, ${day ? 0.95 : f.a})`;
      ctx.beginPath();
      ctx.arc(x, f.y, f.r, 0, 6.283);
      ctx.fill();
    }
  };
  const frame = (t) => {
    if (!running || !canvas.isConnected) return;
    const dt = Math.min(0.05, last ? (t - last) / 1000 : 0);
    last = t;
    const hidden = document.hidden || (!always && document.body.classList.contains('has-overlay'));
    if (still()) { if (!canvas.dataset.still) { draw(0, 0); canvas.dataset.still = '1'; } }
    else if (!hidden) { delete canvas.dataset.still; draw(dt, t); }
    requestAnimationFrame(frame);
  };
  resize();
  window.addEventListener('resize', resize);
  requestAnimationFrame(frame);
  return () => { running = false; window.removeEventListener('resize', resize); };
}

/** The whole backdrop. theme forces a look (the welcome scene is always the blue hour); otherwise it follows the app. */
export function sceneryEl({ theme = null, always = false } = {}) {
  const canvas = h('canvas.sc-snow');
  const el = h('div.scenery', { 'aria-hidden': 'true', 'data-theme': theme },
    h('div.sc-sky'), h('div.sc-glow'), h('div.sc-aurora'), h('div.sc-stars'),
    h('div.sc-landwrap', { html: landscapeSvg() }), canvas);
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => startSnow(canvas, { always }));
  return el;
}

/** Put the backdrop behind the app once. */
export function mountScenery() {
  if (document.querySelector('body > .scenery')) return;
  document.body.prepend(sceneryEl());
}
