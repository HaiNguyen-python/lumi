/**
 * The Finnish winter behind the app, drawn like a Finnish travel poster: a fell with snow-crowned trees (tykky),
 * a frozen lake with a sauna, a jetty to the ice-swimming hole (avanto), a red cottage with the flag up, birches,
 * a kick-sled (potkukelkka) in the snow, and falling snow on top.
 * Two moods (colours in css/app.css, "scenery"): day is a bright frosty day ("pakkaspäivä"), night is the pink
 * afternoon dusk of the Finnish winter ("kaamos"), when the sun only grazes the horizon.
 * The snow is a small canvas animation; nothing moves when the learner asks for less motion.
 */
import { h } from '../lib/dom.js';

/** Tiny deterministic random numbers, so the scene is the same on every visit. */
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const f1 = (n) => Math.round(n * 10) / 10;

/** A hand-drawn spruce: a jagged silhouette (no two alike) with snow lying on some branches. */
function spruce(r, x, base, ht) {
  const tiers = 5 + Math.floor(r() * 3);
  const top = base - ht;
  const half = (t) => ht * 0.34 * t;
  const left = [];
  const right = [];
  const snow = [];
  for (let i = 1; i <= tiers; i++) {
    const t = i / tiers;
    const y = top + ht * 0.9 * t;
    const droop = ht * 0.04;
    const lo = half(t) * (0.85 + r() * 0.3);
    const ro = half(t) * (0.85 + r() * 0.3);
    left.push([x - half(t) * 0.42, y - ht * 0.05], [x - lo, y + droop]);
    right.push([x + half(t) * 0.42, y - ht * 0.05], [x + ro, y + droop]);
    const lump = (side, out) => {
      const ix = x + side * half(t) * 0.42; const iy = y - ht * 0.05;
      const ox = x + side * out * 0.9; const oy = y + droop * 0.8;
      const th = Math.max(1.5, ht * 0.045);
      return `M${f1(ix)} ${f1(iy)}L${f1(ox)} ${f1(oy)}Q${f1((ix + ox) / 2)} ${f1((iy + oy) / 2 + th * 1.6)} ${f1(ix)} ${f1(iy + th)}z`;
    };
    if (r() < 0.7) snow.push(lump(-1, lo));
    if (r() < 0.7) snow.push(lump(1, ro));
  }
  const pts = [[x, top], ...left, [x - 2, base - ht * 0.1], [x - 2, base], [x + 2, base], [x + 2, base - ht * 0.1], ...right.reverse()];
  return { tree: `M${pts.map(([a, b]) => `${f1(a)} ${f1(b)}`).join('L')}z`, snow: snow.join('') };
}

/** A spruce buried in crown snow (tykky): three soft white lumps with a shaded side. */
function tykky(x, base, ht) {
  const w = ht * 0.46;
  const lump = (cx, cy, rx, ry) => `M${f1(cx - rx)} ${f1(cy)}a${f1(rx)} ${f1(ry)} 0 1 1 ${f1(rx * 2)} 0a${f1(rx)} ${f1(ry)} 0 1 1 ${f1(-rx * 2)} 0z`;
  const shape = (dx) => lump(x + dx, base - ht * 0.2, w * 0.5, ht * 0.22) + lump(x + dx, base - ht * 0.52, w * 0.38, ht * 0.2) + lump(x + dx * 0.6, base - ht * 0.8, w * 0.24, ht * 0.18);
  return { shade: shape(2.5), snow: shape(-1) };
}

