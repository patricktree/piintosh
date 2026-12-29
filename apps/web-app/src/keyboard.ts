import { perform, randomTake, type Sample } from "./speaker";

type Stroke = Sample & { at: number; release: number };

// One word and its space bar, in seconds. Pauses between words keep it from sounding like a machine.
export function word(random: () => number = Math.random) {
  const between = (low: number, high: number) => low + random() * (high - low);
  const strokes: Stroke[] = [];
  let at = 0;
  const strike = (name: Sample["name"]) => {
    const take = randomTake(name, random);
    strokes.push({ name, take, at, release: at + between(0.06, 0.11), gain: between(0.7, 1) });
    at += between(0.1, 0.23);
  };
  const letters = 2 + Math.floor(random() * 7);
  for (let i = 0; i < letters; i++) {
    strike(random() < 0.7 ? "uhk-soft" : "uhk-medium");
  }
  strike("uhk-space");
  return { strokes, duration: at + (random() < 0.18 ? between(0.5, 1.2) : between(0, 0.12)) };
}

export function startTyping() {
  return perform((worker, start) => {
    const { strokes, duration } = word();
    for (const stroke of strokes) {
      worker.sample(stroke, "down", start + stroke.at);
      worker.sample(stroke, "up", start + stroke.release);
    }
    return duration;
  }, Math.random() * 0.25);
}
