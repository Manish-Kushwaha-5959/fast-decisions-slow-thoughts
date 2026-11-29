/**
 * API endpoint constants and URL builders.
 */

export const ENDPOINTS = {
  health: () => "/health",
  overview: () => "/overview",
  benchmarks: () => "/benchmarks",
  benchmarksSummary: () => "/benchmarks/summary",
  modeComparison: () => "/comparisons/modes",
  executions: () => "/executions",
  executionDetail: (runId: string) => `/executions/${encodeURIComponent(runId)}`,
  escalationsSummary: () => "/escalations/summary",
  experiments: () => "/experiments",
} as const;

/** Build query string from params object, omitting null/undefined/empty. */
export function buildQueryString(params: object): string {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      searchParams.append(key, String(value));
    }
  }
  const qs = searchParams.toString();
  return qs ? `?${qs}` : "";
}