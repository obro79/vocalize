// Note utility functions for pitch training

export const NOTE_NAMES = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
] as const;

export type NoteName = (typeof NOTE_NAMES)[number];

export interface NoteInfo {
  name: string;
  note: NoteName;
  octave: number;
  cents: number;
  freq: number;
}

export interface ParsedNote {
  note: NoteName;
  octave: number;
}

export const NOTE_HINTS: Record<string, string> = {
  C4: "Middle C — great starting point",
  D4: "Step up from Middle C",
  E4: "Third of C major scale",
  F4: "Fourth — slightly tricky transition",
  G4: "Fifth — naturally resonant",
  A4: "440 Hz concert pitch",
  B4: "Leading tone — wants to resolve up",
  C5: "One octave above Middle C",
  A3: "Lower register — warm tone",
  B3: "Just below Middle C",
  D5: "Upper range — bright and clear",
  G3: "Low G — chest voice territory",
  D3: "Deep D — grounding note",
  E3: "Low E — rich resonance",
  F3: "Low F — full body tone",
};

const SCALE_INTERVALS: Record<string, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  pentatonic: [0, 2, 4, 7, 9],
  blues: [0, 3, 5, 6, 7, 10],
};

/** Convert note name + octave to frequency in Hz. A4 = 440 Hz. */
export function noteToFreq(note: NoteName, octave: number): number {
  const semitone = NOTE_NAMES.indexOf(note);
  const n = (octave - 4) * 12 + semitone - 9; // semitones relative to A4
  return 440 * Math.pow(2, n / 12);
}

/** Convert frequency to detailed note info (nearest note, cents deviation). */
export function freqToNoteInfo(freq: number): NoteInfo | null {
  if (!freq || freq < 20) return null;
  const semitones = 12 * Math.log2(freq / 440);
  const rounded = Math.round(semitones);
  const cents = (semitones - rounded) * 100;
  const noteIdx = ((rounded + 9) % 12 + 12) % 12;
  const octave = Math.floor((rounded + 9) / 12) + 4;
  return {
    name: NOTE_NAMES[noteIdx] + octave,
    note: NOTE_NAMES[noteIdx],
    octave,
    cents: Math.round(cents * 10) / 10,
    freq,
  };
}

/** Parse a note string like "C4" or "F#3" into note name and octave. */
export function parseNote(noteStr: string): ParsedNote | null {
  const match = noteStr.match(/^([A-G]#?)(\d)$/);
  if (!match) return null;
  const note = match[1] as NoteName;
  if (!NOTE_NAMES.includes(note)) return null;
  return { note, octave: parseInt(match[2]) };
}

/** Convert note name + octave to MIDI number. C4 = 60. */
export function noteToMidi(note: NoteName, octave: number): number {
  return (octave + 1) * 12 + NOTE_NAMES.indexOf(note);
}

/** Convert MIDI number to note string like "C4". */
export function midiToNote(midi: number): string {
  const noteIdx = midi % 12;
  const octave = Math.floor(midi / 12) - 1;
  return NOTE_NAMES[noteIdx] + octave;
}

/** Return the semitone distance between two note strings (e.g. "C4" to "E4" = 4). */
export function getInterval(note1: string, note2: string): number | null {
  const p1 = parseNote(note1);
  const p2 = parseNote(note2);
  if (!p1 || !p2) return null;
  return noteToMidi(p2.note, p2.octave) - noteToMidi(p1.note, p1.octave);
}

/** Return a random note string within the given range (inclusive). */
export function getNoteInRange(low: string, high: string): string | null {
  const pLow = parseNote(low);
  const pHigh = parseNote(high);
  if (!pLow || !pHigh) return null;
  const midiLow = noteToMidi(pLow.note, pLow.octave);
  const midiHigh = noteToMidi(pHigh.note, pHigh.octave);
  if (midiLow > midiHigh) return null;
  const midi = midiLow + Math.floor(Math.random() * (midiHigh - midiLow + 1));
  return midiToNote(midi);
}

/** Return all notes in a scale within a range. */
export function getScaleNotes(
  root: string,
  scaleType: string,
  range: { low: string; high: string }
): string[] {
  const pRoot = parseNote(root);
  const pLow = parseNote(range.low);
  const pHigh = parseNote(range.high);
  if (!pRoot || !pLow || !pHigh) return [];

  const intervals = SCALE_INTERVALS[scaleType];
  if (!intervals) return [];

  const rootMidi = noteToMidi(pRoot.note, pRoot.octave);
  const midiLow = noteToMidi(pLow.note, pLow.octave);
  const midiHigh = noteToMidi(pHigh.note, pHigh.octave);

  const notes: string[] = [];

  // Walk octaves below and above root to cover the range
  for (let octaveOffset = -10; octaveOffset <= 10; octaveOffset++) {
    for (const interval of intervals) {
      const midi = rootMidi + octaveOffset * 12 + interval;
      if (midi >= midiLow && midi <= midiHigh) {
        notes.push(midiToNote(midi));
      }
    }
  }

  // Sort by pitch and deduplicate
  notes.sort(
    (a, b) => {
      const pa = parseNote(a)!;
      const pb = parseNote(b)!;
      return noteToMidi(pa.note, pa.octave) - noteToMidi(pb.note, pb.octave);
    }
  );

  return [...new Set(notes)];
}
