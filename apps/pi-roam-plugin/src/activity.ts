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
  return { machine, url };
}

type Rows = readonly { attention: string }[];
export function summarize(machine: string, rows: Rows): Report {
  const active = rows.filter((row) => row.attention === "working").length;
  const state = active
    ? "working"
    : rows.some((row) => row.attention === "failed")
      ? "error"
      : rows.some((row) => row.attention === "needs-you")
        ? "waiting"
        : "idle";
  return { machine, state, active: Math.min(active, 10000) };
}

// A single writer: changes during a request collapse into one fresh snapshot, not a backlog.
export async function publish(
  machine: string,
  signal: AbortSignal,
  source: {
    subscribe(changed: () => void): void;
    snapshot(): Promise<Rows>;
    send(report: Report): Promise<void>;
  },
) {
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
      const report = summarize(machine, await source.snapshot());
      if (!heartbeat && previous?.state === report.state && previous.active === report.active) {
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