/** A birch: white tapering trunk with black marks and thin dark twigs. */
function birch(r, x, base, ht) {
  const top = base - ht;
  const trunk = `M${x - 7} ${base}C${x - 6} ${base - ht * 0.5} ${x - 3} ${top + ht * 0.2} ${x - 1} ${top}L${x + 1} ${top}C${x + 3} ${top + ht * 0.2} ${x + 6} ${base - ht * 0.5} ${x + 7} ${base}z`;
  let marks = '';
  for (let y = base - 14; y > top + ht * 0.15; y -= 9 + r() * 16) {
    const wd = 5 + r() * 6;
    const side = r() < 0.5 ? -1 : 1;
    const at = x + side * (6 * (y - top) / ht - wd / 2) * (r() < 0.5 ? 0.2 : 0.6);
    marks += `M${f1(at - wd / 2)} ${f1(y)}h${f1(wd)}v${f1(1.6 + r() * 1.6)}h${f1(-wd)}z`;
  }
  let twigs = '';
  for (let i = 0; i < 6; i++) {
    const y = top + ht * (0.1 + i * 0.07);
    const side = i % 2 ? 1 : -1;
    const len = ht * (0.12 + r() * 0.08);
    twigs += `M${x} ${f1(y)}q${f1(side * len * 0.35)} ${f1(-len * 0.15)} ${f1(side * len * 0.6)} ${f1(-len * 0.75)}`;
  }
  const crown = `M${x} ${f1(top - ht * 0.04)}c${f1(ht * 0.16)} ${f1(ht * 0.02)} ${f1(ht * 0.2)} ${f1(ht * 0.22)} ${f1(ht * 0.12)} ${f1(ht * 0.42)}c${f1(-ht * 0.06)} ${f1(ht * 0.08)} ${f1(-ht * 0.18)} ${f1(ht * 0.08)} ${f1(-ht * 0.24)} 0c${f1(-ht * 0.08)} ${f1(-ht * 0.2)} ${f1(-ht * 0.04)} ${f1(-ht * 0.4)} ${f1(ht * 0.12)} ${f1(-ht * 0.42)}z`;
  return { trunk, marks, twigs, crown };
}

