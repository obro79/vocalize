import { CURRICULUM } from "./curriculum";

const STORAGE_KEY = "pitch-trainer-progress";

export interface ExerciseResult {
  completed: boolean;
  bestScore: number;
  bestCents: number;
  attempts: number;
}

export interface TrainerProgress {
  vocalRange: { low: string; high: string } | null;
  currentWeek: number;
  exercises: Record<string, ExerciseResult>;
  settings: { octavePreference: number; theme: string };
}

function defaultProgress(): TrainerProgress {
  return {
    vocalRange: null,
    currentWeek: 1,
    exercises: {},
    settings: { octavePreference: 4, theme: "dark" },
  };
}

function hasLocalStorage(): boolean {
  try {
    const test = "__storage_test__";
    localStorage.setItem(test, test);
    localStorage.removeItem(test);
    return true;
  } catch {
    return false;
  }
}

export function getProgress(): TrainerProgress {
  if (!hasLocalStorage()) return defaultProgress();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultProgress();
    return { ...defaultProgress(), ...JSON.parse(raw) };
  } catch {
    return defaultProgress();
  }
}

export function saveProgress(progress: TrainerProgress): void {
  if (!hasLocalStorage()) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Storage full or unavailable — silently fail
  }
}

export function updateExercise(
  exerciseId: string,
  result: { score: number; cents: number },
): void {
  const progress = getProgress();
  const existing = progress.exercises[exerciseId];

  if (!existing) {
    progress.exercises[exerciseId] = {
      completed: false,
      bestScore: result.score,
      bestCents: result.cents,
      attempts: 1,
    };
  } else {
    existing.attempts += 1;
    if (result.score > existing.bestScore) {
      existing.bestScore = result.score;
    }
    if (result.cents < existing.bestCents || existing.bestCents === 0) {
      existing.bestCents = result.cents;
    }
  }

  saveProgress(progress);
}

export function markExerciseComplete(exerciseId: string): void {
  const progress = getProgress();
  if (!progress.exercises[exerciseId]) {
    progress.exercises[exerciseId] = {
      completed: true,
      bestScore: 0,
      bestCents: 0,
      attempts: 1,
    };
  } else {
    progress.exercises[exerciseId].completed = true;
  }
  saveProgress(progress);
}

export function setVocalRange(low: string, high: string): void {
  const progress = getProgress();
  progress.vocalRange = { low, high };
  saveProgress(progress);
}

export function isWeekUnlocked(weekNum: number): boolean {
  if (weekNum <= 1) return true;

  const progress = getProgress();
  const prevWeek = CURRICULUM.find((w) => w.id === weekNum - 1);
  if (!prevWeek) return false;

  const completedCount = prevWeek.exercises.filter(
    (ex) => progress.exercises[ex.id]?.completed,
  ).length;

  const threshold = Math.min(3, prevWeek.exercises.length);
  return completedCount >= threshold;
}

export function getNextExercise(): { weekId: number; exerciseId: string } | null {
  const progress = getProgress();

  for (const week of CURRICULUM) {
    if (!isWeekUnlocked(week.id)) continue;

    for (const exercise of week.exercises) {
      if (!progress.exercises[exercise.id]?.completed) {
        return { weekId: week.id, exerciseId: exercise.id };
      }
    }
  }

  return null;
}
