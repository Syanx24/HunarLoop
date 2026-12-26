import type { RefObject } from "react";
import type { RoleState } from "@/lib/roleplay";
import { useMouth } from "./use-mouth";
import s from "./host-character.module.css";

type Props = {
  name: "Parthi" | "Sayan" | RoleState["partner"];
  audio?: RefObject<HTMLAudioElement | null>;
  waving?: boolean;
  speaking?: boolean;
  listening?: boolean;
  mood?: RoleState["mood"];
};

type Face = Pick<Props, "audio" | "speaking" | "waving"> & { skeptical: boolean };

const silent = { current: null };

// Local coordinates put the nose at (0, 0) on both faces.
function Expression({ audio, speaking = false, skeptical }: Face) {
  const { ref, d } = useMouth(audio ?? silent, speaking, skeptical);
  return (
    <>
      <g fill="#f58764" opacity=".22">
        <ellipse cx="-24" cy="4" rx="6" ry="3" />
        <ellipse cx="24" cy="4" rx="6" ry="3" />
      </g>
      <g className={s.eyes} fill="#34394b">
        <rect x="-21.5" y="-13.5" width="9.5" height="16" rx="4.75" />
        <rect x="12" y="-13.5" width="9.5" height="16" rx="4.75" />
      </g>
      <circle r="4.65" fill="#f9a071" />
      {skeptical && (
        <path d="M-22-19q5-4 11-2" stroke="#8d492c" strokeWidth="2.7" strokeLinecap="round" />
      )}
      <path ref={ref} className={s.mouth} d={d} fill="#34394b"
        stroke="#34394b" strokeWidth="4.6" strokeLinejoin="round" />
    </>
  );
}

function Parthi({ waving, ...face }: Face) {
  const hair = (
    <path fill="#9f5121" d="M20 64C20 37 40 14 70 14C99 14 117 33 120 64C124 81 144 111 98 109Q91 100 83 98H57Q49 100 42 109C-4 111 16 81 20 64Z" />
  );
  return (
    <g transform="translate(4 6)">
      {/* In the About portraits, keep the hand in front of the hair. */}
      {waving !== undefined && hair}
      <path fill="#8d503a" d="M48 147h18v11q0 8-8 8h-2q-8 0-8-8Zm26 0h18v11q0 8-8 8h-2q-8 0-8-8Z" />
      <g fill="#ffb477">
        <path d="M42 108C35 111 24 125 26 135C28 144 40 145 43 136L54 115Z" />
        <path fill="#ff8007" d="M36 114Q43 103 56 101L53 125Q43 125 36 114Z" />
        <g className={s.arm}>
          <path d="M98 108C105 111 116 125 114 135C112 144 100 145 97 136L86 115Z" />
          <path fill="#ff8007" d="M104 114Q97 103 84 101L87 125Q97 125 104 114Z" />
        </g>
      </g>
      <path fill="#f16216" d="M54 99Q46 113 37.5 147Q36.5 152 41 152H99Q103.5 152 102.5 147Q95 114 86 99Z" />
      <path fill="#ce481b" opacity=".2" d="M39 141Q70 151 101 141L102.5 147Q103.5 152 99 152H41Q36.5 152 37.5 147Z" />
      <path fill="#ff8405" d="M51 101C46 119 67 124 70 109C73 124 94 119 89 101Z" />
      <g className={s.head}>
        {waving === undefined && hair}
        <path fill="#f7ac75" d="M37 64C12 55 14 93 36 84ZM103 64C128 55 126 93 104 84Z" />
        <path fill="#ffc17e" d="M30 68C30 42 48 28 70 28S110 42 110 68Q110 105 70 105Q30 105 30 68Z" />
        <path fill="#9f5121" d="M27 49Q36 23 70 23Q104 23 113 49L109 62L107 53Q84 52 71 38Q57 54 33 54L31 62Z" />
        <path d="M33 54Q57 54 71 38Q84 52 107 53" stroke="#8d421b" strokeWidth="1.5" opacity=".35" />
        <g fill="#ff8305">
          <path d="M101 46C99 36 89 29 88 38C85 49 90 54 100 50Z" />
          <path d="M101 46C107 35 116 36 120 46C123 54 112 57 102 52Z" />
          <circle cx="102" cy="48" r="4.5" fill="#ed6c09" />
        </g>
        <g transform="translate(70 70.5)"><Expression {...face} /></g>
      </g>
    </g>
  );
}