/** The landscape as one SVG (1440 × 460, anchored to the bottom and centred, so phones see the lake). */
export function landscapeSvg() {
  const r = rng(2024);
  // The fell (tunturi) with crown-snow trees on its slopes.
  const fellTop = (x) => 236 - Math.sin((x - 60) / 230) * 54 - Math.max(0, Math.sin((x - 900) / 180)) * 40;
  let tykShade = '';
  let tykSnow = '';
  for (const x of [70, 112, 150, 196, 236, 280, 330, 1060, 1104, 1150, 1196, 1250, 1300, 1352, 1398]) {
    const t = tykky(x + r() * 10, fellTop(x) + 34 + r() * 30, 28 + r() * 26);
    tykShade += t.shade;
    tykSnow += t.snow;
  }
  // Small spruces along the far shore.
  let far = '';
  let farSnow = '';
  for (let x = 380; x < 1060; x += 11 + r() * 16) {
    if (x > 820 && x < 990) continue; // the cottage and the flag
    const s = spruce(r, x, 300 + r() * 4, 22 + r() * 18);
    far += s.tree;
    farSnow += s.snow;
  }
  // The near forest, in three greens, framing the lake on both sides.
  const near = ['', '', ''];
  let nearSnow = '';
  const grow = (from, to) => {
    for (let x = from; x < to; x += 26 + r() * 30) {
      const s = spruce(r, x, 352 + r() * 22, 90 + r() * 90);
      near[Math.floor(r() * 3)] += s.tree;
      nearSnow += s.snow;
    }
  };
  grow(170, 440);
  grow(1010, 1290);
  const birches = [[52, 470, 330], [118, 470, 262], [1336, 470, 280], [1398, 470, 345]].map(([x, b, ht]) => birch(r, x, b, ht));
  const cloud = (x, y, k) => `<g class="sc-cloud"><circle cx="${x + 22 * k}" cy="${y}" r="${15 * k}"/><circle cx="${x + 44 * k}" cy="${y - 9 * k}" r="${21 * k}"/><circle cx="${x + 68 * k}" cy="${y + 1 * k}" r="${14 * k}"/><rect x="${x + 8 * k}" y="${y}" width="${76 * k}" height="${15 * k}" rx="${7.5 * k}"/></g>`;
  return `<svg class="sc-land" viewBox="0 0 1440 460" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
<g class="sc-clouds">${cloud(150, 70, 1.1)}${cloud(560, 34, 0.8)}${cloud(1220, 92, 1)}</g>
<g class="sc-sun"><circle cx="1010" cy="196" r="78" class="sc-sunring"/><circle cx="1010" cy="196" r="50" class="sc-sundisc"/></g>
<path class="sc-fell" d="M0 ${f1(fellTop(0))}${Array.from({ length: 37 }, (_, i) => `L${i * 40} ${f1(fellTop(i * 40))}`).join('')}V460H0z"/>
<path class="sc-fellshade" d="M300 200C380 230 420 262 520 280L340 290C330 260 320 230 300 200zM940 200C1000 236 1060 250 1120 262L1000 280C980 250 960 226 940 200z"/>
<path class="sc-tykshade" d="${tykShade}"/><path class="sc-tyk" d="${tykSnow}"/>
<path class="sc-shore" d="M0 300C200 286 380 290 560 296S900 300 1100 292S1320 284 1440 290V460H0z"/>
<path class="sc-far" d="${far}"/><path class="sc-snowcap" d="${farSnow}"/>
<g class="sc-cottage" transform="translate(838 248) scale(1.15)">
<rect x="0" y="22" width="74" height="38" class="sc-red"/>
<rect x="0" y="22" width="5" height="38" class="sc-trim"/><rect x="69" y="22" width="5" height="38" class="sc-trim"/>
<rect x="11" y="32" width="14" height="14" class="sc-window"/><rect x="49" y="32" width="14" height="14" class="sc-window"/>
<path d="M17 32v14M11 39h14M56 32v14M49 39h14" class="sc-mullion"/>
<rect x="31" y="36" width="12" height="24" class="sc-door"/>
<rect x="52" y="-2" width="8" height="16" class="sc-red"/>
<path d="M-8 24L37 -4L82 24z" class="sc-roof"/><path d="M-10 25L37 -7L84 25L79 27L37 -1L-5 27z" class="sc-roofsnow"/>
<rect x="51" y="-5" width="10" height="4" rx="2" class="sc-roofsnow"/>
<g class="sc-smoke"><circle cx="56" cy="-14" r="5"/><circle cx="60" cy="-26" r="7"/><circle cx="55" cy="-42" r="9"/></g>
</g>
<g class="sc-flag"><path d="M968 302V196" class="sc-pole"/><circle cx="968" cy="194" r="3" class="sc-trim"/>
<g class="sc-flagcloth"><rect x="970" y="198" width="46" height="28" class="sc-flagwhite"/><path d="M970 208h46v8h-46zM983 198h8v28h-8z" class="sc-flagblue"/></g></g>
<path class="sc-lake" d="M0 318C300 306 600 302 900 308S1300 318 1440 312V460H0z"/>
<path class="sc-ice" d="M300 334h170M760 330h120M520 384h260M900 352h150M380 360h90"/>
<g class="sc-sauna" transform="translate(470 296)">
<rect x="0" y="16" width="64" height="34" class="sc-log"/>
<path d="M0 25h64M0 34h64M0 43h64" class="sc-logline"/>
<rect x="40" y="24" width="12" height="9" class="sc-window"/>
<rect x="10" y="-2" width="8" height="14" class="sc-log"/>
<path d="M-6 18L32 0L70 18z" class="sc-roof"/><path d="M-8 19L32 -3L72 19L67 21L32 2L-3 21z" class="sc-roofsnow"/>
<g class="sc-smoke sc-smoke--sauna"><circle cx="14" cy="-10" r="5"/><circle cx="10" cy="-22" r="7"/><circle cx="16" cy="-38" r="9"/></g>
</g>
<path class="sc-jetty" d="M528 348L640 362L640 368L528 355z"/>
<path class="sc-plank" d="M546 350.5v6M564 352.8v6M582 355v6M600 357.3v6M618 359.6v6"/>
<ellipse cx="682" cy="370" rx="36" ry="9" class="sc-hole"/>
<path d="M660 370q22 5 44 0" class="sc-ripple"/>
<path d="M650 364v-16M660 365v-16M650 352h10M650 358h10" class="sc-ladder"/>
<path class="sc-near0" d="${near[0]}"/><path class="sc-near1" d="${near[1]}"/><path class="sc-near2" d="${near[2]}"/>
<path class="sc-snowcap" d="${nearSnow}"/>
<path class="sc-bank" d="M0 396C220 376 420 386 640 402S1060 418 1240 402S1400 390 1440 394V460H0z"/>
<path class="sc-bankshade" d="M0 404C220 386 420 396 640 412S1060 428 1240 412S1400 400 1440 404V414C1400 410 1320 412 1240 422S860 440 640 424S220 400 0 414z"/>
<path class="sc-track" d="M760 460C820 440 900 432 1000 430S1180 424 1240 414M776 460C836 444 912 438 1010 436S1184 430 1246 420"/>
<g class="sc-sled" transform="translate(1104 384)"><path d="M0 36H74q9 0 9-9" class="sc-runner"/><path d="M50 22V36M68 22V36M44 -2V22" class="sc-runner"/>
<path d="M38 -3h14" class="sc-runner"/><rect x="44" y="17" width="28" height="6" rx="2" class="sc-seat"/><rect x="42" y="0" width="6" height="22" rx="2" class="sc-seat"/></g>
${birches.map((b) => `<path class="sc-crown" d="${b.crown}"/><path class="sc-twig" d="${b.twigs}"/><path class="sc-birch" d="${b.trunk}"/><path class="sc-birchmark" d="${b.marks}"/>`).join('')}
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
    const n = Math.round(Math.min(150, Math.max(36, (w * ht) / 12000)));
    const r = rng(42);
    flakes = Array.from({ length: n }, () => {
      const size = 1 + r() ** 2 * 3;
      return { x: r() * w, y: r() * ht, r: size, v: 14 + size * 14, sway: 10 + r() * 24, ph: r() * 6.28, a: 0.6 + r() * 0.4 };
    });
  };
  const draw = (dt, t) => {
    ctx.clearRect(0, 0, w, ht);
    for (const f of flakes) {
      f.y += f.v * dt;
      if (f.y > ht + 6) { f.y = -6; f.x = Math.random() * w; }
      const x = f.x + Math.sin(t / 1600 + f.ph) * f.sway;
      ctx.fillStyle = `rgba(40, 90, 150, ${f.a * 0.16})`;
      ctx.beginPath();
      ctx.arc(x, f.y + 0.7, f.r + 0.8, 0, 6.283);
      ctx.fill();
      ctx.fillStyle = `rgba(255, 255, 255, ${f.a})`;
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

/** The whole backdrop. theme fixes the mood (the welcome is always the bright day); otherwise it follows the app. */
export function sceneryEl({ theme = null, always = false } = {}) {
  const canvas = h('canvas.sc-snow');
  const el = h('div.scenery', { 'aria-hidden': 'true', 'data-theme': theme || document.documentElement.dataset.theme || 'day', 'data-fixed': theme ? 'yes' : null },
    h('div.sc-sky'), h('div.sc-aurora'), h('div.sc-landwrap', { html: landscapeSvg() }), canvas);
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => startSnow(canvas, { always }));
  return el;
}

/** Put the backdrop behind the app once. */
export function mountScenery() {
  if (document.querySelector('body > .scenery')) return;
  document.body.prepend(sceneryEl());
}

/** Follow the app's theme (called by applyLook). */
export function syncScenery(theme) {
  for (const el of document.querySelectorAll('.scenery:not([data-fixed])')) el.dataset.theme = theme;
}
