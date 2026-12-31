import type { Machine, WorkSession } from "@piintosh/activity-contracts";

export type Seat = WorkSession & { machine: string; id: string; total: number };

// A legacy publisher may know the count, but not the individual session names.
// Keep it as one group rather than inventing rows or counting helpers as sessions.
function seats(machine: Machine): Seat[] {
  if (!machine.online || machine.state !== "working") {
    return [];
  }
  if (machine.sessions?.length) {
    return machine.sessions.map((row) => ({
      ...row,
      machine: machine.machine,
      id: JSON.stringify([machine.machine, row.key]),
      total: 1,
    }));
  }
  return [
    {
      machine: machine.machine,
      key: "legacy",
      id: JSON.stringify([machine.machine]),
      name: machine.activity,
      subagents: 0,
      total: machine.active || 1,
    },
  ];
}

export function desk(machines: Machine[], disconnected: boolean) {
  const live = disconnected ? [] : machines.filter((m) => m.online);
  const rows = live.flatMap(seats);
  const sessions = rows.reduce((n, row) => n + row.total, 0);
  const helpers = rows.reduce((n, row) => n + row.subagents, 0);
  const alert = live.find((m) => m.state === "error") ?? live.find((m) => m.state === "waiting");
  // Balance the last page: e.g. 5 becomes 3+2, not 4+1.
  const pages = Math.max(1, Math.ceil(rows.length / 4));
  const pageRows = (page: number) =>
    rows.slice(
      Math.ceil((page * rows.length) / pages),
      Math.ceil(((page + 1) * rows.length) / pages),
    );
  const mood: Machine["state"] | "hello" | "offline" =
    alert?.state ??
    (live.length ? "sleeping" : disconnected || machines.length ? "offline" : "hello");
  return {
    restMachine: live.length === 1 ? live[0]?.machine : undefined,
    rows,
    sessions,
    helpers,
    alert,
    pages,
    pageRows,
    mood,
  };
}

// Rows are already ordered by machine. A page may show only a part of one.
export function instances(rows: Seat[]) {
  const groups: { machine: string; seats: Seat[] }[] = [];
  for (const row of rows) {
    const last = groups.at(-1);
    if (last?.machine === row.machine) {
      last.seats.push(row);
    } else {
      groups.push({ machine: row.machine, seats: [row] });
    }
  }
  return groups;
}

// Everyone who may be heard, including sessions on other pages. Unidentified helpers are
// drawn typing, so they are heard as well. The cap only bounds audio work.
const MAX_WORKERS = 24;
export function workers(rows: Seat[]) {
  const people: { id: string; phase: WorkSession["phase"] }[] = [];
  for (const row of rows) {
    for (let i = 0; i < row.total && people.length < MAX_WORKERS; i++) {
      people.push({ id: JSON.stringify([row.id, i]), phase: row.phase });
    }
    for (let i = 0; i < row.subagents && people.length < MAX_WORKERS; i++) {
      const helper = row.helpers?.[i];
      people.push({
        id: JSON.stringify([row.id, helper ? "helper" : "slot", helper?.key ?? i]),
        phase: helper?.phase,
      });
    }
  }
  return people;
}

export function elapsed(start: number | undefined, now: number) {
  if (start === undefined) {
    return "";
  }
  const minutes = Math.floor((now - start) / 60_000);
  if (minutes < 1) {
    return "<1m";
  }
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export type Delivery = {
  machine: string;
  parent: string;
  id: string;
  text: string;
  kind: "answered" | "failed" | "returned";
};
const has = ({ sessions }: Machine, key: string) => sessions?.some((row) => row.key === key);
// Sessions that worked in the previous report and gave their final answer in this one.
function answers(prior: Machine, machine: Machine) {
  return (machine.answered ?? []).filter(({ key }) => has(prior, key) && !has(machine, key));
}
// How many sessions finished between two snapshots, on all machines together.
export function finished(before: Machine[], after: Machine[]) {
  let count = 0;
  for (const machine of after) {
    const prior = before.find((m) => m.machine === machine.machine && m.online);
    if (machine.online && prior && machine.lastSeen >= prior.lastSeen) {
      count += answers(prior, machine).length;
    }
  }
  return count;
}
// Only animate an observed transition, never replay a stale snapshot on reconnect.
export function delivery(before: Machine[], after: Machine[]): Delivery | undefined {
  const messages: Delivery[] = [];
  for (const machine of after) {
    const prior = before.find((m) => m.machine === machine.machine && m.online);
    if (!machine.online || !prior || machine.lastSeen < prior.lastSeen) {
      continue;
    }
    for (const answer of answers(prior, machine)) {
      messages.push({
        machine: machine.machine,
        parent: JSON.stringify([machine.machine, answer.key]),
        id: JSON.stringify([machine.machine, answer.key, machine.lastSeen]),
        kind: "answered",
        text: `${answer.name ?? "Session"} answered`,
      });
    }
    for (const session of machine.sessions ?? []) {
      const previous = prior.sessions?.find((s) => s.key === session.key);
      if (!previous) {
        continue;
      }
      for (const helper of session.returned ?? []) {
        if (previous.returned?.some((h) => h.key === helper.key)) {
          continue;
        }
        const failed = helper.outcome === "failed";
        messages.push({
          machine: machine.machine,
          parent: JSON.stringify([machine.machine, session.key]),
          id: JSON.stringify([machine.machine, session.key, helper.key, machine.lastSeen]),
          text: `${helper.name ?? "Helper"} ${failed ? "failed" : "returned"}`,
          kind: failed ? "failed" : "returned",
        });
      }
    }
  }
  return messages.find((msg) => msg.kind === "failed") ?? messages[0];
}
