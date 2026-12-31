// A quiet ambient bed, synthesized here sample by sample. No samples, no loops, nothing
// licensed: slow sine pads and filtered noise. Deterministic, like the picture.
//
// Shape: a dark D-minor drone that tightens through the threat, thins to almost nothing in
// the forest, lifts through B-flat and F as the servers vanish, and resolves to a warm
// D major for the home.
import { DURATION } from './script.js';

export const RATE = 48000;
const TARGET_RMS_DB = -33;      // level of the finished bed; the voice sits about 15 dB above it

const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
// 1 between a and b, with `f` seconds of fade on each side
const win = (t, a, b, f = 2.6) => smooth((t - (a - f / 2)) / f) * (1 - smooth((t - (b - f / 2)) / f));

// [from, to, midi notes, gain]
const SECTIONS = [
  [-9, 16, [38, 45, 50, 53, 57], 1.0],            // D minor
  [7, 16, [52, 64], 0.55],                        // an added ninth: the pressure rising
  [16, 27, [38, 57, 76], 0.5],                    // the forest: a bare fifth and one high note
  [27, 35.5, [34, 41, 50, 57, 62], 0.95],         // B-flat major seventh
  [35.5, 44, [41, 48, 57, 60, 65], 0.95],         // F major
  [44, 69, [38, 45, 50, 54, 57, 62, 66], 1.0],    // D major: home
  [47, 69, [74, 78], 0.3],                        // a little light on top
];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function synthMusic() {
  const n = RATE * DURATION;
  const L = new Float32Array(n), R = new Float32Array(n);
  const TAU = Math.PI * 2;

  SECTIONS.forEach(([a, b, notes, gain], si) => {
    notes.forEach((m, ni) => {
      const f = hz(m);
      const bright = 1 / (1 + Math.max(0, m - 50) / 14);     // higher notes are softer
      const lfo = 0.07 + 0.013 * ((si * 5 + ni * 3) % 7), ph = si * 1.7 + ni * 2.3;
      const pan = 0.5 + 0.32 * Math.sin(ni * 2.1 + si);
      const i0 = Math.max(0, Math.floor((a - 2) * RATE)), i1 = Math.min(n, Math.ceil((b + 2) * RATE));
      for (let i = i0; i < i1; i++) {
        const t = i / RATE;
        const env = win(t, a, b) * gain * bright * (0.78 + 0.22 * Math.sin(TAU * lfo * t + ph));
        if (env <= 0) continue;
        const p = TAU * f * t;
        // two slightly detuned voices, one per side, with soft second and third partials
        const l = Math.sin(p * 0.9985 + ph) + 0.28 * Math.sin(2 * p * 0.9985) + 0.09 * Math.sin(3 * p);
        const r = Math.sin(p * 1.0015 + ph * 1.3) + 0.28 * Math.sin(2 * p * 1.0015) + 0.09 * Math.sin(3 * p + 1);
        L[i] += env * (l * (1 - pan) + r * 0.25);
        R[i] += env * (r * pan + l * 0.25);
      }
    });
  });

  // air: low-passed noise, swelling under the probes and resting everywhere else
  const rnd = mulberry32(60);
  let yl = 0, yr = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const swell = 0.25 + 1.5 * Math.pow(clamp((t - 4) / 11), 2) * (1 - smooth((t - 14.6) / 2)) + 0.2 * win(t, 27, 44, 4);
    const k = 0.012 + 0.03 * clamp((t - 4) / 11) * (1 - smooth((t - 14.6) / 2));    // the filter opens as the screen fills
    yl += k * ((rnd() * 2 - 1) - yl);
    yr += k * ((rnd() * 2 - 1) - yr);
    L[i] += yl * swell * 2.2;
    R[i] += yr * swell * 2.2;
  }

  // master: fade in and out, set the level, soft-clip the rare peak
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const g = smooth(t / 2.5) * (1 - smooth((t - 56.5) / 3.4));
    L[i] *= g; R[i] *= g;
    sum += L[i] * L[i] + R[i] * R[i];
  }
  const scale = Math.pow(10, TARGET_RMS_DB / 20) / Math.sqrt(sum / (2 * n));
  const pcm = Buffer.alloc(44 + n * 4);
  pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + n * 4, 4); pcm.write('WAVEfmt ', 8);
  pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22);
  pcm.writeUInt32LE(RATE, 24); pcm.writeUInt32LE(RATE * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34);
  pcm.write('data', 36); pcm.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    pcm.writeInt16LE(Math.round(Math.tanh(L[i] * scale) * 32767), 44 + i * 4);
    pcm.writeInt16LE(Math.round(Math.tanh(R[i] * scale) * 32767), 46 + i * 4);
  }
  return pcm;
}
