import { useEffect, useId, useRef, useState } from "react";
import { Props, type Pose } from "./Props";
import "./poses.css";
import type { Report, WorkSession } from "@piintosh/activity-contracts";

export type Mood = Report["state"] | "offline" | "hello";

function Effort() {
  return (
    <>
      <g fill="white" className="effort">
        {/* Squeezed eyes and clenched teeth, distinct from the failure face. */}
        <path
          className="squint"
          d="M46 20h5v2h4v2h3v4h-4v2h-8v-3h6v-2h-3v-2h-3zm30 0h-5v2h-4v2h-3v4h4v2h8v-3h-6v-2h3v-2h3z"
        />
        <path className="recover" d="M50 22h5v8h-5zm19 0h5v8h-5z" />
        <path d="M53 33h16v2h2v5H51v-5h2z" />
        <path stroke="black" d="M56 34v5m5-5v5m5-5v5m-15-2h20" />
      </g>
      <g className="sweat">
        <path stroke="white" strokeWidth="2" d="M29 9h3v6h2v4h2v7h-3v3h-7v-2h-3v-7h2v-4h2v-4h2z" />
        <path fill="white" d="M26 21h2v3h3v2h-5z" />
      </g>
    </>
  );
}
function Expression({ mood, pose }: { mood: Mood; pose: Pose | undefined }) {
  if (pose === "tools") {
    return <Effort />;
  }
  if (mood === "working") {
    return (
      <g fill="white">
        <g className="focus">
          <path d="M49 21h5v9h-5zm19 0h5v9h-5z" />
        </g>
        <path d="M53 33h3v2h3v1h4v-1h3v-2h3v3h-3v2h-3v1h-4v-1h-3v-2h-3z" />
        {pose === "working" && <path className="scan" d="M48 43h7v2h-7zm9 0h7v2h-7zm9 0h7v2h-7z" />}
      </g>
    );
  }
  const asleep = mood === "sleeping" || mood === "offline";
  return (
    <g fill="white" className={asleep ? "breathe" : "look"}>
      {asleep ? (
        <path d="M46 26h3v2h4v-2h3v4H46zm20 0h3v2h4v-2h3v4H66z" />
      ) : mood === "error" ? (
        <path d="M46 21h3v3h3v3h-3v3h-3v-3h3v-3h-3zm6 0h3v3h-3zm0 6h3v3h-3zm15-6h3v3h3v3h-3v3h-3v-3h3v-3h-3zm6 0h3v3h-3zm0 6h3v3h-3z" />
      ) : (
        <g className="blink">
          <path d="M48 21h5v9h-5zm21 0h5v9h-5z" />
          {mood === "waiting" && <path d="M46 16h9v2h-9zm21-2h9v2h-9z" />}
        </g>
      )}
      {mood === "error" ? (
        <path d="M54 38v-4h3v-2h8v2h3v4h-3v-3h-8v3z" />
      ) : asleep || mood === "waiting" ? (
        <path d="M59 34h4v4h-4z" />
      ) : (
        <path d="M52 33h3v2h3v2h6v-2h3v-2h3v3h-3v2h-3v2h-6v-2h-3v-2h-3z" />
      )}
    </g>
  );
}

