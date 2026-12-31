export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 font-semibold tracking-tight text-ink">
      <svg
        width="26"
        height="26"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="2"
          y="2"
          width="24"
          height="24"
          rx="7"
          fill="var(--accent-primary)"
        />
        <path
          d="M8.5 19.5C10.5 13 13 16 15 11.5C16.2 8.8 18 8.5 19.5 8.5"
          stroke="var(--accent-foreground)"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <circle cx="8.5" cy="19.5" r="2" fill="var(--accent-foreground)" />
        <circle cx="19.5" cy="8.5" r="2.15" fill="var(--bg-canvas)" />
        <circle cx="19.5" cy="8.5" r="1.2" fill="var(--accent-route)" />
      </svg>
      {!compact && <span className="text-base">WorkSpace</span>}
    </span>
  );
}
