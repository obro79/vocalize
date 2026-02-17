// AudioContext management for pitch trainer

export interface MicSetup {
  audioCtx: AudioContext;
  analyser: AnalyserNode;
  stream: MediaStream;
}

/** Request microphone access and set up AudioContext + AnalyserNode. */
export async function initMic(): Promise<MicSetup> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: true,
    video: false,
  });

  const audioCtx = new AudioContext();
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 4096;
  analyser.smoothingTimeConstant = 0;

  const source = audioCtx.createMediaStreamSource(stream);
  source.connect(analyser);

  return { audioCtx, analyser, stream };
}

/**
 * Play a sine tone at the given frequency with an envelope.
 * Returns a stop function to end playback early.
 *
 * Envelope: 80ms fade-in, sustain, 50ms fade-out.
 */
export function playTone(
  freq: number,
  duration = 2,
  audioCtx?: AudioContext
): () => void {
  const ctx = audioCtx ?? new AudioContext();

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, ctx.currentTime);

  // Envelope: fade in 80ms, sustain, then fade out 50ms before end
  gain.gain.setValueAtTime(0, ctx.currentTime);
  gain.gain.linearRampToValueAtTime(0.25, ctx.currentTime + 0.08);
  gain.gain.setValueAtTime(0.25, ctx.currentTime + duration - 0.05);
  gain.gain.linearRampToValueAtTime(0, ctx.currentTime + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + duration);

  let stopped = false;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    try {
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.05);
      osc.stop(ctx.currentTime + 0.06);
    } catch {
      // oscillator may already be stopped
    }
  };

  // Auto-cleanup after duration
  const timer = setTimeout(stop, duration * 1000);

  return () => {
    clearTimeout(timer);
    stop();
  };
}

/**
 * Play two notes sequentially with a gap between them.
 * Returns a stop function to cancel playback.
 */
export function playInterval(
  freq1: number,
  freq2: number,
  gap = 0.3,
  audioCtx?: AudioContext
): () => void {
  const ctx = audioCtx ?? new AudioContext();
  const noteDuration = 1;

  const stop1 = playTone(freq1, noteDuration, ctx);

  const timer = setTimeout(() => {
    stop1();
    stopFns[1] = playTone(freq2, noteDuration, ctx);
  }, (noteDuration + gap) * 1000);

  const stopFns: (() => void)[] = [stop1, () => {}];

  return () => {
    clearTimeout(timer);
    stopFns.forEach((fn) => fn());
  };
}

/**
 * Play multiple frequencies simultaneously as a chord.
 * Returns a stop function to end all tones.
 */
export function playChord(
  freqs: number[],
  audioCtx?: AudioContext
): () => void {
  const ctx = audioCtx ?? new AudioContext();
  const duration = 2;

  // Scale volume down based on number of notes to prevent clipping
  const perNoteVolume = 0.25 / Math.max(freqs.length, 1);

  const stops = freqs.map((freq) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, ctx.currentTime);

    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(perNoteVolume, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(perNoteVolume, ctx.currentTime + duration - 0.05);
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);

    let stopped = false;
    return () => {
      if (stopped) return;
      stopped = true;
      try {
        gain.gain.cancelScheduledValues(ctx.currentTime);
        gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.05);
        osc.stop(ctx.currentTime + 0.06);
      } catch {
        // already stopped
      }
    };
  });

  const timer = setTimeout(() => stops.forEach((s) => s()), duration * 1000);

  return () => {
    clearTimeout(timer);
    stops.forEach((s) => s());
  };
}
