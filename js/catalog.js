/** Loads the course content (units and YKI sets). A missing unit file is skipped, never fatal. */
import { UNITS, YKI_SETS, SITUATIONS } from '../content/index.js';

const cat = { units: [], yki: {}, situations: [], loaded: false };

export async function loadCatalog() {
  if (cat.loaded) return cat;
  const units = await Promise.all(UNITS.map((u) => import(`../content/units/${u.file}`).then((m) => m.default).catch(() => null)));
  cat.units = units.filter(Boolean);
  const sets = await Promise.all(YKI_SETS.map((y) => import(`../content/yki/${y.file}`).then((m) => m.default).catch(() => null)));
  for (const s of sets.filter(Boolean)) cat.yki[s.id] = s;
  const sits = await Promise.all(SITUATIONS.map((s) => import(`../content/situations/${s.file}`).then((m) => m.default).catch(() => null)));
  cat.situations = sits.filter(Boolean);
  cat.loaded = true;
  return cat;
}

export const units = () => cat.units;
export const ykiSets = () => cat.yki;
export const situations = () => cat.situations;
export const situationById = (id) => cat.situations.find((s) => s.id === id) || null;
export const lessonsList = () => cat.units.flatMap((u) => u.lessons);
export const lessonById = (id) => lessonsList().find((l) => l.id === id) || null;
export const unitOf = (lessonId) => cat.units.find((u) => u.lessons.some((l) => l.id === lessonId)) || null;
export const ykiTasks = () => Object.values(cat.yki).flatMap((s) => s.tasks.map((t) => ({ ...t, set: s.id, level: s.level })));
export const ykiTask = (id) => ykiTasks().find((t) => t.id === id) || null;
/** Lessons as a Map (for sessions). */
export const lessonMap = (ids = null) => new Map(lessonsList().filter((l) => !ids || ids.includes(l.id)).map((l) => [l.id, l]));