function Accents({ mood }: { mood: Mood }) {
  if (mood === "sleeping" || mood === "offline") {
    return (
      <g className="float">
        <path d="M99 19h8v3h-2v2h-2v2h4v2h-8v-3h2v-2h2v-2h-4zm10-15h11v4h-3v3h-3v3h6v3h-11v-4h3v-3h3V7h-6z" />
      </g>
    );
  }
  if (mood === "waiting") {
    return (
      <path
        className="float"
        d="M101 12h10v2h2v7h-2v2h-3v3h-4v-5h2v-1h3v-5h-6v3h-4v-4h2zm3 16h4v4h-4z"
      />
    );
  }
  if (mood === "error") {
    return <path className="shake" d="M100 8h6v9h-1v6h-4v-6h-1zm1 17h4v4h-4z" />;
  }
  if (mood === "working") {
    return (
      <g className="shake">
        <path d="M19 11h5l4 14h-3zm-9 10 3-3 10 11-2 2zm90-8h5l-6 13h-3zm11 8 3 3-12 8-2-2z" />
      </g>
    );
  }
  return (
    <>
      {[
        [14, 21, 1],
        [21, 43, 0.6],
        [101, 12, 1],
        [113, 30, 0.6],
      ].map(([x, y, size], index) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${size})`}>
          <path
            className="spark"
            style={{ animationDelay: `${index * -0.75}s` }}
            d="M-1-6h2v3h1v2h3v2H2v2H1v3h-2V3h-1V1h-3v-2h3v-2h1z"
          />
        </g>
      ))}
    </>
  );
}

function Typing({ book }: { book: boolean }) {
  return (
    <>
      {!book && (
        <>
          <path d="M30 65h62v3h2v4h2v6H26v-6h2v-4h2z" />
          <path fill="white" d="M32 67h58v3h2v4h2v1H28v-1h2v-4h2z" />
          <path d="M33 68h56v2H33zm-2 4h60v2H31z" />
          <path
            fill="white"
            d="M39 68h2v2h-2zm8 0h2v2h-2zm8 0h2v2h-2zm8 0h2v2h-2zm8 0h2v2h-2zm8 0h2v2h-2zM38 72h2v2h-2zm8 0h2v2h-2zm28 0h2v2h-2zm8 0h2v2h-2z"
          />
        </>
      )}
      <g transform={book ? "translate(0 -5)" : undefined}>
        {[false, true].map((right) => (
          <g key={String(right)} transform={right ? "translate(122 0) scale(-1 1)" : undefined}>
            <g className={right ? "tap delayed" : "tap"}>
              <path d="M26 56h6v-2h9v2h5v3h4v3h2v6h-3v2h-5v-2h-4v2h-6v-2h-5v-3h-3z" />
              <path
                fill="white"
                d="M28 58h6v-2h6v2h5v3h3v2h2v3h-2v2h-2v-4h-3v2h-3v-4h-2v6h-3v-4h-4v-2h-3z"
              />
            </g>
            <path
              className={right ? "clack delayed" : "clack"}
              d="M13 57h4v2h4v3h-4v-2h-4zm1 10h8v3h-8zm6-18h3v3h2v3h-3v-3h-2z"
            />
          </g>
        ))}
      </g>
    </>
  );
}

function Laptop({ shade }: { shade: string }) {
  return (
    <>
      {/* Lid, inset display and camera notch */}
      <path d="M21 7h80v2h3v47H18V9h3z" />
      <path fill="white" d="M21 10h80v43H21z" />
      <path d="M23 12h76v39H23z" />
      <path fill="white" d="M54 11h14v4H54z" />
      <path d="M60 12h2v2h-2z" />
      {/* Hinge, tapered base, keys, trackpad and front lip */}
      <path d="M18 54h86l12 15v5h-3v2H9v-2H6v-5z" />
      <path fill="white" d="M20 56h82l10 13H10z" />
      <path d="M23 57h76v2H23zm-2 3h80v2H21zm-2 3h84v2H19zM48 66h26v2H48z" />
      {Array.from({ length: 10 }, (_, i) => (
        <path
          key={i}
          fill="white"
          transform={`translate(${26 + 8 * i} 57)`}
          d="M0 0h2v2H0zm2 3h2v2H2zM0 6h2v2H0z"
        />
      ))}
      <path fill="white" d="M9 71h39v1h26v-1h39v2H9z" />
      <path fill={`url(#${shade})`} d="M12 76h98v2H12z" />
    </>
  );
}

// Coalesce fast tool changes without delaying the first frame or a new mood.
export function usePose(phase: WorkSession["phase"] = "working") {
  const [shown, setShown] = useState(phase);
  const since = useRef<number | null>(null);
  useEffect(() => {
    since.current ??= performance.now();
    if (shown === phase) {
      return undefined;
    }
    const timer = setTimeout(
      () => {
        since.current = performance.now();
        setShown(phase);
      },
      Math.max(0, 850 - (performance.now() - since.current)),
    );
    return () => clearTimeout(timer);
  }, [shown, phase]);
  return shown;
}
export function isMacBook(machine?: string) {
  return /mac[ -]?book/i.test(machine ?? "");
}
export function Face({
  mood,
  machine,
  phase,
  returned = false,
}: {
  mood: Mood;
  machine?: string | undefined;
  phase?: WorkSession["phase"];
  returned?: boolean;
}) {
  const shade = useId();
  const book = isMacBook(machine);
  const pose: Pose | undefined = returned
    ? "returned"
    : mood === "working"
      ? (phase ?? "working")
      : mood === "waiting"
        ? "waiting"
        : undefined;
  const typing = pose === "working" || pose === "editing";
  return (
    <svg
      className="portrait"
      data-device={book ? "macbook" : "macintosh"}
      data-pose={pose ?? mood}
      viewBox="0 0 128 80"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <defs>
        <pattern id={shade} width="2" height="2" patternUnits="userSpaceOnUse">
          <path d="M0 0h1v1H0zm1 1h1v1H1z" />
        </pattern>
      </defs>
      {!book && (
        <>
          <path
            fill={`url(#${shade})`}
            d={
              mood === "working"
                ? "M25 71h72v2h4v2h-80v-2h4z"
                : "M25 71h73v2h20v2h-6v1H30v-1h-9v-2h4z"
            }
          />
          {mood !== "working" && (
            <>
              {/* Coiled mouse lead */}
              <path
                fill="none"
                stroke="black"
                strokeWidth="1.5"
                d="M89 62h9c11 0 4-14 14-14s8 13 0 13h-3v5"
              />
              <path d="M103 64h12v2h2v8h-16v-8h2z" />
              <path fill="white" d="M104 65h9v2h2v5h-12v-5h1z" />
              <path d="M105 66h7v2h-7zM38 66h51v8H36v-7z" />
              <path fill="white" d="M38 68h46v4H38z" />
              <path fill={`url(#${shade})`} d="M38 68h46v3H38z" />
            </>
          )}
        </>
      )}
      {(!pose || pose === "working" || pose === "waiting" || returned) && (
        <g transform={book ? "translate(9 -1)" : undefined}>
          {book && typing ? (
            <g className="shake">
              <path d="M-6 12h4l8 13H3zm-2 11 2-2 10 10-2 2zm112-10h5l-6 13h-3zm11 8 3 3-12 8-2-2z" />
            </g>
          ) : (
            <Accents mood={mood} />
          )}
        </g>
      )}
      <g className="bounce">
        {book ? (
          <Laptop shade={shade} />
        ) : (
          <>
            {/* Case, bevel and stippled side panel */}
            <path d="M33 4h56v1h3v2h2v58h-2v2h-2v2H33v-2h-2V6h2z" />
            <path fill="white" d="M34 6h54v1h3v2h1v55h-2v2h-2v1H34v-1h-1V7h1z" />
            <path fill={`url(#${shade})`} d="M88 7h3v2h1v55h-2v2h-2zM34 65h54v2H34z" />
            <path d="M88 7h1v59h-1zM40 10h42v1h2v2h1v34h-1v2h-2v1H40v-1h-2v-2h-1V13h1v-2h2z" />

            <path d="M38 55h6v6h-6zm23 1h21v2H61zm18 3h3v1h-3z" />
            <path fill="white" d="M39 56h4v1h-1v3h-1v-3h-1v3h-1z" />
          </>
        )}
        <Expression mood={mood} pose={pose} />
      </g>
      {typing && <Typing book={book} />}
      {pose && <Props pose={pose} />}
    </svg>
  );
}
