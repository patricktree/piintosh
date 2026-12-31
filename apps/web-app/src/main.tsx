import { useEffect, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { sessionTitle, reportSchema, type Machine } from "@piintosh/activity-contracts";
import { Face, type Mood } from "./Face";
import { Letters } from "./Letters";
import "./style.css";
import { ding } from "./bell";
import { delivery, finished, type Delivery } from "./director";
import { Desk } from "./Desk";

const labels: Record<Mood, [string, string]> = {
  idle: ["Idle", "Ready when you are."],
  working: ["Working", "Busy at work…"],
  waiting: ["Waiting", "Waiting for input."],
  sleeping: ["Sleeping", "Taking a little nap."],
  error: ["Session failed", "Check Pi Roam"],
  offline: ["Offline", "Waiting to reconnect…"],
  hello: ["Hello!", "Waiting for a machine…"],
};

function isMachine(value: unknown): value is Machine {
  if (!value || typeof value !== "object" || !("online" in value) || !("lastSeen" in value)) {
    return false;
  }
  const { online, lastSeen, ...report } = value;
  return (
    typeof online === "boolean" &&
    typeof lastSeen === "number" &&
    reportSchema.safeParse(report).success
  );
}

const classic = new URLSearchParams(window.location.search).has("classic");
let feed: { machines: Machine[]; offline: boolean; notice?: Delivery | undefined } = {
  machines: [],
  offline: false,
};
function subscribe(notify: () => void) {
  let expiry: ReturnType<typeof setTimeout> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let events: EventSource;
  function disconnect() {
    clearTimeout(expiry);
    feed = { machines: [], offline: true };
    notify();
    events.close();
    retry = setTimeout(connect, 4000);
  }
  function connect() {
    events = new EventSource("/events");
    events.addEventListener("message", (event: MessageEvent<string>) => {
      try {
        const data: unknown = JSON.parse(event.data);
        if (Array.isArray(data) && data.every(isMachine)) {
          const update = delivery(feed.machines, data);
          const done = finished(feed.machines, data);
          if (done && !classic) {
            ding(done);
          }
          if (update) {
            clearTimeout(expiry);
            expiry = setTimeout(() => {
              feed = { ...feed, notice: undefined };
              notify();
            }, 3000);
          }
          feed = { machines: data, offline: false, notice: update ?? feed.notice };
          notify();
        } else {
          disconnect();
        }
      } catch {
        disconnect();
      }
    });
    events.addEventListener("error", disconnect);
  }
  connect();
  return () => {
    clearTimeout(expiry);
    clearTimeout(retry);
    events.close();
  };
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <time title={now.toDateString()}>
      <Letters text={now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })} />
    </time>
  );
}

function App() {
  const data = useSyncExternalStore(subscribe, () => feed);
  return classic ? <Classic {...data} /> : <Desk {...data} />;
}

