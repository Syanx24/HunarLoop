import Link from "next/link";

export function Brand() {
  return (
    <Link className="logo" href="/" aria-label="HunarLoop home">
      <svg
        viewBox="0 0 58 42"
        width="50"
        aria-hidden="true"
        fill="none"
        strokeWidth="6.5"
        strokeLinecap="round"
      >
        <path
          stroke="currentColor"
          d="M29 22C19 4 5 9 5 22s14 18 24 0 24-13 24 0c0 13-14 18-24 0Z"
        />
        <path stroke="var(--rust)" d="M17 33Q23 33 29 22Q36 10 42 11" />
      </svg>
      <span>HunarLoop</span>
    </Link>
  );
}
