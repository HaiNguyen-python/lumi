/** Line icons (24 x 24, stroke = currentColor) and Norppa, the Saimaa ringed seal who guides the learner. */

const P = {
  path: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5"/>',
  memory: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v4.5h4.5"/><path d="M12 7.5V12l3 2"/>',
  yki: '<rect x="5" y="3.5" width="14" height="18" rx="2"/><path d="M9 3.5h6v3H9z"/><path d="m9 13 2 2 4-4.5"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  speaker: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6"/><path d="M18.5 6.5a8 8 0 0 1 0 11"/>',
  turtle: '<path d="M4 15c0-4 3.5-7 8-7s8 3 8 7z"/><path d="M20 13.5h1.5a1.5 1.5 0 0 0 0-3H20"/><path d="M7 15v3M17 15v3"/><path d="M9.5 8.5 12 11l2.5-2.5"/>',
  flame: '<path d="M12 21c-4 0-6.5-2.7-6.5-6.3 0-3.4 2.4-5.4 3.6-8.2.5 1.6 1.3 2.6 2.4 3.3.3-2.7 1.5-5 3.6-6.8-.2 3 1 4.9 2.2 6.6 1 1.4 1.7 2.9 1.7 5C19 18.3 16 21 12 21z"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.8-4.4 4.2 1.1 6.1L12 16.8l-5.5 2.9 1.1-6.1-4.4-4.2 6.1-.8z"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.3a2.6 2.6 0 0 1 5 .9c0 1.8-2.5 2.3-2.5 4"/><path d="M12 17.3h.01"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
  record: '<circle cx="12" cy="12" r="6"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  bolt: '<path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12z"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  // unit icons
  wave: '<path d="M7.5 11.5V5.8a1.3 1.3 0 0 1 2.6 0v5"/><path d="M10.1 10.5V4.3a1.3 1.3 0 0 1 2.6 0v6.2"/><path d="M12.7 10.5V5.3a1.3 1.3 0 0 1 2.6 0v6.7"/><path d="M15.3 12V8.3a1.3 1.3 0 0 1 2.6 0V14a7 7 0 0 1-7 7h-.4a6.6 6.6 0 0 1-5.4-2.8l-2.3-3.4a1.4 1.4 0 0 1 2.2-1.7l2.5 2.6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  cart: '<path d="M3 4h2.5l2.2 11h10.6l2-7.5H6.6"/><circle cx="9" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/>',
  home: '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/>',
  bus: '<rect x="4.5" y="3.5" width="15" height="14" rx="2.5"/><path d="M4.5 11h15"/><path d="M7 17.5V20M17 17.5V20"/><circle cx="8" cy="14.3" r=".8"/><circle cx="16" cy="14.3" r=".8"/>',
  health: '<path d="M12 20.5s-8-4.6-8-10.6A4.4 4.4 0 0 1 12 7.4a4.4 4.4 0 0 1 8 2.5c0 6-8 10.6-8 10.6z"/><path d="M12 10.5v5M9.5 13h5"/>',
  work: '<rect x="3.5" y="7" width="17" height="12.5" rx="2"/><path d="M8.5 7V5.5a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2V7"/><path d="M3.5 12.5h17"/>',
  office: '<path d="M3 21h18"/><path d="M4.5 21V9.5L12 4l7.5 5.5V21"/><path d="M8.5 21v-7M12 21v-7M15.5 21v-7"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  phone: '<path d="M5 4.5h3.5l1.8 4.6-2.3 1.6a12 12 0 0 0 5.3 5.3l1.6-2.3 4.6 1.8V19a1.5 1.5 0 0 1-1.6 1.5A16.5 16.5 0 0 1 3.5 6.1 1.5 1.5 0 0 1 5 4.5z"/>',
  talk: '<path d="M3.5 4.5h11v8H8.5l-3.5 3v-3H3.5z"/><path d="M17.5 8.5h3v8h-1.5v3l-3.5-3H10v-1.5"/>',
  chat: '<path d="M4 5.5h16v10H10l-4.5 4v-4H4z"/><path d="M8 9.5h8M8 12.5h5"/>',
};

