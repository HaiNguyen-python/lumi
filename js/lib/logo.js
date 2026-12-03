/**
 * The Lumi identity: a crystalline snowflake resting on a snowdrift under the aurora (the mark), and a hand-drawn
 * lowercase "lumi" in the same rounded strokes, with a small snowflake as the dot of the i (the wordmark).
 * assets/img/icon.svg is markSvg() saved as a file; tools/make-icons.mjs makes the PNG app icons from it.
 */

/** One arm of the snowflake, pointing up from the centre (cx, cy), with two pairs of branches. */
function arm(cx, cy, r) {
  const y = (f) => cy - r * f;
  const b = (f, len) => `M${cx} ${y(f)}l${-len * 0.82} ${-len}M${cx} ${y(f)}l${len * 0.82} ${-len}`;
  return `M${cx} ${cy - r * 0.2}V${y(1)}${b(0.42, r * 0.3)}${b(0.7, r * 0.2)}`;
}

/** The six-armed snowflake as stroked paths. */
export function flakePaths(cx, cy, r) {
  const one = arm(cx, cy, r);
  return [0, 60, 120, 180, 240, 300].map((a) => `<path d="${one}" transform="rotate(${a} ${cx} ${cy})"/>`).join('')
    + `<path d="M${cx} ${cy - r * 0.16}l${r * 0.139} ${r * 0.08}v${r * 0.16}l${-r * 0.139} ${r * 0.08}l${-r * 0.139} ${-r * 0.08}v${-r * 0.16}z"/>`;
}

/** The app mark (square, rounded). id keeps gradient ids unique when the mark appears more than once on a page. */
export function markSvg(size = 64, id = 'lm', { square = false } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512" role="img" aria-label="Lumi">
<defs>
<linearGradient id="${id}-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#23295e"/><stop offset=".62" stop-color="#14245a"/><stop offset="1" stop-color="#0b1a3a"/></linearGradient>
<linearGradient id="${id}-au" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3ee0a8" stop-opacity="0"/><stop offset=".3" stop-color="#3ee0a8"/><stop offset=".72" stop-color="#8b7bff"/><stop offset="1" stop-color="#8b7bff" stop-opacity="0"/></linearGradient>
<filter id="${id}-blur" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="14"/></filter>
<clipPath id="${id}-clip"><rect width="512" height="512" rx="${square ? 0 : 116}"/></clipPath>
</defs>
<g clip-path="url(#${id}-clip)">
<rect width="512" height="512" fill="url(#${id}-sky)"/>
<path d="M-20 196C90 96 210 150 300 112S450 40 540 86" stroke="url(#${id}-au)" stroke-width="58" fill="none" filter="url(#${id}-blur)" opacity=".85"/>
<path d="M-20 150C110 70 220 118 320 84S460 20 540 50" stroke="url(#${id}-au)" stroke-width="20" fill="none" filter="url(#${id}-blur)" opacity=".55"/>
<path d="M0 404C92 372 170 372 262 392S430 410 512 376V512H0z" fill="#b9d4f2"/>
<path d="M0 438C110 404 214 420 300 432S444 438 512 418V512H0z" fill="#f4f8ff"/>
<g stroke="#f4f8ff" stroke-width="15" stroke-linecap="round" stroke-linejoin="round" fill="none">${flakePaths(256, 246, square ? 118 : 136)}</g>
<circle cx="256" cy="246" r="7" fill="#f4f8ff"/>
</g>
</svg>`;
}

/**
 * The wordmark "lumi" (lowercase, drawn), in currentColor. height in px; the width follows (ratio 300 : 120).
 */
export function wordmarkSvg(height = 40) {
  const w = Math.round(height * 2.5);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${height}" viewBox="0 -4 304 124" role="img" aria-label="Lumi">
<g stroke="currentColor" stroke-width="20" stroke-linecap="round" stroke-linejoin="round" fill="none">
<path d="M26 10V82Q26 100 44 100"/>
<path d="M76 46V77Q76 100 99 100Q122 100 122 77V46M122 77V100"/>
<path d="M160 100V68Q160 46 181 46Q202 46 202 68V100M202 68Q202 46 223 46Q244 46 244 68V100"/>
<path d="M280 56V100"/>
</g>
<g stroke="#3ee0a8" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round" fill="none">${flakePaths(280, 22, 19)}</g>
</svg>`;
}

/** Mark and wordmark together (the rail brand, the welcome screen). */
export function lockupHtml({ mark = 40, word = 26 } = {}) {
  return `<span class="logo-mark">${markSvg(mark, `lm${mark}`)}</span><span class="logo-word">${wordmarkSvg(word)}</span>`;
}
