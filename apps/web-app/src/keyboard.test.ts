import { expect, it } from "vitest";
import { SPRITE_DATA } from "button-sounds";
import { word } from "./keyboard";

it("types plausible words that end with the space bar and only use existing recordings", () => {
  for (let i = 0; i < 300; i++) {
    const { strokes, duration } = word();
    expect(strokes.at(-1)?.name).toBe("uhk-space");
    expect(strokes.slice(0, -1).every(({ name }) => name !== "uhk-space")).toBe(true);
    for (const [index, stroke] of strokes.entries()) {
      expect(SPRITE_DATA[stroke.name]).toHaveProperty(`down${stroke.take}`);
      expect(SPRITE_DATA[stroke.name]).toHaveProperty(`up${stroke.take}`);
      expect(stroke.release).toBeGreaterThan(stroke.at);
      expect(stroke.at).toBeGreaterThan(strokes[index - 1]?.at ?? -1);
    }
    expect(duration).toBeGreaterThan(strokes.at(-1)!.at);
    expect(duration).toBeLessThan(4);
  }
});
