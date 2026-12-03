/**
 * The microphone: Finnish speech recognition (fi-FI) and recording for shadowing.
 *
 * Recognition uses the browser's SpeechRecognition (Chrome and Edge; in Chrome the audio is processed by the
 * browser vendor's service, which the app says in Settings). Recording uses MediaRecorder and stays on the device:
 * the learner hears the model, records themself and plays both back to compare.
 */

const Rec = () => (typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)) || null;

export const canRecognise = () => !!Rec();
export const canRecord = () => typeof window !== 'undefined' && !!(window.MediaRecorder && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

/**
 * Listen once. Resolves { alternatives: [{ transcript, confidence }], error }.
 * opts: { maxMs, onInterim(text), onStart }. Returns { promise, stop }.
 */
export function recognise({ maxMs = 9000, onInterim = null, onStart = null, continuous = false } = {}) {
  const R = Rec();
  if (!R) return { promise: Promise.resolve({ alternatives: [], error: 'unsupported' }), stop() {} };
  const r = new R();
  r.lang = 'fi-FI';
  r.interimResults = !!onInterim;
  r.maxAlternatives = 5;
  r.continuous = continuous;
  let finals = [];
  let alts = [];
  let error = null;
  let timer = null;
  const promise = new Promise((resolve) => {
    r.onstart = () => { if (onStart) onStart(); };
    r.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) {
          finals.push(res[0].transcript);
          if (!continuous || !alts.length) alts = [...res].map((a) => ({ transcript: a.transcript, confidence: a.confidence }));
        } else interim += res[0].transcript;
      }
      if (onInterim) onInterim(`${finals.join(' ')} ${interim}`.trim());
    };
    r.onerror = (e) => { error = e.error || 'error'; };
    r.onend = () => {
      clearTimeout(timer);
      if (continuous && finals.length) alts = [{ transcript: finals.join(' '), confidence: 1 }, ...alts.slice(1)];
      resolve({ alternatives: alts, error: alts.length ? null : error || 'no-speech' });
    };
    try { r.start(); } catch (e) { resolve({ alternatives: [], error: e.message }); return; }
    timer = setTimeout(() => { try { r.stop(); } catch { /* already stopped */ } }, maxMs);
  });
  return { promise, stop: () => { try { r.stop(); } catch { /* already stopped */ } } };
}

/** Record from the microphone. Returns { stop(): Promise<url> } or throws when not allowed. */
export async function record() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mr = new window.MediaRecorder(stream);
  const chunks = [];
  mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  mr.start();
  return {
    stop: () => new Promise((resolve) => {
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        resolve(URL.createObjectURL(new Blob(chunks, { type: mr.mimeType || 'audio/webm' })));
      };
      mr.stop();
    }),
  };
}

/** Explain a recognition error in plain words. */
export function micError(code) {
  return {
    'not-allowed': 'The microphone is blocked. Allow it in the browser (the icon in the address bar) and try again.',
    'service-not-allowed': 'Speech recognition is not allowed in this browser. Try Chrome or Edge.',
    'no-speech': 'Nothing was heard. Check the microphone and speak a little louder.',
    'audio-capture': 'No microphone was found.',
    network: 'Speech recognition needs an internet connection in this browser.',
    unsupported: 'This browser cannot recognise speech. Chrome or Edge can.',
  }[code] || 'Speech recognition stopped. Try again.';
}
