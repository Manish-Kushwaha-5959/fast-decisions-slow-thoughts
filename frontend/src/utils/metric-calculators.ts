/**
 * Metric calculation helpers.
 * Mirrors the backend metrics.py exactly.
 * Any changes must be reflected in both places.
 */

import type { NormalizedRecord } from "../types/api";
import { safeInteger, safeFloat } from "./formatters";

/**
 * Count verification outcomes from records.
 * Returns { verified, failed, unverifiable } counts.
 */
export function countVerificationOutcomes(records: NormalizedRecord[]): {
  verified: number;
  failed: number;
  unverifiable: number;
} {
  const counts = { verified: 0, failed: 0, unverifiable: 0 };
  for (const r of records) {
    if (r.outcome === "verified") counts.verified++;
    else if (r.outcome === "failed") counts.failed++;
    else if (r.outcome === "unverifiable") counts.unverifiable++;
  }
  return counts;
}

/**
 * Calculate mode success rates.
 * Verified success rate = verified_successes / run_count (primary research metric)
 * Agent-reported success rate = agent_reported_successes / run_count
 */
export function calculateModeSuccessRates(records: NormalizedRecord[]): {
  verified_success_rate: number | null;
  agent_reported_success_rate: number | null;
  verified_successes: number;
  agent_reported_successes: number;
  run_count: number;
} {
  const run_count = records.length;
  if (run_count === 0) {
    return {
      verified_success_rate: null,
      agent_reported_success_rate: null,
      verified_successes: 0,
      agent_reported_successes: 0,
      run_count: 0,
    };
  }

  let verified_successes = 0;
  let agent_reported_successes = 0;

  for (const r of records) {
    if (r.outcome === "verified") verified_successes++;
    if (r.agent_reported_success === true) agent_reported_successes++;
  }

  return {
    verified_success_rate: verified_successes / run_count,
    agent_reported_success_rate: agent_reported_successes / run_count,
    verified_successes,
    agent_reported_successes,
    run_count,
  };
}

/**
 * Calculate latency statistics.
 * Excludes null/undefined values from calculations.
 */
export function calculateLatencyStats(
  records: NormalizedRecord[],
  field: "llm_latency_seconds" | "jev_latency_seconds" | "tool_latency_seconds" | "total_latency_seconds"
): { mean: number | null; median: number | null; min: number | null; max: number | null } {
  const values: number[] = [];
  for (const r of records) {
    const v = safeFloat(r[field]);
    if (v !== null) values.push(v);
  }
  if (values.length === 0) {
    return { mean: null, median: null, min: null, max: null };
  }
  values.sort((a, b) => a - b);
  const sum = values.reduce((a, b) => a + b, 0);
  return {
    mean: sum / values.length,
    median: values[Math.floor(values.length / 2)],
    min: values[0],
    max: values[values.length - 1],
  };
}

/**
 * Calculate token means.
 * Only includes non-null values in the mean.
 */
export function calculateTokenMeans(records: NormalizedRecord[]): {
  llm_mean: number | null;
  jev_mean: number | null;
  combined_mean: number | null;
} {
  let llm_sum = 0;
  let llm_count = 0;
  let jev_sum = 0;
  let jev_count = 0;
  let combined_sum = 0;
  let combined_count = 0;

  for (const r of records) {
    const llm = safeInteger(r.llm_total_tokens);
    if (llm !== null) {
      llm_sum += llm;
      llm_count++;
    }
    const jev = safeInteger(r.jev_total_tokens);
    if (jev !== null) {
      jev_sum += jev;
      jev_count++;
    }
    const combined = safeInteger(r.combined_tokens);
    if (combined !== null) {
      combined_sum += combined;
      combined_count++;
    }
  }

  return {
    llm_mean: llm_count > 0 ? llm_sum / llm_count : null,
    jev_mean: jev_count > 0 ? jev_sum / jev_count : null,
    combined_mean: combined_count > 0 ? combined_sum / combined_count : null,
  };
}

/**
 * Calculate escalation statistics.
 * Returns integer counts (0 when no escalations).
 */
