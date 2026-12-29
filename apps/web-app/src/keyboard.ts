import { SPRITE_DATA } from "button-sounds";
import mediumUrl from "button-sounds/assets/uhk-medium.mp3?url";
import softUrl from "button-sounds/assets/uhk-soft.mp3?url";
import spaceUrl from "button-sounds/assets/uhk-space.mp3?url";

const urls = { "uhk-soft": softUrl, "uhk-medium": mediumUrl, "uhk-space": spaceUrl };
type Key = keyof typeof urls;
type Recordings = Record<Key, AudioBuffer>;
type Stroke = { key: Key; sample: number; at: number; release: number; gain: number };

// One word and its space bar, in seconds. Pauses between words keep it from sounding like a machine.
export function word(random: () => number = Math.random) {
  const between = (low: number, high: number) => low + random() * (high - low);
  const strokes: Stroke[] = [];
  let at = 0;
  const strike = (key: Key) => {
    const samples = Object.keys(SPRITE_DATA[key]).length / 2;
    strokes.push({
      key,
      sample: 1 + Math.floor(random() * samples),
      at,
      release: at + between(0.06, 0.11),
      gain: between(0.7, 1),
    });
    at += between(0.1, 0.23);
  };
  const letters = 2 + Math.floor(random() * 7);
  for (let i = 0; i < letters; i++) {
    strike(random() < 0.7 ? "uhk-soft" : "uhk-medium");
  }
  strike("uhk-space");
  return { strokes, duration: at + (random() < 0.18 ? between(0.5, 1.2) : between(0, 0.12)) };
}

// Each typist has a slightly different keyboard and seat, so several remain distinguishable.
function typist(output: AudioNode, recordings: Recordings, random = Math.random) {
  const context = output.context;
  const seat = new StereoPannerNode(context, { pan: random() * 1.4 - 0.7 });
  seat.connect(output);
  const rate = 0.92 + random() * 0.16;
  const pending = new Map<AudioBufferSourceNode, number>();
  const play = (stroke: Stroke, direction: "down" | "up", when: number) => {
    const [offset, length] = SPRITE_DATA[stroke.key][`${direction}${stroke.sample}`]!;
    const source = new AudioBufferSourceNode(context, {
      buffer: recordings[stroke.key],
      playbackRate: rate,
    });
    const level = new GainNode(context, { gain: stroke.gain });
    source.connect(level).connect(seat);
    pending.set(source, when);
    source.addEventListener("ended", () => {
      pending.delete(source);
      level.disconnect();
    });
    source.start(when, offset / 1000, length / 1000);
  };
  return {
    type(start: number) {
      const { strokes, duration } = word(random);
      for (const stroke of strokes) {
        play(stroke, "down", start + stroke.at);
        play(stroke, "up", start + stroke.release);
      }
      return duration;
    },
    // Cancel the rest of the word, but let a key that is already sounding ring out.
    leave() {
      for (const [source, when] of pending) {
        if (when > context.currentTime) {
          source.stop();
        }
      }
    },
  };
}

async function record(context: BaseAudioContext): Promise<Recordings> {
  const load = async (key: Key) => {
    const response = await fetch(urls[key]);
    if (!response.ok) {
      throw new Error("Missing keyboard recording");
    }
    return context.decodeAudioData(await response.arrayBuffer());
  };
  const [soft, medium, space] = await Promise.all([
    load("uhk-soft"),
    load("uhk-medium"),
    load("uhk-space"),
  ]);
  return { "uhk-soft": soft, "uhk-medium": medium, "uhk-space": space };
}

// Typists add up. The limiter only catches coinciding peaks, it does not level the room.
function room(context: BaseAudioContext) {
  const volume = new GainNode(context, { gain: 0.5 });
  volume
    .connect(
      new DynamicsCompressorNode(context, { threshold: -3, knee: 0, ratio: 20, attack: 0.001 }),
    )
    .connect(context.destination);
  return volume;
}

let speaker:
  | Promise<{ context: AudioContext; output: AudioNode; recordings: Recordings }>
  | undefined;
async function open() {
  const context = new AudioContext();
  // The kiosk allows autoplay. Other browsers stay silent until someone interacts with the page.
  const resume = () => void context.resume();
  window.addEventListener("pointerdown", resume);
  window.addEventListener("keydown", resume);
  return { context, output: room(context), recordings: await record(context) };
}

export function startTyping() {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let person: ReturnType<typeof typist> | undefined;
  const sit = async () => {
    speaker ??= open();
    try {
      const { context, output, recordings } = await speaker;
      if (stopped) {
        return;
      }
      const typing = typist(output, recordings);
      person = typing;
      const next = () => {
        // Never queue keystrokes on a blocked context; they would all play at once later.
        const seconds = context.state === "running" ? typing.type(context.currentTime + 0.03) : 0.5;
        timer = setTimeout(next, seconds * 1000);
      };
      timer = setTimeout(next, Math.random() * 250);
    } catch {
      // Sound is optional. Try loading it again when the next avatar starts typing.
      speaker = undefined;
    }
  };
  void sit();
  return () => {
    stopped = true;
    clearTimeout(timer);
    person?.leave();
  };
}
