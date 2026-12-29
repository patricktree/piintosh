import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import type { Machine, WorkSession } from "@piintosh/activity-contracts";
import { Face, isMacBook, usePose } from "./Face";
import { Letters } from "./Letters";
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
function Banner({ text, page }: { text: string | Seat; page?: string }) {
  return (
    <div className="banner">
      {text !== "Piintosh" && (
        <span className="brand">
          <img alt="" src="/mac.svg" />
          Piintosh
        </span>
      )}
      {typeof text === "string" ? (
        <h1 title={text}>{text}</h1>
      ) : (
        <SessionHeading row={text} as="h1" />
      )}
      {page && <span className="page">{page}</span>}
    </div>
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
function SessionCard({ row, now, caption }: { row: Seat; now: number; caption: boolean }) {
  const pose = usePose(row.phase);
  return (
    <div className="session-card">
      <div className="session-mac">
        <Face mood="working" phase={pose} machine={row.machine} />
      </div>
      {caption && <Caption machine={row.machine} />}
      <div className="session-info">
        <div className="row-title">
          <SessionHeading row={row} as="strong" />
          <MiniCount machine={row.machine} count={row.subagents} />
        </div>
        <Metadata row={row} now={now} pose={pose} />
      </div>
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
    <div className={`family ${n >= 4 && !many ? "two-tiers" : ""}`}>
      <div className="parent">
        <Face mood="working" phase={pose} machine={row.machine} />
      </div>
      <Caption machine={row.machine} />
      <Metadata row={row} now={now} pose={pose} />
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
    </div>
  );
}
function Rest({ model, now }: { model: ReturnType<typeof desk>; now: number }) {
  const { mood, alert } = model;
  const sleeping = mood === "sleeping";
  const date = new Date(now);
  const headline =
    mood === "error"
      ? "Session failed"
      : mood === "waiting"
        ? "Needs you"
        : mood === "offline"
          ? "Offline"
          : mood === "hello"
            ? "Welcome"
            : "Piintosh";
  const fallback =
    mood === "offline"
      ? "Reconnecting…"
      : mood === "hello"
        ? "Waiting for a machine…"
        : "Check Pi Roam";
  return (
    <>
      <Banner text={headline} />
      <div className="rest">
        <div className="rest-mac">
          <Face mood={mood} machine={alert?.machine ?? model.restMachine} />
        </div>
        {sleeping ? (
          <>
            <time>
              <Letters
                text={date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
              />
            </time>
            <span>
              {date.toLocaleDateString("en-US", {
                weekday: "long",
                month: "short",
                day: "numeric",
              })}
            </span>
          </>
        ) : (
          <>
            <Label text={alert?.activity || fallback} />
            {alert && (
              <span>
                {alert.machine}
                {alert.activity ? " / Check Pi Roam" : ""}
              </span>
            )}
          </>
        )}
      </div>
    </>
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
  const header =
    quantity(sessions, "session") + (helpers ? ` / ${quantity(helpers, "subagent")}` : "");
  const visible = pageRows(page);
  return (
    <>
      <Banner text={header} page={pages > 1 ? `${page + 1}/${pages}` : ""} />
      {rows.length === 2 ? (
        <div className="pair">
          {visible.map((row) => (
            <SessionCard key={row.id} row={row} now={now} caption />
          ))}
        </div>
      ) : (
        <div className={`compact rows-${visible.length}`}>
          {instances(visible).map(({ machine, seats }) => (
            <Instance
              key={machine}
              machine={machine}
              share={seats.length / visible.length}
              rows={seats.length}
            >
              {seats.map((row) => (
                <SessionCard key={row.id} row={row} now={now} caption={false} />
              ))}
            </Instance>
          ))}
        </div>
      )}
    </>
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
  if (answered && !first && model.mood === "sleeping") {
    return (
      <div className="desk">
        <Banner text={notice.machine} />
        <div className="rest celebration" key={notice.id}>
          <div className="rest-mac">
            <Face machine={notice.machine} mood="idle" />
          </div>
          <Label text={notice.text} />
        </div>
      </div>
    );
  }
  return (
    <div className="desk">
      {workers(model.rows).map(({ id, phase }) => (
        <WorkSound key={id} phase={phase} />
      ))}
      {notice &&
        first &&
        (answered ||
          (notice.kind !== "answered" && model.rows.some((row) => row.id === notice.parent))) && (
          <output key={notice.id} className="delivery">
            <Face
              mood={notice.kind === "failed" ? "error" : "idle"}
              machine={notice.machine}
              returned={notice.kind === "returned"}
            />
            <Label text={notice.text} />
          </output>
        )}
      {!first ? (
        <Rest model={model} now={now} />
      ) : model.rows.length > 1 ? (
        <Pages model={model} now={now} />
      ) : first.subagents ? (
        <>
          <Banner text={first} />
          <Family key={first.id} row={first} now={now} />
        </>
      ) : (
        <>
          <Banner text={quantity(model.sessions, "session")} />
          <div className="solo">
            <SessionCard key={first.id} row={first} now={now} caption />
          </div>
        </>
      )}
    </div>
  );
}