export function calculateEscalationStats(records: NormalizedRecord[]): {
  total_escalations: number;
  tool_selection_escalations: number;
  completion_escalations: number;
  escalation_succeeded: number;
} {
  let total_escalations = 0;
  let tool_selection_escalations = 0;
  let completion_escalations = 0;
  let escalation_succeeded = 0;

  for (const r of records) {
    const esc = safeInteger(r.escalation_count);
    if (esc !== null) total_escalations += esc;

    const toolSel = safeInteger(r.tool_selection_escalations);
    if (toolSel !== null) tool_selection_escalations += toolSel;

    const completion = safeInteger(r.completion_escalations);
    if (completion !== null) completion_escalations += completion;

    const succeeded = safeInteger(r.escalation_succeeded_count);
    if (succeeded !== null) escalation_succeeded += succeeded;
  }

  return {
    total_escalations,
    tool_selection_escalations,
    completion_escalations,
    escalation_succeeded,
  };
}

/**
 * Calculate cost aggregates from records with cost data.
 * Returns sums of estimated costs; null when no cost data exists.
 * Matches backend get_cost_data behavior exactly.
 */
export function calculateCostAggregates(records: NormalizedRecord[]): {
  has_cost_data: boolean;
  total_estimated_cost: number | null;
  groq_estimated_cost: number | null;
  jev_estimated_cost: number | null;
} {
  let total_estimated = 0;
  let groq_estimated = 0;
  let jev_estimated = 0;
  let has_any = false;

  for (const r of records) {
    if (r.mode_cost?.has_cost_data) {
      has_any = true;
      const total = safeFloat(r.mode_cost.total_estimated_cost);
      if (total !== null) total_estimated += total;
      const groq = safeFloat(r.mode_cost.groq_estimated_cost);
      if (groq !== null) groq_estimated += groq;
      const jev = safeFloat(r.mode_cost.jev_estimated_cost);
      if (jev !== null) jev_estimated += jev;
    }
  }

  return {
    has_cost_data: has_any,
    total_estimated_cost: has_any ? total_estimated : null,
    groq_estimated_cost: has_any ? groq_estimated : null,
    jev_estimated_cost: has_any ? jev_estimated : null,
  };
}

/**
 * Build the default aggregate object for modes with zero records.
 * This mirrors backend compute_mode_aggregates behavior for empty mode sets.
 */
function buildDefaultModeAggregate(mode: "A" | "B" | "C"): {
  mode: "A" | "B" | "C";
  run_count: number;
  verified_successes: number;
  verified_failures: number;
  unverifiable: number;
  agent_reported_successes: number;
  verified_success_rate: number | null;
  agent_reported_success_rate: number | null;
  latency_mean: number | null;
  latency_median: number | null;
  latency_min: number | null;
  latency_max: number | null;
  combined_tokens_mean: number | null;
  llm_tokens_mean: number | null;
  jev_tokens_mean: number | null;
  combined_tokens_total: number | null;
  escalation_count: number | null;
  tool_selection_escalations: number | null;
  completion_escalations: number | null;
  escalation_succeeded: number | null;
  has_cost_data: boolean;
  groq_estimated_cost: number | null;
  jev_estimated_cost: number | null;
  total_estimated_cost: number | null;
  groq_actual_cost: number | null;
  total_actual_cost: number | null;
  avg_cost_per_task: number | null;
  pricing_version: string | null;
  usage_methods: string[] | null;
} {
  return {
    mode,
    run_count: 0,
    verified_successes: 0,
    verified_failures: 0,
    unverifiable: 0,
    agent_reported_successes: 0,
    verified_success_rate: null,
    agent_reported_success_rate: null,
    latency_mean: null,
    latency_median: null,
    latency_min: null,
    latency_max: null,
    combined_tokens_mean: null,
    llm_tokens_mean: null,
    jev_tokens_mean: null,
    combined_tokens_total: null,
    escalation_count: null,
    tool_selection_escalations: null,
    completion_escalations: null,
    escalation_succeeded: null,
    has_cost_data: false,
    groq_estimated_cost: null,
    jev_estimated_cost: null,
    total_estimated_cost: null,
    groq_actual_cost: null,
    total_actual_cost: null,
    avg_cost_per_task: null,
    pricing_version: null,
    usage_methods: null,
  };
}

/**
 * Group records by mode and calculate per-mode aggregates.
 * Mirrors backend compute_mode_aggregates exactly.
 */
