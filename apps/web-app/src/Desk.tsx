import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import type { Machine, WorkSession } from "@piintosh/activity-contracts";
import { Face, isMacBook, usePose, type Mood } from "./Face";
import { startEngine } from "./engine";
import { startTyping } from "./keyboard";
import { desk, elapsed, instances, workers, type Seat, type Delivery } from "./director";
import "./desk.css";

const phaseNames = {
  working: "Working",
  thinking: "Thinking",
  editing: "Editing",
  reading: "Reading",
  tools: "Tools",
  compacting: "Compacting",
  testing: "Testing",
  searching: "Searching",
  delegating: "Delegating",
};
// "Session (Project)" on one line. The session gives way first, so the project stays readable.
function Title({
  session,
  suffix,
  as: Tag,
}: {
  session: string;
  suffix: string;
  as: "h1" | "strong";
}) {
  const title = session + suffix;
  if (!suffix) {
    return <Tag title={title}>{title}</Tag>;
  }
  const style: CSSProperties & { "--chars": number } = { "--chars": Array.from(title).length };
  return (
    <Tag title={title} className="qualified" style={style}>
      <span>{session}</span>
      <span>{suffix}</span>
    </Tag>
  );
}
function SessionHeading({ row, as }: { row: Seat; as: "h1" | "strong" }) {
  const session = row.name || (row.total > 1 ? `${row.total} sessions` : "Session");
  return <Title session={session} suffix={row.project ? ` (${row.project})` : ""} as={as} />;
}
// Alerts and notices arrive as one label. Keep a trailing "(Project)" visible there, too.
function Label({ text }: { text: string }) {
  const [, session = text, suffix = ""] = /^(.+?)( \([^()]+\)(?: answered)?)$/u.exec(text) ?? [];
  return <Title session={session} suffix={suffix} as="strong" />;
}
// Uses the same held pose as the avatar, so sound and picture start and stop together.
const sounds: Partial<Record<NonNullable<WorkSession["phase"]>, () => () => void>> = {
  working: startTyping,
  editing: startTyping,
  tools: startEngine,
};
function WorkSound({ phase }: Pick<WorkSession, "phase">) {
  const start = sounds[usePose(phase)];
  useEffect(() => start?.(), [start]);
  return null;
}
function quantity(n: number, label: string) {
  return `${n} ${label}${n === 1 ? "" : "s"}`;
}
function Clock({ now }: { now: number }) {
  return (
    <time>{new Date(now).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</time>
  );
}
// Every known instance is a menu, gray while it is offline.
function MenuBar({
  machines,
  offline,
  now,
}: {
  machines: Machine[];
  offline: boolean;
  now: number;
}) {
  return (
    <header className="menu-bar">
      <span className="brand">
        <img alt="" src="/mac.svg" />
        Piintosh
      </span>
      {machines.map(({ machine, online }) => (
        <span key={machine} className={online && !offline ? "menu" : "menu dimmed"} title={machine}>
          {machine}
        </span>
      ))}
      <Clock now={now} />
    </header>
  );
}
function Window({
  title,
  info,
  page,
  className = "",
  children,
}: {
  title: ReactNode;
  info?: ReactNode;
  page?: { index: number; count: number } | undefined;
  className?: string;
  children: ReactNode;
}) {
  const style: CSSProperties & Record<"--page" | "--pages", number> = {
    "--page": page?.index ?? 0,
    "--pages": page?.count ?? 1,
  };
  return (
    <section className={`window ${className}`} style={style}>
      <div className="title-bar">
        <i className="close-box" />
        {title}
      </div>
      {info && <div className="info">{info}</div>}
      <div className="content">{children}</div>
      {/* The thumb of the scroll bar shows which page is on screen. */}
      {page && (
        <div className="scroll-bar" title={`Page ${page.index + 1} of ${page.count}`}>
          <i className="arrow" />
          <div>
            <i className="thumb" />
          </div>
          <i className="arrow" />
        </div>
      )}
    </section>
  );
}
// Like "5 items / 232K in disk / 167K available".
function Info({
  row,
  now,
  pose,
}: {
  row: Seat;
  now: number;
  pose: NonNullable<WorkSession["phase"]>;
}) {
  return (
    <>
      <span>{row.total > 1 ? `${row.total} active` : phaseNames[pose]}</span>
      {row.subagents > 0 && <span>{quantity(row.subagents, "subagent")}</span>}
      <time>{elapsed(row.startedAt, now)}</time>
    </>
  );
}
function MiniCount({ count, machine }: { count: number; machine: string }) {
  if (!count) {
    return null;
  }
  return (
    <span className="helper-count" aria-label={quantity(count, "active subagent")}>
      <img alt="" src={isMacBook(machine) ? "/macbook.svg" : "/mac.svg"} />+{count}
    </span>
  );
}
function Metadata({
  row,
  now,
  pose,
}: {
  row: Seat;
  now: number;
  pose: NonNullable<WorkSession["phase"]>;
}) {
  return (
    <div className="metadata">
      <span>{row.total > 1 ? `${row.total} active` : phaseNames[pose]}</span>
      <time>{elapsed(row.startedAt, now)}</time>
    </div>
  );
}
// The Pi Roam instance, right below its avatar.
function Caption({ machine }: { machine: string }) {
  return (
    <span className="caption" title={machine}>
      {machine}
    </span>
  );
}
function SessionWindow({ row, now }: { row: Seat; now: number }) {
  const pose = usePose(row.phase);
  return (
    <Window
      className="session-card"
      title={<SessionHeading row={row} as="h1" />}
      info={<Info row={row} now={now} pose={pose} />}
    >
      <div className="session-mac">
        <Face mood="working" phase={pose} machine={row.machine} />
      </div>
      <Caption machine={row.machine} />
      <Crew row={row} places={8} />
    </Window>
  );
}
function SessionRow({ row, now, places }: { row: Seat; now: number; places: number }) {
  const pose = usePose(row.phase);
  return (
    <div className="session-card">
      <div className="session-mac">
        <Face mood="working" phase={pose} machine={row.machine} />
      </div>
      <div className="session-info">
        <div className="row-title">
          <SessionHeading row={row} as="strong" />
        </div>
        <Metadata row={row} now={now} pose={pose} />
      </div>
      <Crew row={row} places={places} />
    </div>
  );
}
// The subagents beside their session. If they need more places, the last one counts the rest.
function Crew({ row, places }: { row: Seat; places: number }) {
  const n = row.subagents;
  if (!n) {
    return null;
  }
  const shown = n > places ? places - 1 : n;
  return (
    <div className={`crew crew-${Math.min(n, places)}`} aria-label={quantity(n, "active subagent")}>
      {Array.from({ length: shown }, (_, index) => {
        const key = row.helpers?.[index]?.key;
        return (
          <Helper
            key={key === undefined ? `slot:${index}` : `helper:${key}`}
            row={row}
            index={index}
          />
        );
      })}
      {n > shown && <span className="more">+{n - shown}</span>}
    </div>
  );
}
function Helper({ row, index }: { row: Seat; index: number }) {
  const helper = row.helpers?.[index];
  const pose = usePose(helper?.phase);
  return (
    <div className="helper">
      <div className="mini">
        <Face mood="working" phase={pose} machine={row.machine} />
      </div>
      <strong title={helper?.name}>
        {helper?.name || (helper?.phase ? phaseNames[pose] : `Helper ${index + 1}`)}
      </strong>
    </div>
  );
}
function Family({ row, now }: { row: Seat; now: number }) {
  const pose = usePose(row.phase);
  const n = row.subagents;
  const many = n > 8;
  const columns = n < 4 ? n : Math.ceil(n / 2);
  return (
    <Window
      className={`family ${n >= 4 && !many ? "two-tiers" : ""}`}
      title={<SessionHeading row={row} as="h1" />}
      info={<Info row={row} now={now} pose={pose} />}
    >
      <div className="parent">
        <Face mood="working" phase={pose} machine={row.machine} />
      </div>
      <Caption machine={row.machine} />
      {many ? (
        <div className="many">
          <MiniCount machine={row.machine} count={n} /> subagents
        </div>
      ) : (
        <div className="tree">
          {[0, columns]
            .filter((offset) => offset < n)
            .map((offset) => {
              const size = Math.min(n - offset, columns);
              return (
                <div className="tier" key={offset}>
                  {Array.from({ length: size }, (_, i) => {
                    const index = i + offset;
                    const helper = row.helpers?.[index];
                    return (
                      <Helper
                        key={helper?.key === undefined ? `slot:${index}` : `helper:${helper.key}`}
                        row={row}
                        index={index}
                      />
                    );
                  })}
                </div>
              );
            })}
        </div>
      )}
    </Window>
  );
}
function Rest({
  model,
  machines,
  now,
}: {
  model: ReturnType<typeof desk>;
  machines: Machine[];
  now: number;
}) {
  const { mood, alert } = model;
  const date = new Date(now);
  if (mood === "sleeping") {
    return (
      <>
        <Window
          className="rest"
          title={
            <h1>
              {date.toLocaleDateString("en-US", {
                weekday: "long",
                month: "short",
                day: "numeric",
              })}
            </h1>
          }
        >
          <div className="rest-mac">
            <Face mood={mood} machine={model.restMachine} />
          </div>
          <Clock now={now} />
        </Window>
        <div className="icons">
          {machines.map(({ machine, online }) => (
            <figure key={machine} className={online ? "" : "dimmed"}>
              <img alt="" src={isMacBook(machine) ? "/macbook.svg" : "/mac.svg"} />
              <figcaption>{machine}</figcaption>
            </figure>
          ))}
        </div>
      </>
    );
  }
  const words = {
    error: ["Session failed", "Check Pi Roam"],
    waiting: ["Needs you", "Check Pi Roam"],
    offline: ["Offline", "Reconnecting…"],
    hello: ["Welcome to Piintosh.", "Waiting for a machine…"],
    idle: ["Piintosh", ""],
    working: ["Piintosh", ""],
  } as const;
  const [headline, fallback] = words[mood];
  return (
    <Dialog mood={mood} machine={alert?.machine ?? model.restMachine}>
      <h1>{headline}</h1>
      <Label text={alert?.activity || fallback} />
      {alert && (
        <span>
          {alert.machine}
          {alert.activity ? " / Check Pi Roam" : ""}
        </span>
      )}
    </Dialog>
  );
}
// The double-framed box of alerts and "Welcome to Macintosh."
function Dialog({
  mood,
  machine,
  returned = false,
  className = "",
  children,
}: {
  mood: Mood;
  machine?: string | undefined;
  returned?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`dialog ${className}`}>
      <Face mood={mood} machine={machine} returned={returned} />
      <div>{children}</div>
    </div>
  );
}
// Neighboring sessions of one Pi Roam instance share a label along the left edge.
function Instance({
  machine,
  share,
  rows,
  children,
}: {
  machine: string;
  share: number;
  rows: number;
  children: ReactNode;
}) {
  const style: CSSProperties & Record<"--rows" | "--share" | "--chars", number> = {
    "--rows": rows,
    "--share": share,
    "--chars": Array.from(machine).length,
  };
  return (
    <div className="instance" style={style}>
      <span className="edge" title={machine}>
        {machine}
      </span>
      <div className="instance-rows">{children}</div>
    </div>
  );
}
function Pages({ model, now }: { model: ReturnType<typeof desk>; now: number }) {
  const { sessions, helpers, pages, pageRows, rows } = model;
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (pages < 2) {
      return undefined;
    }
    const timer = setInterval(() => setIndex((i) => (i + 1) % pages), 10000);
    return () => clearInterval(timer);
  }, [pages]);
  const page = index % pages;
  const visible = pageRows(page);
  if (rows.length === 2) {
    return (
      <div className="pair">
        {visible.map((row) => (
          <SessionWindow key={row.id} row={row} now={now} />
        ))}
      </div>
    );
  }
  const title =
    quantity(sessions, "session") + (helpers ? ` / ${quantity(helpers, "subagent")}` : "");
  return (
    <Window
      className={`compact rows-${visible.length}`}
      title={<h1>{title}</h1>}
      page={pages > 1 ? { index: page, count: pages } : undefined}
    >
      {instances(visible).map(({ machine, seats }) => (
        <Instance
          key={machine}
          machine={machine}
          share={seats.length / visible.length}
          rows={seats.length}
        >
          {seats.map((row) => (
            <SessionRow key={row.id} row={row} now={now} places={visible.length > 3 ? 6 : 8} />
          ))}
        </Instance>
      ))}
    </Window>
  );
}
export function Desk({
  machines,
  offline,
  notice,
}: {
  machines: Machine[];
  offline: boolean;
  notice?: Delivery | undefined;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const model = desk(machines, offline);
  const first = model.rows[0];
  const answered =
    notice?.kind === "answered" &&
    machines.some((m) => m.online && m.machine === notice.machine) &&
    !model.rows.some((row) => row.id === notice.parent);
  const celebrating = answered && !first && model.mood === "sleeping";
  return (
    <div className="desk">
      <MenuBar machines={machines} offline={offline} now={now} />
      <main>
        {celebrating ? (
          <Dialog key={notice.id} className="celebration" mood="idle" machine={notice.machine}>
            <h1>{notice.machine}</h1>
            <Label text={notice.text} />
          </Dialog>
        ) : !first ? (
          <Rest model={model} machines={machines} now={now} />
        ) : model.rows.length > 1 ? (
          <Pages model={model} now={now} />
        ) : first.subagents ? (
          <Family key={first.id} row={first} now={now} />
        ) : (
          <div className="solo">
            <SessionWindow key={first.id} row={first} now={now} />
          </div>
        )}
      </main>
      {workers(model.rows).map(({ id, phase }) => (
        <WorkSound key={id} phase={phase} />
      ))}
      {notice &&
        first &&
        (answered ||
          (notice.kind !== "answered" && model.rows.some((row) => row.id === notice.parent))) && (
          <output key={notice.id} className="notice">
            <Dialog
              mood={notice.kind === "failed" ? "error" : "idle"}
              machine={notice.machine}
              returned={notice.kind === "returned"}
            >
              <Label text={notice.text} />
            </Dialog>
          </output>
        )}
    </div>
  );
}
