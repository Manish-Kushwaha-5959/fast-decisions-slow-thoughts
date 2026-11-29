/**
 * TanStack Query hooks for fetching benchmark data.
 * Uses the FastAPI backend endpoints.
 */

import { useQuery, UseQueryOptions } from "@tanstack/react-query";
import { apiClient } from "../api/api-client";
import { ENDPOINTS, buildQueryString } from "../api/endpoints";
import type {
  OverviewResponse,
  BenchmarksListResponse,
  BenchmarksSummaryResponse,
  ModeComparisonResponse,
  ExecutionDetailResponse,
  EscalationSummaryResponse,
  ExperimentsResponse,
  BenchmarksFilters,
  ModeComparisonParams,
  EscalationSummaryParams,
} from "../types/api";

// ============ Query keys ============

export const queryKeys = {
  health: ["health"] as const,
  overview: ["overview"] as const,
  benchmarks: (filters: BenchmarksFilters) => ["benchmarks", filters] as const,
  benchmarksSummary: (filters: BenchmarksFilters) => ["benchmarksSummary", filters] as const,
  modeComparison: (params: ModeComparisonParams) => ["modeComparison", params] as const,
  executions: (filters: BenchmarksFilters) => ["executions", filters] as const,
  executionDetail: (runId: string) => ["executionDetail", runId] as const,
  escalationsSummary: (params: EscalationSummaryParams) => ["escalationsSummary", params] as const,
  experiments: ["experiments"] as const,
};

// ============ Health ============

export function useHealth(
  options?: Omit<UseQueryOptions<OverviewResponse["meta"]>, "queryKey" | "queryFn">
) {
  return useQuery({
    queryKey: queryKeys.health,
    queryFn: async () => {
      const { data } = await apiClient.get(ENDPOINTS.health());
      return data as OverviewResponse["meta"];
    },
    ...options,
  });
}

// ============ Overview ============

export function useOverview(
  options?: Omit<UseQueryOptions<OverviewResponse>, "queryKey" | "queryFn">
) {
  return useQuery({
    queryKey: queryKeys.overview,
    queryFn: async () => {
      const { data } = await apiClient.get<OverviewResponse>(ENDPOINTS.overview());
      return data;
    },
    ...options,
  });
}

// ============ Benchmarks ============

export function useBenchmarks(
  filters: BenchmarksFilters,
  options?: Omit<UseQueryOptions<BenchmarksListResponse>, "queryKey" | "queryFn">
) {
  return useQuery({
    queryKey: queryKeys.benchmarks(filters),
    queryFn: async () => {
      const qs = buildQueryString(filters);
      const { data } = await apiClient.get<BenchmarksListResponse>(`${ENDPOINTS.benchmarks()}${qs}`);
      return data;
    },
    ...options,
  });
}

export function useBenchmarksSummary(
  filters: BenchmarksFilters,
  options?: Omit<UseQueryOptions<BenchmarksSummaryResponse>, "queryKey" | "queryFn">
) {
  return useQuery({
    queryKey: queryKeys.benchmarksSummary(filters),
    queryFn: async () => {
      const qs = buildQueryString(filters);
      const { data } = await apiClient.get<BenchmarksSummaryResponse>(`${ENDPOINTS.benchmarksSummary()}${qs}`);
      return data;
    },
    ...options,
  });
}

// ============ Mode Comparison ============

export function useModeComparison(
  params: ModeComparisonParams,
  options?: Omit<UseQueryOptions<ModeComparisonResponse>, "queryKey" | "queryFn">
) {
  return useQuery({
    queryKey: queryKeys.modeComparison(params),
    queryFn: async () => {
      const qs = buildQueryString(params);
      const { data } = await apiClient.get<ModeComparisonResponse>(`${ENDPOINTS.modeComparison()}${qs}`);
      return data;
    },
    ...options,
  });
}

// ============ Executions ============

export function useExecutions(
  filters: BenchmarksFilters,
  options?: Omit<UseQueryOptions<BenchmarksListResponse>, "queryKey" | "queryFn">
) {
  return useQuery({
    queryKey: queryKeys.executions(filters),
    queryFn: async () => {
      const qs = buildQueryString(filters);
      const { data } = await apiClient.get<BenchmarksListResponse>(`${ENDPOINTS.executions()}${qs}`);
      return data;
    },
    ...options,
  });
}

export function useExecutionDetail(
  runId: string,
  options?: Omit<UseQueryOptions<ExecutionDetailResponse>, "queryKey" | "queryFn">
) {
  return useQuery({
    queryKey: queryKeys.executionDetail(runId),
    queryFn: async () => {
      const { data } = await apiClient.get<ExecutionDetailResponse>(ENDPOINTS.executionDetail(runId));
      return data;
    },
    enabled: Boolean(runId),
    ...options,
  });
}

// ============ Escalations ============

export function useEscalationsSummary(
  params: EscalationSummaryParams,
  options?: Omit<UseQueryOptions<EscalationSummaryResponse>, "queryKey" | "queryFn">
) {
  return useQuery({
    queryKey: queryKeys.escalationsSummary(params),
    queryFn: async () => {
      const qs = buildQueryString(params);
      const { data } = await apiClient.get<EscalationSummaryResponse>(`${ENDPOINTS.escalationsSummary()}${qs}`);
      return data;
    },
    ...options,
  });
}

// ============ Experiments ============

export function useExperiments(
  options?: Omit<UseQueryOptions<ExperimentsResponse>, "queryKey" | "queryFn">
) {
  return useQuery({
    queryKey: queryKeys.experiments,
    queryFn: async () => {
      const { data } = await apiClient.get<ExperimentsResponse>(ENDPOINTS.experiments());
      return data;
    },
    ...options,
  });
}
