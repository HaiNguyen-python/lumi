/**
 * The name of a recorded clip: a hash of the voice and the text as it is read (shared by the app and the tools).
 * The text is normalised the way speech reads it: blanks (___) become "...", spaces are collapsed.
 */

/** cyrb53: a fast 53-bit string hash (public domain). */
function cyrb53(str, seed = 0) {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

export const spokenText = (text) => String(text || '').replace(/___/g, '...').replace(/\s+/g, ' ').trim().normalize('NFC');

/** { text, voice, hash } for a line. voice: '' (main), 'B' (second speaker) or 'N' (narrator). */
export function clipKey(text, voice = '') {
  const t = spokenText(text);
  const v = voice === 'B' || voice === 'N' ? voice : '';
  return { text: t, voice: v, hash: cyrb53(`${v}|${t}`).toString(36) };
}
