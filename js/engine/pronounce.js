/**
 * The Finnish pronunciation coach.
 *
 * Finnish is spelled the way it is spoken, so the written word tells the learner almost everything:
 *  - stress is always on the first syllable of a word;
 *  - a double vowel (aa, ii, ää) is a long vowel, a double consonant (kk, ss, tt) is a long consonant,
 *    and length changes meaning (tuli / tuuli, kuka / kukka);
 *  - ä, ö and y are front vowels that English does not have;
 *  - r is rolled, h is always heard, ng is a long [ŋŋ];
 *  - diphthongs (ai, ei, uo, ie, yö ...) glide inside one syllable.
 *
 * syllables() follows the standard Finnish rules: a syllable boundary comes before a consonant that is followed
 * by a vowel, and between two vowels that are neither a long vowel nor a diphthong.
 * compareSpeech() lines up what the speech recogniser heard with the target, word by word.
 */
import { norm, undot, unlength, levenshtein } from './grade.js';

export const VOWELS = 'aeiouyäö';
const isV = (c) => !!c && VOWELS.includes(c);

/** Diphthongs. ie, uo and yö are diphthongs only in the first syllable of a word. */
const DIPH_ANY = ['ai', 'ei', 'oi', 'ui', 'yi', 'äi', 'öi', 'au', 'eu', 'iu', 'ou', 'ey', 'iy', 'äy', 'öy'];
const DIPH_FIRST = ['ie', 'uo', 'yö'];
export const isDiphthong = (pair, firstSyllable) => DIPH_ANY.includes(pair) || (firstSyllable && DIPH_FIRST.includes(pair));

/** Split one word (no spaces) into syllables. Hyphenated compounds are split at the hyphen too. */
export function syllables(word) {
  const parts = String(word || '').toLowerCase().split('-').filter(Boolean);
  if (parts.length > 1) return parts.flatMap((p) => syllables(p));
  const w = parts[0] || '';
  const out = [];
  let cur = '';
  let i = 0;
  while (i < w.length) {
    const c = w[i];
    if (isV(c)) {
      let nuc = c;
      const n = w[i + 1];
      if (isV(n) && (n === c || isDiphthong(c + n, out.length === 0))) { nuc += n; i++; }
      cur += nuc;
      i++;
      if (isV(w[i])) { out.push(cur); cur = ''; }
      continue;
    }
    if (isV(w[i + 1]) && [...cur].some(isV)) { out.push(cur); cur = c; i++; continue; }
    cur += c;
    i++;
  }
  if (cur) {
    if (![...cur].some(isV) && out.length) out[out.length - 1] += cur; else out.push(cur);
  }
  return out;
}

/** The sound features of one word that a learner should notice. */
export function features(word) {
  const w = String(word || '').toLowerCase();
  const f = [];
  const seen = new Set();
  const add = (type, text) => { const k = `${type}:${text}`; if (!seen.has(k)) { seen.add(k); f.push({ type, text }); } };
  for (const m of w.matchAll(/([aeiouyäö])\1/g)) add('long-vowel', m[0]);
  for (const m of w.matchAll(/([bcdfghjklmnpqrstvwxz])\1/g)) add('long-consonant', m[0]);
  if (/ä/.test(w)) add('vowel', 'ä');
  if (/ö/.test(w)) add('vowel', 'ö');
  if (/y/.test(w)) add('vowel', 'y');
  if (/r/.test(w)) add('r', 'r');
  if (/h[bcdfgjklmnpqrstvwxz]/.test(w)) add('h', w.match(/h[bcdfgjklmnpqrstvwxz]/)[0]);
  if (/ng/.test(w)) add('ng', 'ng');
  else if (/nk/.test(w)) add('nk', 'nk');
  const syl = syllables(w);
  for (const s of syl) {
    const m = s.match(/[aeiouyäö]{2}/);
    if (m && m[0][0] !== m[0][1]) add('diphthong', m[0]);
  }
  return f;
}

