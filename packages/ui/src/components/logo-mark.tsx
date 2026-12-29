export interface LogoMarkProps {
  readonly size?: number;
  readonly className?: string;
}

/** The magpie with a tail of clips. Shown next to the name or a heading, so it has no label. */
export function LogoMark({ size = 48, className }: LogoMarkProps) {
  return (
    <svg viewBox="0 0 128 128" width={size} height={size} className={className} aria-hidden="true">
      <path
        className="fill-ink"
        d="M48.58,80.47l-10.36,-19.04c13.9,-16.56 19.61,-35.29 33.5,-51.85c7.55,-8.99 20.96,-10.17 29.95,-2.62c1.74,1.46 3.18,3.13 4.33,4.96l22,13.88l-1.44,2.98l-17.16,4.47c-0.49,2.21 -1.22,4.45 -2.23,6.66c-13.54,-5.21 -29.47,-1.57 -39.32,10.17c-6.8,8.1 -9.29,18.39 -7.73,28.07c-3.93,0.85 -7.82,1.6 -11.54,2.33zM95.66,22.61c2,0 3.61,-1.62 3.61,-3.61c0,-2 -1.62,-3.61 -3.61,-3.61c-2,0 -3.61,1.62 -3.61,3.61c0,2 1.62,3.61 3.61,3.61z"
      />
      <path
        className="fill-muted"
        d="M70.88,52.62c8.82,-10.51 23.14,-13.7 35.23,-8.87c-4.34,21.28 -23.15,29 -42.12,33.51c-1.31,-8.51 0.92,-17.53 6.89,-24.64z"
      />
      <path className="fill-ink" d="M35.67,64.46l-12.97,15.46l10.36,19.04l12.97,-15.46z" />
      <path className="fill-change" d="M20.15,82.96l-10.65,12.7l10.36,19.04l10.65,-12.7z" />
      <path className="fill-ink" d="M6.95,98.69l-6.95,8.28l10.36,19.04l6.95,-8.28z" />
    </svg>
  );
}
