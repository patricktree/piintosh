import { reportSchema, type Report, type WorkSession } from "@piintosh/activity-contracts";

export function configuration(env: NodeJS.ProcessEnv) {
  const machine = env.PIINTOSH_MACHINE?.trim();
  if (!machine) {
    return undefined;
  }
  const url = new URL(env.PIINTOSH_MCP_URL ?? "https://piintosh.oberhasli-universe.ts.net/mcp");
  const local =
    url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((!local && url.protocol !== "https:") || url.username || url.password || url.hash) {
    throw new Error("Use an HTTPS or loopback MCP endpoint without credentials or fragment");
  }
  if (!reportSchema.shape.machine.safeParse(machine).success) {
    throw new Error("Invalid PIINTOSH_MACHINE");
  }
  return { machine, url, showNames: env.PIINTOSH_SESSION_NAMES === "1" };
}

type Rows = readonly { attention: string; name: string }[];

function displayName(name: string) {
  const clean = name.replace(/[\p{Cc}\p{Cf}\s]+/gu, " ").trim();
  if (clean.length <= 100) {
    return clean;
  }
  return (
    clean
      .slice(0, 99)
      .replace(/[\uD800-\uDBFF]$/u, "")
      .trimEnd() + "…"
  );
}

export type AgentRow = {
  conversation: string;
  name: string;
  run: {
    kind: string;
    work?: { startedAt: number; step: { kind: string; names?: readonly string[] } };
  };
};
export type SessionRow = Rows[number] & {
  row: string;
  summary?: { run: string; busy: number; main: string } | null;
  main?: AgentRow;
  helpers?: readonly AgentRow[];
};
type SessionRows = readonly SessionRow[];

function phase(agent?: AgentRow): WorkSession["phase"] {
  const step = agent?.run.kind === "busy" ? agent.run.work?.step : undefined;
  switch (step?.kind) {
    case "thinking":
    case "compacting":
      return step.kind;
    case "tools":
      if (step.names?.some((name) => name === "edit" || name === "write")) {
        return "editing";
      }
      if (step.names?.includes("read")) {
        return "reading";
      }
      return "tools";
    default:
      return "working";
  }
}

// Only retain local ids for the current working stretch. Never spread a Pi row into a report.
export function sessionProjection(showNames: boolean) {
  let sequence = 0;
  const allocate = () => String(++sequence);
  const label = (name: string) => {
    const clean = showNames && displayName(name);
    return clean ? { name: clean } : {};
  };
  const active = new Map<string, { key: string; startedAt: number; keys: Map<string, string> }>();
  return (rows: SessionRows, now: number): WorkSession[] | undefined => {
    const working = rows.filter((session) => session.attention === "working");
    const ids = new Set(working.map(({ row }) => row));
    for (const id of active.keys()) {
      if (!ids.has(id)) {
        active.delete(id);
      }
    }
    if (working.length > 100) {
      active.clear();
      return undefined;
    }
    return working.map(({ row, name, summary, main, helpers }) => {
      const current = active.get(row) ?? {
        key: allocate(),
        startedAt: now,
        keys: new Map<string, string>(),
      };
      active.set(row, current);
      const busy = summary && Number.isSafeInteger(summary.busy) ? summary.busy : 0;
      const subagents = Math.min(10000, Math.max(0, busy - (summary?.run === "busy" ? 1 : 0)));
      const seen = new Map<string, string>();
      const details = (helpers ?? [])
        .filter((agent) => agent.run.kind === "busy" && agent.conversation !== summary?.main)
        .slice(0, Math.min(8, subagents))
        .map((agent) => {
          const key = current.keys.get(agent.conversation) ?? allocate();
          seen.set(agent.conversation, key);
          return { key, ...label(agent.name), phase: phase(agent) };
        });
      const returned: NonNullable<WorkSession["returned"]> = [];
      for (const agent of helpers ?? []) {
        const key = current.keys.get(agent.conversation);
        if (!key || agent.conversation === summary?.main) {
          continue;
        }
        const outcome = agent.run.kind;
        if (outcome === "idle" || outcome === "failed") {
          if (returned.length < 8) {
            returned.push({ key, ...label(agent.name), outcome });
          }
        } else if (outcome === "busy") {
          // Selection counts can drop before the independent list reports a return.
          seen.set(agent.conversation, key);
        }
      }
      current.keys = seen;
      return {
        key: current.key,
        ...label(name),
        startedAt: current.startedAt,
        phase: summary?.run !== "busy" && subagents ? "delegating" : phase(main),
        subagents,
        ...(details.length ? { helpers: details } : {}),
        ...(returned.length ? { returned } : {}),
      };
    });
  };
}

