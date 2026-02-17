"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";

interface ExerciseRecord {
  id: string;
  name: string;
  completed: boolean;
}

interface WeekData {
  week: number;
  exercises: ExerciseRecord[];
}

interface ProgressData {
  vocalRange?: { low: string; high: string };
  currentWeek: number;
  weeks: WeekData[];
}

const STORAGE_KEY = "pitch-trainer-progress";

function readProgress(): ProgressData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ProgressData;
  } catch {
    return null;
  }
}

export default function TrainerDashboard() {
  const router = useRouter();
  const [progress, setProgress] = useState<ProgressData | null>(null);
  const [loading, setLoading] = useState(true);
  const [expandedWeek, setExpandedWeek] = useState<number | null>(null);

  useEffect(() => {
    const data = readProgress();
    if (!data || !data.vocalRange) {
      router.replace("/trainer/range-test");
      return;
    }
    setProgress(data);
    setLoading(false);
  }, [router]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <p style={{ color: "var(--muted)", fontFamily: "var(--font-space-mono), monospace" }}>
          Loading...
        </p>
      </div>
    );
  }

  if (!progress) return null;

  const currentWeekData = progress.weeks.find(
    (w) => w.week === progress.currentWeek
  );
  const completedExercises = currentWeekData
    ? currentWeekData.exercises.filter((e) => e.completed).length
    : 0;
  const totalExercises = currentWeekData
    ? currentWeekData.exercises.length
    : 0;

  const totalAllCompleted = progress.weeks.reduce(
    (sum, w) => sum + w.exercises.filter((e) => e.completed).length,
    0
  );
  const totalAllExercises = progress.weeks.reduce(
    (sum, w) => sum + w.exercises.length,
    0
  );
  const overallPercent =
    totalAllExercises > 0
      ? Math.round((totalAllCompleted / totalAllExercises) * 100)
      : 0;

  const nextExercise = currentWeekData?.exercises.find((e) => !e.completed);

  const previousWeeks = progress.weeks.filter(
    (w) => w.week < progress.currentWeek
  );

  return (
    <div>
      {/* Header */}
      <motion.header
        className="text-center mb-8"
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <h1
          className="leading-none tracking-tight"
          style={{
            fontFamily: "var(--font-syne), sans-serif",
            fontWeight: 800,
            fontSize: "clamp(2rem, 6vw, 3rem)",
            color: "var(--accent)",
            letterSpacing: "-0.02em",
          }}
        >
          PITCH TRAINER
        </h1>
        <p
          className="mt-1.5 text-xs uppercase tracking-[0.15em]"
          style={{ color: "var(--muted)" }}
        >
          12-week voice program · dashboard
        </p>
      </motion.header>

      {/* Stats row */}
      <motion.div
        className="grid grid-cols-3 gap-3 mb-5"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.1 }}
      >
        <div
          className="p-3.5 text-center"
          style={{
            background: "var(--surface)",
            border: "1px solid var(--border)",
          }}
        >
          <div
            className="text-2xl font-bold"
            style={{
              fontFamily: "var(--font-syne), sans-serif",
              color: "var(--accent)",
            }}
          >
            {progress.currentWeek}
          </div>
          <div
            className="text-[0.65rem] uppercase tracking-[0.15em] mt-0.5"
            style={{ color: "var(--muted)" }}
          >
            Week
          </div>
        </div>
        <div
          className="p-3.5 text-center"
          style={{
            background: "var(--surface)",
            border: "1px solid var(--border)",
          }}
        >
          <div
            className="text-2xl font-bold"
            style={{
              fontFamily: "var(--font-syne), sans-serif",
              color: "var(--accent)",
            }}
          >
            {progress.vocalRange?.low}–{progress.vocalRange?.high}
          </div>
          <div
            className="text-[0.65rem] uppercase tracking-[0.15em] mt-0.5"
            style={{ color: "var(--muted)" }}
          >
            Range
          </div>
        </div>
        <div
          className="p-3.5 text-center"
          style={{
            background: "var(--surface)",
            border: "1px solid var(--border)",
          }}
        >
          <div
            className="text-2xl font-bold"
            style={{
              fontFamily: "var(--font-syne), sans-serif",
              color: "var(--accent)",
            }}
          >
            {overallPercent}%
          </div>
          <div
            className="text-[0.65rem] uppercase tracking-[0.15em] mt-0.5"
            style={{ color: "var(--muted)" }}
          >
            Complete
          </div>
        </div>
      </motion.div>

      {/* Overall progress bar */}
      <motion.div
        className="mb-6"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4, delay: 0.15 }}
      >
        <div className="flex justify-between items-center mb-1.5">
          <span
            className="text-[0.7rem] uppercase tracking-[0.2em]"
            style={{ color: "var(--muted)" }}
          >
            Overall Progress
          </span>
          <span className="text-xs" style={{ color: "var(--muted)" }}>
            {totalAllCompleted}/{totalAllExercises}
          </span>
        </div>
        <div
          className="h-2 rounded-sm overflow-hidden"
          style={{ background: "var(--border)" }}
        >
          <motion.div
            className="h-full rounded-sm"
            style={{ background: "var(--accent)" }}
            initial={{ width: 0 }}
            animate={{ width: `${overallPercent}%` }}
            transition={{ duration: 0.6, delay: 0.3, ease: "easeOut" }}
          />
        </div>
      </motion.div>

      {/* Current week exercises */}
      <motion.div
        className="mb-6"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.2 }}
      >
        <div
          className="relative overflow-hidden"
          style={{
            background: "var(--surface)",
            border: "1px solid var(--border)",
          }}
        >
          {/* Accent top bar */}
          <div
            className="absolute top-0 left-0 right-0 h-0.5"
            style={{ background: "var(--accent)" }}
          />
          <div className="p-5">
            <div className="flex items-center justify-between mb-4">
              <h2
                className="text-lg font-bold"
                style={{
                  fontFamily: "var(--font-syne), sans-serif",
                  color: "var(--text)",
                }}
              >
                Week {progress.currentWeek}
              </h2>
              <span className="text-xs" style={{ color: "var(--muted)" }}>
                {completedExercises}/{totalExercises} done
              </span>
            </div>

            {currentWeekData && currentWeekData.exercises.length > 0 ? (
              <ul className="space-y-2.5">
                {currentWeekData.exercises.map((ex, i) => (
                  <motion.li
                    key={ex.id}
                    className="flex items-center gap-3 text-sm"
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.3, delay: 0.25 + i * 0.05 }}
                  >
                    {ex.completed ? (
                      <span
                        className="flex-shrink-0 w-5 h-5 flex items-center justify-center rounded-full text-xs font-bold"
                        style={{
                          background: "rgba(127,255,110,0.15)",
                          color: "var(--accent)",
                        }}
                      >
                        &#10003;
                      </span>
                    ) : (
                      <span
                        className="flex-shrink-0 w-5 h-5 rounded-full"
                        style={{ border: "1.5px solid var(--border)" }}
                      />
                    )}
                    <span
                      style={{
                        color: ex.completed ? "var(--muted)" : "var(--text)",
                        textDecoration: ex.completed
                          ? "line-through"
                          : "none",
                      }}
                    >
                      {ex.name}
                    </span>
                  </motion.li>
                ))}
              </ul>
            ) : (
              <p className="text-sm" style={{ color: "var(--muted)" }}>
                No exercises for this week yet.
              </p>
            )}
          </div>
        </div>
      </motion.div>

      {/* Continue button */}
      {nextExercise && (
        <motion.div
          className="mb-6"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.3 }}
        >
          <button
            onClick={() =>
              router.push(`/trainer/exercise/${nextExercise.id}`)
            }
            className="w-full cursor-pointer transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0"
            style={{
              background: "var(--accent)",
              color: "var(--bg)",
              border: "none",
              padding: "14px 36px",
              fontFamily: "var(--font-syne), sans-serif",
              fontWeight: 700,
              fontSize: "1rem",
              letterSpacing: "0.05em",
              clipPath:
                "polygon(8px 0%, 100% 0%, calc(100% - 8px) 100%, 0% 100%)",
            }}
          >
            CONTINUE — {nextExercise.name}
          </button>
        </motion.div>
      )}

      {/* Previous weeks */}
      {previousWeeks.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.35 }}
        >
          <h3
            className="text-[0.7rem] uppercase tracking-[0.2em] mb-3"
            style={{ color: "var(--muted)" }}
          >
            Previous Weeks
          </h3>
          <div className="space-y-2">
            {previousWeeks
              .slice()
              .reverse()
              .map((week) => {
                const weekCompleted = week.exercises.filter(
                  (e) => e.completed
                ).length;
                const weekTotal = week.exercises.length;
                const isExpanded = expandedWeek === week.week;

                return (
                  <div
                    key={week.week}
                    style={{
                      background: "var(--surface)",
                      border: "1px solid var(--border)",
                    }}
                  >
                    <button
                      onClick={() =>
                        setExpandedWeek(isExpanded ? null : week.week)
                      }
                      className="w-full flex items-center justify-between p-3 text-sm cursor-pointer"
                      style={{
                        background: "transparent",
                        border: "none",
                        color: "var(--text)",
                        fontFamily: "var(--font-space-mono), monospace",
                      }}
                    >
                      <span>Week {week.week}</span>
                      <span style={{ color: "var(--muted)" }}>
                        {weekCompleted}/{weekTotal}{" "}
                        {isExpanded ? "▲" : "▼"}
                      </span>
                    </button>
                    {isExpanded && (
                      <ul className="px-3 pb-3 space-y-1.5">
                        {week.exercises.map((ex) => (
                          <li
                            key={ex.id}
                            className="flex items-center gap-2 text-xs"
                          >
                            <span
                              style={{
                                color: ex.completed
                                  ? "var(--accent)"
                                  : "var(--muted)",
                              }}
                            >
                              {ex.completed ? "✓" : "○"}
                            </span>
                            <span
                              style={{
                                color: ex.completed
                                  ? "var(--muted)"
                                  : "var(--text)",
                              }}
                            >
                              {ex.name}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
          </div>
        </motion.div>
      )}
    </div>
  );
}
