"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  detectPitchYIN,
  PitchSmoother,
} from "@/lib/trainer/pitchDetection";
import { initMic, playTone, type MicSetup } from "@/lib/trainer/audioEngine";
import {
  noteToFreq,
  freqToNoteInfo,
  midiToNote,
  noteToMidi,
  parseNote,
  NOTE_NAMES,
  type NoteName,
} from "@/lib/trainer/noteUtils";
import { setVocalRange } from "@/lib/trainer/progress";
import PitchMeter from "@/components/trainer/PitchMeter";
import HoldRing from "@/components/trainer/HoldRing";
import NoteDisplay from "@/components/trainer/NoteDisplay";

type Phase = "intro" | "testing-up" | "testing-down" | "result";

const START_NOTE = "A2"; // comfortable starting point
const HOLD_DURATION = 1.5; // seconds to hold in tune
const CENTS_TOLERANCE = 35;
const MAX_CONSECUTIVE_FAILS = 3;

const transition = { duration: 0.35, ease: "easeInOut" as const };

export default function RangeTestPage() {
  const router = useRouter();

  // Phase & direction
  const [phase, setPhase] = useState<Phase>("intro");

  // Current target as MIDI number
  const startMidi = noteToMidi(
    parseNote(START_NOTE)!.note,
    parseNote(START_NOTE)!.octave,
  );
  const [currentMidi, setCurrentMidi] = useState(startMidi);

  // Results
  const [confirmedNotes, setConfirmedNotes] = useState<number[]>([]);
  const [failCount, setFailCount] = useState(0);
  const [notesTestedCount, setNotesTestedCount] = useState(0);

  // Audio state
  const micRef = useRef<MicSetup | null>(null);
  const smootherRef = useRef(new PitchSmoother(3));
  const rafRef = useRef<number>(0);
  const stopToneRef = useRef<(() => void) | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  // Pitch detection state
  const [centsOff, setCentsOff] = useState(0);
  const [holdProgress, setHoldProgress] = useState(0);
  const holdStartRef = useRef<number | null>(null);
  const [isListening, setIsListening] = useState(false);

  // Final range
  const [rangeHigh, setRangeHigh] = useState<number | null>(null);
  const [rangeLow, setRangeLow] = useState<number | null>(null);

  const currentNoteStr = midiToNote(currentMidi);
  const parsed = parseNote(currentNoteStr);
  const currentFreq = parsed ? noteToFreq(parsed.note, parsed.octave) : 440;

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current);
      stopToneRef.current?.();
      if (micRef.current) {
        micRef.current.stream.getTracks().forEach((t) => t.stop());
        micRef.current.audioCtx.close();
      }
    };
  }, []);

  const startMicAndListen = useCallback(async () => {
    if (!micRef.current) {
      micRef.current = await initMic();
    }
    setIsListening(true);
    smootherRef.current.reset();
    holdStartRef.current = null;
    setHoldProgress(0);
    setCentsOff(0);
  }, []);

  // Pitch detection loop
  useEffect(() => {
    if (!isListening || phase === "intro" || phase === "result") return;

    const mic = micRef.current;
    if (!mic) return;

    const buf = new Float32Array(mic.analyser.fftSize);

    const loop = () => {
      mic.analyser.getFloatTimeDomainData(buf);
      const result = detectPitchYIN(buf, mic.audioCtx.sampleRate);

      if (result) {
        const smoothedFreq = smootherRef.current.smooth(result.freq);
        const noteInfo = freqToNoteInfo(smoothedFreq);
        if (noteInfo) {
          // Compute cents off from the target
          const semitonesFromTarget =
            12 * Math.log2(smoothedFreq / currentFreq);
          const cents = semitonesFromTarget * 100;
          setCentsOff(cents);

          if (Math.abs(cents) <= CENTS_TOLERANCE) {
            // In range - track hold time
            if (!holdStartRef.current) {
              holdStartRef.current = performance.now();
            }
            const elapsed = (performance.now() - holdStartRef.current) / 1000;
            setHoldProgress(Math.min(1, elapsed / HOLD_DURATION));

            if (elapsed >= HOLD_DURATION) {
              // Note confirmed
              handleNoteConfirmed();
              return; // stop loop, will restart with new note
            }
          } else {
            holdStartRef.current = null;
            setHoldProgress(0);
          }
        }
      } else {
        // Silence / no pitch
        holdStartRef.current = null;
        setHoldProgress(0);
        setCentsOff(0);
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isListening, phase, currentMidi]);

  const handleNoteConfirmed = useCallback(() => {
    setIsListening(false);
    cancelAnimationFrame(rafRef.current);
    setHoldProgress(1);
    setFailCount(0);

    setConfirmedNotes((prev) => {
      const next = [...prev, currentMidi];
      return next;
    });
    setNotesTestedCount((c) => c + 1);

    // After a brief pause, advance to next note
    setTimeout(() => {
      if (phase === "testing-up") {
        const nextMidi = currentMidi + 1;
        setCurrentMidi(nextMidi);
      } else if (phase === "testing-down") {
        const nextMidi = currentMidi - 1;
        setCurrentMidi(nextMidi);
      }
      setHoldProgress(0);
      setCentsOff(0);
      holdStartRef.current = null;
      smootherRef.current.reset();
      setIsListening(true);
    }, 600);
  }, [currentMidi, phase]);

  const handleFail = useCallback(() => {
    const newFailCount = failCount + 1;
    setFailCount(newFailCount);
    setNotesTestedCount((c) => c + 1);

    if (newFailCount >= MAX_CONSECUTIVE_FAILS) {
      // Switch direction or finish
      if (phase === "testing-up") {
        // Store the highest confirmed note
        const highest = confirmedNotes.length > 0
          ? Math.max(...confirmedNotes)
          : startMidi;
        setRangeHigh(highest);

        // Start going down from one below start
        setFailCount(0);
        setCurrentMidi(startMidi - 1);
        setPhase("testing-down");
        setHoldProgress(0);
        setCentsOff(0);
        holdStartRef.current = null;
        smootherRef.current.reset();
        setIsListening(true);
      } else {
        // Done - store lowest
        const lowest = confirmedNotes.length > 0
          ? Math.min(...confirmedNotes)
          : startMidi;
        setRangeLow(lowest);
        setIsListening(false);
        cancelAnimationFrame(rafRef.current);
        setPhase("result");
      }
    } else {
      // Advance to next note in current direction
      if (phase === "testing-up") {
        setCurrentMidi((m) => m + 1);
      } else {
        setCurrentMidi((m) => m - 1);
      }
      setHoldProgress(0);
      setCentsOff(0);
      holdStartRef.current = null;
      smootherRef.current.reset();
    }
  }, [failCount, phase, confirmedNotes, startMidi]);

  const handleMyLimit = useCallback(() => {
    // Treat as reaching the limit in current direction
    if (phase === "testing-up") {
      const highest = confirmedNotes.length > 0
        ? Math.max(...confirmedNotes)
        : startMidi;
      setRangeHigh(highest);
      setFailCount(0);
      setCurrentMidi(startMidi - 1);
      setPhase("testing-down");
      setHoldProgress(0);
      setCentsOff(0);
      holdStartRef.current = null;
      smootherRef.current.reset();
      setIsListening(true);
    } else if (phase === "testing-down") {
      const lowest = confirmedNotes.length > 0
        ? Math.min(...confirmedNotes)
        : startMidi;
      setRangeLow(lowest);
      setIsListening(false);
      cancelAnimationFrame(rafRef.current);
      setPhase("result");
    }
  }, [phase, confirmedNotes, startMidi]);

  const handlePlayTone = useCallback(() => {
    if (isPlaying) {
      stopToneRef.current?.();
      stopToneRef.current = null;
      setIsPlaying(false);
      return;
    }
    setIsPlaying(true);
    const ctx = micRef.current?.audioCtx;
    const stop = playTone(currentFreq, 2, ctx);
    stopToneRef.current = stop;
    setTimeout(() => {
      setIsPlaying(false);
      stopToneRef.current = null;
    }, 2000);
  }, [isPlaying, currentFreq]);

  const handleStartTest = useCallback(async () => {
    await startMicAndListen();
    setPhase("testing-up");
    setCurrentMidi(startMidi);
    setConfirmedNotes([]);
    setFailCount(0);
    setNotesTestedCount(0);
    setRangeHigh(null);
    setRangeLow(null);
  }, [startMicAndListen, startMidi]);

  const handleSave = useCallback(() => {
    const low = rangeLow ?? startMidi;
    const high = rangeHigh ?? startMidi;
    setVocalRange(midiToNote(low), midiToNote(high));
    router.push("/trainer");
  }, [rangeLow, rangeHigh, startMidi, router]);

  // Compute final range for result screen
  const finalLow = rangeLow ?? startMidi;
  const finalHigh = rangeHigh ?? startMidi;
  const rangeSpan = finalHigh - finalLow;

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center p-6"
      style={{ backgroundColor: "#0a0a0f", color: "#e8e8f0" }}
    >
      <AnimatePresence mode="wait">
        {/* INTRO PHASE */}
        {phase === "intro" && (
          <motion.div
            key="intro"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={transition}
            className="max-w-md w-full text-center space-y-6"
          >
            <h1
              className="text-3xl font-bold"
              style={{ fontFamily: "Syne, sans-serif", color: "#7fff6e" }}
            >
              Vocal Range Test
            </h1>
            <p style={{ color: "#a0a0b8" }}>
              We will find the lowest and highest notes you can comfortably sing.
              You will hear a reference tone, then sing it back.
              Hold each note steady for 1.5 seconds to confirm it.
            </p>
            <ul
              className="text-left text-sm space-y-2 mx-auto max-w-xs"
              style={{ color: "#a0a0b8" }}
            >
              <li>1. Starting from A2, we go up until you reach your limit</li>
              <li>2. Then we go back down to find your lowest note</li>
              <li>3. Tap &quot;That&apos;s my limit&quot; anytime to stop a direction</li>
            </ul>
            <button
              onClick={handleStartTest}
              className="px-8 py-3 rounded-lg text-lg font-semibold transition-colors"
              style={{ backgroundColor: "#7fff6e", color: "#0a0a0f" }}
            >
              Start Range Test
            </button>
          </motion.div>
        )}

        {/* TESTING PHASE (up or down) */}
        {(phase === "testing-up" || phase === "testing-down") && (
          <motion.div
            key={`testing-${currentMidi}`}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={transition}
            className="max-w-md w-full space-y-6"
          >
            {/* Direction indicator */}
            <div className="text-center">
              <span
                className="text-xs uppercase tracking-wider px-3 py-1 rounded-full"
                style={{
                  backgroundColor: "#1e1e2e",
                  color: phase === "testing-up" ? "#7fff6e" : "#6eb5ff",
                }}
              >
                {phase === "testing-up" ? "Going up" : "Going down"}
              </span>
              <span
                className="ml-3 text-xs"
                style={{ color: "#555570" }}
              >
                {notesTestedCount} notes tested
              </span>
            </div>

            {/* Target note */}
            <NoteDisplay
              note={currentNoteStr}
              freq={currentFreq}
              onPlay={handlePlayTone}
              isPlaying={isPlaying}
            />

            {/* Pitch meter */}
            <PitchMeter centsOff={centsOff} isActive={isListening} />

            {/* Hold ring */}
            <div className="flex justify-center">
              <HoldRing
                progress={holdProgress}
                label={
                  holdProgress >= 1
                    ? "Done"
                    : holdProgress > 0
                      ? `${(holdProgress * HOLD_DURATION).toFixed(1)}s`
                      : "Sing!"
                }
              />
            </div>

            {/* Fail / skip buttons */}
            <div className="flex justify-center gap-4">
              <button
                onClick={handleFail}
                className="px-5 py-2 rounded-lg text-sm transition-colors"
                style={{
                  backgroundColor: "#1e1e2e",
                  color: "#ff6b6b",
                  border: "1px solid #ff6b6b44",
                }}
              >
                Can&apos;t hit this note
              </button>
              <button
                onClick={handleMyLimit}
                className="px-5 py-2 rounded-lg text-sm transition-colors"
                style={{
                  backgroundColor: "#1e1e2e",
                  color: "#ffd96e",
                  border: "1px solid #ffd96e44",
                }}
              >
                That&apos;s my limit
              </button>
            </div>
          </motion.div>
        )}

        {/* RESULT PHASE */}
        {phase === "result" && (
          <motion.div
            key="result"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={transition}
            className="max-w-md w-full text-center space-y-6"
          >
            <h2
              className="text-2xl font-bold"
              style={{ fontFamily: "Syne, sans-serif", color: "#7fff6e" }}
            >
              Your Vocal Range
            </h2>

            <div
              className="text-4xl font-bold py-4"
              style={{ color: "#e8e8f0" }}
            >
              {midiToNote(finalLow)} &mdash; {midiToNote(finalHigh)}
            </div>

            <div className="text-sm" style={{ color: "#a0a0b8" }}>
              {rangeSpan} semitones ({Math.floor(rangeSpan / 12)} octave
              {Math.floor(rangeSpan / 12) !== 1 ? "s" : ""}{" "}
              {rangeSpan % 12 > 0 ? `+ ${rangeSpan % 12} notes` : ""})
            </div>

            {/* Visual range bar */}
            <RangeBar
              low={finalLow}
              high={finalHigh}
              confirmedNotes={confirmedNotes}
            />

            <button
              onClick={handleSave}
              className="px-8 py-3 rounded-lg text-lg font-semibold transition-colors"
              style={{ backgroundColor: "#7fff6e", color: "#0a0a0f" }}
            >
              Save &amp; Continue
            </button>

            <button
              onClick={() => {
                setPhase("intro");
                setConfirmedNotes([]);
                setFailCount(0);
                setNotesTestedCount(0);
              }}
              className="block mx-auto text-sm underline"
              style={{ color: "#555570" }}
            >
              Retake test
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Simple visual bar showing the confirmed vocal range on a note scale. */
function RangeBar({
  low,
  high,
  confirmedNotes,
}: {
  low: number;
  high: number;
  confirmedNotes: number[];
}) {
  // Show a range from C2 to C6 as the full bar
  const barLow = noteToMidi("C" as NoteName, 2); // MIDI 36
  const barHigh = noteToMidi("C" as NoteName, 6); // MIDI 84
  const totalSemitones = barHigh - barLow;

  const confirmed = new Set(confirmedNotes);

  return (
    <div className="w-full px-2">
      {/* Labels */}
      <div
        className="flex justify-between text-xs mb-1"
        style={{ color: "#555570" }}
      >
        <span>C2</span>
        <span>C3</span>
        <span>C4</span>
        <span>C5</span>
        <span>C6</span>
      </div>

      {/* Bar */}
      <div
        className="relative h-8 rounded-full overflow-hidden"
        style={{ backgroundColor: "#12121a", border: "1px solid #1e1e2e" }}
      >
        {/* Range fill */}
        <div
          className="absolute top-0 bottom-0 rounded-full"
          style={{
            left: `${((low - barLow) / totalSemitones) * 100}%`,
            width: `${((high - low) / totalSemitones) * 100}%`,
            backgroundColor: "#7fff6e22",
            borderLeft: "2px solid #7fff6e",
            borderRight: "2px solid #7fff6e",
          }}
        />

        {/* Individual confirmed notes as dots */}
        {Array.from(confirmed).map((midi) => {
          const pct = ((midi - barLow) / totalSemitones) * 100;
          if (pct < 0 || pct > 100) return null;
          return (
            <div
              key={midi}
              className="absolute top-1/2 w-1.5 h-1.5 rounded-full -translate-y-1/2"
              style={{
                left: `${pct}%`,
                backgroundColor: "#7fff6e",
              }}
            />
          );
        })}
      </div>

      {/* Range labels */}
      <div
        className="flex justify-between text-xs mt-1"
        style={{ color: "#7fff6e" }}
      >
        <span>{midiToNote(low)}</span>
        <span>{midiToNote(high)}</span>
      </div>
    </div>
  );
}
