import { useEffect, useState } from "react";
import type { Machine, WorkSession } from "@piintosh/activity-contracts";
import { Face } from "./Face";
import { Letters } from "./Letters";
import { desk, elapsed, type Seat, type Delivery } from "./director";
import "./desk.css";

const phaseNames = {
  working: "Working",
  thinking: "Thinking",
  editing: "Editing",
  reading: "Reading",
  tools: "Tools",
  compacting: "Compacting",
  testing: "Testing",
  delegating: "Delegating",
};
function phase(row: Pick<WorkSession, "phase">) {
  return phaseNames[row.phase ?? "working"];
}
function name(row: Seat) {
  return row.name || (row.total > 1 ? `${row.total} sessions` : "Session");
}
function quantity(n: number, label: string) {
  return `${n} ${label}${n === 1 ? "" : "s"}`;
}
function Banner({ text, page }: { text: string; page?: string }) {
  return (
    <div className="banner">
      <h1 title={text}>{text}</h1>
      {page && <span>{page}</span>}
    </div>
  );
}
function MiniCount({ count }: { count: number }) {
  if (!count) {
    return null;
  }
  return (
    <span className="helper-count" aria-label={quantity(count, "active subagent")}>
      <img alt="" src="/mac.svg" />+{count}
    </span>
  );
}
function Metadata({ row, now }: { row: Seat; now: number }) {
  return (
    <div className="metadata">
      <span>{row.machine}</span>
      <span>{row.total > 1 ? `${row.total} active` : phase(row)}</span>
      <time>{elapsed(row.startedAt, now)}</time>
    </div>
  );
}
function SessionCard({ row, now }: { row: Seat; now: number }) {
  return (
    <div className="session-card">
      <div className="session-mac">
        <Face mood={row.phase === "delegating" ? "idle" : "working"} />
      </div>
      <div className="session-info">
        <div className="row-title">
          <strong title={row.name}>{name(row)}</strong>
          <MiniCount count={row.subagents} />
        </div>
        <Metadata row={row} now={now} />
      </div>
    </div>
  );
}
function Family({ row, now }: { row: Seat; now: number }) {
  const n = row.subagents;
  const many = n > 8;
  const columns = n < 4 ? n : Math.ceil(n / 2);
  return (
    <div className={`family ${n >= 4 && !many ? "two-tiers" : ""}`}>
      <div className={`parent ${row.phase === "delegating" ? "supervising" : ""}`}>
        <Face mood={row.phase === "delegating" ? "idle" : "working"} />
      </div>
      <Metadata row={row} now={now} />
      {many ? (
        <div className="many">
          <MiniCount count={n} /> subagents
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
                      <div
                        className="helper"
                        key={helper?.key === undefined ? `slot:${index}` : `helper:${helper.key}`}
                      >
                        <div className="mini">
                          <Face mood="working" />
                        </div>
                        <strong title={helper?.name}>
                          {helper?.name || (helper?.phase ? phase(helper) : `Helper ${index + 1}`)}
                        </strong>
                      </div>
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
          <Face mood={mood} />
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
            <strong>{alert?.activity || fallback}</strong>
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
      <div className={rows.length === 2 ? "pair" : `compact rows-${visible.length}`}>
        {visible.map((row) => (
          <SessionCard key={row.id} row={row} now={now} />
        ))}
      </div>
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
  return (
    <div className="desk">
      {notice && model.rows.some((row) => row.id === notice.parent) && (
        <output key={notice.id} className="delivery">
          <Face mood={notice.failed ? "error" : "idle"} />
          <strong>{notice.text}</strong>
          {notice.failed ? (
            "!"
          ) : (
            <svg viewBox="0 0 32 22" aria-hidden="true">
              <path fill="white" stroke="black" strokeWidth="2" d="M1 1h30v20H1zM1 1l15 12 15-12" />
            </svg>
          )}
        </output>
      )}
      {!first ? (
        <Rest model={model} now={now} />
      ) : model.rows.length > 1 ? (
        <Pages model={model} now={now} />
      ) : first.subagents ? (
        <>
          <Banner text={name(first)} />
          <Family key={first.id} row={first} now={now} />
        </>
      ) : (
        <>
          <Banner text={first.machine} />
          <div className="solo">
            <SessionCard key={first.id} row={first} now={now} />
          </div>
        </>
      )}
    </div>
  );
}
