import type { Report } from "@piintosh/activity-contracts";

export type Mood = Report["state"] | "offline" | "hello";

function Expression({ mood }: { mood: Mood }) {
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
      {mood === "working" && <path className="scan" d="M48 44h7v1h-7zm9 0h7v1h-7zm9 0h7v1h-7z" />}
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

export function Face({ mood }: { mood: Mood }) {
  return (
    <svg className="portrait" viewBox="0 0 128 80" shapeRendering="crispEdges" aria-hidden="true">
      <defs>
        <pattern id="shade" width="2" height="2" patternUnits="userSpaceOnUse">
          <path d="M0 0h1v1H0zm1 1h1v1H1z" />
        </pattern>
      </defs>
      <path fill="url(#shade)" d="M25 71h73v2h20v2h-6v1H30v-1h-9v-2h4z" />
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
      <path fill="url(#shade)" d="M38 68h46v3H38z" />
      <Accents mood={mood} />
      <g className="bounce">
        {/* Case, bevel and stippled side panel */}
        <path d="M33 4h56v1h3v2h2v58h-2v2h-2v2H33v-2h-2V6h2z" />
        <path fill="white" d="M34 6h54v1h3v2h1v55h-2v2h-2v1H34v-1h-1V7h1z" />
        <path fill="url(#shade)" d="M88 7h3v2h1v55h-2v2h-2zM34 65h54v2H34z" />
        <path d="M88 7h1v59h-1zM40 10h42v1h2v2h1v34h-1v2h-2v1H40v-1h-2v-2h-1V13h1v-2h2z" />
        <Expression mood={mood} />
        <path d="M38 55h6v6h-6zm23 1h21v2H61zm18 3h3v1h-3z" />
        <path fill="white" d="M39 56h4v1h-1v3h-1v-3h-1v3h-1z" />
      </g>
    </svg>
  );
}
