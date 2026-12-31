export function BrandMark({ size = 22 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className="shrink-0"
    >
      <rect
        x="2"
        y="2"
        width="20"
        height="20"
        rx="3"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <rect x="6" y="7" width="8" height="3.5" fill="currentColor" />
      <rect x="10" y="13.5" width="8" height="3.5" fill="currentColor" />
    </svg>
  );
}
