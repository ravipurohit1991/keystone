import { createDarkTheme } from "@fluentui/react-components";
import type { BrandVariants, Theme } from "@fluentui/react-components";

const steel: BrandVariants = {
  10: "#020408",
  20: "#0B1522",
  30: "#102338",
  40: "#132E49",
  50: "#153A5B",
  60: "#17466D",
  70: "#175380",
  80: "#166093",
  90: "#146DA7",
  100: "#0F7BBB",
  110: "#2789C6",
  120: "#4B97CE",
  130: "#68A6D7",
  140: "#83B5DF",
  150: "#9DC5E8",
  160: "#B7D4F0",
};

const base = createDarkTheme(steel);

export const keystoneTheme: Theme = {
  ...base,
  colorNeutralBackground1: "#0E1727",
  colorNeutralBackground2: "#101B2E",
  colorNeutralBackground3: "#132036",
  colorNeutralStroke1: "#2A4263",
  colorNeutralStroke2: "#1E3149",
  colorNeutralForeground1: "#DCE7F7",
  colorNeutralForeground2: "#A9BCD8",
  colorNeutralForeground3: "#7E94B5",
};

/** Semantic palette for the structure canvas. */
export const palette = {
  ok: "#58C48A",
  warn: "#F0B443",
  danger: "#F1707B",
  steel: "#4B97CE",
  slabFill: "#16243C",
  foundationFill: "#101E33",
  stroke: "#2A4263",
  textPrimary: "#DCE7F7",
  textMuted: "#7E94B5",
  edgeCalm: "#3E5C82",
  edgeAbsorbed: "#5A6B85",
} as const;

export function stressColor(stress: number): string {
  if (stress >= 0.55) return palette.danger;
  if (stress >= 0.25) return palette.warn;
  return palette.ok;
}

export const statusColor: Record<string, string> = {
  holds: palette.ok,
  shifted: palette.warn,
  broken: palette.danger,
};
