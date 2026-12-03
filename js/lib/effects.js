/** Small sounds (Web Audio, no files) and a confetti burst. Both respect the learner's settings. */

let opts = { sound: true, motion: true };
let ctx = null;

export function setEffects(next) { opts = { ...opts, ...next }; }

function tone(freq, start, dur, type = 'sine', gain = 0.06) {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, ctx.currentTime + start);
    g.gain.linearRampToValueAtTime(gain, ctx.currentTime + start + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
    o.connect(g).connect(ctx.destination);
    o.start(ctx.currentTime + start);
    o.stop(ctx.currentTime + start + dur + 0.05);
  } catch { /* no audio */ }
}

export function sound(kind) {
  if (!opts.sound || typeof window === 'undefined' || !(window.AudioContext || window.webkitAudioContext)) return;
  if (kind === 'right') { tone(660, 0, 0.12, 'triangle'); tone(880, 0.09, 0.18, 'triangle'); }
  else if (kind === 'wrong') { tone(220, 0, 0.18, 'sawtooth', 0.03); tone(180, 0.12, 0.2, 'sawtooth', 0.03); }
  else if (kind === 'done') { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.25, 'triangle')); }
  else if (kind === 'tap') tone(520, 0, 0.05, 'sine', 0.03);
}

export function confetti(host = document.body) {
  if (!opts.motion || typeof document === 'undefined') return;
  const box = document.createElement('div');
  box.className = 'confetti';
  box.setAttribute('aria-hidden', 'true');
  const colors = ['#4f7ff0', '#19ad90', '#e6ad1f', '#e0577c', '#ffffff'];
  for (let i = 0; i < 60; i++) {
    const p = document.createElement('i');
    p.style.left = `${Math.random() * 100}%`;
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = `${Math.random() * 0.4}s`;
    p.style.setProperty('--x', `${(Math.random() - 0.5) * 200}px`);
    p.style.setProperty('--r', `${Math.random() * 720}deg`);
    box.append(p);
  }
  host.append(box);
  setTimeout(() => box.remove(), 2600);
}
