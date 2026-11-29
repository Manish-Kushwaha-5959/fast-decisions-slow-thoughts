/**
 * Verification outcome definitions.
 *
 * verified     — independent verification passed
 * failed       — independent verification found failure
 * unverifiable — insufficient evidence to judge
 *
 * These three are NEVER merged. Unverifiable is neither success nor failure.
 */

export type VerificationOutcome = "verified" | "failed" | "unverifiable";

export const VERIFICATION_OUTCOMES: VerificationOutcome[] = [
  "verified",
  "failed",
  "unverifiable",
];

export const OUTCOME_LABELS: Record<VerificationOutcome, string> = {
  verified: "Verified",
  failed: "Failed",
  unverifiable: "Unverifiable",
};

export const OUTCOME_DESCRIPTIONS: Record<VerificationOutcome, string> = {
  verified: "Independent verification passed",
  failed: "Independent verification found failure",
  unverifiable: "Insufficient evidence to judge",
};

/** Hex colors for the three verification outcomes. */
export const OUTCOME_COLORS: Record<VerificationOutcome, string> = {
  verified: "#10b981", // green
  failed: "#ef4444", // red
  unverifiable: "#94a3b8", // slate/gray
};

/** Tailwind class fragments for outcome badges. */
export const OUTCOME_BG_CLASSES: Record<VerificationOutcome, string> = {
  verified: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
  failed: "bg-red-500/10 text-red-400 border-red-500/30",
  unverifiable: "bg-slate-500/10 text-slate-400 border-slate-500/30",
};

export function isVerificationOutcome(
  value: unknown
): value is VerificationOutcome {
  return value === "verified" || value === "failed" || value === "unverifiable";
}

export type ExecutionType = "mocked" | "live";

export const EXECUTION_TYPES: ExecutionType[] = ["mocked", "live"];
