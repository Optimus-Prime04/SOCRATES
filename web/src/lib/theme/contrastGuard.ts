import type { ThemePalette } from "@contracts/moduleSpec";

export const BASE_OBSIDIAN = "#0B0C0E";
export const BASE_SURFACE = "#141519";

export const CURATED_DISCIPLINE_PALETTES: Record<
  "physics" | "bio" | "electronics",
  ThemePalette
> = {
  physics: {
    accent_primary: "#06B6D4",
    accent_secondary: "#818CF8",
    emissive_glow: "#22D3EE",
    scene_bg_tint: "#071324",
    palette_rationale:
      "Electric cyan and luminous indigo tailored for classical mechanics & aerospace.",
  },
  bio: {
    accent_primary: "#14B8A6",
    accent_secondary: "#C084FC",
    emissive_glow: "#2DD4BF",
    scene_bg_tint: "#06181A",
    palette_rationale:
      "Bio-teal and catalytic violet tailored for molecular & biochemical mechanisms.",
  },
  electronics: {
    accent_primary: "#F59E0B",
    accent_secondary: "#60A5FA",
    emissive_glow: "#FBBF24",
    scene_bg_tint: "#0A1022",
    palette_rationale:
      "Solar amber and cobalt blue tailored for circuits, fields, and mathematical waves.",
  },
};

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [r, g, b];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) =>
    Math.min(255, Math.max(0, Math.round(n)))
      .toString(16)
      .padStart(2, "0")
      .toUpperCase();
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`;
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = l * 255;
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tn = t;
    if (tn < 0) tn += 1;
    if (tn > 1) tn -= 1;
    if (tn < 1 / 6) return p + (q - p) * 6 * tn;
    if (tn < 1 / 2) return q;
    if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    hue2rgb(p, q, h + 1 / 3) * 255,
    hue2rgb(p, q, h) * 255,
    hue2rgb(p, q, h - 1 / 3) * 255,
  ];
}

export function getDisciplineDefaultPalette(subject: string): ThemePalette {
  const lower = subject.toLowerCase();
  if (
    lower.includes("bio") ||
    lower.includes("chem") ||
    lower.includes("enzyme")
  ) {
    return CURATED_DISCIPLINE_PALETTES.bio;
  }
  if (
    lower.includes("elect") ||
    lower.includes("circuit") ||
    lower.includes("math")
  ) {
    return CURATED_DISCIPLINE_PALETTES.electronics;
  }
  return CURATED_DISCIPLINE_PALETTES.physics;
}

export function ensureWcagContrast(
  hex: string,
  minRatio = 4.5,
  fallbackHex = "#06B6D4",
): string {
  if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) return fallbackHex;
  if (
    contrastRatio(hex, BASE_SURFACE) >= minRatio &&
    contrastRatio(hex, BASE_OBSIDIAN) >= minRatio
  ) {
    return hex.toUpperCase();
  }

  const [r, g, b] = hexToRgb(hex);
  const [h, s, initialL] = rgbToHsl(r, g, b);
  let l = initialL;

  for (let i = 0; i < 30; i++) {
    l = Math.min(0.92, l + 0.03);
    const candidate = rgbToHex(...hslToRgb(h, Math.max(s, 0.55), l));
    if (
      contrastRatio(candidate, BASE_SURFACE) >= minRatio &&
      contrastRatio(candidate, BASE_OBSIDIAN) >= minRatio
    ) {
      return candidate;
    }
  }
  return fallbackHex;
}

export function ensureDarkSceneTint(hex: string, fallbackHex: string): string {
  if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) return fallbackHex;
  if (relativeLuminance(hex) <= 0.035) {
    return hex.toUpperCase();
  }
  const [r, g, b] = hexToRgb(hex);
  const [h, s] = rgbToHsl(r, g, b);
  const darkened = rgbToHex(...hslToRgb(h, Math.min(s, 0.72), 0.09));
  return relativeLuminance(darkened) <= 0.035 ? darkened : fallbackHex;
}

export interface GuardedThemeResult {
  palette: ThemePalette;
  adjusted_fields: string[];
}

export function guardThemePalette(
  palette: ThemePalette,
  subject: string,
): GuardedThemeResult {
  const defaults = getDisciplineDefaultPalette(subject);
  const adjusted: string[] = [];

  const accentPrimary = ensureWcagContrast(
    palette.accent_primary,
    4.5,
    defaults.accent_primary,
  );
  if (accentPrimary !== palette.accent_primary.toUpperCase()) {
    adjusted.push("accent_primary");
  }

  const accentSecondary = ensureWcagContrast(
    palette.accent_secondary,
    4.5,
    defaults.accent_secondary,
  );
  if (accentSecondary !== palette.accent_secondary.toUpperCase()) {
    adjusted.push("accent_secondary");
  }

  const emissiveGlow = ensureWcagContrast(
    palette.emissive_glow,
    4.5,
    defaults.emissive_glow,
  );
  if (emissiveGlow !== palette.emissive_glow.toUpperCase()) {
    adjusted.push("emissive_glow");
  }

  const sceneBgTint = ensureDarkSceneTint(
    palette.scene_bg_tint,
    defaults.scene_bg_tint,
  );
  if (sceneBgTint !== palette.scene_bg_tint.toUpperCase()) {
    adjusted.push("scene_bg_tint");
  }

  return {
    palette: {
      accent_primary: accentPrimary,
      accent_secondary: accentSecondary,
      emissive_glow: emissiveGlow,
      scene_bg_tint: sceneBgTint,
      palette_rationale: palette.palette_rationale,
    },
    adjusted_fields: adjusted,
  };
}