const TIPS = {
  stress: (ex) => `Stress the first syllable of every word: ${ex}. The other syllables stay light and even.`,
  'long-vowel': (ex, w) => `"${ex}" in ${w} is one long vowel: hold it about twice as long as a single one. Length changes meaning: tuli (fire), tuuli (wind).`,
  'long-consonant': (ex, w) => `"${ex}" in ${w} is a long consonant: hold it, with a tiny pause before you release it, like in Italian. kuka (who), kukka (flower).`,
  vowel: (ex, w) => ({
    ä: `ä in ${w} is like the a in English "cat", with the mouth open. It is never the same as a.`,
    ö: `ö in ${w}: say e and round your lips, like German ö or the vowel in "bird" without the r.`,
    y: `y in ${w} is a vowel: say i and round your lips, like German ü or French u.`,
  }[ex]),
  r: (ex, w) => `r in ${w} is rolled with the tip of the tongue, and it is always pronounced, also at the end of a syllable.`,
  h: (ex, w) => `h in ${w} is heard even before a consonant ("${ex}"), a soft breath like in "ahead".`,
  ng: (ex, w) => `ng in ${w} is a long [ŋ] as in "singing", with no g sound: kengät, Helsingissä.`,
  nk: (ex, w) => `nk in ${w} sounds like "nk" in "think": Helsinki, kenkä.`,
  diphthong: (ex, w) => `"${ex}" in ${w} is a diphthong: glide from one vowel to the other inside one syllable.`,
};

/** Syllables with the stressed one marked, for a whole phrase: [{ word, syllables, stress: 0 }]. */
export function phraseSyllables(text) {
  return norm(text).split(' ').filter(Boolean).map((word) => ({ word, syllables: syllables(word), stress: 0 }));
}

/** Plain-language tips for a word or phrase, most useful first, at most `max`. */
export function tipsFor(text, max = 4) {
  const ws = phraseSyllables(text);
  if (!ws.length) return [];
  const out = [];
  const longest = [...ws].sort((a, b) => b.syllables.length - a.syllables.length)[0];
  if (longest.syllables.length > 1) {
    const s = longest.syllables;
    out.push({ type: 'stress', text: TIPS.stress(`${s[0].toUpperCase()}-${s.slice(1).join('-')}`) });
  }
  const order = ['long-vowel', 'long-consonant', 'vowel', 'diphthong', 'r', 'h', 'ng', 'nk'];
  const found = [];
  for (const { word } of ws) for (const f of features(word)) found.push({ ...f, word });
  found.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  const usedTypes = new Set();
  for (const f of found) {
    const key = f.type === 'vowel' ? `vowel:${f.text}` : f.type;
    if (usedTypes.has(key)) continue;
    usedTypes.add(key);
    const t = TIPS[f.type](f.text, f.word);
    if (t) out.push({ type: f.type, text: t });
    if (out.length >= max) break;
  }
  return out.slice(0, max);
}

/**
 * Line up what was heard with the target, word by word.
 * heard: a list of alternative transcripts from the recogniser (best first) or one string.
 * Returns { score (0..1), words: [{ w, v: 'ok' | 'close' | 'length' | 'dots' | 'missed', heard }], heard, tips }
 */
export function compareSpeech(target, heard) {
  const alts = (Array.isArray(heard) ? heard : [heard]).map((h) => (typeof h === 'string' ? h : h && h.transcript) || '').filter(Boolean);
  const want = norm(target).split(' ').filter(Boolean);
  if (!want.length) return { score: 0, words: [], heard: '', tips: [] };
  let best = null;
  for (const alt of alts.length ? alts : ['']) {
    const got = norm(alt).split(' ').filter(Boolean);
    const used = new Set();
    const res = want.map((w) => {
      let hit = null;
      for (let j = 0; j < got.length; j++) {
        if (used.has(j)) continue;
        const g = got[j];
        let v = null;
        if (g === w) v = 'ok';
        else if (undot(g) === undot(w)) v = 'dots';
        else if (unlength(g) === unlength(w)) v = 'length';
        else if (w.length >= 4 && levenshtein(g, w) <= Math.max(1, Math.floor(w.length / 5))) v = 'close';
        if (v && (!hit || v === 'ok')) { hit = { j, v, g }; if (v === 'ok') break; }
      }
      if (hit) used.add(hit.j);
      return { w, v: hit ? hit.v : 'missed', heard: hit ? hit.g : '' };
    });
    const points = res.reduce((s, r) => s + ({ ok: 1, close: 0.7, dots: 0.6, length: 0.5, missed: 0 })[r.v], 0);
    const extra = Math.max(0, got.length - want.length) * 0.1;
    const score = Math.max(0, Math.min(1, points / want.length - extra));
    if (!best || score > best.score) best = { score, words: res, heard: alt };
  }
  const tips = [];
  for (const r of best.words) {
    if (r.v === 'length') tips.push(`"${r.w}" sounded like "${r.heard}": check the long and short sounds.`);
    if (r.v === 'dots') tips.push(`"${r.w}" sounded like "${r.heard}": make ä and ö clearly different from a and o.`);
    if (r.v === 'missed') tips.push(`"${r.w}" was not recognised: say it clearly, stress on the first syllable.`);
  }
  return { ...best, tips: tips.slice(0, 3) };
}
