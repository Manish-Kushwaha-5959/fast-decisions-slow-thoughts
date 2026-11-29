/**
 * API response types mirroring FastAPI backend schemas.
 * Keep these in sync with app/api/schemas/schemas.py
 */

export interface BaseResponse<T> {
  data: T;
  meta: {
    timestamp: string; // ISO8601
    version: string; // "v1"
  };
}

export interface ErrorResponse {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

// ============ Common nested types ============

export interface NormalizedCost {
  groq_estimated_cost: number | null;
  jev_estimated_cost: number | null;
  total_estimated_cost: number | null;
  groq_actual_cost: number | null;
  jev_actual_cost: number | null;
  total_actual_cost: number | null;
  has_cost_data: boolean;
  usage_measurement_method: string | null;
  pricing_version: string | null;
  pricing_date: string | null;
  cost_per_successful_task: number | null;
  cost_per_failed_task: number | null;
  groq_cost_contribution: number | null;
  jev_cost_contribution: number | null;
}

export interface VerificationOutcome {
  task_id?: string | null;
  outcome?: string | null; // "verified" | "failed" | "unverifiable"
  checks?: Array<Record<string, unknown>> | null;
  reason?: string | null;
  agent_reported_success?: boolean | null;
}

export interface RawExecution {
  task?: string | null;
  final_response?: string | null;
  success?: boolean | null;
  iterations?: number | null;
  tool_calls?: Array<Record<string, unknown>> | null;
  llm_input_tokens?: number | null;
  llm_output_tokens?: number | null;
  llm_total_tokens?: number | null;
  llm_latency_seconds?: number | null;
  tool_latency_seconds?: number | null;
  total_latency_seconds?: number | null;
  termination_reason?: string | null;
}

export interface NormalizedRecord {
  run_id: string;
  mode: "A" | "B" | "C";
  task_id?: string | null;
  execution_type: "mocked" | "live";
  repetition?: number | null;
  outcome?: "verified" | "failed" | "unverifiable" | null;
  agent_reported_success?: boolean | null;
  iterations?: number | null;
  tool_calls?: number | null;
  tool_execution_failures?: number | null;
  llm_input_tokens?: number | null;
  llm_output_tokens?: number | null;
  llm_total_tokens?: number | null;
  jev_input_tokens?: number | null;
  jev_output_tokens?: number | null;
  jev_total_tokens?: number | null;
  combined_tokens?: number | null;
  llm_latency_seconds?: number | null;
  jev_latency_seconds?: number | null;
  tool_latency_seconds?: number | null;
  total_latency_seconds?: number | null;
  escalation_count?: number | null;
  tool_selection_escalations?: number | null;
  completion_escalations?: number | null;
  escalation_succeeded_count?: number | null;
  termination_reason?: string | null;
  error?: string | null;
  verification?: VerificationOutcome | null;
  raw_execution?: RawExecution | null;
  dataset: string;
  mode_cost?: NormalizedCost | null;
  timestamp?: string | null;
}

// ============ Response models ============

export interface HealthResponse {
  status: string;
  timestamp: string;
  version: string;
}

export interface OverviewResponse {
  data: {
    total_runs: number;
    mocked_runs: number;
    live_runs: number;
    mode_distribution: Record<"A" | "B" | "C", number>;
    verification_distribution: Record<"verified" | "failed" | "unverifiable", number>;
    latency_stats: {
      mean: number | null;
      median: number | null;
      min: number | null;
      max: number | null;
    };
    token_means: {
      llm_mean: number | null;
      jev_mean: number | null;
      combined_mean: number | null;
    };
    escalation_stats: {
      total_escalations: number;
      tool_selection_escalations: number;
      completion_escalations: number;
      escalation_succeeded: number;
    };
    cost_aggregates: {
      has_cost_data: boolean;
      total_estimated_cost: number | null;
      groq_estimated_cost: number | null;
      jev_estimated_cost: number | null;
    };
  };
  meta: {
    timestamp: string;
    version: string;
  };
}

export interface BenchmarkRecord {
  run_id: string;
  mode: "A" | "B" | "C";
  task_id?: string | null;
  execution_type: "mocked" | "live";
  repetition?: number | null;
  outcome?: "verified" | "failed" | "unverifiable" | null;
  agent_reported_success?: boolean | null;
  iterations?: number | null;
  tool_calls?: number | null;
  tool_execution_failures?: number | null;
  llm_input_tokens?: number | null;
  llm_output_tokens?: number | null;
  llm_total_tokens?: number | null;
  jev_input_tokens?: number | null;
  jev_output_tokens?: number | null;
  jev_total_tokens?: number | null;
  combined_tokens?: number | null;
  llm_latency_seconds?: number | null;
  jev_latency_seconds?: number | null;
  tool_latency_seconds?: number | null;
  total_latency_seconds?: number | null;
  escalation_count?: number | null;
  tool_selection_escalations?: number | null;
  completion_escalations?: number | null;
  escalation_succeeded_count?: number | null;
  termination_reason?: string | null;
  error?: string | null;
  dataset: string;
  groq_estimated_cost?: number | null;
  jev_estimated_cost?: number | null;
  total_estimated_cost?: number | null;
  groq_actual_cost?: number | null;
  jev_actual_cost?: number | null;
  total_actual_cost?: number | null;
}

export interface BenchmarksListResponse {
  data: BenchmarkRecord[];
  count: number;
  filters_applied: Record<string, unknown>;
  meta: {
    timestamp: string;
    version: string;
  };
}

export interface ModeAggregates {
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
}

export interface BenchmarksSummaryResponse {
  data: Record<"A" | "B" | "C", ModeAggregates>;
  meta: {
    timestamp: string;
    version: string;
  };
}

export interface ModeComparisonResponse {
  data: {
    baseline_mode: "A" | "B" | "C";
    compared_modes: ("B" | "C")[];
    success_rate_comparison: Record<
      "A" | "B" | "C",
      { verified_rate: number | null; agent_rate: number | null }
    >;
    latency_comparison: Record<"A" | "B" | "C", { mean: number | null }>;
    token_comparison: Record<
      "A" | "B" | "C",
      { llm_mean: number | null; jev_mean: number | null }
    >;
    escalation_comparison: Record<
      "A" | "B" | "C",
      {
        count: number;
        tool_selection: number;
        completion: number;
        succeeded: number;
        frequency: number | null;
      }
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
  };
  meta: {
    timestamp: string;
    version: string;
  };
}

export interface ExecutionDetailVerification {
  outcome: "verified" | "failed" | "unverifiable";
  checks: Array<Record<string, unknown>>;
  reason: string;
}

export interface ExecutionDetailTask {
  id: string;
  description: string;
  category: string;
  difficulty: string;
}

export interface ExecutionDetailResponse {
  data: NormalizedRecord;
  verification: ExecutionDetailVerification;
  task_definition: ExecutionDetailTask;
  meta: {
    timestamp: string;
    version: string;
  };
}

export interface ModeEscalation {
  count: number;
  tool_selection: number;
  completion: number;
  succeeded: number;
  frequency: number;
}

export interface EscalationOverall {
  total_escalations: number;
  overall_frequency: number;
  success_rate_after_escalation: number | null;
  escalation_breakdown: {
    tool_selection_pct: number | null;
    completion_pct: number | null;
  };
}

export interface EscalationSummaryResponse {
  data: {
    per_mode: Record<"A" | "B" | "C", ModeEscalation>;
    overall: EscalationOverall;
  };
  meta: {
    timestamp: string;
    version: string;
  };
}

export interface DatasetMeta {
  name: string;
  rows: number;
  cost_fields: boolean;
  execution_type: "mocked" | "live";
}

export interface TaskDefinition {
  id: string;
  description: string;
  category: string;
  difficulty: string;
}

export interface ExperimentsResponse {
  data: {
    datasets: DatasetMeta[];
    task_definitions: TaskDefinition[];
    mode_definitions: Record<"A" | "B" | "C", string>;
    verification_outcomes: Record<"verified" | "failed" | "unverifiable", string>;
  };
  meta: {
    timestamp: string;
    version: string;
  };
}

// ============ Query parameter types ============

export interface BenchmarksFilters {
  mode?: "All" | "A" | "B" | "C";
  execution_type?: "All" | "mocked" | "live";
  task_id?: string | null;
  verification_outcome?: "All" | "verified" | "failed" | "unverifiable";
  dataset?: "All" | "historical_mocked" | "post_phase11_mocked" | "demo_mocked" | "live";
  limit?: number | null;
  offset?: number | null;
}

export interface ModeComparisonParams {
  baseline_mode?: "A" | "B" | "C";
  mode_filter?: "All" | "A" | "B" | "C";
  execution_type?: "All" | "mocked" | "live";
  dataset?: "All" | "historical_mocked" | "post_phase11_mocked" | "demo_mocked" | "live";
}

export interface EscalationSummaryParams {
  dataset?: "All" | "historical_mocked" | "post_phase11_mocked" | "demo_mocked" | "live";
  mode_filter?: "All" | "A" | "B" | "C";
}