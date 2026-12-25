type Shape = "loop" | "sun" | "berry";
type Props = { shape?: Shape; pose?: "peek" | "guide" | "hint" | "cheer" };

export function Companion({ shape = "loop", pose = "guide" }: Props) {
  const peeking = pose === "peek";
  const curious = pose === "hint";
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className={"companion pal-" + pose + " pal-" + shape}
      viewBox="0 0 128 102"
      fill="none"
    >
      <g className="pal-body">
        {shape === "sun" ? (
          <path
            d="M62 20C71 -9 92 2 90 27C116 8 132 32 107 48C139 51 127 80 103 71C113 96 87 104 78 80C75 108 47 110 48 82C30 107 8 90 26 68C0 80 -4 50 22 47C-1 31 20 13 39 27C34 6 56 -4 62 20Z"
            fill="#ffd143"
          />
        ) : shape === "berry" ? (
          <path
            d="M16 58Q9 15 29 12L53 22Q68 18 83 23Q118-12 112 55C125 106 9 114 16 58"
            fill="#ff8fa7"
          />
        ) : (
          <path
            d="M15 58C9 21 39 4 62 24C85-2 120 24 113 58Q121 95 89 93L39 94Q7 98 15 58Z"
            fill="#9288f6"
          />
        )}
        {shape === "berry" && (
          <path d="M37 25l-13-5 1 17m66-10 13-9-1 17" fill="#ea5c7e" />
        )}
        <g className="pal-face">
          <g className="pal-eyes">
            {[44, 84].map((x, i) => (
              <g key={x}>
                <circle cx={x} cy={49} r="12" fill="#ffffee" />
                <circle
                  className="pal-pupil"
                  cx={x + (i ? -2 : 2)}
                  cy="51"
                  r="8.1"
                  fill="#262039"
                />
                <circle
                  className="pal-pupil"
                  cx={x + (i ? 0 : 4)}
                  cy="48"
                  r="2.6"
                  fill="#fffef1"
                />
              </g>
            ))}
          </g>
          {shape === "loop" && (
            <g fill="none" stroke="#282439" strokeWidth="3.1">
              <circle cx="44" cy="49" r="15" />
              <circle cx="84" cy="49" r="15" />
              <path d="M59 48q5-5 10 0M29 48l-8-3m78 3 8-3" />
            </g>
          )}
          <path
            d="M60 49q4-5 8 0"
            stroke="#232037"
            strokeWidth="3"
            strokeLinecap="round"
            opacity={shape === "loop" ? 1 : 0}
          />
          <g fill="#f46282">
            <ellipse cx="26" cy="63" rx="6" ry="3.5" />
            <ellipse cx="103" cy="63" rx="6" ry="3.5" />
          </g>
          {curious ? (
            <ellipse cx="64" cy="67" rx="4" ry="5" fill="#252139" />
          ) : (
            <>
              <path d="M55 62q10 4 18 0c0 15-18 15-18 0" fill="#252139" />
              <path d="M58 70q6-6 12 0-6 6-12 0" fill="#f45e7d" />
            </>
          )}
        </g>
        {peeking ? (
          <g>
            <path d="M6 81h115v18H6z" fill="var(--ivory)" />
            {[0, 1].map((i) => (
              <g key={i} transform={"translate(" + (i ? 97 : 31) + " 82)"}>
                <g className="pal-paw">
                  <path
                    d="M-12 3C-16-15 14-15 12 1Q12 11 6 8Q2 14-3 9Q-13 13-12 3"
                    fill="#7a6be3"
                  />
                  <path
                    d="M-4 9v-6M5 8V3"
                    stroke="#5545b9"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                  />
                </g>
              </g>
            ))}
          </g>
        ) : null}
        {pose === "cheer" && (
          <path
            d="M107 3q0 13 12 14-11 1-12 13-1-12-12-13 11-2 12-14"
            fill="#9b55e5"
          />
        )}
      </g>
    </svg>
  );
}

export function ResultCompanion({ passed }: { passed: boolean }) {
  return (
    <Companion
      shape={passed ? "sun" : "loop"}
      pose={passed ? "cheer" : "hint"}
    />
  );
}
