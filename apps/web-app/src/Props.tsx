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
          <g transform="translate(62 40)">
            <g className="ponder">
              <Glove />
              <path stroke="black" strokeWidth="2" fill="white" d="M8 5V-5h6V6" />
            </g>
          </g>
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
      return (
        <>
          <Paper checklist={false} />
          <g className="scribble">
            <path stroke="white" strokeWidth="2" d="M92 68l3-12 23-26 9 8-24 26z" />
            <path d="M92 68l3-12 23-26 9 8-24 26z" />
            <path fill="white" d="M97 62l1-5 4 4zM100 55l15-17 4 4-15 17zM117 36l2-2 4 4-2 2z" />
            <g transform="translate(106 47)">
              <Glove />
            </g>
          </g>
        </>
      );
    case "tools":
      return (
        <g className="ratchet">
          <path
            stroke="white"
            strokeWidth="2"
            d="M87 71V62l16-20V32l6-6h8l-8 9 6 5 9-9v11l-7 7h-6L96 72z"
          />
          <path d="M87 71V62l16-20V32l6-6h8l-8 9 6 5 9-9v11l-7 7h-6L96 72z" />
          <path fill="white" d="M92 64l15-20 2 2-15 20zM106 36l8 8h4l-3 2h-5l-4-4z" />
          <g transform="translate(83 55)">
            <Glove />
          </g>
        </g>
      );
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
