type Shape = "purple" | "green" | "white";
type Props = { shape?: Shape; pose?: "peek" | "guide" | "hint" | "cheer" };

export function Companion({ shape = "purple", pose = "guide" }: Props) {
  const fur =
    shape === "purple" ? "#cbbafa" : shape === "green" ? "#d4edc5" : "#fffefa";
  const innerEar =
    shape === "purple" ? "#ad96e8" : shape === "green" ? "#a9cf91" : "#d8d8d8";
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
        {shape === "purple" && (
          <g fill="none" stroke="#211d19" strokeWidth="4" strokeLinecap="round">
            <path d="M48 20C40 10 42 1 50 2C61 3 59 14 53 20" />
            <path d="M79 20C82 8 91 1 98 7C103 12 98 19 92 20" />
          </g>
        )}
        {shape === "green" && (
          <g stroke="#211d19" strokeWidth="3.5">
            <path d="M49 21V10M80 21V9" />
            <circle cx="49" cy="7" r="6" fill={fur} />
            <circle cx="80" cy="6" r="6.5" fill={fur} />
          </g>
        )}
        <g
          fill="none"
          stroke="#211d19"
          strokeWidth="3.5"
          strokeLinecap="round"
        >
          <path d="M17 51L4 46M15 60L2 60M111 51l13-5m-11 14 13 1" />
        </g>
        <path
          d="M35 73Q64 84 93 73L87 94Q82 101 72 94Q65 102 58 95Q46 100 40 93Z"
          fill={fur}
          stroke="#211d19"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path
          d="M15 53Q10 38 13 23Q16 11 29 15L45 27Q64 18 82 27L100 15Q113 12 116 23Q119 39 113 54Q122 78 64 85Q7 78 15 53Z"
          fill={fur}
          stroke="#211d19"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path d="M19 23L39 30L22 43Z" fill={innerEar} />
        <path d="M109 23L89 30L106 43Z" fill={innerEar} />
        <g fill={innerEar} opacity=".55">
          <ellipse cx="51" cy="31" rx="4" ry="8" />
          <ellipse cx="64" cy="29" rx="4" ry="9" />
          <ellipse cx="77" cy="31" rx="4" ry="8" />
        </g>
        <g className="pal-face">
          <g className="pal-eyes">
            <ellipse cx="43" cy="52" rx="17" ry="20" fill="#08090b" />
            <ellipse cx="85" cy="52" rx="17" ry="20" fill="#08090b" />
            <ellipse
              className="pal-pupil"
              cx="37"
              cy="45"
              rx="6.5"
              ry="8"
              fill="#fff"
            />
            <ellipse
              className="pal-pupil"
              cx="79"
              cy="45"
              rx="6.5"
              ry="8"
              fill="#fff"
            />
            <circle className="pal-pupil" cx="51" cy="62" r="1.8" fill="#fff" />
            <circle className="pal-pupil" cx="93" cy="62" r="1.8" fill="#fff" />
          </g>
          <g fill="#f58eae">
            <ellipse cx="25" cy="65" rx="7" ry="4.5" />
            <ellipse cx="103" cy="65" rx="7" ry="4.5" />
          </g>
          {curious ? (
            <ellipse cx="64" cy="69" rx="4" ry="5" fill="#211d19" />
          ) : (
            <>
              <path
                d="M56 65Q64 70 72 65Q72 77 64 77Q56 77 56 65Z"
                fill="#211d19"
              />
              <path d="M60 73Q64 70 68 73Q64 79 60 73Z" fill="#f45e7d" />
            </>
          )}
        </g>
        {peeking && (
          <g>
            <path d="M6 81h115v18H6z" fill="var(--ivory)" />
            {[0, 1].map((i) => (
              <g key={i} transform={"translate(" + (i ? 97 : 31) + " 82)"}>
                <g className="pal-paw">
                  <path
                    d="M-12 3C-16-15 14-15 12 1Q12 11 6 8Q2 14-3 9Q-13 13-12 3"
                    fill={fur}
                    stroke="#211d19"
                    strokeWidth="2.5"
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
        )}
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
      shape={passed ? "purple" : "green"}
      pose={passed ? "cheer" : "hint"}
    />
  );
}
