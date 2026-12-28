// The folder loader provides these virtual API modules. Only the v1 surface used here.
declare module "@earendil-works/pi-roam/v1" {
  type Host = { readonly hostBrand: unique symbol };
  type Selection = { readonly name: string };
  type Watch = { start(onChange: () => Promise<void>): void; stop(): Promise<void> };
  type Live<T> = { readonly value: T; watch(ctx: Context): Promise<Watch> };
  type Agents = Live<{ rows: readonly import("./activity.ts").AgentRow[] }>;
  export function until<T>(
    source: Live<T>,
    predicate: (value: T) => boolean,
    ctx: Context,
  ): Promise<T>;
  export const SessionId: unique symbol;
  export function checkValue(schema: typeof SessionId, value: unknown): unknown;
  type SessionId = string & { readonly sessionBrand: unique symbol };
  type PiRoamPrincipal = { kind: string };
  type Context = Ctx<PiRoamPrincipal>;
  type Ctx<P> = {
    principal?: P;
    get(
      token: typeof Locate,
      params: typeof NOT_ASKED & { workspace: SessionId },
    ): Promise<{
      located: { value: Parameters<typeof import("./activity.ts").projectLabel>[0] };
      release(): void;
    }>;
    abortSignal?: AbortSignal;
    get(
      token: typeof import("@earendil-works/pi-roam/v1/server").Things,
      params: Record<string, never>,
    ): Promise<{
      factsOf(
        params: { rows: SessionId[] },
        ctx: Context,
      ): Promise<readonly { row: string; attention: string; summary: unknown }[]>;
      release(): void;
    }>;
    get(
      token: typeof import("@earendil-works/pi-roam/v1/server").SessionAccess,
      params: { session: string; callerKey: string },
    ): Promise<{
      answer: Live<{ agentThing: string } | null | undefined>;
      release(): void;
    }>;
    get(
      token: typeof import("@earendil-works/pi-roam/v1/sessions").AgentKind.contract,
      params: { workspace: string; thing: string },
    ): Promise<{
      conversations: Agents;
      subagents: Agents;
      release(): void;
    }>;
    get(
      token: typeof SelectionList,
      params: { screen: string; selection: string; workspace: string },
    ): Promise<{
      release(): void;
      list: {
        value: {
          rows: readonly {
            row: string;
            name: string;
            attention: string;
            summary: Record<string, unknown> | null;
          }[];
          moreAfter: boolean;
        };
        watch(
          ctx: Context,
        ): Promise<{ start(onChange: () => Promise<void>): void; stop(): Promise<void> }>;
      };
      more(ctx: Context): Promise<void>;
    }>;
  };
  export const Locate: unique symbol;
  export const NOT_ASKED: { thing: ""; person: ""; group: ""; under: "" };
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
  export const AgentKind: { readonly contract: unique symbol };
  export const SessionWorkspace: unknown;
}
declare module "@earendil-works/pi-roam/v1/server" {
  import type { Host, Selection } from "@earendil-works/pi-roam/v1";
  export const SessionAccess: unique symbol;
  export const Things: unique symbol;
  export function callerKey(principal: { kind: "server" }): string;
  export function serveSelections(host: Host, selections: Selection[]): void;
}
