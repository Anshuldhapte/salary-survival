// The Salary Survival logo, drawn by hand in SVG (no image files, sharp at any size).
//
// The idea: a gold rupee coin (your SALARY) held up by a lifebuoy ring (SURVIVAL).
// Depth comes from the classic game-logo recipe: a darker copy of each shape pushed down
// (extrusion), a thick navy outline, a gradient face, and a soft white highlight on top.
//
// <LogoMark />  the round symbol on its own (app icon, small places)
// <Logo />      the full lockup: symbol above the 3D "SALARY SURVIVAL" wordmark

import { useId } from "react";

const NAVY = "#1e1147"; // outline colour, the darkest violet of the game's palette

/** The rupee sign as a stroke path, so it looks the same with or without our fonts loaded. */
const RUPEE = "M84 80h34M84 93h34M90 80c20 0 20 26 0 26h-6l30 29";

type MarkProps = { size?: number; className?: string; title?: string };

export function LogoMark({ size = 96, className = "", title = "Salary Survival" }: MarkProps) {
  const id = useId().replace(/:/g, "");
  const g = (n: string) => `${id}-${n}`;
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" role="img" aria-label={title} className={className}>
      <defs>
        <linearGradient id={g("ring")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff6fa5" />
          <stop offset="1" stopColor="#e11d74" />
        </linearGradient>
        <linearGradient id={g("band")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#e4dcff" />
        </linearGradient>
        <radialGradient id={g("coin")} cx="0.38" cy="0.32" r="0.75">
          <stop offset="0" stopColor="#fff6c4" />
          <stop offset="0.45" stopColor="#fcd34d" />
          <stop offset="1" stopColor="#f59e0b" />
        </radialGradient>
        <linearGradient id={g("edge")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d97706" />
          <stop offset="1" stopColor="#9a3412" />
        </linearGradient>
        <radialGradient id={g("glow")} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fbbf24" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fbbf24" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Warm glow behind everything, so it pops on the violet background */}
      <circle cx="100" cy="104" r="98" fill={`url(#${g("glow")})`} />

      {/* ---- Lifebuoy ---- */}
      {/* Extrusion: the ring's dark underside, pushed down */}
      <circle cx="100" cy="113" r="72" fill="none" stroke="#7a1240" strokeWidth="34" />
      {/* Navy outline (drawn a little wider than the ring) */}
      <circle cx="100" cy="102" r="72" fill="none" stroke={NAVY} strokeWidth="42" />
      <circle cx="100" cy="113" r="72" fill="none" stroke={NAVY} strokeWidth="42" />
      <circle cx="100" cy="110" r="72" fill="none" stroke="#9d174d" strokeWidth="32" />
      {/* Pink ring face */}
      <circle cx="100" cy="102" r="72" fill="none" stroke={`url(#${g("ring")})`} strokeWidth="32" />
      {/* Four white bands (dash = band length, gap = space between) */}
      <circle
        cx="100"
        cy="102"
        r="72"
        fill="none"
        stroke={`url(#${g("band")})`}
        strokeWidth="32"
        strokeDasharray="36 77.1"
        strokeDashoffset="18"
        transform="rotate(45 100 102)"
      />
      {/* Rope: a thin dashed line around the outside */}
      <circle cx="100" cy="102" r="89" fill="none" stroke="#fff3d6" strokeWidth="3" strokeDasharray="7 6" strokeLinecap="round" opacity="0.85" />
      {/* Shine along the top of the ring */}
      <path d="M48 66a66 66 0 0 1 104 0" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="6" strokeLinecap="round" />

      {/* ---- Coin ---- */}
      {/* Coin edge (its thickness), then navy outline, then the face */}
      <circle cx="100" cy="110" r="47" fill={NAVY} />
      <circle cx="100" cy="108" r="44" fill={`url(#${g("edge")})`} />
      <circle cx="100" cy="101" r="47" fill={NAVY} />
      <circle cx="100" cy="100" r="43" fill={`url(#${g("coin")})`} />
      {/* Raised inner rim */}
      <circle cx="100" cy="100" r="35" fill="none" stroke="#b45309" strokeOpacity="0.45" strokeWidth="2.5" />
      <circle cx="100" cy="101" r="35" fill="none" stroke="#fff7d0" strokeOpacity="0.7" strokeWidth="1.5" />
      {/* Embossed rupee: a light copy below, the dark sign on top */}
      <g transform="translate(-1 -8)">
        <path d={RUPEE} fill="none" stroke="#fff4c2" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" transform="translate(1.5 2)" />
        <path d={RUPEE} fill="none" stroke="#92400e" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      {/* Glossy highlight on the coin */}
      <path d="M66 92a36 36 0 0 1 28-28" fill="none" stroke="#fff" strokeOpacity="0.75" strokeWidth="5" strokeLinecap="round" />

      {/* ---- Sparkles ---- */}
      <path d="M168 34l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="#bef264" stroke={NAVY} strokeWidth="3" strokeLinejoin="round" />
      <path d="M30 150l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#fff" stroke={NAVY} strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
}

type WordProps = { width?: number; className?: string };

/** "SALARY / SURVIVAL" in chunky 3D game letters. Both lines are stretched to one width. */
export function Wordmark({ width = 300, className = "" }: WordProps) {
  const id = useId().replace(/:/g, "");
  const g = (n: string) => `${id}-${n}`;
  const font = "var(--font-display), 'Arial Black', sans-serif";
  const W = 320; // drawing width; both lines fill it exactly
  const line = (text: string, y: number, size: number, face: string) => (
    <g>
      {/* Extrusion: several dark copies stepping down and right */}
      {[12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((d) => (
        <text
          key={d}
          x={W / 2 + d * 0.5}
          y={y + d}
          textAnchor="middle"
          textLength={W - 20}
          lengthAdjust="spacingAndGlyphs"
          fontFamily={font}
          fontWeight={700}
          fontSize={size}
          fill={d > 9 ? NAVY : "#3b1f7a"}
          stroke={d > 9 ? NAVY : "#3b1f7a"}
          strokeWidth="15"
          strokeLinejoin="round"
        >
          {text}
        </text>
      ))}
      {/* Face: navy outline under a gradient fill */}
      <text
        x={W / 2}
        y={y}
        textAnchor="middle"
        textLength={W - 20}
        lengthAdjust="spacingAndGlyphs"
        fontFamily={font}
        fontWeight={700}
        fontSize={size}
        fill={`url(#${g(face)})`}
        stroke={NAVY}
        strokeWidth="13"
        strokeLinejoin="round"
        paintOrder="stroke"
      >
        {text}
      </text>
      {/* Top highlight: the same letters, clipped to their upper third, in white */}
      <text
        x={W / 2}
        y={y}
        textAnchor="middle"
        textLength={W - 20}
        lengthAdjust="spacingAndGlyphs"
        fontFamily={font}
        fontWeight={700}
        fontSize={size}
        fill="#fff"
        opacity="0.45"
        clipPath={`url(#${g("top-" + face)})`}
      >
        {text}
      </text>
    </g>
  );
  return (
    <svg width={width} viewBox="0 0 320 180" role="img" aria-label="Salary Survival" className={className}>
      <defs>
        <linearGradient id={g("gold")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff1a8" />
          <stop offset="0.5" stopColor="#fbbf24" />
          <stop offset="1" stopColor="#f97316" />
        </linearGradient>
        <linearGradient id={g("lime")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f0ffb8" />
          <stop offset="0.5" stopColor="#a3e635" />
          <stop offset="1" stopColor="#10b981" />
        </linearGradient>
        <clipPath id={g("top-gold")}>
          <rect x="0" y="0" width="320" height="42" />
        </clipPath>
        <clipPath id={g("top-lime")}>
          <rect x="0" y="0" width="320" height="112" />
        </clipPath>
      </defs>
      {/* A slight upward tilt gives the lockup energy, like a stamped game title */}
      <g transform="rotate(-4 160 85)">
        {line("SALARY", 68, 72, "gold")}
        {line("SURVIVAL", 142, 64, "lime")}
      </g>
    </svg>
  );
}

/** The full logo: the symbol sitting on top of the wordmark. */
export default function Logo({ width = 300, className = "" }: WordProps) {
  return (
    <div className={`flex flex-col items-center ${className}`} style={{ width }}>
      <LogoMark size={width * 0.62} className="relative z-10 -mb-[7%]" />
      <Wordmark width={width} />
    </div>
  );
}
