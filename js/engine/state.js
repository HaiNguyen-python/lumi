/** The learner's saved state. Everything lives on the learner's own device. */

export const STATE_VERSION = 1;

export const GOALS = {
  'yki-a2': { label: 'YKI test, A2', short: 'YKI A2', blurb: 'Reach level 2 (perustaso) in reading, listening, writing and speaking.', target: 'A2' },
  'yki-b1': { label: 'YKI test, B1', short: 'YKI B1', blurb: 'Reach level 3 (keskitaso), the level often asked for citizenship.', target: 'B1' },
  daily: { label: 'Daily life in Finland', short: 'Daily life', blurb: 'Talk with neighbours, colleagues, shops, doctors and offices.', target: 'A2' },
};

export const INTERESTS = {
  everyday: 'Small talk', shopping: 'Shopping and food', home: 'Home and family', city: 'Getting around',
  health: 'Health', work: 'Work and study', officials: 'Offices (Kela, Migri)', freetime: 'Free time and weather', opinions: 'Opinions and debate',
};

export const DAILY_GOALS = [
  { xp: 10, label: 'Casual', min: 5 },
  { xp: 20, label: 'Regular', min: 10 },
  { xp: 30, label: 'Serious', min: 15 },
  { xp: 50, label: 'Intense', min: 25 },
];

export const DEFAULT_SETTINGS = {
  theme: 'day',            // day | night | auto
  sound: true,
  reduceMotion: false,
  textSize: 'm',           // s | m | l
  voice: '',               // voiceURI of the chosen Finnish voice ('' = the best one available)
  rate: 0.95,              // normal speaking rate
  slowRate: 0.65,          // the turtle button
  allowOtherVoice: false,  // read Finnish with a non-Finnish voice when the device has none (wrong accent)
  autoplay: true,          // read Finnish aloud when an exercise opens
  canListen: true,         // listening exercises (off: "I can't listen right now")
  canSpeak: true,          // speaking exercises (needs a microphone and speech recognition)
  showSpoken: true,        // show puhekieli (spoken Finnish) next to kirjakieli
  dailyGoal: 20,           // XP per day
  helpMode: 'adaptive',    // adaptive | fixed
  floor: 0.2,              // minimum probability of each kind of help (adaptive mode)
  costWeight: 0.05,
  tutorLevel: 'hint',      // Norppa AI tutor: hint | guided | full
  confidence: true,        // rate confidence before memory checks
  clockOffset: 0,          // testing tool: days added to the clock (Settings)
};

export function learnerCode(rand = Math.random) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = 'F-';
  for (let i = 0; i < 6; i++) s += chars[Math.floor(rand() * chars.length)];
  return s;
}

export function newState(profile = {}) {
  return {
    v: STATE_VERSION,
    profile: { name: '', code: learnerCode(), createdAt: Date.now(), ...profile },
    settings: structuredClone(DEFAULT_SETTINGS),
    onboarded: false,
    goal: 'daily',           // yki-a2 | yki-b1 | daily
    interests: [],           // contexts the learner cares about (personal path)
    start: 'new',            // new | some | placed
    xp: 0,
    days: {},                // 'YYYY-MM-DD' -> XP that day
    lessons: {},             // lessonId -> { done, runs, best, last, testedOut }
    concepts: {},            // lessonId -> knowledge tracing and memory checks
    skills: {},              // skill tag -> knowledge tracing
    items: {},               // item key -> ladder record
    bandit: {},              // help policy beliefs
    decisions: [],           // help decisions and their outcomes (last 300)
    mistakes: [],            // [{ key, lessonId, t, n }] the mistake notebook
    yki: {},                 // taskId -> [{ t, score, detail }]
    placement: null,         // { t, reached, placed: [unitIds] }
    life: [],                // the learner's life in Finland (work, kids, renting ...), for situations
    situations: {},          // situationId -> { runs, best, last, mode, stage, due, scores }
    comm: {},                // communication skill -> knowledge tracing (situations)
    counters: { exercises: 0, firstTry: 0, spoken: 0, heard: 0, helps: { hint: 0, explain: 0, worked: 0, walkthrough: 0 } },
    best: { streak: 0 },
  };
}

/** Fill in anything missing, so older saves keep working. */
export function repairState(state) {
  const fresh = newState(state && state.profile);
  if (!state || typeof state !== 'object') return fresh;
  const out = { ...fresh, ...state };
  out.profile = { ...fresh.profile, ...(state.profile || {}) };
  out.settings = { ...fresh.settings, ...(state.settings || {}) };
  out.counters = { ...fresh.counters, ...(state.counters || {}) };
  out.counters.helps = { ...fresh.counters.helps, ...((state.counters && state.counters.helps) || {}) };
  for (const k of ['days', 'lessons', 'concepts', 'skills', 'items', 'bandit', 'yki', 'best', 'situations', 'comm']) {
    if (!out[k] || typeof out[k] !== 'object' || Array.isArray(out[k])) out[k] = fresh[k];
  }
  for (const k of ['decisions', 'mistakes', 'interests', 'life']) if (!Array.isArray(out[k])) out[k] = [];
  if (!GOALS[out.goal]) out.goal = 'daily';
  const rate = Number(out.settings.rate);
  out.settings.rate = Number.isFinite(rate) ? Math.min(1.3, Math.max(0.6, rate)) : 0.95;
  if (!DAILY_GOALS.some((g) => g.xp === out.settings.dailyGoal)) out.settings.dailyGoal = 20;
  out.v = STATE_VERSION;
  return out;
}
