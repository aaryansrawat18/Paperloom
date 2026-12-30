// Everything the browser remembers: which workspaces ("sets") it holds a token
// for, and the learner's progress. The backend has no accounts, so a workspace's
// access token IS the set; losing it loses access to that set.
import { useSyncExternalStore } from "react";

export interface SetRef {
  id: string;
  name: string;
  token: string;
  createdAt: string;
}
export interface QuizResult {
  pct: number;
  total: number;
  missed: number[]; // question indexes
  at: string;
}
export interface Daily {
  date: string;
  answered: number;
  bestRun: number;
  fixed: number;
}
export interface Stats {
  xp: number;
  activeDays: string[]; // YYYY-MM-DD, days with at least one answer
  daily: Daily;
  results: Record<string, QuizResult>;
}

const SETS_KEY = "paperloom.sets";
const STATS_KEY = "paperloom.stats";

export const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local time

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const emptyDaily = (): Daily => ({ date: today(), answered: 0, bestRun: 0, fixed: 0 });
const emptyStats = (): Stats => ({ xp: 0, activeDays: [], daily: emptyDaily(), results: {} });

let sets: SetRef[] = read(SETS_KEY, []);
let stats: Stats = { ...emptyStats(), ...read<Partial<Stats>>(STATS_KEY, {}) };
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
function saveSets(next: SetRef[]) {
  sets = next;
  localStorage.setItem(SETS_KEY, JSON.stringify(sets));
  emit();
}
function saveStats(next: Stats) {
  stats = next;
  localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  emit();
}
// Another tab changed something.
window.addEventListener("storage", (e) => {
  if (e.key === SETS_KEY) sets = read(SETS_KEY, []);
  if (e.key === STATS_KEY) stats = { ...emptyStats(), ...read<Partial<Stats>>(STATS_KEY, {}) };
  emit();
});

export const useSets = () => useSyncExternalStore(subscribe, () => sets);
export const useStats = () => useSyncExternalStore(subscribe, () => stats);
export const useSet = (id: string | undefined) => useSets().find((s) => s.id === id);

export function addSet(set: SetRef) {
  saveSets([set, ...sets.filter((s) => s.id !== set.id)]);
}
export function renameSet(id: string, name: string) {
  saveSets(sets.map((s) => (s.id === id ? { ...s, name } : s)));
}
export function removeSet(id: string) {
  saveSets(sets.filter((s) => s.id !== id));
  const rest = { ...stats.results };
  delete rest[id];
  saveStats({ ...stats, results: rest });
}

// ---- progress --------------------------------------------------------------

function currentDaily(): Daily {
  return stats.daily.date === today() ? stats.daily : emptyDaily();
}

/** Call after each answered question. `run` is the current streak of right answers. */
export function recordAnswer(correct: boolean, run: number, fixedMiss: boolean) {
  const d = currentDaily();
  const days = stats.activeDays.includes(d.date) ? stats.activeDays : [...stats.activeDays, d.date];
  saveStats({
    ...stats,
    xp: stats.xp + (correct ? 10 : 0),
    activeDays: days,
    daily: {
      ...d,
      answered: d.answered + 1,
      bestRun: Math.max(d.bestRun, correct ? run : 0),
      fixed: d.fixed + (correct && fixedMiss ? 1 : 0),
    },
  });
}

export function recordQuiz(setId: string, result: Omit<QuizResult, "at">, bonusXp: number) {
  saveStats({
    ...stats,
    xp: stats.xp + bonusXp,
    daily: currentDaily(),
    results: { ...stats.results, [setId]: { ...result, at: new Date().toISOString() } },
  });
}

/** Consecutive active days ending today (or yesterday, if today has no answers yet). */
export function streakOf(s: Stats): { days: number; todayCounts: boolean } {
  const set = new Set(s.activeDays);
  const day = new Date();
  const todayCounts = set.has(today());
  if (!todayCounts) day.setDate(day.getDate() - 1);
  let days = 0;
  while (set.has(day.toLocaleDateString("en-CA"))) {
    days++;
    day.setDate(day.getDate() - 1);
  }
  return { days, todayCounts };
}

export const dailyOf = (s: Stats): Daily => (s.daily.date === today() ? s.daily : emptyDaily());
