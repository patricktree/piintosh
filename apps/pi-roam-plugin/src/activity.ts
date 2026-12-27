import { reportSchema, type Report } from "@piintosh/activity-contracts";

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

export function summarize(machine: string, rows: Rows, nameIndex?: number): Report {
  const working = rows.filter((row) => row.attention === "working");
  const active = working.length;
  const current = nameIndex === undefined || !active ? undefined : working[nameIndex % active];
  const activity = current && displayName(current.name);
  const state = active
    ? "working"
    : rows.some((row) => row.attention === "failed")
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
    snapshot(): Promise<Rows>;
    send(report: Report): Promise<void>;
  },
) {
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
      const rows = await source.snapshot();
      if ((previous?.active ?? 0) < 2) {
        nameIndex = 0;
      }
      const report = summarize(machine, rows, source.showNames ? nameIndex : undefined);
      if (
        !heartbeat &&
        previous?.state === report.state &&
        previous.active === report.active &&
        previous.activity === report.activity
      ) {
        continue;
      }
      heartbeat = false;
      previous = report;
      try {
        await source.send(report);
      } catch {
        // Retry on a new aggregate or heartbeat. Never log the endpoint, response or session data.
        if (!signal.aborted) {
          console.warn("Piintosh: activity update failed; will retry");
        }
      }
    }
  } finally {
    clearInterval(timer);
    signal.removeEventListener("abort", changed);
  }
}
