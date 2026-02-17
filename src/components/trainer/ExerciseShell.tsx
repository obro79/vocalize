"use client";

import { useState, useCallback, useRef, type ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { type Exercise } from "@/lib/trainer/curriculum";
import { initMic, type MicSetup } from "@/lib/trainer/audioEngine";
import { updateExercise, markExerciseComplete } from "@/lib/trainer/progress";

interface ExerciseShellProps {
  exercise: Exercise;
  onComplete: (score: number, bestCents: number) => void;
  children: ReactNode;
}

export default function ExerciseShell({ exercise, onComplete, children }: ExerciseShellProps) {
  const [attempt, setAttempt] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestCents, setBestCents] = useState(Infinity);
  const [done, setDone] = useState(false);
  const [micReady, setMicReady] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const micRef = useRef<MicSetup | null>(null);

  const startMic = useCallback(async () => {
    if (micRef.current) return;
    try {
      micRef.current = await initMic();
      setMicReady(true);
      setMicError(null);
    } catch {
      setMicError("Microphone access denied. Please allow mic access to use the trainer.");
    }
  }, []);

  const recordAttempt = useCallback(
    (attemptScore: number, cents: number) => {
      const newAttempt = attempt + 1;
      const newScore = score + attemptScore;
      const newBest = Math.min(bestCents, Math.abs(cents));
      const newStreak = attemptScore >= 70 ? streak + 1 : 0;

      setAttempt(newAttempt);
      setScore(newScore);
      setBestCents(newBest);
      setStreak(newStreak);

      if (newAttempt >= exercise.attempts) {
        const avgScore = Math.round(newScore / newAttempt);
        const finalBest = newBest === Infinity ? 0 : Math.round(newBest * 10) / 10;
        updateExercise(exercise.id, { score: avgScore, cents: finalBest });

        if (avgScore >= 60) {
          markExerciseComplete(exercise.id);
        }

        setDone(true);
        onComplete(avgScore, finalBest);
      }
    },
    [attempt, score, bestCents, streak, exercise, onComplete],
  );

  const avgScore = attempt > 0 ? Math.round(score / attempt) : 0;
  const displayBest = bestCents === Infinity ? "—" : `±${Math.round(bestCents * 10) / 10}¢`;

  return (
    <div className="w-full max-w-lg mx-auto px-4 py-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <button
          onClick={() => window.history.back()}
          className="text-sm px-3 py-1.5 rounded"
          style={{ color: "#6eb5ff", border: "1px solid #1e1e2e" }}
        >
          &larr; Back
        </button>
        <span className="text-sm font-mono" style={{ color: "#555570" }}>
          {attempt}/{exercise.attempts}
        </span>
      </div>

      {/* Title */}
      <h2
        className="text-xl font-bold mb-1"
        style={{ color: "#e8e8f0", fontFamily: "Syne, sans-serif" }}
      >
        {exercise.title}
      </h2>
      <p className="text-sm mb-5" style={{ color: "#555570" }}>
        {exercise.description}
      </p>

      {/* Stats row */}
      <div
        className="grid grid-cols-3 gap-3 mb-6 text-center text-xs rounded-lg p-3"
        style={{ backgroundColor: "#12121a", border: "1px solid #1e1e2e" }}
      >
        <div>
          <div style={{ color: "#555570" }}>Score</div>
          <div className="text-lg font-bold" style={{ color: "#7fff6e" }}>
            {avgScore}
          </div>
        </div>
        <div>
          <div style={{ color: "#555570" }}>Streak</div>
          <div className="text-lg font-bold" style={{ color: "#6eb5ff" }}>
            {streak}
          </div>
        </div>
        <div>
          <div style={{ color: "#555570" }}>Best</div>
          <div className="text-lg font-bold" style={{ color: "#7fff6e" }}>
            {displayBest}
          </div>
        </div>
      </div>

      {/* Mic init */}
      {!micReady && !done && (
        <div className="text-center mb-6">
          {micError && (
            <p className="text-sm mb-3" style={{ color: "#ff6b6b" }}>
              {micError}
            </p>
          )}
          <button
            onClick={startMic}
            className="px-6 py-3 rounded-lg font-semibold text-sm transition-colors"
            style={{ backgroundColor: "#7fff6e", color: "#0a0a0f" }}
          >
            Enable Microphone
          </button>
        </div>
      )}

      {/* Exercise content */}
      <AnimatePresence mode="wait">
        {!done && micReady && (
          <motion.div
            key="exercise"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.2 }}
          >
            {typeof children === "function"
              ? (children as (ctx: {
                  mic: MicSetup;
                  recordAttempt: (score: number, cents: number) => void;
                  attempt: number;
                }) => ReactNode)({
                  mic: micRef.current!,
                  recordAttempt,
                  attempt,
                })
              : children}
          </motion.div>
        )}

        {done && (
          <motion.div
            key="summary"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3 }}
            className="text-center rounded-lg p-6"
            style={{ backgroundColor: "#12121a", border: "1px solid #1e1e2e" }}
          >
            <div
              className="text-3xl font-bold mb-2"
              style={{
                color: avgScore >= 70 ? "#7fff6e" : avgScore >= 50 ? "#ffd96e" : "#ff6b6b",
                fontFamily: "Syne, sans-serif",
              }}
            >
              {avgScore >= 70 ? "Great Job!" : avgScore >= 50 ? "Good Effort" : "Keep Practicing"}
            </div>
            <div className="text-sm mb-1" style={{ color: "#e8e8f0" }}>
              Average Score: <strong>{avgScore}</strong>
            </div>
            <div className="text-sm mb-1" style={{ color: "#e8e8f0" }}>
              Best Accuracy: <strong>{displayBest}</strong>
            </div>
            <div className="text-sm mb-5" style={{ color: "#e8e8f0" }}>
              Max Streak: <strong>{streak}</strong>
            </div>
            <button
              onClick={() => window.history.back()}
              className="px-6 py-3 rounded-lg font-semibold text-sm transition-colors"
              style={{ backgroundColor: "#7fff6e", color: "#0a0a0f" }}
            >
              Back to Dashboard
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