export function iconSvg(name, size = 22) {
  const body = P[name] || P.star;
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

/**
 * Norppa, a Saimaa ringed seal (saimaannorppa), Finland's own endangered seal. mood: happy | think | cheer | sad
 */
export function norppaSvg(mood = 'happy', size = 96) {
  const mouth = {
    happy: '<path d="M54 63q6 5 12 0" stroke="#1d2433" stroke-width="2.4" fill="none" stroke-linecap="round"/>',
    cheer: '<path d="M52 61q8 10 16 0z" fill="#1d2433"/><path d="M56 66q4 2 8 0" fill="#e0577c"/>',
    think: '<path d="M55 64h10" stroke="#1d2433" stroke-width="2.4" stroke-linecap="round"/>',
    sad: '<path d="M54 66q6-5 12 0" stroke="#1d2433" stroke-width="2.4" fill="none" stroke-linecap="round"/>',
  }[mood] || '';
  const eyes = mood === 'cheer'
    ? '<path d="M42 48q5-6 10 0M68 48q5-6 10 0" stroke="#1d2433" stroke-width="3" fill="none" stroke-linecap="round"/>'
    : '<circle cx="47" cy="48" r="6.5" fill="#1d2433"/><circle cx="73" cy="48" r="6.5" fill="#1d2433"/><circle cx="49" cy="45.5" r="2.2" fill="#fff"/><circle cx="75" cy="45.5" r="2.2" fill="#fff"/>';
  return `<svg class="norppa" width="${size}" height="${size}" viewBox="0 0 120 120" aria-hidden="true">
    <ellipse cx="60" cy="108" rx="40" ry="6" fill="currentColor" opacity=".12"/>
    <path d="M20 92c0-34 17-62 40-62s40 28 40 62c0 9-14 14-40 14S20 101 20 92z" fill="#8a94a6"/>
    <path d="M32 96c0-20 12-34 28-34s28 14 28 34c0 5-11 7-28 7s-28-2-28-7z" fill="#c9d0dc"/>
    <g fill="#5d6779" opacity=".8"><ellipse cx="34" cy="70" rx="4" ry="2.6"/><ellipse cx="86" cy="72" rx="4" ry="2.6"/><ellipse cx="40" cy="84" rx="3" ry="2"/><ellipse cx="82" cy="86" rx="3" ry="2"/><ellipse cx="60" cy="34" rx="4" ry="2.4"/></g>
    <path d="M22 90q-10 2-12 10q10 0 16-5zM98 90q10 2 12 10q-10 0-16-5z" fill="#6f798b"/>
    ${eyes}
    <ellipse cx="60" cy="57" rx="5" ry="3.6" fill="#1d2433"/>
    ${mouth}
    <g stroke="#5d6779" stroke-width="1.2" stroke-linecap="round"><path d="M50 58l-14-2M50 61l-13 3M70 58l14-2M70 61l13 3"/></g>
    <ellipse cx="40" cy="60" rx="5" ry="3" fill="#e0577c" opacity=".35"/><ellipse cx="80" cy="60" rx="5" ry="3" fill="#e0577c" opacity=".35"/>
  </svg>`;
}

// ---------------------------------------------------------------- people in situations

const hashStr = (s) => { let x = 2166136261; for (const c of String(s)) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return x >>> 0; };
const SKIN = ['#f3d2b8', '#e2b48f', '#c48a62', '#8d5b3e'];
const HAIR = ['#2b211c', '#5a3b26', '#a8743f', '#d9b36c', '#8c8c94', '#b0472f'];
const BG = ['#cfe3ff', '#ffe0c7', '#d9f2e6', '#f1dcff', '#ffd9e2', '#e5ecd2'];

/** What the person wears, from their role. */
function outfit(role) {
  const r = String(role || '').toLowerCase();
  if (/nurse|doctor|pharmac|hoitaja|lääkäri|farmaseut/.test(r)) return { shirt: '#f7f9fb', trim: '#13a27f', badge: 'cross' };
  if (/barista|cashier|server|waiter|staff|reception|myyjä/.test(r)) return { shirt: '#3b4b5f', trim: '#f08a1c', badge: 'apron' };
  if (/operator|emergency|112/.test(r)) return { shirt: '#24344d', trim: '#d23f63', badge: 'headset' };
  if (/clerk|officer|bank|kela|dvv|interview|teacher|opettaja|boss|supervisor|esihenkilö/.test(r)) return { shirt: '#2f63e0', trim: '#e9eef8', badge: 'collar' };
  return { shirt: ['#0ea5b7', '#13a27f', '#d23f63', '#f08a1c', '#2f63e0'][hashStr(r) % 5], trim: '#ffffff', badge: '' };
}

/**
 * A friendly illustrated portrait for the other person in a situation (a flat drawing, made from the seed).
 * voice 'A' draws a woman, 'B' a man. phone: adds a headset.
 */
export function personSvg({ seed = '', voice = 'A', role = '', phone = false, size = 56 } = {}) {
  const n = hashStr(seed);
  const skin = SKIN[n % SKIN.length];
  const hair = HAIR[(n >>> 3) % HAIR.length];
  const bg = BG[(n >>> 6) % BG.length];
  const o = outfit(role);
  const woman = voice !== 'B';
  const glasses = (n >>> 9) % 4 === 0;
  const beard = !woman && (n >>> 11) % 3 === 0;
  const hairBack = woman ? ((n >>> 13) % 2 ? `<path d="M17 30c0-12 7-19 15-19s15 7 15 19v14c-3 2-6 3-8 3H25c-2 0-5-1-8-3z" fill="${hair}"/>` : `<circle cx="32" cy="12" r="6" fill="${hair}"/>`) : '';
  const hairTop = woman
    ? `<path d="M20 29c0-9 5-15 12-15s12 6 12 15c-3-5-8-7-12-7s-9 2-12 7z" fill="${hair}"/>`
    : `<path d="M20 28c-1-9 5-14 12-14s13 5 12 14c-2-4-6-6-12-6s-10 2-12 6z" fill="${hair}"/>`;
  const badge = o.badge === 'cross' ? '<path d="M41 52h6M44 49v6" stroke="#13a27f" stroke-width="2.4" stroke-linecap="round"/>'
    : o.badge === 'apron' ? `<path d="M25 49h14v15H25z" fill="${o.trim}" opacity=".9"/>`
    : o.badge === 'collar' ? `<path d="M27 47l5 6 5-6" fill="none" stroke="${o.trim}" stroke-width="2.4" stroke-linejoin="round"/>` : '';
  const headset = phone || o.badge === 'headset'
    ? '<path d="M19 30a13 13 0 0 1 26 0" fill="none" stroke="#1d2433" stroke-width="2.6"/><rect x="16.5" y="28" width="5" height="8" rx="2.5" fill="#1d2433"/><rect x="42.5" y="28" width="5" height="8" rx="2.5" fill="#1d2433"/><path d="M19 36q1 6 8 6" fill="none" stroke="#1d2433" stroke-width="2"/>' : '';
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">
<clipPath id="pc${n}"><circle cx="32" cy="32" r="32"/></clipPath>
<g clip-path="url(#pc${n})">
<rect width="64" height="64" fill="${bg}"/>
${hairBack}
<path d="M10 64c0-12 9-19 22-19s22 7 22 19z" fill="${o.shirt}"/>
<path d="M27 42h10v6c-2 2-8 2-10 0z" fill="${skin}"/>
${badge}
<ellipse cx="32" cy="30" rx="12" ry="13" fill="${skin}"/>
${beard ? `<path d="M21 32c1 8 5 12 11 12s10-4 11-12c-3 3-7 4-11 4s-8-1-11-4z" fill="${hair}"/>` : ''}
${hairTop}
<circle cx="27.5" cy="31" r="1.6" fill="#1d2433"/><circle cx="36.5" cy="31" r="1.6" fill="#1d2433"/>
${glasses ? '<g fill="none" stroke="#1d2433" stroke-width="1.4"><circle cx="27.5" cy="31" r="3.6"/><circle cx="36.5" cy="31" r="3.6"/><path d="M31 31h2"/></g>' : ''}
<path d="M28.5 36.5q3.5 2.6 7 0" fill="none" stroke="#1d2433" stroke-width="1.6" stroke-linecap="round"/>
<circle cx="24.5" cy="35" r="1.8" fill="#e0577c" opacity=".25"/><circle cx="39.5" cy="35" r="1.8" fill="#e0577c" opacity=".25"/>
${headset}
</g></svg>`;
}
