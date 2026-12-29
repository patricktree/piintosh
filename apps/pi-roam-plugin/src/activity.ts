import {
  sessionTitle,
  reportSchema,
  type Report,
  type WorkSession,
} from "@piintosh/activity-contracts";

export function configuration(env: NodeJS.ProcessEnv) {
  const machine = env.PIINTOSH_MACHINE?.trim();
  if (!machine) {
    return undefined;
  }
  const endpoint = env.PIINTOSH_MCP_URL?.trim();
  if (!endpoint) {
    throw new Error("Set PIINTOSH_MCP_URL to the /mcp address of your Piintosh hub");
  }
  const url = new URL(endpoint);
  const local =
    url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((!local && url.protocol !== "https:") || url.username || url.password || url.hash) {
    throw new Error("Use an HTTPS or loopback MCP endpoint without credentials or fragment");
  }
  if (!reportSchema.shape.machine.safeParse(machine).success) {
    throw new Error("Invalid PIINTOSH_MACHINE");
  }
  return { machine, url };
}

type Rows = readonly { attention: string; name: string; project?: string }[];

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
  summary?: { run: string; busy: number; main: string; answeredAt?: number } | null;
  // Every conversation of the session, its registered subagents' included.
  conversations?: readonly AgentRow[];
  helpers?: readonly AgentRow[];
};
type SessionRows = readonly SessionRow[];

type Location =
  | { kind: "denied" }
  | { kind: "ready"; path: readonly { kind: string; name: string; present: boolean }[] };

// Locate returns the root-to-session workspace path, not a filesystem path.
export function projectLabel(location: Location) {
  if (location.kind !== "ready") {
    return undefined;
  }
  const project = location.path.findLast((entry) => entry.kind === "pi.coding.project");
  return project?.present ? displayName(project.name) || undefined : undefined;
}

// Only classify reported tool names. Bash and code mode do not expose the work inside.
// First match wins across simultaneous calls, independent of their order.
const toolPhases = [
  ["editing", ["edit", "write"]],
  ["testing", ["test", "runTest", "runTests", "run_test", "run_tests", "pytest", "vitest", "jest"]],
  [
    "searching",
    [
      "search",
      "grep",
      "find",
      "webSearch",
      "tools_webSearch_run",
      "web_search",
      "pi__context__tools__search",
    ],
  ],
  ["reading", ["read", "pi__context__tools__read"]],
] satisfies [WorkSession["phase"], string[]][];
const delegation = ["subagent", "pi__subagents__tools__spawn", "pi__subagents__tools__send"];

function phase(agent?: AgentRow): WorkSession["phase"] {
  const step = agent?.run.kind === "busy" ? agent.run.work?.step : undefined;
  switch (step?.kind) {
    case "thinking":
    case "compacting":
      return step.kind;
    case "tools": {
      // MCP prefixes verbs with mcp__<server>__, e.g. mcp__radius__webSearch.
      const names = step.names?.map((name) => {
        const parts = name.split("__");
        return parts.length === 3 && parts[0] === "mcp" ? parts[2] : name;
      });
      // A blocking subagent call only counts while nothing else runs beside it.
      const own = names?.filter((name) => !delegation.includes(name));
      if (names?.length && !own?.length) {
        return "delegating";
      }
      return (
        toolPhases.find(([, tools]) => own?.some((name) => tools.includes(name)))?.[0] ?? "tools"
      );
    }
    default:
      return "working";
  }
}

function label(name: string) {
  const clean = displayName(name);
  return clean ? { name: clean } : {};
}

// What a session does itself, besides its subagents. People can work in several of its
// conversations, so one that is no registered subagent is the session's own work.
function ownWork({ summary, conversations, helpers }: SessionRow) {
  const registered = new Set(helpers?.map(({ conversation }) => conversation));
  const busy = (conversations ?? []).filter(
    ({ conversation, run }) =>
      run.kind === "busy" && (conversation === summary?.main || !registered.has(conversation)),
  );
  // The summary and the live list update separately. Either one may be the first to know.
  const count = Math.max(busy.length, summary?.run === "busy" ? 1 : 0);
  return { count, agent: busy.find((row) => row.conversation === summary?.main) ?? busy[0] };
}

// Only retain local ids for the current working stretch. Never spread a Pi row into a report.
export function sessionProjection() {
  let sequence = 0;
  const allocate = () => String(++sequence);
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
    return working.map((session) => {
      const { row, name, project, summary, helpers } = session;
      const current = active.get(row) ?? {
        key: allocate(),
        startedAt: now,
        keys: new Map<string, string>(),
      };
      active.set(row, current);
      const busy = summary && Number.isSafeInteger(summary.busy) ? summary.busy : 0;
      const own = ownWork(session);
      const subagents = Math.min(10000, Math.max(0, busy - own.count));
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
        ...(project ? { project } : {}),
        startedAt: current.startedAt,
        phase: !own.count && subagents ? "delegating" : phase(own.agent),
        subagents,
        ...(details.length ? { helpers: details } : {}),
        ...(returned.length ? { returned } : {}),
      };
    });
  };
}

