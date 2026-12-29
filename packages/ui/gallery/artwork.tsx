/**
 * Generated CSS/SVG placeholder artwork for the gallery.
 * Zero personal photos or external assets.
 */

const PALETTES = [
  { sky: "#1f354d", horizon: "#567892", ridge: "#142230", accent: "#d99252" },
  { sky: "#1e2e3d", horizon: "#3c5f70", ridge: "#111c24", accent: "#c75d45" },
  { sky: "#2d2842", horizon: "#8a5a44", ridge: "#1b1626", accent: "#e8a55a" },
  { sky: "#12262e", horizon: "#24545c", ridge: "#0b171c", accent: "#50c492" },
  { sky: "#2b303a", horizon: "#5a6375", ridge: "#171a20", accent: "#9fb1c7" },
  { sky: "#2a2028", horizon: "#6b3e42", ridge: "#181116", accent: "#e07b4f" },
] as const;

export function SceneArt({
  seed,
  variant = "landscape",
}: {
  readonly seed: number;
  readonly variant?: "landscape" | "aurora" | "coast" | "campfire";
}) {
  const palette = PALETTES[Math.abs(seed) % PALETTES.length] ?? PALETTES[0];
  const sunX = 24 + ((seed * 19) % 52);
  const sunY = 22 + ((seed * 13) % 24);
  const peakA = 42 + ((seed * 11) % 18);
  const peakB = 34 + ((seed * 7) % 20);

  return (
    <svg
      viewBox="0 0 160 100"
      preserveAspectRatio="xMidYMid slice"
      width="100%"
      height="100%"
      aria-hidden="true"
      style={{ display: "block", width: "100%", height: "100%" }}
    >
      <defs>
        <linearGradient id={`sky-${seed}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={palette.sky} />
          <stop offset="100%" stopColor={palette.horizon} />
        </linearGradient>
      </defs>
      <rect width="160" height="100" fill={`url(#sky-${seed})`} />
      {variant === "aurora" ? (
        <path
          d="M0 36 Q42 12 84 32 T160 24 L160 54 Q112 40 68 58 T0 48 Z"
          fill={palette.accent}
          opacity="0.38"
        />
      ) : (
        <circle
          cx={sunX}
          cy={sunY}
          r={variant === "campfire" ? 10 : 12}
          fill={palette.accent}
          opacity="0.72"
        />
      )}
      <path
        d={`M0 100 L0 64 L44 ${peakA} L88 68 L126 ${peakB} L160 58 L160 100 Z`}
        fill={palette.ridge}
        opacity="0.88"
      />
      {variant === "coast" ? (
        <path d="M0 78 Q48 70 96 80 T160 76 L160 100 L0 100 Z" fill="#183242" opacity="0.82" />
      ) : null}
    </svg>
  );
}

export function generateWaveform(seed: number, bars: number): Array<number> {
  return Array.from({ length: bars }, (_, idx) => {
    const wave = Math.abs(Math.sin((idx + 1) * 0.48 + seed * 1.7) * Math.cos((idx + 3) * 0.19));
    return Math.max(0.18, Math.min(0.96, wave * 0.92 + 0.12));
  });
}