function Sayan(face: Face) {
  const portrait = face.waving !== undefined;
  return (
    <g transform="translate(15 -3)">
      <path fill="#694544" d="M30 160H54V172Q54 175 51 175H32Q29 175 29 172ZM65 160H88L89 172Q89 175 86 175H67Q64 175 64 172Z" />
      <g fill="#ffc68c">
        <path d="M93 124Q111 139 107 149C104 157 91 157 88 148L81 135Z" />
        <path fill="#df750b" d="M80 114Q93 116 104 135Q95 142 86 144L77 127Z" />
        <g className={s.arm}>
          <path d="M25 124Q7 139 11 149C14 157 27 157 30 148L37 135Z" />
          {/* The rounded sleeve cap overlaps the shirt throughout the wave. */}
          <path fill="#df750b" d={portrait
            ? "M14 135Q19 126 27.5 118.5A10.2 10.2 0 0 1 44.5 129.5L32 144Q23 142 14 135Z"
            : "M38 114Q25 116 14 135Q23 142 32 144L41 127Z"} />
        </g>
      </g>
      <path fill="#df750b" d="M37 115L26 165H92L81 115Z" />
      <path d={portrait ? "M34 133L31.6 144M83 130L87 144" : "M35 130L31 144M83 130L87 144"}
        stroke="#bf5e11" strokeWidth="1.5" strokeLinecap="round" />
      <path fill="#b35114" d="M46 116C48 133 70 133 72 116Z" />
      <path fill="#294e50" d="M31 144H87L89 152H29Z" />
      <g className={s.head}>
        <path fill="#fcad78" d="M21 82C-12 52-3 100 20 97ZM97 82C130 52 121 100 98 97Z" />
        <path fill="#923c36" d="M14 61Q13 76 21 85H97Q106 76 104 61Z" />
        <path fill="#ffc68c" d="M18 89Q18 61 59 51Q100 61 100 89C100 109 83 121 59 121S18 109 18 89Z" />
        <path fill="#87562e" d="M24 52C31 21 85 17 94 52Z" />
        <path fill="#4c4541" d="M27 44H91L95 52H23Z" />
        <path fill="#f25532" d="M73 33C77 18 90 11 108 12C107 28 95 43 80 43Q70 43 73 33Z" />
        <path fill="#d7462d" opacity=".35" d="M76 42Q96 31 108 12C107 28 95 43 80 43Z" />
        <rect x="8" y="49" width="102" height="18" rx="9" fill="#87562e" />
        <path d="M16 66H102" stroke="#6c3e23" opacity=".5" strokeWidth="2" strokeLinecap="round" />
        <g transform="translate(59 86)"><Expression {...face} /></g>
      </g>
    </g>
  );
}

export function HostCharacter({ name, audio, speaking = false, listening = false, mood, waving }: Props) {
  const Character = name === "Sayan" || name === "Arjun" ? Sayan : Parthi;
  return (
    <svg viewBox="0 0 148 184" aria-hidden="true" focusable="false" fill="none"
      className={s.character} data-host={name} data-hat={Character === Sayan || undefined} data-speaking={speaking} data-waving={waving}
      data-listening={listening && !speaking} data-expression={mood}>
      <ellipse cx="74" cy="172" rx="39" ry="4.25" fill="#5b3723" opacity=".13" />
      <Character audio={audio} speaking={speaking} skeptical={mood === "skeptical"} waving={waving} />
    </svg>
  );
}