// SelectionList and Things.factsOf both carry generic summaries.
export function sessionSummary(value: unknown): SessionRow["summary"] {
  if (
    !value ||
    typeof value !== "object" ||
    !("run" in value) ||
    typeof value.run !== "string" ||
    !("busy" in value) ||
    typeof value.busy !== "number" ||
    !Number.isSafeInteger(value.busy) ||
    value.busy < 0 ||
    !("main" in value) ||
    typeof value.main !== "string" ||
    !value.main
  ) {
    return null;
  }
  const answeredAt =
    "answeredAt" in value &&
    typeof value.answeredAt === "number" &&
    Number.isSafeInteger(value.answeredAt) &&
    value.answeredAt >= 0
      ? value.answeredAt
      : undefined;
  return { run: value.run, busy: value.busy, main: value.main, answeredAt };
}

type FactsOf = (
  rows: string[],
) => Promise<readonly { row: string; attention: string; summary: unknown }[]>;

// A dropped selection row is not evidence of an answer. Look up the current facts once,
// comparing only with the immediately preceding busy snapshot of the same main.
function answerWindow(factsOf?: FactsOf) {
  type Candidate = { key: string; name?: string; main: string; answeredAt: number };
  let busy = new Map<string, Candidate>();
  return async (rows: SessionRows, work?: WorkSession[]) => {
    const previous = busy;
    busy = new Map();
    const answered: NonNullable<Report["answered"]> = [];
    if (!factsOf || !work) {
      return answered;
    }
    let index = 0;
    for (const { row, attention, summary } of rows) {
      previous.delete(row);
      if (attention !== "working") {
        continue;
      }
      // Projection preserves the order of working rows, ignoring alerts.
      const session = work[index++];
      if (summary?.run === "busy" && summary.busy > 0 && summary.answeredAt !== undefined) {
        busy.set(row, {
          key: session.key,
          name: sessionTitle(session),
          main: summary.main,
          answeredAt: summary.answeredAt,
        });
      }
    }
    if (!previous.size) {
      return answered;
    }
    try {
      for (const fact of await factsOf([...previous.keys()])) {
        const before = previous.get(fact.row);
        previous.delete(fact.row);
        const after = sessionSummary(fact.summary);
        if (
          before &&
          fact.attention === "none" &&
          after?.main === before.main &&
          after.run === "idle" &&
          after.busy === 0 &&
          after.answeredAt !== undefined &&
          after.answeredAt > before.answeredAt
        ) {
          answered.push({ key: before.key, ...(before.name ? { name: before.name } : {}) });
          if (answered.length === 8) {
            break;
          }
        }
      }
    } catch {
      // Missing facts never block the ordinary activity report or trigger a later retry.
    }
    return answered;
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

export function summarize(machine: string, rows: Rows, nameIndex = 0): Report {
  const working = rows.filter((row) => row.attention === "working");
  const active = working.length;
  const failure = rows.find((row) => row.attention === "failed");
  const waiting = rows.find((row) => row.attention === "needs-you");
  const current = active ? working[nameIndex % active] : (failure ?? waiting);
  const activity =
    current && sessionTitle({ project: current.project, name: displayName(current.name) });
  const state = active ? "working" : failure ? "error" : waiting ? "waiting" : "idle";
  return { machine, state, active: Math.min(active, 10000), ...(activity ? { activity } : {}) };
}

// A single writer: changes during a request collapse into one fresh snapshot, not a backlog.
export async function publish(
  machine: string,
  signal: AbortSignal,
  source: {
    subscribe(changed: () => void): void;
    snapshot(): Promise<SessionRows>;
    factsOf?: FactsOf;
    locate?: (id: string) => Promise<Location>;
    send(report: Report): Promise<void>;
  },
) {
  const filterFailures = failureWindow();
  const sessions = sessionProjection();
  const answers = answerWindow(source.factsOf);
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
      // Never look up historical failures or fan out on aggregate-only snapshots.
      const locate = source.locate;
      if (locate && rows.length <= 100) {
        await Promise.all(
          rows.map(async (row, i) => {
            try {
              const project = projectLabel(await locate(row.row));
              if (project) {
                rows[i] = { ...row, project };
              }
            } catch {
              // Moves, missing workspaces and denied access leave the session name intact.
            }
          }),
        );
      }
      const report = summarize(machine, rows, nameIndex);
      const work = sessions(rows, now);
      if (work) {
        report.sessions = work;
      }
      const answered = await answers(snapshot, work);
      if (answered.length) {
        report.answered = answered;
      }
      if (
        !heartbeat &&
        !report.answered &&
        !previous?.answered &&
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
