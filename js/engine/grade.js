/**
 * Grading typed Finnish, the Finnish way.
 *
 * In Finnish a single letter often carries grammar (olen / olet, talossa / talosta) and a double letter
 * changes the word (tuli "fire" / tuuli "wind"). So a generic "one typo is fine" rule would accept real
 * mistakes. The grader therefore:
 *  - ignores case, punctuation and extra spaces;
 *  - accepts missing dots (a for ä, o for ö) with a note, since many keyboards have no ä and ö;
 *  - never accepts a length mistake (a single letter where a double one belongs, or the other way round), and says so;
 *  - accepts one slip inside a longer word only when it is not in the ending, where Finnish keeps its grammar;
 *  - says when all the words are right but the order is not.
 */

export const norm = (s) => String(s || '')
  .normalize('NFC')
  .toLowerCase()
  .replace(/[’`´]/g, "'")
  .replace(/[.,!?;:"“”«»()¿¡]/g, ' ')
  .replace(/\s+-\s+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

/** a for ä, o for ö, a for å. */
export const undot = (s) => s.replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/å/g, 'a');
/** Collapse double letters: tuuli → tuli, kukka → kuka. */
export const unlength = (s) => s.replace(/(.)\1+/g, '$1');

export function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

const words = (s) => norm(s).split(' ').filter(Boolean);

/**
 * How one typed word relates to the expected word:
 * 'same' | 'dots' | 'length' | 'slip' (a harmless typo) | 'ending' (a grammar slip in the ending) | 'wrong'
 */
export function compareWord(typed, want) {
  if (typed === want) return 'same';
  if (undot(typed) === undot(want)) return 'dots';
  if (unlength(typed) === unlength(want) || unlength(undot(typed)) === unlength(undot(want))) return 'length';
  const d = levenshtein(typed, want);
  if (d === 1 && want.length >= 5) {
    // Where is the difference? Endings carry grammar in Finnish, so a change there is not a typo.
    let i = 0;
    while (i < Math.min(typed.length, want.length) && typed[i] === want[i]) i++;
    if (i < want.length - 2) return 'slip';
    return 'ending';
  }
  if (d <= 2 && typed.slice(0, 3) === want.slice(0, 3)) return 'ending';
  return 'wrong';
}

/** Compare typed words with one expected answer: per-word verdicts and an overall verdict. */
function against(typed, target) {
  const t = words(typed);
  const w = words(target);
  const sameBag = t.length === w.length && [...t].sort().join(' ') === [...w].sort().join(' ');
  if (t.join(' ') === w.join(' ')) return { verdict: 'exact', diff: w.map((x) => ({ w: x, v: 'same' })), cost: 0 };
  if (sameBag) return { verdict: 'order', diff: w.map((x, i) => ({ w: x, v: t[i] === x ? 'same' : 'wrong' })), cost: 1 };
  if (t.length !== w.length) {
    const diff = w.map((x) => ({ w: x, v: t.includes(x) ? 'same' : 'wrong' }));
    return { verdict: 'wrong', diff, cost: 10 + diff.filter((d) => d.v !== 'same').length };
  }
  const diff = w.map((x, i) => ({ w: x, typed: t[i], v: compareWord(t[i], x) }));
  const kinds = new Set(diff.map((d) => d.v));
  const slips = diff.filter((d) => d.v === 'slip').length;
  let verdict;
  if (kinds.has('wrong') || kinds.has('ending')) verdict = 'wrong';
  else if (kinds.has('length')) verdict = 'length';
  else if (slips > 1) verdict = 'wrong';
  else if (kinds.has('dots')) verdict = slips ? 'wrong' : 'dots';
  else if (slips === 1) verdict = 'slip';
  else verdict = 'exact';
  const cost = { exact: 0, dots: 1, slip: 1, order: 2, length: 3, wrong: 5 }[verdict] + diff.filter((d) => d.v !== 'same').length;
  return { verdict, diff, cost };
}

/**
 * Grade a typed answer against the accepted answers (the first one is the main answer).
 * Returns { ok, verdict, best, diff, note }.
 */
export function gradeTyped(typed, accepted) {
  const list = (Array.isArray(accepted) ? accepted : [accepted]).filter(Boolean);
  if (!norm(typed)) return { ok: false, verdict: 'empty', best: list[0], diff: [], note: '' };
  let bestRes = null;
  let best = list[0];
  for (const a of list) {
    const r = against(typed, a);
    if (!bestRes || r.cost < bestRes.cost) { bestRes = r; best = a; }
    if (r.verdict === 'exact') break;
  }
  const v = bestRes.verdict;
  const firstBad = bestRes.diff.find((d) => d.v !== 'same');
  const notes = {
    exact: '',
    dots: `Watch the dots: in Finnish ä and a (and ö and o) are different sounds. It is "${firstBad ? firstBad.w : ''}".`,
    slip: `Small typo: "${firstBad ? firstBad.w : ''}".`,
    length: `Length matters in Finnish: "${firstBad ? firstBad.w : ''}" has ${firstBad && /(.)\1/.test(firstBad.w) ? 'a double letter' : 'single letters'} here. A long sound can change the meaning (tuli = fire, tuuli = wind).`,
    order: 'All the right words, but check the order.',
    wrong: firstBad && firstBad.v === 'ending' ? `Check the ending of "${firstBad.w}". In Finnish the ending carries the meaning.` : '',
  };
  return { ok: v === 'exact' || v === 'dots' || v === 'slip', verdict: v, best, diff: bestRes.diff, note: notes[v] || '' };
}

/** Compare built tiles (a list of words) with the accepted answers. Order matters; case and punctuation do not. */
export function gradeTiles(tiles, accepted) {
  const typed = tiles.join(' ');
  const list = (Array.isArray(accepted) ? accepted : [accepted]);
  const ok = list.some((a) => norm(a) === norm(typed));
  return { ok, best: list.find((a) => norm(a) === norm(typed)) || list[0] };
}

/** The tiles for a sentence: its words without punctuation, keeping the capital letter of names. */
export function tilesOf(sentence) {
  return String(sentence).replace(/[.,!?;:"“”]/g, ' ').split(/\s+/).filter(Boolean);
}