export function computeModeAggregates(
  records: NormalizedRecord[],
  mode: "A" | "B" | "C"
): {
  mode: "A" | "B" | "C";
  run_count: number;
  verified_successes: number;
  verified_failures: number;
  unverifiable: number;
  agent_reported_successes: number;
  verified_success_rate: number | null;
  agent_reported_success_rate: number | null;
  latency_mean: number | null;
  latency_median: number | null;
  latency_min: number | null;
  latency_max: number | null;
  combined_tokens_mean: number | null;
  llm_tokens_mean: number | null;
  jev_tokens_mean: number | null;
  combined_tokens_total: number | null;
  escalation_count: number | null;
  tool_selection_escalations: number | null;
  completion_escalations: number | null;
  escalation_succeeded: number | null;
  has_cost_data: boolean;
  groq_estimated_cost: number | null;
  jev_estimated_cost: number | null;
  total_estimated_cost: number | null;
  groq_actual_cost: number | null;
  total_actual_cost: number | null;
  avg_cost_per_task: number | null;
  pricing_version: string | null;
  usage_methods: string[] | null;
} {
  const modeRecords = records.filter((r) => r.mode === mode);
  const run_count = modeRecords.length;

  if (run_count === 0) {
    return buildDefaultModeAggregate(mode);
  }

  const verification = countVerificationOutcomes(modeRecords);
  const successRates = calculateModeSuccessRates(modeRecords);
  const latency = calculateLatencyStats(modeRecords, "total_latency_seconds");
  const tokens = calculateTokenMeans(modeRecords);
  const escalation = calculateEscalationStats(modeRecords);
  const cost = calculateCostAggregates(modeRecords);

  // Combined tokens total
  let combined_total = 0;
  for (const r of modeRecords) {
    const c = safeInteger(r.combined_tokens);
    if (c !== null) combined_total += c;
  }

  // Cost detail aggregation: actual costs and pricing info
  let groq_actual = 0;
  let total_actual = 0;
  let has_actual = false;
  let pricing_version: string | null = null;
  const usage_methods = new Set<string>();

  for (const r of modeRecords) {
    if (r.mode_cost?.has_cost_data) {
      const ga = safeFloat(r.mode_cost.groq_actual_cost);
      if (ga !== null) {
        groq_actual += ga;
        has_actual = true;
      }
      const ta = safeFloat(r.mode_cost.total_actual_cost);
      if (ta !== null) {
        total_actual += ta;
        has_actual = true
      }
      if (r.mode_cost.pricing_version) usage_methods.add(r.mode_cost.pricing_version);
      if (r.mode_cost.usage_measurement_method) usage_methods.add(r.mode_cost.usage_measurement_method);
    }
  }

  return {
    mode,
    run_count,
    verified_successes: verification.verified,
    verified_failures: verification.failed,
    unverifiable: verification.unverifiable,
    agent_reported_successes: successRates.agent_reported_successes,
    verified_success_rate: successRates.verified_success_rate,
    agent_reported_success_rate: successRates.agent_reported_success_rate,
    latency_mean: latency.mean,
    latency_median: latency.median,
    latency_min: latency.min,
    latency_max: latency.max,
    combined_tokens_mean: tokens.combined_mean,
    llm_tokens_mean: tokens.llm_mean,
    jev_tokens_mean: tokens.jev_mean,
    combined_tokens_total: combined_total > 0 ? combined_total : null,
    escalation_count: escalation.total_escalations > 0 ? escalation.total_escalations : null,
    tool_selection_escalations:
      escalation.tool_selection_escalations > 0 ? escalation.tool_selection_escalations : null,
    completion_escalations:
      escalation.completion_escalations > 0 ? escalation.completion_escalations : null,
    escalation_succeeded:
      escalation.escalation_succeeded > 0 ? escalation.escalation_succeeded : null,
    has_cost_data: cost.has_cost_data,
    groq_estimated_cost: cost.groq_estimated_cost,
    jev_estimated_cost: cost.jev_estimated_cost,
    total_estimated_cost: cost.total_estimated_cost,
    groq_actual_cost: has_actual ? groq_actual : null,
    total_actual_cost: has_actual ? total_actual : null,
    avg_cost_per_task:
      cost.has_cost_data && verification.verified > 0
        ? (cost.total_estimated_cost ?? 0) / verification.verified
        : null,
    pricing_version: pricing_version ?? null,
    usage_methods: usage_methods.size > 0 ? Array.from(usage_methods) : null,
  };
}

