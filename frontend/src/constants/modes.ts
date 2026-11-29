/**
 * Mode definitions, names, and colors.
 *
 * Mode A: LLM-only       (blue)
 * Mode B: LLM + Jev      (orange)
 * Mode C: Hybrid + escalation (aqua)
 */

export type Mode = "A" | "B" | "C";

export const MODES: Mode[] = ["A", "B", "C"];

export const MODE_NAMES: Record<Mode, string> = {
  A: "LLM-only",
  B: "LLM + Jev hybrid",
  C: "Hybrid with escalation",
};

export const MODE_SHORT_NAMES: Record<Mode, string> = {
  A: "Mode A",
  B: "Mode B",
  C: "Mode C",
};

/** Hex colors used consistently across charts and badges. */
export const MODE_COLORS: Record<Mode, string> = {
  A: "#3b82f6", // blue
  B: "#f97316", // orange
  C: "#06b6d4", // aqua
};

/** Tailwind class fragments for mode accents. */
export const MODE_BG_CLASSES: Record<Mode, string> = {
  A: "bg-blue-500/10 text-blue-400 border-blue-500/30",
  B: "bg-orange-500/10 text-orange-400 border-orange-500/30",
  C: "bg-cyan-500/10 text-cyan-400 border-cyan-500/30",
};

export function isMode(value: unknown): value is Mode {
  return value === "A" || value === "B" || value === "C";
}