const FAILURE_WINDOW_MS = 60_000;

// Pi's touchedAt is the last message, not the failure time. Seed the first snapshot
// silently, then remember each transition until the session leaves the failed state.
function failureWindow() {
  let deadlines: Map<string, number> | undefined;
  return (rows: SessionRows, now: number) => {
    const next = new Map<string, number>();
    const visible: SessionRow[] = [];
    let newest: SessionRow | undefined;
    let expiresAt = now;
    for (const session of rows) {
      if (session.attention !== "failed") {
        visible.push(session);
        continue;
      }
      const deadline =
        deadlines === undefined ? 0 : (deadlines.get(session.row) ?? now + FAILURE_WINDOW_MS);
      next.set(session.row, deadline);
      if (deadline > expiresAt) {
        newest = session;
        expiresAt = deadline;
      }
    }
    deadlines = next;
    if (newest) {
      visible.push(newest);
    }
    return { visible, remaining: expiresAt - now };
  };
}

export function summarize(machine: string, rows: Rows, nameIndex?: number): Report {
  const working = rows.filter((row) => row.attention === "working");
  const active = working.length;
  const failure = rows.find((row) => row.attention === "failed");
  const current =
    nameIndex === undefined ? undefined : active ? working[nameIndex % active] : failure;
  const activity = current && displayName(current.name);
  const state = active
    ? "working"
    : failure
      ? "error"
      : rows.some((row) => row.attention === "needs-you")
        ? "waiting"
        : "idle";
  return { machine, state, active: Math.min(active, 10000), ...(activity ? { activity } : {}) };
}

// A single writer: changes during a request collapse into one fresh snapshot, not a backlog.
export async function publish(
  machine: string,
  signal: AbortSignal,
  source: {
    showNames: boolean;
    subscribe(changed: () => void): void;
    snapshot(): Promise<SessionRows>;
    send(report: Report): Promise<void>;
  },
) {
  const filterFailures = failureWindow();
  const sessions = sessionProjection(source.showNames);
  let expiry: ReturnType<typeof setTimeout> | undefined;
  let nameIndex = 0;
  let dirty = true;
  let heartbeat = true;
  let previous: Report | undefined;
  let wake: (() => void) | undefined;
  const changed = () => {
    dirty = true;
    wake?.();
  };
  source.subscribe(changed);
  const timer = setInterval(() => {
    nameIndex += 1;
    heartbeat = true;
    changed();
  }, 15000);
  signal.addEventListener("abort", changed);
  try {
    while (!signal.aborted) {
      if (!dirty) {
        await new Promise<void>((resolve) => {
          wake = resolve;
        });
        wake = undefined;
        continue;
      }
      dirty = false;
      const snapshot = await source.snapshot();
      const now = Date.now();
      const { visible: rows, remaining } = filterFailures(snapshot, now);
      clearTimeout(expiry);
      if (remaining > 0) {
        expiry = setTimeout(changed, remaining);
      }
      if ((previous?.active ?? 0) < 2) {
        nameIndex = 0;
      }
      const report = summarize(machine, rows, source.showNames ? nameIndex : undefined);
      const work = sessions(rows, now);
      if (work) {
        report.sessions = work;
      }
      if (
        !heartbeat &&
        previous?.state === report.state &&
        previous.active === report.active &&
        previous.activity === report.activity &&
        JSON.stringify(previous.sessions) === JSON.stringify(report.sessions)
      ) {
        continue;
      }
      heartbeat = false;
      previous = report;
      try {
        await source.send(report);
      } catch {
        // Retry on a new report or heartbeat. Never log the endpoint, response or session data.
        if (!signal.aborted) {
          console.warn("Piintosh: activity update failed; will retry");
        }
      }
    }
  } finally {
    clearInterval(timer);
    clearTimeout(expiry);
    signal.removeEventListener("abort", changed);
  }
}
