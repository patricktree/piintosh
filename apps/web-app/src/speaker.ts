import { SPRITE_DATA } from "button-sounds";
import knobUrl from "button-sounds/assets/hi75-knob.mp3?url";
import lockUrl from "button-sounds/assets/lock-closed.mp3?url";
import mediumUrl from "button-sounds/assets/uhk-medium.mp3?url";
import softUrl from "button-sounds/assets/uhk-soft.mp3?url";
import spaceUrl from "button-sounds/assets/uhk-space.mp3?url";

type Name = "uhk-soft" | "uhk-medium" | "uhk-space" | "hi75-knob" | "lock-closed";
const urls: [Name, string][] = [
  ["uhk-soft", softUrl],
  ["uhk-medium", mediumUrl],
  ["uhk-space", spaceUrl],
  ["hi75-knob", knobUrl],
  ["lock-closed", lockUrl],
];
// Each recording holds several takes of the same press ("down") and release ("up").
export type Sample = { name: Name; take: number; gain: number; seconds?: number; rate?: number };

export function randomTake(name: Name, random: () => number = Math.random) {
  return 1 + Math.floor((random() * Object.keys(SPRITE_DATA[name]).length) / 2);
}

type Speaker = {
  context: AudioContext;
  output: AudioNode;
  noise: AudioBuffer;
  recordings: Map<Name, AudioBuffer>;
};
let speaker: Promise<Speaker> | undefined;

async function open(): Promise<Speaker> {
  const context = new AudioContext();
  // The kiosk allows autoplay. Other browsers stay silent until someone interacts with the page.
  const resume = () => void context.resume();
  window.addEventListener("pointerdown", resume);
  window.addEventListener("keydown", resume);

  // Workers add up. The limiter only catches coinciding peaks, it does not level the room.
  const output = new GainNode(context, { gain: 0.5 });
  const limiter = { threshold: -3, knee: 0, ratio: 20, attack: 0.001 };
  output.connect(new DynamicsCompressorNode(context, limiter)).connect(context.destination);

  const noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = Math.random() * 2 - 1;
  }

  const recordings = new Map<Name, AudioBuffer>();
  await Promise.all(
    urls.map(async ([name, url]) => {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error("Missing recording");
      }
      recordings.set(name, await context.decodeAudioData(await response.arrayBuffer()));
    }),
  );
  return { context, output, noise, recordings };
}

// Plays a single sound right away, or not at all while the browser blocks audio.
export async function play(sound: (room: Speaker, start: number) => void) {
  speaker ??= open();
  try {
    const room = await speaker;
    if (room.context.state === "running") {
      sound(room, room.context.currentTime + 0.03);
    }
  } catch {
    speaker = undefined;
  }
}

// One avatar's place in the room: its own stereo position and pitch, so several stay distinguishable.
function sitDown({ context, output, noise, recordings }: Speaker) {
  const seat = new StereoPannerNode(context, { pan: Math.random() * 1.4 - 0.7 });
  seat.connect(output);
  const rate = 0.92 + Math.random() * 0.16;
  const pending = new Map<AudioScheduledSourceNode, number>();
  const track = (source: AudioScheduledSourceNode, when: number, last: AudioNode) => {
    pending.set(source, when);
    source.addEventListener("ended", () => {
      pending.delete(source);
      last.disconnect();
    });
  };
  const fade = (when: number, attack: number, decay: number, peak: number) => {
    const level = new GainNode(context, { gain: 0 });
    level.gain.setValueAtTime(0, when);
    level.gain.linearRampToValueAtTime(peak, when + attack);
    level.gain.exponentialRampToValueAtTime(peak / 1000, when + attack + decay);
    level.connect(seat);
    return level;
  };
  return {
    sample(sample: Sample, direction: "down" | "up", when: number) {
      const [offset, length] = SPRITE_DATA[sample.name][`${direction}${sample.take}`]!;
      const source = new AudioBufferSourceNode(context, {
        buffer: recordings.get(sample.name)!,
        playbackRate: rate * (sample.rate ?? 1),
      });
      const level = new GainNode(context, { gain: sample.gain });
      source.connect(level).connect(seat);
      track(source, when, level);
      source.start(when, offset / 1000, sample.seconds ?? length / 1000);
    },
    // A soft combustion beat: a pitched knock and a breath of exhaust. Knock and breath are levels.
    beat(when: number, { pitch, knock, breath }: { pitch: number; knock: number; breath: number }) {
      const [attack, decay] = [0.022, 0.13];
      const end = when + attack + decay + 0.05;
      const tone = new OscillatorNode(context, { type: "triangle" });
      tone.frequency.setValueAtTime(pitch * rate * 1.7, when);
      tone.frequency.exponentialRampToValueAtTime(pitch * rate, when + 0.03);
      const toneLevel = fade(when, attack, decay, knock);
      tone.connect(toneLevel);
      track(tone, when, toneLevel);
      tone.start(when);
      tone.stop(end);
      const air = new AudioBufferSourceNode(context, { buffer: noise });
      const airLevel = fade(when, attack, decay * 0.8, breath);
      const color = new BiquadFilterNode(context, {
        type: "bandpass",
        frequency: 420 * rate,
        Q: 0.9,
      });
      air.connect(color).connect(airLevel);
      track(air, when, airLevel);
      air.start(when, Math.random() * 0.8);
      air.stop(end);
    },
    // Cancel what is still to come, but let whatever is already sounding ring out.
    leave() {
      for (const [source, when] of pending) {
        if (when > context.currentTime) {
          source.stop();
        }
      }
    },
  };
}
export type Worker = ReturnType<typeof sitDown>;

const LOOKAHEAD = 0.15;
// Calls `work` back to back. It schedules one stretch of sound from `start` and returns its length.
export function perform(work: (worker: Worker, start: number) => number, delay: number) {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let worker: Worker | undefined;
  const begin = async () => {
    speaker ??= open();
    try {
      const room = await speaker;
      if (stopped) {
        return;
      }
      const seated = sitDown(room);
      worker = seated;
      const { context } = room;
      let next = context.currentTime + delay;
      const schedule = () => {
        // Never queue on a blocked context; everything would sound at once later.
        if (context.state !== "running") {
          next = 0;
          timer = setTimeout(schedule, 500);
          return;
        }
        next = Math.max(next, context.currentTime + 0.03);
        next += work(seated, next);
        timer = setTimeout(schedule, Math.max(0, next - context.currentTime - LOOKAHEAD) * 1000);
      };
      schedule();
    } catch {
      // Sound is optional. Try loading it again when the next avatar starts working.
      speaker = undefined;
    }
  };
  void begin();
  return () => {
    stopped = true;
    clearTimeout(timer);
    worker?.leave();
  };
}