/**
 * Calculate mode comparison metrics (baseline A vs B/C).
 * Mirrors backend get_mode_comparison.
 */
export function computeModeComparison(
  records: NormalizedRecord[],
  baselineMode: "A" | "B" | "C" = "A"
): {
  baseline_mode: "A" | "B" | "C";
  compared_modes: ("A" | "B" | "C")[];
  success_rate_comparison: Record<"A" | "B" | "C", { verified_rate: number | null; agent_rate: number | null }>;
  latency_comparison: Record<"A" | "B" | "C", { mean: number | null }>;
  token_comparison: Record<"A" | "B" | "C", { llm_mean: number | null; jev_mean: number | null }>;
  escalation_comparison: Record<
    "A" | "B" | "C",
    { count: number; tool_selection: number; completion: number; succeeded: number; frequency: number | null }
  >;
  cost_comparison: {
    has_cost_data: boolean;
    when_available: Record<
      "A" | "B" | "C",
      {
        groq_estimated: number | null;
        jev_estimated: number | null;
        total_estimated: number | null;
        groq_actual: number | null;
        total_actual: number | null;
        avg_cost_per_task: number | null;
        pricing_version: string | null;
      }
    >;
  };
} {
  const modes: ("A" | "B" | "C")[] = ["A", "B", "C"];
  const compared_modes = modes.filter((m) => m !== baselineMode);

  const success_rate_comparison: Record<"A" | "B" | "C", { verified_rate: number | null; agent_rate: number | null }> = {
    A: { verified_rate: null, agent_rate: null },
    B: { verified_rate: null, agent_rate: null },
    C: { verified_rate: null, agent_rate: null },
  };
  const latency_comparison: Record<"A" | "B" | "C", { mean: number | null }> = {
    A: { mean: null },
    B: { mean: null },
    C: { mean: null },
  };
  const token_comparison: Record<"A" | "B" | "C", { llm_mean: number | null; jev_mean: number | null }> = {
    A: { llm_mean: null, jev_mean: null },
    B: { llm_mean: null, jev_mean: null },
    C: { llm_mean: null, jev_mean: null },
  };
  const escalation_comparison: Record<
    "A" | "B" | "C",
    { count: number; tool_selection: number; completion: number; succeeded: number; frequency: number | null }
  > = {
    A: { count: 0, tool_selection: 0, completion: 0, succeeded: 0, frequency: null },
    B: { count: 0, tool_selection: 0, completion: 0, succeeded: 0, frequency: null },
    C: { count: 0, tool_selection: 0, completion: 0, succeeded: 0, frequency: null },
  };

  const cost_comparison: {
    has_cost_data: boolean;
    when_available: Record<"A" | "B" | "C", {
      groq_estimated: number | null;
      jev_estimated: number | null;
      total_estimated: number | null;
      groq_actual: number | null;
      total_actual: number | null;
      avg_cost_per_task: number | null;
      pricing_version: string | null;
    }>;
  } = {
    has_cost_data: false,
    when_available: {
      A: { groq_estimated: null, jev_estimated: null, total_estimated: null, groq_actual: null, total_actual: null, avg_cost_per_task: null, pricing_version: null },
      B: { groq_estimated: null, jev_estimated: null, total_estimated: null, groq_actual: null, total_actual: null, avg_cost_per_task: null, pricing_version: null },
      C: { groq_estimated: null, jev_estimated: null, total_estimated: null, groq_actual: null, total_actual: null, avg_cost_per_task: null, pricing_version: null },
    },
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const whenAvailableMap: Record<"A" | "B" | "C", any> = {
    A: cost_comparison.when_available.A,
    B: cost_comparison.when_available.B,
    C: cost_comparison.when_available.C,
  };

  for (const mode of modes) {
    const modeRecords = records.filter((r) => r.mode === mode);
    const run_count = modeRecords.length;

    if (run_count === 0) continue;

    // Success rates
    const verification = countVerificationOutcomes(modeRecords);
    success_rate_comparison[mode] = {
      verified_rate: verification.verified / run_count,
      agent_rate: modeRecords.filter((r) => r.agent_reported_success === true).length / run_count,
    };

    // Latency
    const lat = calculateLatencyStats(modeRecords, "total_latency_seconds");
    latency_comparison[mode] = { mean: lat.mean };

    // Tokens
    const tok = calculateTokenMeans(modeRecords);
    token_comparison[mode] = { llm_mean: tok.llm_mean, jev_mean: tok.jev_mean };

    // Escalations
    const esc = calculateEscalationStats(modeRecords);
    escalation_comparison[mode] = {
      count: esc.total_escalations,
      tool_selection: esc.tool_selection_escalations,
      completion: esc.completion_escalations,
      succeeded: esc.escalation_succeeded,
      frequency: run_count > 0 ? esc.total_escalations / run_count : null,
    };

    // Cost
    const cost = calculateCostAggregates(modeRecords);
    if (cost.has_cost_data) {
      cost_comparison.has_cost_data = true;
    }
    whenAvailableMap[mode] = {
      groq_estimated: cost.groq_estimated_cost,
      jev_estimated: cost.jev_estimated_cost,
      total_estimated: cost.total_estimated_cost,
      groq_actual: null,
      total_actual: null,
      avg_cost_per_task:
        cost.has_cost_data && verification.verified > 0
          ? (cost.total_estimated_cost ?? 0) / verification.verified
          : null,
      pricing_version: modeRecords.find((r) => r.mode_cost?.has_cost_data)?.mode_cost?.pricing_version ?? null,
    };
  }

  return {
    baseline_mode: baselineMode,
    compared_modes,
    success_rate_comparison,
    latency_comparison,
    token_comparison,
    escalation_comparison,
    cost_comparison: {
      has_cost_data: cost_comparison.has_cost_data,
      when_available: whenAvailableMap,
    },
  };
}

/**
 * Calculate escalation summary across modes.
 * Mirrors backend get_escalation_summary exactly.
 */
export function computeEscalationSummary(records: NormalizedRecord[]): {
  per_mode: Record<"A" | "B" | "C", { count: number; tool_selection: number; completion: number; succeeded: number; frequency: number }>;
  overall: {
    total_escalations: number;
    overall_frequency: number;
    success_rate_after_escalation: number | null;
    escalation_breakdown: { tool_selection_pct: number | null; completion_pct: number | null };
  };
} {
  const per_mode: Record<"A" | "B" | "C", { count: number; tool_selection: number; completion: number; succeeded: number; frequency: number }> = {
    A: { count: 0, tool_selection: 0, completion: 0, succeeded: 0, frequency: 0 },
    B: { count: 0, tool_selection: 0, completion: 0, succeeded: 0, frequency: 0 },
    C: { count: 0, tool_selection: 0, completion: 0, succeeded: 0, frequency: 0 },
  };

  let total_escalations = 0;
  let total_tool_selection = 0;
  let total_completion = 0;
  let total_succeeded = 0;
  let total_runs = 0;

  for (const mode of ["A", "B", "C"] as const) {
    const modeRecords = records.filter((r) => r.mode === mode);
    const run_count = modeRecords.length;
    total_runs += run_count;

    if (run_count === 0) continue;

    const esc = calculateEscalationStats(modeRecords);

    per_mode[mode] = {
      count: esc.total_escalations,
      tool_selection: esc.tool_selection_escalations,
      completion: esc.completion_escalations,
      succeeded: esc.escalation_succeeded,
      frequency: run_count > 0 ? esc.total_escalations / run_count : 0,
    };

    total_escalations += esc.total_escalations;
    total_tool_selection += esc.tool_selection_escalations;
    total_completion += esc.completion_escalations;
    total_succeeded += esc.escalation_succeeded;
  }

  const success_rate_after_escalation =
    total_escalations > 0 ? total_succeeded / total_escalations : null;

  const escalation_breakdown = {
    tool_selection_pct:
      total_escalations > 0 ? (total_tool_selection / total_escalations) * 100 : null,
    completion_pct:
      total_escalations > 0 ? (total_completion / total_escalations) * 100 : null,
  };

  return {
    per_mode,
    overall: {
      total_escalations,
      overall_frequency: total_runs > 0 ? total_escalations / total_runs : 0,
      success_rate_after_escalation,
      escalation_breakdown,
    },
  };
}