import {
  attention as byAttention,
  type Ctx,
  type PiRoamPrincipal,
  SessionId,
  checkValue,
  until,
  contribute,
  defineFacet,
  PI_WORKSPACE,
  plugin,
  SelectionList,
  Locate,
  NOT_ASKED,
} from "@earendil-works/pi-roam/v1";
import {
  callerKey,
  SessionAccess,
  serveSelections,
  Things,
} from "@earendil-works/pi-roam/v1/server";
import { AgentKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { configuration, publish, sessionSummary, type SessionRow } from "./activity.ts";
import { mcp } from "./mcp.ts";

const activity = plugin("piintosh.activity");
const sessions = activity.selection("sessions", {
  kinds: [SessionWorkspace],
  depth: "everything",
  sort: [],
  where: byAttention("working", "failed", "needs-you"),
});

function isSessionId(row: string): row is SessionId {
  return checkValue(SessionId, row) === undefined;
}

// Read only the server-side agent lists, never the worker or a transcript.
async function follow(ctx: Ctx<PiRoamPrincipal>, session: string, changed: () => Promise<void>) {
  if (!isSessionId(session)) {
    return undefined;
  }
  const access = await ctx.get(SessionAccess, {
    session,
    callerKey: callerKey({ kind: "server" }),
  });
  try {
    const answer = await until(access.answer, (value) => value !== undefined, ctx);
    if (!answer) {
      return undefined;
    }
    const agent = await ctx.get(AgentKind.contract, {
      workspace: session,
      thing: answer.agentThing,
    });
    const watches: { stop(): Promise<unknown> }[] = [];
    const stop = async () => {
      await Promise.allSettled(watches.map((watch) => watch.stop()));
      agent.release();
    };
    try {
      for (const list of [agent.conversations, agent.subagents]) {
        const watch = await list.watch(ctx);
        watches.push(watch);
        watch.start(changed);
      }
      return {
        stop,
        read: (row: SessionRow): SessionRow => ({
          ...row,
          main: agent.conversations.value.rows.find(
            (agentRow) => agentRow.conversation === row.summary?.main,
          ),
          helpers: agent.subagents.value.rows,
        }),
      };
    } catch {
      await stop();
      return undefined;
    }
  } finally {
    access.release();
  }
}

export default defineFacet((host) => {
  serveSelections(host, [sessions]);
  contribute(host, activity.id("publisher"), (self) => {
    self.onLive(async (ctx) => {
      const config = configuration(process.env);
      if (!config) {
        return;
      }
      const signal = ctx.abortSignal;
      if (!signal) {
        throw new Error("Missing Pi Roam lifecycle signal");
      }
      const view = await ctx.get(SelectionList, {
        screen: activity.id("activity"),
        selection: sessions.name,
        workspace: PI_WORKSPACE,
      });
      const watch = await view.list.watch(ctx);
      const held = new Map<string, NonNullable<Awaited<ReturnType<typeof follow>>>>();
      let notify: () => void;
      const changed = async () => notify();
      try {
        await publish(config.machine, signal, {
          subscribe: (callback) => {
            notify = callback;
            watch.start(changed);
          },
          locate: async (session) => {
            if (!isSessionId(session)) {
              return { kind: "denied" };
            }
            const ref = await ctx.get(Locate, { ...NOT_ASKED, workspace: session });
            try {
              return ref.located.value;
            } finally {
              ref.release();
            }
          },
          factsOf: async (ids) => {
            const things = await ctx.get(Things, {});
            try {
              return await things.factsOf({ rows: ids.filter(isSessionId) }, ctx);
            } finally {
              things.release();
            }
          },
          snapshot: async () => {
            while (view.list.value.moreAfter) {
              const before = view.list.value;
              await view.more(ctx);
              await until(view.list, (value) => value !== before, ctx);
            }
            // Only SessionWorkspace rows are selected. Narrow the generic selection summary.
            const rows = view.list.value.rows.map(({ row, name, attention, summary }) => ({
              row,
              name,
              attention,
              summary: sessionSummary(summary),
            }));
            const working = new Set<string>(
              rows.filter((row) => row.attention === "working").map(({ row }) => row),
            );
            if (working.size > 100) {
              working.clear();
            }
            for (const [id, handle] of held) {
              if (!working.has(id)) {
                held.delete(id);
                await handle.stop();
              }
            }
            return Promise.all(
              rows.map(async (row) => {
                if (!working.has(row.row)) {
                  return row;
                }
                try {
                  const handle = held.get(row.row) ?? (await follow(ctx, row.row, changed));
                  if (!handle) {
                    return row;
                  }
                  held.set(row.row, handle);
                  return handle.read(row);
                } catch {
                  // The selection remains authoritative if details disappear or access fails.
                  const handle = held.get(row.row);
                  held.delete(row.row);
                  await handle?.stop();
                  return row;
                }
              }),
            );
          },
          send: mcp(config.url, signal),
        });
      } finally {
        await Promise.allSettled([...held.values()].map((handle) => handle.stop()));
        await watch.stop();
        view.release();
      }
    });
  });
});
