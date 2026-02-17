"use client";

import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { getExercise, ExerciseType, type Exercise } from "@/lib/trainer/curriculum";
import { getProgress, updateExercise, markExerciseComplete } from "@/lib/trainer/progress";
import { generateExerciseNotes, scoreAttempt, getExerciseInstructions } from "@/lib/trainer/exercises";
import { detectPitchYIN, PitchSmoother } from "@/lib/trainer/pitchDetection";
import { initMic, playTone, type MicSetup } from "@/lib/trainer/audioEngine";
import { noteToFreq, freqToNoteInfo, parseNote, NOTE_HINTS } from "@/lib/trainer/noteUtils";
import { isWeekUnlocked } from "@/lib/trainer/progress";
import ExerciseShell from "@/components/trainer/ExerciseShell";
import PitchMeter from "@/components/trainer/PitchMeter";
import HoldRing from "@/components/trainer/HoldRing";
import WaveformVis from "@/components/trainer/WaveformVis";
import NoteDisplay from "@/components/trainer/NoteDisplay";

// ---- Helpers ----

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function pickRandomN<T>(arr: T[], n: number): T[] {
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, n);
}

function generateDistractors(correct: string, pool: string[], count: number): string[] {
  const others = pool.filter((n) => n !== correct);
  const picks = pickRandomN(others, count - 1);
  const options = [correct, ...picks].sort(() => Math.random() - 0.5);
  return options;
}

// ---- Exercise-specific components ----

