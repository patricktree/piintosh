import { play } from "./speaker";

// Partials of a small struck bell: multiple of the pitch, level, and share of the ringing time.
// The high ones fade first. The last one is slightly off, which makes the bell shimmer.
const partials = [
  [1, 1, 1],
  [2, 0.35, 0.7],
  [2.76, 0.45, 0.5],
  [5.4, 0.22, 0.22],
  [8.93, 0.1, 0.1],
  [1.004, 0.4, 0.9],
] as const;
const PITCH = 1319;
const LEVEL = 0.21;
const RING = 0.8;

// A short ding like a microwave's, once for every session that finished.
export function ding(times: number) {
  void play(({ context, output, noise }, start) => {
    for (let i = 0; i < times; i++) {
      const when = start + i * 0.35;
      const fade = (attack: number, decay: number, peak: number) => {
        const level = new GainNode(context, { gain: 0 });
        level.gain.setValueAtTime(0, when);
        level.gain.linearRampToValueAtTime(peak, when + attack);
        level.gain.exponentialRampToValueAtTime(peak / 1000, when + attack + decay);
        level.connect(output);
        return level;
      };
      for (const [multiple, level, share] of partials) {
        const tone = new OscillatorNode(context, { frequency: PITCH * multiple });
        tone.connect(fade(0.002, RING * share, LEVEL * level));
        tone.start(when);
        tone.stop(when + RING * share + 0.1);
      }
      // The tap of the striker
      const tap = new AudioBufferSourceNode(context, { buffer: noise });
      tap
        .connect(new BiquadFilterNode(context, { type: "bandpass", frequency: 5200, Q: 0.8 }))
        .connect(fade(0.001, 0.018, LEVEL / 2));
      tap.start(when);
      tap.stop(when + 0.05);
    }
  });
}
