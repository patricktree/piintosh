import {
  attention,
  contribute,
  defineFacet,
  PI_WORKSPACE,
  plugin,
  SelectionList,
} from "@earendil-works/pi-roam/v1";
import { serveSelections } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { configuration, publish } from "./activity.ts";
import { mcp } from "./mcp.ts";

const activity = plugin("piintosh.activity");
const sessions = activity.selection("sessions", {
  kinds: [SessionWorkspace],
  depth: "everything",
  sort: [],
  where: attention("working", "failed", "needs-you"),
});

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
      try {
        await publish(config.machine, signal, {
          showNames: config.showNames,
          subscribe: (changed) =>
            watch.start(async () => {
              changed();
            }),
          snapshot: async () => {
            while (view.list.value.moreAfter) {
              await view.more(ctx);
            }
            return view.list.value.rows;
          },
          send: mcp(config.url, signal),
        });
      } finally {
        await watch.stop();
      }
    });
  });
});
