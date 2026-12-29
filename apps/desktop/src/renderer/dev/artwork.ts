/**
 * Made-up SVG landscape artwork for the development stand-in only.
 * Tree-shaken out of production builds via import.meta.env.DEV.
 */

export type ArtVariant =
  | "fjord"
  | "harbor"
  | "road"
  | "ridge"
  | "campfire"
  | "aurora"
  | "beach"
  | "map";

interface Palette {
  readonly skyTop: string;
  readonly skyBottom: string;
  readonly farPeak: string;
  readonly nearPeak: string;
  readonly water: string;
  readonly accent: string;
}

const PALETTES: Record<ArtVariant, Palette> = {
  fjord: {
    skyTop: "#1a2f44",
    skyBottom: "#5d87a4",
    farPeak: "#243b4f",
    nearPeak: "#13222e",
    water: "#173c4f",
    accent: "#e39d48",
  },
  harbor: {
    skyTop: "#24303e",
    skyBottom: "#677c8d",
    farPeak: "#2e3947",
    nearPeak: "#1a222b",
    water: "#1b3342",
    accent: "#b93d35",
  },
  road: {
    skyTop: "#263344",
    skyBottom: "#748ca0",
    farPeak: "#314152",
    nearPeak: "#19212a",
    water: "#252c35",
    accent: "#d9b37c",
  },
  ridge: {
    skyTop: "#1c334a",
    skyBottom: "#7ca2ba",
    farPeak: "#29445b",
    nearPeak: "#162634",
    water: "#1f5a73",
    accent: "#eab308",
  },
  campfire: {
    skyTop: "#161a2b",
    skyBottom: "#452d36",
    farPeak: "#201a28",
    nearPeak: "#110f16",
    water: "#1d1418",
    accent: "#f28538",
  },
  aurora: {
    skyTop: "#0a1721",
    skyBottom: "#173840",
    farPeak: "#0d1f26",
    nearPeak: "#071015",
    water: "#0a1c24",
    accent: "#4ade80",
  },
  beach: {
    skyTop: "#274157",
    skyBottom: "#8bb0c4",
    farPeak: "#35536b",
    nearPeak: "#223747",
    water: "#2c6d82",
    accent: "#d9d2c5",
  },
  map: {
    skyTop: "#17202b",
    skyBottom: "#1d2936",
    farPeak: "#263547",
    nearPeak: "#131b24",
    water: "#192633",
    accent: "#eb6534",
  },
};

export function createScenicSvgUrl(seed: number, variant: ArtVariant): string {
  const p = PALETTES[variant];
  const s = Math.abs(seed);
  const sunX = 52 + ((s * 37) % 210);
  const sunY = 34 + ((s * 19) % 34);
  const peakA = 78 + ((s * 13) % 28);
  const peakB = 62 + ((s * 17) % 32);
  const peakC = 86 + ((s * 11) % 22);

  const detail =
    variant === "aurora"
      ? `<path d="M0 58 Q80 14 160 52 T320 34 L320 82 Q230 60 150 92 T0 76 Z" fill="${p.accent}" opacity="0.42"/><path d="M0 72 Q96 34 190 66 T320 50 L320 96 Q210 80 120 104 T0 88 Z" fill="${p.accent}" opacity="0.24"/>`
      : variant === "harbor"
        ? `<rect x="74" y="102" width="38" height="22" rx="2" fill="${p.accent}"/><polygon points="70,102 93,88 116,102" fill="#2d1d1c"/><rect x="122" y="106" width="32" height="18" rx="2" fill="${p.accent}"/><polygon points="118,106 138,94 158,106" fill="#2d1d1c"/>`
        : variant === "campfire"
          ? `<circle cx="160" cy="134" r="24" fill="${p.accent}" opacity="0.28"/><circle cx="160" cy="134" r="11" fill="${p.accent}" opacity="0.88"/><circle cx="160" cy="132" r="5" fill="#fde68a"/>`
          : variant === "ridge"
            ? `<circle cx="${sunX}" cy="${sunY}" r="18" fill="#f7c882" opacity="0.68"/><rect x="116" y="106" width="12" height="24" rx="4" fill="${p.accent}"/><circle cx="122" cy="99" r="5" fill="#1e293b"/>`
            : variant === "map"
              ? `<path d="M40 130 Q110 100 155 76 T276 48" fill="none" stroke="${p.accent}" stroke-width="4" stroke-linecap="round" stroke-dasharray="8 6"/><circle cx="40" cy="130" r="6" fill="#f5f5f5"/><circle cx="155" cy="76" r="6" fill="#f5f5f5"/><circle cx="276" cy="48" r="7" fill="${p.accent}"/>`
              : `<circle cx="${sunX}" cy="${sunY}" r="16" fill="${p.accent}" opacity="0.72"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${p.skyTop}"/><stop offset="100%" stop-color="${p.skyBottom}"/></linearGradient></defs><rect width="320" height="180" fill="url(#g)"/><path d="M0 180 L0 116 L68 ${peakA} L148 118 L224 ${peakB} L320 104 L320 180 Z" fill="${p.farPeak}" opacity="0.9"/><path d="M0 180 L0 134 L94 ${peakC} L188 136 L266 96 L320 124 L320 180 Z" fill="${p.nearPeak}" opacity="0.92"/><rect y="138" width="320" height="42" fill="${p.water}" opacity="0.78"/>${detail}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
