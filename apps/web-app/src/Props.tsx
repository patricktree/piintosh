import type { WorkSession } from "@piintosh/activity-contracts";

// Draw in the portrait's 128 × 80 pixel grid. Keep props in front of the
// lower right corner of either chassis, clear of the eyes and smile.
export type Pose = NonNullable<WorkSession["phase"]> | "waiting" | "returned";

function Glove() {
  return (
    <g>
      <path d="M0 5h3V2h4V0h8v3h3v11h-3v3H5v-2H2v-3H0z" />
      <path fill="white" d="M2 7h3V4h3v4h2V2h3v3h3v7h-3v3H6v-2H4v-3H2z" />
    </g>
  );
}
function Engine() {
  const cylinders = "M37 49h35v5H37zM39 44h7v5h-7zm12 0h7v5h-7zm12 0h7v5h-7z";
  return (
    <>
      {/* Exhaust elbow, stepped crankcase and mounting feet. */}
      <g className="engine" stroke="black" strokeWidth="3" fill="white">
        <path d="M37 67H21V48H12v-7h13v3h3v16h9z" />
        <path d="M31 53h10v-6h28v5h21v21H77v4H43v-4H31z" />
        <path stroke="white" strokeWidth="6" d={cylinders} />
        <path strokeWidth="2" d={cylinders} />
        {/* Cooling fins and flywheel */}
        <path d="M49 59h16m-16 5h16m-16 5h16" />
        <circle cx="39" cy="64" r="10" />
        <circle cx="39" cy="64" r="4" />
        <path d="M68 57h22v14H68z" />
      </g>
      <g transform="translate(79 63)">
        <g className="ratchet">
          <path
            stroke="white"
            strokeWidth="2"
            d="M-39 -5H-11L-6 -12H5L11 -6H-3L-7 0L-3 6H11L5 12H-6L-11 5H-39z"
          />
          <path d="M-39 -5H-11L-6 -12H5L11 -6H-3L-7 0L-3 6H11L5 12H-6L-11 5H-39z" />
          <path fill="white" d="M-32 -2H-11V2H-32zM-8 -5L-5 -10H3L5 -8H-4z" />
          <g transform="translate(-42 -9)">
            <Glove />
          </g>
        </g>
        <g className="bolt">
          <path d="M-3 -5H3L6 0L3 5H-3L-6 0z" />
          <path fill="white" d="M-4 -1H4V1H-4z" />
        </g>
        <path className="click-lines" d="M19 5l11 1v3l-11-2zm-2 4 9 5-2 2-9-5z" />
      </g>
    </>
  );
}
function DocumentWindow() {
  return (
    <g className="document">
      <path stroke="white" strokeWidth="2" d="M80 1h43v46H80z" />
      <path d="M80 1h43v46H80z" />
      {/* Striped title bar and page */}
      <path fill="white" d="M82 3h39v5H82zM82 10h39v35H82z" />
      <path d="M83 4h12v1H83zm0 2h12v1H83zM108 4h12v1h-12zm0 2h12v1h-12zM98 4h7v3h-7z" />
      <path d="M86 14h26v2H86zM86 20h20v2H86zM86 38h22v2H86z" />
      {/* One line is deleted and retyped, then another is added. */}
      <path className="retyped" d="M86 26h27v2H86z" />
      <path className="added" d="M86 32h21v2H86z" />
      <g className="caret">
        <path d="M87 25h2v5h-2z" />
      </g>
    </g>
  );
}
function Paper({ checklist }: { checklist: boolean }) {
  return (
    <g>
      <path d="M77 36h36v41H77z" />
      <path fill="white" d="M80 39h30v35H80z" />
      {checklist ? (
        <>
          <path d="M86 34h5v-3h8v3h5v9H86z" />
          <path fill="white" d="M89 37h12v3H89z" />
          {[0, 1, 2].map((i) => (
            <g key={i} transform={`translate(83 ${46 + i * 9})`}>
              <path d="M10 2h13v3H10z" />
              <path
                className="tick"
                style={{ animationDelay: `${i * 0.5}s` }}
                d="M0 2h2v2h2V2h2V0h2v4H6v2H4v2H2V6H0z"
              />
            </g>
          ))}
        </>
      ) : (
        <path d="M84 44h21v3H84zm0 7h16v3H84zm0 7h20v3H84zm0 7h12v3H84z" />
      )}
      <g transform="translate(68 55)">
        <Glove />
      </g>
    </g>
  );
}
export function Props({ pose }: { pose: Pose }) {
  switch (pose) {
    case "thinking":
      return (
        <>
          {[0, 1, 2].map((i) => (
            <rect
              key={i}
              className="thought"
              style={{ animationDelay: `${i * 0.24}s` }}
              x={98 + i * 10}
              y={7}
              width="6"
              height="6"
            />
          ))}
        </>
      );
    case "reading":
      return (
        <g className="leaf">
          <Paper checklist={false} />
          <g transform="translate(122 55) scale(-1 1)">
            <Glove />
          </g>
        </g>
      );
    case "testing":
      return <Paper checklist />;
    case "editing":
      return <DocumentWindow />;
    case "tools":
      return <Engine />;
    case "searching":
      return (
        <g transform="translate(6 0)">
          <g className="inspect">
            <path stroke="white" strokeWidth="2" d="M92 45l7-7 19 19-7 7z" />
            <circle cx="87" cy="35" r="17" fill="white" stroke="black" strokeWidth="4" />
            <path d="M81 26h8v3h-5v3h-3v5h-3v-8h3z" />
            <g transform="translate(98 50)">
              <Glove />
            </g>
          </g>
        </g>
      );
    case "compacting":
      return (
        <>
          <g className="squish">
            <path d="M76 36h37v33H76z" fill="white" />
            {[0, 1, 2, 3, 4].map((i) => (
              <rect
                key={i}
                x={76 + (i % 2) * 3}
                y={36 + i * 5}
                width="36"
                height="6"
                fill="white"
                stroke="black"
                strokeWidth="2"
              />
            ))}
          </g>
          <g className="press">
            <g transform="translate(85 20)">
              <Glove />
            </g>
          </g>
          <path d="M69 56h52v10h-5v12H74V66h-5z" />
          <path fill="white" d="M72 59h46v4H72zm5 7h36v9H77z" />
          <path d="M89 68h12v4H89z" />
        </>
      );
    case "waiting":
      return (
        <g className="wave">
          <path d="M91 57h9V45h8v18H91z" />
          <path fill="white" d="M93 59h9V47h4v14H93z" />
          <g transform="translate(94 33)">
            <Glove />
          </g>
        </g>
      );
    case "returned":
      return (
        <g className="letter">
          <path fill="white" stroke="black" strokeWidth="3" d="M74 49h42v27H74z" />
          <path fill="none" stroke="black" strokeWidth="3" d="M74 49l21 16 21-16" />
          <path
            className="flap"
            fill="white"
            stroke="black"
            strokeWidth="3"
            d="M74 49l21 16 21-16z"
          />
        </g>
      );
    case "working":
    case "delegating":
      return null;
  }
}
