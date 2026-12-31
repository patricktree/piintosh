import { expect, it } from "vitest";
import type { Machine } from "@piintosh/activity-contracts";
import { delivery, desk, elapsed, finished, instances, workers } from "./director";

const row = { key: "1", subagents: 2 };
const machine: Machine = {
  machine: "Mini",
  online: true,
  lastSeen: 1,
  state: "working",
  sessions: [row],
};

it("separates publishers with matching ephemeral keys and groups old reports", () => {
  const model = desk(
    [
      machine,
      { ...machine, machine: "Book" },
      { ...machine, machine: "Old", sessions: undefined, active: 5 },
      { ...machine, machine: "Stale", online: false },
    ],
    false,
  );
  expect(model.sessions).toBe(7);
  expect(model.helpers).toBe(4);
  expect(new Set(model.rows.map((r) => r.id)).size).toBe(3);
});
it("distinguishes no data, sleep, errors and a disconnected feed", () => {
  expect(desk([], false).mood).toBe("hello");
  expect(desk([{ ...machine, online: false }], false).mood).toBe("offline");
  expect(desk([machine], true)).toMatchObject({ mood: "offline", rows: [] });
  expect(desk([{ ...machine, state: "idle", sessions: [] }], false).mood).toBe("sleeping");
  expect(
    desk(
      [
        { ...machine, state: "waiting", sessions: [] },
        { ...machine, state: "error", sessions: [] },
      ],
      false,
    ).mood,
  ).toBe("error");
});
it("keeps pages compact without splitting a team", () => {
  for (let n = 5; n <= 100; n++) {
    const sessions = Array.from({ length: n }, (_, i) => ({ ...row, key: String(i) }));
    const { pages, pageRows } = desk([{ ...machine, sessions }], false);
    const groups = Array.from({ length: pages }, (_, i) => pageRows(i));
    expect(groups.every((group) => group.length >= 2 && group.length <= 4)).toBe(true);
    expect(groups.flat().map((r) => r.key)).toEqual(sessions.map((r) => r.key));
  }
});
it("never replays returns from first snapshots, offline reports or heartbeats", () => {
  const update: Machine = {
    ...machine,
    lastSeen: 2,
    sessions: [{ ...row, returned: [{ key: "2", outcome: "failed" }] }],
  };
  expect(delivery([], [update])).toBeUndefined();
  expect(delivery([machine], [update])?.kind).toBe("failed");
  expect(delivery([update], [{ ...update, lastSeen: 3 }])).toBeUndefined();
  expect(delivery([machine], [{ ...update, online: false }])).toBeUndefined();
  expect(delivery([machine], [{ ...machine, sessions: [] }])).toBeUndefined();
});
it("does not make up elapsed time for aggregate reports", () => {
  expect(elapsed(undefined, 0)).toBe("");
  expect(elapsed(100, 0)).toBe("<1m");
  expect(elapsed(0, 3660000)).toBe("1h 1m");
});
it("only celebrates a reported answer for a previously active session", () => {
  const update: Machine = {
    ...machine,
    lastSeen: 2,
    state: "idle",
    sessions: [],
    answered: [{ key: "1", name: "Draft" }],
  };
  expect(delivery([machine], [update])?.kind).toBe("answered");
  expect(delivery([], [update])).toBeUndefined();
  expect(delivery([machine], [{ ...update, sessions: [row], state: "working" }])).toBeUndefined();
  expect(delivery([update], [{ ...update, lastSeen: 3 }])).toBeUndefined();
});
const phases = (rows: Machine[]) => workers(desk(rows, false).rows).map(({ phase }) => phase);
it("hears every working session and helper, on any page, up to a cap", () => {
  const helpers = [{ key: "a", phase: "reading" as const }];
  expect(phases([{ ...machine, sessions: [{ ...row, phase: "tools", helpers }] }])).toEqual([
    "tools",
    "reading",
    undefined,
  ]);
  const sessions = Array.from({ length: 9 }, (_, i) => ({ key: String(i), subagents: 0 }));
  expect(phases([{ ...machine, sessions }])).toHaveLength(9);
  expect(phases([{ ...machine, sessions: undefined, active: 3 }])).toHaveLength(3);
  expect(phases([{ ...machine, sessions: [{ key: "1", subagents: 10_000 }] }])).toHaveLength(24);
  expect(phases([{ ...machine, state: "idle", sessions: [] }])).toEqual([]);
  const ids = workers(desk([machine, { ...machine, machine: "Book" }], false).rows);
  expect(new Set(ids.map(({ id }) => id)).size).toBe(6);
});
it("labels each instance once per page, also when a page splits its sessions", () => {
  const three = ["1", "2", "3"].map((key) => ({ key, subagents: 0 }));
  const { pageRows } = desk(
    [
      { ...machine, sessions: three },
      { ...machine, machine: "Book", sessions: three },
    ],
    false,
  );
  const labels = [0, 1].map((page) =>
    instances(pageRows(page)).map((group) => [group.machine, group.seats.length]),
  );
  expect(labels).toEqual([[["Mini", 3]], [["Book", 3]]]);
  expect(instances([...pageRows(0).slice(1), ...pageRows(1).slice(0, 1)])).toHaveLength(2);
  expect(instances([])).toEqual([]);
});
it("counts every finished session once, but no subagent, failure or first snapshot", () => {
  const two = [
    { key: "1", subagents: 0 },
    { key: "2", subagents: 1 },
  ];
  const before = [
    { ...machine, sessions: two },
    { ...machine, machine: "Book" },
  ];
  const idle = { state: "idle" as const, sessions: [], lastSeen: 2 };
  const done = [
    { ...machine, ...idle, answered: [{ key: "1" }, { key: "2" }] },
    { ...machine, ...idle, machine: "Book", answered: [{ key: "1" }] },
  ];
  expect(finished(before, done)).toBe(3);
  // The hub repeats a report until the next one arrives.
  expect(finished(done, done)).toBe(0);
  expect(finished([], done)).toBe(0);
  expect(finished(before, [{ ...machine, ...idle }])).toBe(0);
  const returned = [{ key: "h", outcome: "idle" as const }];
  const working = { ...machine, lastSeen: 2, sessions: [{ ...two[0]!, returned }, two[1]!] };
  expect(finished(before, [working])).toBe(0);
});