function Classic({ machines, offline }: typeof feed) {
  const [selected, select] = useState("");
  const [menu, toggle] = useState("");
  const [zoom, setZoom] = useState(false);
  const [demo, setDemo] = useState<Mood>();
  const [wave, setWave] = useState(0);
  const [cursor, advance] = useState(0);
  const live = machines.filter((item) => item.online);
  const pool = live.length ? live : machines;
  const machine = machines.find((item) => item.machine === selected) ?? pool[cursor % pool.length];
  const mood: Mood =
    demo ?? (offline ? "offline" : !machine ? "hello" : machine.online ? machine.state : "offline");
  const title = demo ? "Playground" : (machine?.machine ?? "Piintosh Classic");
  const activity = !demo && machine && mood !== "offline" ? machine.activity : undefined;
  const count = !demo && machine?.active && mood !== "offline" ? machine.active : null;

  useEffect(() => {
    if (selected || pool.length < 2 || menu) {
      return undefined;
    }
    const timer = setInterval(() => advance((i) => i + 1), 12000);
    return () => clearInterval(timer);
  }, [selected, pool.length, menu]);
  useEffect(() => {
    function close() {
      toggle("");
    }
    function key(event: KeyboardEvent) {
      if (event.key === "Escape") {
        close();
      }
    }
    document.addEventListener("click", close);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", key);
    };
  }, []);

  function trigger(name: string) {
    return (
      <button
        aria-expanded={menu === name}
        onClick={(event) => {
          event.stopPropagation();
          toggle(menu === name ? "" : name);
        }}
      >
        <Letters text={name} />
      </button>
    );
  }
  return (
    <>
      <header>
        <img src="/mac.svg" alt="" />
        <div>
          {trigger("Piintosh")}
          {menu === "Piintosh" && (
            <aside>
              <strong>Piintosh Classic</strong>
              <button onClick={() => setWave((w) => w + 1)}>Say hello!</button>
              {import.meta.env.DEV && (
                <>
                  <strong>Playground</strong>
                  <button onClick={() => setDemo(undefined)}>Live feed</button>
                  {Object.keys(labels)
                    .filter((key): key is Mood => Object.hasOwn(labels, key))
                    .map((state) => (
                      <button key={state} onClick={() => setDemo(state)}>
                        {state}
                      </button>
                    ))}
                </>
              )}
            </aside>
          )}
        </div>
        <div>
          {trigger("Machines")}
          {menu === "Machines" && (
            <aside>
              <button
                onClick={() => {
                  select("");
                  setDemo(undefined);
                }}
              >
                {!selected ? "✓ " : ""}Auto-cycle
              </button>
              {!machines.length && <strong>No machines</strong>}
              {machines.map((item) => (
                <button
                  key={item.machine}
                  onClick={() => {
                    select(item.machine);
                    setDemo(undefined);
                  }}
                >
                  {item.machine === selected ? "✓ " : ""}
                  {item.machine} · {!offline && item.online ? item.state : "offline"}
                </button>
              ))}
            </aside>
          )}
        </div>
        <div className="view">
          {trigger("View")}
          {menu === "View" && (
            <aside>
              <button onClick={() => setZoom(!zoom)}>{zoom ? "Restore" : "Zoom"}</button>
              {document.fullscreenEnabled && (
                <button
                  onClick={() => {
                    void (document.fullscreenElement
                      ? document.exitFullscreen()
                      : document.documentElement.requestFullscreen());
                  }}
                >
                  {document.fullscreenElement ? "Exit full screen" : "Full screen"}
                </button>
              )}
            </aside>
          )}
        </div>
        <Clock />
      </header>
      <main className={zoom ? "zoom" : ""}>
        <section>
          <div className="title">
            <button
              aria-label="Previous machine"
              disabled={machines.length < 2}
              onClick={() => {
                setDemo(undefined);
                select(
                  machines[(machines.indexOf(machine!) + machines.length - 1) % machines.length]!
                    .machine,
                );
              }}
            >
              ◀
            </button>
            <h1>{title}</h1>
            <button
              aria-label="Next machine"
              disabled={machines.length < 2}
              onClick={() => {
                setDemo(undefined);
                select(machines[(machines.indexOf(machine!) + 1) % machines.length]!.machine);
              }}
            >
              ▶
            </button>
          </div>
          <article aria-live="polite">
            <button className="hero" aria-label="Say hello" onClick={() => setWave((w) => w + 1)}>
              <Face
                key={`${title}-${mood}-${wave}`}
                mood={mood}
                machine={machine?.machine}
                phase={machine?.sessions?.find((s) => sessionTitle(s) === activity)?.phase}
              />
            </button>
            <h2 className={mood === "error" ? "failure" : undefined}>
              <Letters text={labels[mood][0]} />
            </h2>
            <p>
              <span className="activity" title={activity}>
                {activity ?? labels[mood][1]}
              </span>
              {count && <span className="count">{` · ${count} active`}</span>}
            </p>
            {mood === "error" && activity && <small>Check Pi Roam</small>}
          </article>
        </section>
      </main>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
