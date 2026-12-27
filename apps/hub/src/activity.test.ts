import type { Machine } from "@piintosh/activity-contracts";
import { afterEach, expect, it, vi } from "vitest";
import { ActivityHub } from "./activity.js";

afterEach(() => {
  vi.useRealTimers();
});

it("replaces reports by machine and broadcasts full heartbeats and exact expirations", () => {
  vi.useFakeTimers({ now: 0 });
  const hub = new ActivityHub();
  const listener = vi.fn<(machines: Machine[]) => void>();
  const unsubscribe = hub.subscribe(listener);
  expect(listener).toHaveBeenLastCalledWith([]);

  hub.report({ machine: "a", state: "working", active: 2, activity: "Build" });
  vi.advanceTimersByTime(15_000);
  expect(listener).toHaveBeenCalledTimes(3);
  expect(listener).toHaveBeenLastCalledWith([
    { machine: "a", state: "working", active: 2, activity: "Build", lastSeen: 0, online: true },
  ]);
  vi.advanceTimersByTime(5_000);
  hub.report({ machine: "b", state: "sleeping" });
  vi.advanceTimersByTime(24_999);
  expect(hub.snapshot()[0]?.online).toBe(true);
  vi.advanceTimersByTime(1);
  expect(listener).toHaveBeenLastCalledWith([
    { machine: "a", state: "working", active: 2, activity: "Build", lastSeen: 0, online: false },
    { machine: "b", state: "sleeping", lastSeen: 20_000, online: true },
  ]);
  hub.report({ machine: "a", state: "idle" });
  expect(hub.snapshot()[0]).toStrictEqual({
    machine: "a",
    state: "idle",
    lastSeen: 45_000,
    online: true,
  });
  vi.advanceTimersByTime(20_000);
  expect(hub.snapshot().map((m) => m.online)).toEqual([true, false]);
  unsubscribe();
  expect(vi.getTimerCount()).toBe(0);
  vi.advanceTimersByTime(60_000);
  expect(hub.snapshot().map((m) => m.online)).toEqual([false, false]);
});
