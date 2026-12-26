import styles from "./brand.module.css";

export function LoopMark({ loading = false, width = 50 }: { loading?: boolean; width?: number }) {
  return (
    <svg
      className={loading ? styles.loading : styles.mark}
      viewBox="0 0 58 42"
      width={width}
      aria-hidden="true"
      fill="none"
      strokeWidth="6.5"
      strokeLinecap="round"
    >
      <path
        pathLength={1}
        stroke="var(--teal)"
        d="M53 22c0 13-14 18-24 0C19 4 5 9 5 22s14 18 24 0 24-13 24 0Z"
      />
      <path pathLength={1} stroke="var(--rust)" d="M17 33Q23 33 29 22Q36 10 42 11" />
    </svg>
  );
}

export function LoadingScreen({ label }: { label?: string }) {
  return (
    <main className={styles.screen} role="status" aria-label={label ?? "HunarLoop"}>
      <LoopMark loading width={88} />
      {label}
    </main>
  );
}
