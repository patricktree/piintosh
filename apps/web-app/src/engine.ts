import { perform, randomTake } from "./speaker";

// One wrench stroke, as long as the `turn` animation in poses.css: the pull ends at half time,
// then the wrench slips back over the bolt.
const STROKE = 1.2;
const BEATS = 12;
const near = (value: number, spread: number) => value * (1 - spread + Math.random() * 2 * spread);

let running = 0;
export function startEngine() {
  // The first engine keeps time with its picture. Others start apart, so their clicks don't coincide.
  const delay = running === 0 ? 0 : Math.random() * STROKE;
  running++;
  const stop = perform((worker, start) => {
    // The motor purrs evenly, alternating between two cylinders.
    for (let i = 0; i < BEATS; i++) {
      const [pitch, knock] = i % 2 ? [138, 0.078] : [124, 0.103];
      worker.beat(start + (i * STROKE) / BEATS, {
        pitch: near(pitch, 0.015),
        knock: near(knock, 0.1),
        breath: near(0.053, 0.2),
      });
    }
    // The bolt bites at the end of the pull, then the ratchet clicks on the way back.
    const bolt = { name: "lock-closed", take: randomTake("lock-closed") } as const;
    worker.sample({ ...bolt, gain: 0.2, rate: 0.9 }, "down", start + 0.58);
    for (let i = 0; i < 6; i++) {
      const click = { name: "hi75-knob", take: randomTake("hi75-knob") } as const;
      const at = start + 0.76 + i * 0.055 + Math.random() * 0.006;
      worker.sample({ ...click, gain: near(0.6, 0.18), rate: 1.15, seconds: 0.05 }, "down", at);
    }
    return STROKE;
  }, delay);
  return () => {
    running--;
    stop();
  };
}
