// YIN pitch detection algorithm with smoothing

export interface PitchResult {
  freq: number;
  confidence: number;
}

const YIN_THRESHOLD = 0.15;
const MIN_FREQ = 70; // Hz - low end of vocal range
const MAX_FREQ = 600; // Hz - high end of vocal range
const RMS_SILENCE_THRESHOLD = 0.008;

/**
 * Detect pitch using the YIN algorithm.
 *
 * Steps:
 * 1. Difference function: d(tau) = sum of (x[j] - x[j+tau])^2
 * 2. Cumulative mean normalized difference: d'(tau) = d(tau) / ((1/tau) * sum(d(j), j=1..tau))
 * 3. Absolute threshold: find first tau where d'(tau) < threshold
 * 4. Parabolic interpolation for sub-sample accuracy
 */
export function detectPitchYIN(
  buffer: Float32Array,
  sampleRate: number
): PitchResult | null {
  const n = buffer.length;

  // RMS silence gate
  let rms = 0;
  for (let i = 0; i < n; i++) rms += buffer[i] * buffer[i];
  rms = Math.sqrt(rms / n);
  if (rms < RMS_SILENCE_THRESHOLD) return null;

  const halfN = Math.floor(n / 2);
  const minTau = Math.floor(sampleRate / MAX_FREQ);
  const maxTau = Math.min(Math.floor(sampleRate / MIN_FREQ), halfN);

  if (minTau >= maxTau) return null;

  // Step 1: Difference function d(tau)
  const diff = new Float32Array(maxTau + 1);
  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0;
    for (let j = 0; j < halfN; j++) {
      const delta = buffer[j] - buffer[j + tau];
      sum += delta * delta;
    }
    diff[tau] = sum;
  }

  // Step 2: Cumulative mean normalized difference d'(tau)
  const cmndf = new Float32Array(maxTau + 1);
  cmndf[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    runningSum += diff[tau];
    cmndf[tau] = runningSum > 0 ? diff[tau] / (runningSum / tau) : 1;
  }

  // Step 3: Absolute threshold - find first tau in vocal range where cmndf < threshold
  let bestTau = -1;
  for (let tau = minTau; tau <= maxTau; tau++) {
    if (cmndf[tau] < YIN_THRESHOLD) {
      // Find the local minimum from this dip
      while (tau + 1 <= maxTau && cmndf[tau + 1] < cmndf[tau]) {
        tau++;
      }
      bestTau = tau;
      break;
    }
  }

  if (bestTau < 0) return null;

  // Step 4: Parabolic interpolation for sub-sample accuracy
  let refinedTau: number;
  if (bestTau > 0 && bestTau < maxTau) {
    const s0 = cmndf[bestTau - 1];
    const s1 = cmndf[bestTau];
    const s2 = cmndf[bestTau + 1];
    const denom = 2 * s1 - s2 - s0;
    if (denom !== 0) {
      refinedTau = bestTau + (s0 - s2) / (2 * denom);
    } else {
      refinedTau = bestTau;
    }
  } else {
    refinedTau = bestTau;
  }

  const freq = sampleRate / refinedTau;

  // Final vocal range check after interpolation
  if (freq < MIN_FREQ || freq > MAX_FREQ) return null;

  const confidence = 1 - cmndf[bestTau];
  return { freq, confidence: Math.max(0, Math.min(1, confidence)) };
}

/**
 * Smooths pitch readings with a moving average over the last N frames.
 * Helps eliminate jitter for a more stable display.
 */
export class PitchSmoother {
  private buffer: number[] = [];
  private readonly size: number;

  constructor(windowSize = 3) {
    this.size = windowSize;
  }

  /** Push a new frequency reading and return the smoothed value. */
  smooth(freq: number): number {
    this.buffer.push(freq);
    if (this.buffer.length > this.size) {
      this.buffer.shift();
    }
    const sum = this.buffer.reduce((a, b) => a + b, 0);
    return sum / this.buffer.length;
  }

  /** Reset the internal buffer (e.g. after silence). */
  reset(): void {
    this.buffer = [];
  }
}
