/**
 * Which copy of a learner's progress to keep when this device and the cloud disagree (pure, tested).
 * As in Adaptive Programming Lab: the copy with more learning wins (XP, lessons done, memory checks taken, YKI tasks
 * done). On a tie the newer one wins.
 */
export function progressScore(state) {
  if (!state) return 0;
  const lessons = Object.values(state.lessons || {}).filter((l) => l && l.done).length;
  const checks = Object.values(state.concepts || {}).reduce((n, c) => n + (Array.isArray(c && c.checks) ? c.checks.length : 0), 0);
  const yki = Object.values(state.yki || {}).reduce((n, runs) => n + (Array.isArray(runs) ? runs.length : 0), 0);
  const sits = Object.values(state.situations || {}).reduce((n, s) => n + ((s && s.runs) || 0), 0);
  return (state.xp || 0) + lessons * 50 + checks * 5 + yki * 20 + sits * 15;
}

/** The time of the last learning on this copy. */
export function lastActivity(state) {
  const times = [
    ...Object.values((state && state.lessons) || {}).map((l) => (l && l.last) || 0),
    ...Object.values((state && state.concepts) || {}).map((c) => (c && c.last) || 0),
    ...Object.values((state && state.yki) || {}).flatMap((runs) => (Array.isArray(runs) ? runs.map((r) => (r && r.t) || 0) : [])),
    ...Object.values((state && state.situations) || {}).map((s) => (s && s.last) || 0),
  ];
  return Math.max(0, ...times.filter(Number.isFinite));
}

/** 'cloud' or 'local'. `cloudTime` is when the cloud copy was saved. */
export function chooseProgress(local, cloud, cloudTime = 0) {
  if (!cloud) return 'local';
  if (!local || !local.onboarded) return 'cloud';
  const a = progressScore(local);
  const b = progressScore(cloud);
  if (b > a) return 'cloud';
  if (a > b) return 'local';
  return cloudTime > lastActivity(local) ? 'cloud' : 'local';
}
