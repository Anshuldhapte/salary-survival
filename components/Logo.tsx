// The Salary Survival logo: a gold rupee coin with a green "up" arrow (your money surviving
// the month), drawn in SVG so it is sharp at any size and needs no image file.

type Props = { size?: number; className?: string };

export default function Logo({ size = 96, className = "" }: Props) {
  return (
    <svg width={size} height={size} viewBox="0 0 96 96" role="img" aria-label="Salary Survival logo" className={className}>
      <defs>
        <linearGradient id="ss-coin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fde68a" />
          <stop offset="0.55" stopColor="#fbbf24" />
          <stop offset="1" stopColor="#f97316" />
        </linearGradient>
        <linearGradient id="ss-rim" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#c2410c" />
          <stop offset="1" stopColor="#f59e0b" />
        </linearGradient>
      </defs>
      {/* Coin: a darker rim, then the bright face */}
      <circle cx="44" cy="52" r="38" fill="url(#ss-rim)" />
      <circle cx="44" cy="49" r="35" fill="url(#ss-coin)" />
      <circle cx="44" cy="49" r="28" fill="none" stroke="#fff7d6" strokeOpacity="0.55" strokeWidth="2" />
      {/* Rupee sign */}
      <path
        d="M31 33h26M31 42h26M36 33c14 0 14 18 0 18h-4l18 17"
        fill="none"
        stroke="#7c2d12"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Growth arrow badge, top right */}
      <circle cx="74" cy="22" r="17" fill="#bef264" stroke="#1e1147" strokeWidth="4" />
      <path d="M66 28l8-9 8 9M74 19v13" fill="none" stroke="#1e1147" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