function PitchMatchExercise({
  exercise,
  notePool,
  mic,
  onAttemptDone,
  attempt,
}: {
  exercise: Exercise;
  notePool: string[];
  mic: MicSetup;
  onAttemptDone: (score: number, cents: number) => void;
  attempt: number;
}) {
  const holdDuration = exercise.type === ExerciseType.SUSTAINED_TONE
    ? (exercise.config.duration ?? 5)
    : 2;

  const [targetNote, setTargetNote] = useState(() => pickRandom(notePool));
  const [centsOff, setCentsOff] = useState(0);
  const [isActive, setIsActive] = useState(false);
  const [holdTime, setHoldTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [centsHistory, setCentsHistory] = useState<number[]>([]);

  const smootherRef = useRef(new PitchSmoother(3));
  const holdStartRef = useRef<number | null>(null);
  const rafRef = useRef<number>(0);
  const stopToneRef = useRef<(() => void) | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attemptRef = useRef(attempt);
  const doneRef = useRef(false);

  useEffect(() => { attemptRef.current = attempt; }, [attempt]);

  const parsed = useMemo(() => parseNote(targetNote), [targetNote]);
  const targetFreq = useMemo(
    () => (parsed ? noteToFreq(parsed.note, parsed.octave) : 440),
    [parsed],
  );

  const handlePlay = useCallback(() => {
    if (isPlaying) {
      stopToneRef.current?.();
      stopToneRef.current = null;
      setIsPlaying(false);
      return;
    }
    setIsPlaying(true);
    const stop = playTone(targetFreq, 2, mic.audioCtx);
    stopToneRef.current = stop;
    setTimeout(() => setIsPlaying(false), 2000);
  }, [isPlaying, targetFreq, mic.audioCtx]);

  // Auto-play on new note
  useEffect(() => {
    doneRef.current = false;
    holdStartRef.current = null;
    setHoldTime(0);
    setCentsOff(0);
    setIsActive(false);
    setFeedback(null);
    setCentsHistory([]);
    smootherRef.current.reset();

    const stop = playTone(targetFreq, 2, mic.audioCtx);
    stopToneRef.current = stop;
    setIsPlaying(true);
    const t = setTimeout(() => setIsPlaying(false), 2000);
    return () => {
      clearTimeout(t);
      stop();
    };
  }, [targetNote, targetFreq, mic.audioCtx]);

  // Pitch detection loop
  useEffect(() => {
    const buffer = new Float32Array(mic.analyser.fftSize);
    const tolerance = exercise.tolerance;

    function tick() {
      rafRef.current = requestAnimationFrame(tick);
      if (doneRef.current) return;

      mic.analyser.getFloatTimeDomainData(buffer);
      const result = detectPitchYIN(buffer, mic.audioCtx.sampleRate);

      if (!result) {
        setIsActive(false);
        holdStartRef.current = null;
        setHoldTime(0);
        smootherRef.current.reset();
        return;
      }

      const smoothed = smootherRef.current.smooth(result.freq);
      const info = freqToNoteInfo(smoothed);
      if (!info) return;

      // Compute cents deviation from target
      const semitonesFromTarget = 12 * Math.log2(smoothed / targetFreq);
      const cents = semitonesFromTarget * 100;
      setCentsOff(cents);
      setIsActive(true);

      if (Math.abs(cents) <= tolerance) {
        if (!holdStartRef.current) {
          holdStartRef.current = performance.now();
        }
        const elapsed = (performance.now() - holdStartRef.current) / 1000;
        setHoldTime(elapsed);
        setCentsHistory((prev) => [...prev, cents]);

        if (elapsed >= holdDuration && !doneRef.current) {
          doneRef.current = true;
          const avgCents = centsHistory.length > 0
            ? centsHistory.reduce((a, b) => a + Math.abs(b), 0) / centsHistory.length
            : Math.abs(cents);
          const s = scoreAttempt(exercise, avgCents);
          setFeedback(s >= 70 ? "Hit!" : "Close");
          setTimeout(() => {
            onAttemptDone(s, avgCents);
            setTargetNote(pickRandom(notePool));
          }, 600);
        }
      } else {
        holdStartRef.current = null;
        setHoldTime(0);
      }
    }

    rafRef.current = requestAnimationFrame(tick);

    // Timeout after 15s
    timeoutRef.current = setTimeout(() => {
      if (!doneRef.current) {
        doneRef.current = true;
        setFeedback("Time's up");
        setTimeout(() => {
          onAttemptDone(10, 50);
          setTargetNote(pickRandom(notePool));
        }, 600);
      }
    }, 15000);

    return () => {
      cancelAnimationFrame(rafRef.current);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [targetNote, targetFreq, exercise, holdDuration, mic, notePool, onAttemptDone, centsHistory]);

  return (
    <div className="space-y-5">
      <NoteDisplay
        note={targetNote}
        freq={targetFreq}
        hint={NOTE_HINTS[targetNote]}
        onPlay={handlePlay}
        isPlaying={isPlaying}
      />

      <div className="flex justify-center">
        <HoldRing
          progress={holdTime / holdDuration}
          label={
            holdTime > 0
              ? `${Math.ceil(holdDuration - holdTime)}s`
              : `${holdDuration}s`
          }
        />
      </div>

      <PitchMeter centsOff={centsOff} isActive={isActive} />

      <WaveformVis analyser={mic.analyser} />

      {exercise.type === ExerciseType.SUSTAINED_TONE && holdTime > 0 && (
        <div className="text-center text-xs" style={{ color: "#6eb5ff" }}>
          Hold steady... breathe through the tone
        </div>
      )}

      {feedback && (
        <div
          className="text-center text-lg font-bold animate-pulse"
          style={{ color: feedback === "Hit!" ? "#7fff6e" : "#ffd96e" }}
        >
          {feedback}
        </div>
      )}
    </div>
  );
}

function CallResponseExercise({
  exercise,
  notePool,
  mic,
  onAttemptDone,
  attempt,
}: {
  exercise: Exercise;
  notePool: string[];
  mic: MicSetup;
  onAttemptDone: (score: number, cents: number) => void;
  attempt: number;
}) {
  const noteCount = exercise.config.noteCount ?? 3;
  const [sequence, setSequence] = useState<string[]>([]);
  const [phase, setPhase] = useState<"listen" | "sing">("listen");
  const [currentIdx, setCurrentIdx] = useState(0);
  const [centsOff, setCentsOff] = useState(0);
  const [isActive, setIsActive] = useState(false);
  const [holdTime, setHoldTime] = useState(0);
  const [scores, setScores] = useState<number[]>([]);
  const [centsArr, setCentsArr] = useState<number[]>([]);

  const smootherRef = useRef(new PitchSmoother(3));
  const holdStartRef = useRef<number | null>(null);
  const rafRef = useRef<number>(0);
  const doneRef = useRef(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const holdDuration = 1.5;

  // Generate new sequence
  useEffect(() => {
    const seq = pickRandomN(notePool, noteCount);
    setSequence(seq);
    setPhase("listen");
    setCurrentIdx(0);
    setScores([]);
    setCentsArr([]);
    doneRef.current = false;
  }, [attempt, notePool, noteCount]);

  // Play sequence during listen phase
  useEffect(() => {
    if (phase !== "listen" || sequence.length === 0) return;

    const stopFns: (() => void)[] = [];
    let cancelled = false;

    async function playSequence() {
      for (let i = 0; i < sequence.length; i++) {
        if (cancelled) return;
        const p = parseNote(sequence[i]);
        if (!p) continue;
        const freq = noteToFreq(p.note, p.octave);
        setCurrentIdx(i);
        const stop = playTone(freq, 0.8, mic.audioCtx);
        stopFns.push(stop);
        await new Promise((r) => setTimeout(r, 1000));
      }
      if (!cancelled) {
        await new Promise((r) => setTimeout(r, 500));
        setPhase("sing");
        setCurrentIdx(0);
      }
    }

    playSequence();
    return () => {
      cancelled = true;
      stopFns.forEach((fn) => fn());
    };
  }, [phase, sequence, mic.audioCtx]);

  // Pitch detection in sing phase
  useEffect(() => {
    if (phase !== "sing" || sequence.length === 0) return;

    const buffer = new Float32Array(mic.analyser.fftSize);
    const tolerance = exercise.tolerance;
    const targetParsed = parseNote(sequence[currentIdx]);
    const targetFreq = targetParsed ? noteToFreq(targetParsed.note, targetParsed.octave) : 440;

    smootherRef.current.reset();
    holdStartRef.current = null;
    setHoldTime(0);
    doneRef.current = false;

    function tick() {
      rafRef.current = requestAnimationFrame(tick);
      if (doneRef.current) return;

      mic.analyser.getFloatTimeDomainData(buffer);
      const result = detectPitchYIN(buffer, mic.audioCtx.sampleRate);

      if (!result) {
        setIsActive(false);
        holdStartRef.current = null;
        setHoldTime(0);
        smootherRef.current.reset();
        return;
      }

      const smoothed = smootherRef.current.smooth(result.freq);
      const semitonesFromTarget = 12 * Math.log2(smoothed / targetFreq);
      const cents = semitonesFromTarget * 100;
      setCentsOff(cents);
      setIsActive(true);

      if (Math.abs(cents) <= tolerance) {
        if (!holdStartRef.current) holdStartRef.current = performance.now();
        const elapsed = (performance.now() - holdStartRef.current) / 1000;
        setHoldTime(elapsed);

        if (elapsed >= holdDuration && !doneRef.current) {
          doneRef.current = true;
          const s = scoreAttempt(exercise, Math.abs(cents));
          const newScores = [...scores, s];
          const newCents = [...centsArr, Math.abs(cents)];
          setScores(newScores);
          setCentsArr(newCents);

          if (currentIdx + 1 >= sequence.length) {
            // All notes done
            const avgScore = Math.round(newScores.reduce((a, b) => a + b, 0) / newScores.length);
            const avgCents = newCents.reduce((a, b) => a + b, 0) / newCents.length;
            setTimeout(() => onAttemptDone(avgScore, avgCents), 400);
          } else {
            setTimeout(() => {
              setCurrentIdx((i) => i + 1);
              doneRef.current = false;
            }, 400);
          }
        }
      } else {
        holdStartRef.current = null;
        setHoldTime(0);
      }
    }

    rafRef.current = requestAnimationFrame(tick);

    timeoutRef.current = setTimeout(() => {
      if (!doneRef.current) {
        doneRef.current = true;
        const newScores = [...scores, 10];
        const newCents = [...centsArr, 50];
        setScores(newScores);
        setCentsArr(newCents);

        if (currentIdx + 1 >= sequence.length) {
          const avgScore = Math.round(newScores.reduce((a, b) => a + b, 0) / newScores.length);
          const avgCents = newCents.reduce((a, b) => a + b, 0) / newCents.length;
          setTimeout(() => onAttemptDone(avgScore, avgCents), 400);
        } else {
          setTimeout(() => {
            setCurrentIdx((i) => i + 1);
            doneRef.current = false;
          }, 400);
        }
      }
    }, 10000);

    return () => {
      cancelAnimationFrame(rafRef.current);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [phase, currentIdx, sequence, exercise, mic, scores, centsArr, onAttemptDone]);

  return (
    <div className="space-y-5">
      {/* Sequence display */}
      <div className="flex justify-center gap-2">
        {sequence.map((note, i) => (
          <div
            key={i}
            className="w-12 h-12 rounded-lg flex items-center justify-center text-sm font-bold"
            style={{
              backgroundColor:
                i < currentIdx && phase === "sing"
                  ? "#1a3a1a"
                  : i === currentIdx
                    ? "#1e1e2e"
                    : "#12121a",
              border: `2px solid ${
                i === currentIdx
                  ? phase === "listen"
                    ? "#6eb5ff"
                    : "#7fff6e"
                  : "#1e1e2e"
              }`,
              color:
                i === currentIdx
                  ? phase === "listen"
                    ? "#6eb5ff"
                    : "#7fff6e"
                  : "#555570",
            }}
          >
            {phase === "listen" && i <= currentIdx ? note : phase === "sing" ? note : "?"}
          </div>
        ))}
      </div>

      <div className="text-center text-sm" style={{ color: "#555570" }}>
        {phase === "listen" ? "Listen..." : `Sing note ${currentIdx + 1} of ${sequence.length}`}
      </div>

      {phase === "sing" && (
        <>
          <div className="flex justify-center">
            <HoldRing
              progress={holdTime / holdDuration}
              label={holdTime > 0 ? `${Math.ceil(holdDuration - holdTime)}s` : `${holdDuration}s`}
            />
          </div>
          <PitchMeter centsOff={centsOff} isActive={isActive} />
          <WaveformVis analyser={mic.analyser} />
        </>
      )}
    </div>
  );
}

function NoteIdExercise({
  exercise,
  notePool,
  mic,
  onAttemptDone,
  attempt,
}: {
  exercise: Exercise;
  notePool: string[];
  mic: MicSetup;
  onAttemptDone: (score: number, cents: number) => void;
  attempt: number;
}) {
  const [targetNote, setTargetNote] = useState(() => pickRandom(notePool));
  const [options, setOptions] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [timeLeft, setTimeLeft] = useState(10);
  const stopToneRef = useRef<(() => void) | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const parsed = useMemo(() => parseNote(targetNote), [targetNote]);
  const targetFreq = useMemo(
    () => (parsed ? noteToFreq(parsed.note, parsed.octave) : 440),
    [parsed],
  );

  // Setup new question
  useEffect(() => {
    const note = pickRandom(notePool);
    setTargetNote(note);
    setOptions(generateDistractors(note, notePool, Math.min(4, notePool.length)));
    setSelected(null);
    setTimeLeft(10);
  }, [attempt, notePool]);

  // Play the note
  useEffect(() => {
    const p = parseNote(targetNote);
    if (!p) return;
    const freq = noteToFreq(p.note, p.octave);
    const dur = exercise.config.duration ?? 2;
    const stop = playTone(freq, dur, mic.audioCtx);
    stopToneRef.current = stop;
    setIsPlaying(true);
    const t = setTimeout(() => setIsPlaying(false), dur * 1000);
    return () => {
      clearTimeout(t);
      stop();
    };
  }, [targetNote, exercise.config.duration, mic.audioCtx]);

  // Countdown
  useEffect(() => {
    timerRef.current = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          // Time up
          if (!selected) {
            setSelected("__timeout__");
            setTimeout(() => onAttemptDone(0, 50), 600);
          }
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [attempt, selected, onAttemptDone]);

  const handleSelect = useCallback(
    (note: string) => {
      if (selected) return;
      setSelected(note);
      if (timerRef.current) clearInterval(timerRef.current);
      const correct = note === targetNote;
      setTimeout(() => onAttemptDone(correct ? 100 : 0, correct ? 0 : 50), 600);
    },
    [selected, targetNote, onAttemptDone],
  );

  const handleReplay = useCallback(() => {
    stopToneRef.current?.();
    const p = parseNote(targetNote);
    if (!p) return;
    const freq = noteToFreq(p.note, p.octave);
    const dur = exercise.config.duration ?? 2;
    const stop = playTone(freq, dur, mic.audioCtx);
    stopToneRef.current = stop;
    setIsPlaying(true);
    setTimeout(() => setIsPlaying(false), dur * 1000);
  }, [targetNote, exercise.config.duration, mic.audioCtx]);

  return (
    <div className="space-y-5">
      {/* Timer */}
      <div className="text-center">
        <span
          className="text-2xl font-mono font-bold"
          style={{ color: timeLeft <= 3 ? "#ff6b6b" : "#e8e8f0" }}
        >
          {timeLeft}s
        </span>
      </div>

      {/* Play button */}
      <div className="text-center">
        <button
          onClick={handleReplay}
          className="w-16 h-16 rounded-full mx-auto flex items-center justify-center transition-colors"
          style={{
            backgroundColor: isPlaying ? "#ff6b6b" : "#7fff6e",
            color: "#0a0a0f",
          }}
          aria-label="Replay note"
        >
          <svg width="24" height="24" viewBox="0 0 18 18" fill="currentColor">
            <path d="M4 2.5v13l12-6.5z" />
          </svg>
        </button>
        <div className="text-xs mt-2" style={{ color: "#555570" }}>
          Tap to replay
        </div>
      </div>

      {/* Options grid */}
      <div className="grid grid-cols-2 gap-3">
        {options.map((note) => {
          let bg = "#12121a";
          let border = "#1e1e2e";
          let textColor = "#e8e8f0";

          if (selected) {
            if (note === targetNote) {
              bg = "#1a3a1a";
              border = "#7fff6e";
              textColor = "#7fff6e";
            } else if (note === selected && note !== targetNote) {
              bg = "#3a1a1a";
              border = "#ff6b6b";
              textColor = "#ff6b6b";
            }
          }

          return (
            <button
              key={note}
              onClick={() => handleSelect(note)}
              disabled={!!selected}
              className="p-4 rounded-lg text-center text-lg font-bold transition-colors"
              style={{
                backgroundColor: bg,
                border: `2px solid ${border}`,
                color: textColor,
                fontFamily: "Syne, sans-serif",
                opacity: selected && note !== targetNote && note !== selected ? 0.5 : 1,
              }}
            >
              {note}
            </button>
          );
        })}
      </div>

      {selected && (
        <div
          className="text-center font-bold animate-pulse"
          style={{
            color: selected === targetNote ? "#7fff6e" : "#ff6b6b",
          }}
        >
          {selected === targetNote
            ? "Correct!"
            : selected === "__timeout__"
              ? `Time's up! It was ${targetNote}`
              : `Wrong - it was ${targetNote}`}
        </div>
      )}
    </div>
  );
}

// ---- Main page component ----

export default function LessonPlayerPage() {
  const params = useParams();
  const router = useRouter();

  const weekId = Number(params.weekId);
  const exerciseId = params.exerciseId as string;

  const exercise = useMemo(() => getExercise(weekId, exerciseId), [weekId, exerciseId]);
  const progress = useMemo(() => getProgress(), []);

  // Redirect if week locked or exercise not found
  useEffect(() => {
    if (!exercise || !isWeekUnlocked(weekId)) {
      router.replace("/trainer");
    }
  }, [exercise, weekId, router]);

  const notePool = useMemo(() => {
    if (!exercise) return [];
    return generateExerciseNotes(exercise, progress.vocalRange);
  }, [exercise, progress.vocalRange]);

  const handleComplete = useCallback(
    (score: number, bestCents: number) => {
      // ExerciseShell handles saving; auto-redirect after a delay
      setTimeout(() => {
        router.push("/trainer");
      }, 4000);
    },
    [router],
  );

  if (!exercise) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: "#0a0a0f" }}>
        <p style={{ color: "#555570" }}>Loading...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ backgroundColor: "#0a0a0f" }}>
      <ExerciseShell exercise={exercise} onComplete={handleComplete}>
        {((ctx: { mic: MicSetup; recordAttempt: (score: number, cents: number) => void; attempt: number }) => {
          const { mic, recordAttempt, attempt } = ctx;

          switch (exercise.type) {
            case ExerciseType.PITCH_MATCH:
            case ExerciseType.SUSTAINED_TONE:
              return (
                <PitchMatchExercise
                  exercise={exercise}
                  notePool={notePool}
                  mic={mic}
                  onAttemptDone={recordAttempt}
                  attempt={attempt}
                />
              );

            case ExerciseType.CALL_RESPONSE:
              return (
                <CallResponseExercise
                  exercise={exercise}
                  notePool={notePool}
                  mic={mic}
                  onAttemptDone={recordAttempt}
                  attempt={attempt}
                />
              );

            case ExerciseType.NOTE_ID:
              return (
                <NoteIdExercise
                  exercise={exercise}
                  notePool={notePool}
                  mic={mic}
                  onAttemptDone={recordAttempt}
                  attempt={attempt}
                />
              );

            default:
              return (
                <div className="text-center p-6" style={{ color: "#555570" }}>
                  <p className="text-lg mb-2">Exercise type not yet implemented</p>
                  <p className="text-sm">{getExerciseInstructions(exercise.type)}</p>
                </div>
              );
          }
        }) as unknown as React.ReactNode}
      </ExerciseShell>
    </div>
  );
}
