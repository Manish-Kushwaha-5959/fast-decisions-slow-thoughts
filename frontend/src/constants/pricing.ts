/**
 * Reference pricing — informational only.
 *
 * These figures mirror config/pricing.py and are shown in the UI for context.
 * They are NOT used for billing. Estimated cost = reference pricing × recorded tokens.
 */

export interface PricingRate {
  inputPerMillion: number;
  outputPerMillion: number;
  unit: string;
  source: string;
}

export const PRICING: Record<string, PricingRate> = {
  groq: {
    inputPerMillion: 0.15,
    outputPerMillion: 0.6,
    unit: "USD / 1M tokens",
    source: "Groq GPT-OSS 120B",
  },
  jev: {
    inputPerMillion: 0.042,
    outputPerMillion: 0.0,
    unit: "USD / 1M tokens",
    source: "Jev 1.14.0",
  },
};

export const PRICING_VERSION = "2026-11-16-v1";
