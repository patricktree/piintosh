// The folder loader provides these virtual API modules. Only the v1 surface used here.
declare module "@earendil-works/pi-roam/v1" {
  type Host = { readonly hostBrand: unique symbol };
  type Selection = { readonly name: string };
  type Context = {
    abortSignal?: AbortSignal;
    get(
      token: typeof SelectionList,
      params: { screen: string; selection: string; workspace: string },
    ): Promise<{
      list: {
        value: {
          rows: readonly { row: string; attention: string; name: string }[];
          moreAfter: boolean;
        };
        watch(
          ctx: Context,
        ): Promise<{ start(onChange: () => Promise<void>): void; stop(): Promise<void> }>;
      };
      more(ctx: Context): Promise<void>;
    }>;
  };
  export const SelectionList: unique symbol;
  export const PI_WORKSPACE: string;
  export function plugin(name: string): {
    id(short: string): string;
    selection(
      short: string,
      spec: { kinds: unknown[]; depth: "everything"; where: unknown; sort: never[] },
    ): Selection;
  };
  export function attention(...states: string[]): unknown;
  export function defineFacet(register: (host: Host) => void): unknown;
  export function contribute(
    host: Host,
    id: string,
    setup: (self: { onLive(start: (ctx: Context) => Promise<void>): void }) => void,
  ): void;
}
declare module "@earendil-works/pi-roam/v1/sessions" {
  export const SessionWorkspace: unknown;
}
declare module "@earendil-works/pi-roam/v1/server" {
  import type { Host, Selection } from "@earendil-works/pi-roam/v1";
  export function serveSelections(host: Host, selections: Selection[]): void;
}
