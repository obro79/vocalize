import { Exercise, ExerciseType, ExerciseConfig } from "./curriculum";

const NOTE_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

export interface NoteWithOctave {
  name: string;
  octave: number;
  fullName: string;
}

function parseNote(note: string): NoteWithOctave {
  const match = note.match(/^([A-G][b#]?)(\d)$/);
  if (!match) return { name: "C", octave: 4, fullName: "C4" };
  return { name: match[1], octave: parseInt(match[2], 10), fullName: note };
}

function noteToMidi(note: string): number {
  const parsed = parseNote(note);
  const nameIndex = NOTE_NAMES.indexOf(parsed.name);
  if (nameIndex === -1) return 60;
  return (parsed.octave + 1) * 12 + nameIndex;
}

function midiToNote(midi: number): string {
  const octave = Math.floor(midi / 12) - 1;
  const nameIndex = midi % 12;
  return `${NOTE_NAMES[nameIndex]}${octave}`;
}

function getAllNotesInRange(low: string, high: string): string[] {
  const lowMidi = noteToMidi(low);
  const highMidi = noteToMidi(high);
  const notes: string[] = [];
  for (let m = lowMidi; m <= highMidi; m++) {
    notes.push(midiToNote(m));
  }
  return notes;
}

function filterNotesToRange(
  configNotes: string[],
  low: string,
  high: string,
): string[] {
  const lowMidi = noteToMidi(low);
  const highMidi = noteToMidi(high);
  const filtered = configNotes.filter((n) => {
    const midi = noteToMidi(n);
    return midi >= lowMidi && midi <= highMidi;
  });
  return filtered.length > 0 ? filtered : configNotes;
}

export function generateExerciseNotes(
  exercise: Exercise,
  vocalRange: { low: string; high: string } | null,
): string[] {
  const config = exercise.config;
  const rangeLow = vocalRange?.low ?? "C3";
  const rangeHigh = vocalRange?.high ?? "C5";

  switch (exercise.type) {
    case ExerciseType.PITCH_MATCH:
    case ExerciseType.SUSTAINED_TONE:
    case ExerciseType.NOTE_ID:
      if (config.notes && config.notes.length > 0) {
        return filterNotesToRange(config.notes, rangeLow, rangeHigh);
      }
      return getAllNotesInRange(rangeLow, rangeHigh);

    case ExerciseType.RANGE_SCAN:
      return getAllNotesInRange(rangeLow, rangeHigh);

    case ExerciseType.CALL_RESPONSE:
    case ExerciseType.SIGHT_SINGING:
      if (config.notes && config.notes.length > 0) {
        return filterNotesToRange(config.notes, rangeLow, rangeHigh);
      }
      return getAllNotesInRange(rangeLow, rangeHigh);

    case ExerciseType.SCALE_SINGING: {
      const key = config.key ?? "C";
      return buildScale(key, config.scales?.[0] ?? "major", rangeLow, rangeHigh);
    }

    case ExerciseType.INTERVAL_ID:
    case ExerciseType.INTERVAL_SINGING:
      return getAllNotesInRange(rangeLow, rangeHigh);

    case ExerciseType.CHORD_ID:
    case ExerciseType.ARPEGGIO_SINGING:
      return getAllNotesInRange(rangeLow, rangeHigh);

    case ExerciseType.KEY_ID:
      return getAllNotesInRange(rangeLow, rangeHigh);

    default:
      return getAllNotesInRange(rangeLow, rangeHigh);
  }
}

const SCALE_PATTERNS: Record<string, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11, 12],
  minor: [0, 2, 3, 5, 7, 8, 10, 12],
  "harmonic-minor": [0, 2, 3, 5, 7, 8, 11, 12],
  dorian: [0, 2, 3, 5, 7, 9, 10, 12],
  mixolydian: [0, 2, 4, 5, 7, 9, 10, 12],
};

function buildScale(
  key: string,
  scaleType: string,
  rangeLow: string,
  rangeHigh: string,
): string[] {
  const pattern = SCALE_PATTERNS[scaleType] ?? SCALE_PATTERNS.major;
  const rootIndex = NOTE_NAMES.indexOf(key);
  if (rootIndex === -1) return getAllNotesInRange(rangeLow, rangeHigh);

  const lowMidi = noteToMidi(rangeLow);
  const highMidi = noteToMidi(rangeHigh);

  const notes: string[] = [];
  for (let octave = 1; octave <= 7; octave++) {
    const rootMidi = (octave + 1) * 12 + rootIndex;
    for (const offset of pattern) {
      const midi = rootMidi + offset;
      if (midi >= lowMidi && midi <= highMidi) {
        notes.push(midiToNote(midi));
      }
    }
  }

  return notes.length > 0 ? notes : getAllNotesInRange(rangeLow, rangeHigh);
}

export function scoreAttempt(exercise: Exercise, centsOff: number): number {
  const absCents = Math.abs(centsOff);
  const tolerance = exercise.tolerance;

  if (absCents <= tolerance * 0.25) return 100;
  if (absCents <= tolerance * 0.5) return 85;
  if (absCents <= tolerance) return 70;
  if (absCents <= tolerance * 1.5) return 50;
  if (absCents <= tolerance * 2) return 30;
  return 10;
}

const INSTRUCTIONS: Record<ExerciseType, string> = {
  [ExerciseType.PITCH_MATCH]:
    "A note will play. Listen carefully, then sing the same pitch. Try to match it as closely as possible.",
  [ExerciseType.SUSTAINED_TONE]:
    "A note will play. Sing and hold that pitch as steadily as you can for the given duration.",
  [ExerciseType.RANGE_SCAN]:
    "Sing from your lowest comfortable note up to your highest. This maps your vocal range for future exercises.",
  [ExerciseType.CALL_RESPONSE]:
    "A short melody will play. Listen to all the notes, then sing them back in the same order.",
  [ExerciseType.NOTE_ID]:
    "A note will play. Identify its name from the choices shown on screen.",
  [ExerciseType.SCALE_SINGING]:
    "Sing the indicated scale ascending and then descending. Follow the on-screen guide for each note.",
  [ExerciseType.INTERVAL_ID]:
    "Two notes will play. Identify the interval between them from the choices shown.",
  [ExerciseType.INTERVAL_SINGING]:
    "A starting note will play. Sing the indicated interval above (or below) that note.",
  [ExerciseType.CHORD_ID]:
    "A chord will play. Identify its type from the choices shown on screen.",
  [ExerciseType.ARPEGGIO_SINGING]:
    "A chord will play. Sing each note of the chord one at a time, from lowest to highest.",
  [ExerciseType.KEY_ID]:
    "A short musical passage will play. Identify the key it is in from the choices shown.",
  [ExerciseType.SIGHT_SINGING]:
    "Notes will appear on screen. Sing each note in order, maintaining correct pitch and rhythm.",
};

export function getExerciseInstructions(type: ExerciseType): string {
  return INSTRUCTIONS[type] ?? "Follow the on-screen prompts to complete this exercise.";
}
