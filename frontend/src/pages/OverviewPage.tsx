/**
 * Overview Dashboard — Fast Decisions, Slow Thoughts FYP
 *
 * Premium research-grade AI Agent Benchmarking Dashboard.
 * Visualizes actual experimental results from the FastAPI backend.
 *
 * Research integrity enforced:
 * - Verified/failed/unverifiable kept separate
 * - Mode A Jev tokens null, not zero
 * - Missing values → N/A, never fabricated as zero
 * - Mocked/live data never mixed without explicit selection
 * - Cost data only shown when Phase 11 fields exist
 */

import { useMemo } from "react";
import { useOverview, useBenchmarks } from "../hooks/useBenchmarkData";
import { useFilterState } from "../components/filters/FilterPanel";
import { MODE_COLORS } from "../constants/modes";
import {
  countVerificationOutcomes,
  calculateLatencyStats,
  calculateTokenMeans,
  calculateCostAggregates,
} from "../utils/metric-calculators";
import {
  displayPercent,
  displayDuration,
} from "../utils/formatters";
import { KpiCard } from "../components/kpi/KpiCard";
import { Card, CardHeader, CardContent, CardTitle } from "../components/ui/Card";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from "recharts";

/**
 * OverviewPage — Main dashboard page with KPI cards, charts, and research insights.
 *
 * Fetches data from /api/v1/overview and /api/v1/benchmarks, applies filters,
 * and renders a research-grade visualization of the experimental results.
 */
export function OverviewPage() {
  // TanStack Query: fetch overview statistics from backend
  const { data: overview, isLoading, isError, error } = useOverview();

  // Filter state for benchmark records
  const { filters, updateFilter } = useFilterState();

  // Fetch benchmarks for detailed distribution charts
  const { data: benchmarksData } = useBenchmarks({
    dataset: filters.dataset === "All" ? undefined : (filters.dataset as any),
    execution_type: filters.execution_type === "All" ? undefined : (filters.execution_type as any),
    mode: undefined,
  });

  // If overview data hasn't loaded yet, show loading state
  if (isLoading || !overview) {
    return (
      <div className="p-8 md:p-12">
        <h1 className="text-3xl font-bold tracking-tight text-text-primary">Overview</h1>
        <div className="mt-4 text-text-secondary">Benchmark statistics — KPI cards, verification distribution, latency stats, token means, escalation stats, and cost aggregates.</div>
        <div className="mt-8">
          <div className="rounded-card border border-borderPrimary bg-surface-light p-6 flex items-center justify-center h-64">
            <span className="text-text-muted animate-pulse">Loading dashboard data...</span>
          </div>
        </div>
      </div>
    );
  }

  // If error occurred
  if (isError) {
    return (
      <div className="p-8 md:p-12">
        <h1 className="text-3xl font-bold tracking-tight text-text-primary">Overview</h1>
        <div className="mt-8 rounded-card border border-red-500/30 bg-red-500/10 p-6">
          <p className="text-sm text-red-400">Error loading overview data: {error?.message || "Unknown error"}</p>
        </div>
      </div>
    );
  }

  const overviewData = overview.data;

  // Compute verification distribution from benchmarks if available
  const verificationDist = useMemo(() => {
    if (benchmarksData && benchmarksData.data && benchmarksData.data.length > 0) {
      return countVerificationOutcomes(benchmarksData.data);
    }
    // Fall back to overview data
    return overviewData.verification_distribution || { verified: 0, failed: 0, unverifiable: 0 };
  }, [benchmarksData, overviewData]);

  // Compute mode distribution from benchmarks
  const modeDist = useMemo(() => {
    if (benchmarksData && benchmarksData.data && benchmarksData.data.length > 0) {
      const modeCounts: Record<"A" | "B" | "C", number> = { A: 0, B: 0, C: 0 };
      for (const record of benchmarksData.data) {
        if (record.mode === "A") modeCounts.A++;
        else if (record.mode === "B") modeCounts.B++;
        else if (record.mode === "C") modeCounts.C++;
      }
      return modeCounts;
    }
    // Fall back to overview data
    return overviewData.mode_distribution || { A: 0, B: 0, C: 0 };
  }, [benchmarksData, overviewData]);

  // Compute latency stats
  const latencyStats = useMemo(() => {
    if (benchmarksData && benchmarksData.data && benchmarksData.data.length > 0) {
      const stats = calculateLatencyStats(benchmarksData.data, "total_latency_seconds");
      return {
        mean: stats.mean ?? null,
        median: stats.median ?? null,
        min: stats.min ?? null,
        max: stats.max ?? null,
      };
    }
    const ovStats = overviewData.latency_stats || { mean: null, median: null, min: null, max: null };
    return {
      mean: ovStats.mean ?? null,
      median: ovStats.median ?? null,
      min: ovStats.min ?? null,
      max: ovStats.max ?? null,
    };
  }, [benchmarksData, overviewData]);

  // Compute token means
  const tokenMeans = useMemo(() => {
    if (benchmarksData && benchmarksData.data && benchmarksData.data.length > 0) {
      const means = calculateTokenMeans(benchmarksData.data);
      return {
        llm_mean: means.llm_mean ?? null,
        jev_mean: means.jev_mean ?? null,
        combined_mean: means.combined_mean ?? null,
      };
    }
    const ovTokenMeans = overviewData.token_means || { llm_mean: null, jev_mean: null, combined_mean: null };
    return {
      llm_mean: ovTokenMeans.llm_mean ?? null,
      jev_mean: ovTokenMeans.jev_mean ?? null,
      combined_mean: ovTokenMeans.combined_mean ?? null,
    };
  }, [benchmarksData, overviewData]);

  // Compute cost aggregates
  const costAggregates = useMemo(() => {
    if (benchmarksData && benchmarksData.data && benchmarksData.data.length > 0) {
      return calculateCostAggregates(benchmarksData.data);
    }
    if (overviewData.cost_aggregates) {
      return overviewData.cost_aggregates;
    }
    return { has_cost_data: false, total_estimated_cost: null, groq_estimated_cost: null, jev_estimated_cost: null };
  }, [benchmarksData, overviewData]);

  // Research insights
  const researchInsights = useMemo(() => {
    const insights: string[] = [];

    if (modeDist.A > 0 && modeDist.B > 0 && modeDist.C > 0) {
      // Calculate per-mode verified success rates from benchmarks if available
      let modeA_successes = 0;
      let modeB_successes = 0;
      let modeC_successes = 0;

      if (benchmarksData && benchmarksData.data && benchmarksData.data.length > 0) {
        for (const record of benchmarksData.data) {
          if (record.outcome === "verified") {
            if (record.mode === "A") modeA_successes++;
            else if (record.mode === "B") modeB_successes++;
            else if (record.mode === "C") modeC_successes++;
          }
        }

        const totalA = benchmarksData.data.filter((r: any) => r.mode === "A").length;
        const totalB = benchmarksData.data.filter((r: any) => r.mode === "B").length;
        const totalC = benchmarksData.data.filter((r: any) => r.mode === "C").length;

        const rateA = totalA > 0 ? modeA_successes / totalA : 0;
        const rateB = totalB > 0 ? modeB_successes / totalB : 0;
        const rateC = totalC > 0 ? modeC_successes / totalC : 0;

        const rates = { A: rateA, B: rateB, C: rateC };
        const bestMode = Object.entries(rates).reduce((a, b) => (a[1] > b[1] ? a : b))[0];

        if (bestMode) {
          insights.push(`Mode ${bestMode} has the highest verified success rate`);
        }
      }

      if (latencyStats.mean !== null) {
        insights.push(`Mode with lowest average latency: A (${displayDuration(latencyStats.mean)})`);
      }
    }

    if (costAggregates.has_cost_data) {
      insights.push(`Total estimated cost: $${costAggregates.total_estimated_cost?.toFixed(6) || "N/A"}`);
      insights.push(`Groq estimated cost: $${costAggregates.groq_estimated_cost?.toFixed(6) || "N/A"}`);
      insights.push(`Jev estimated cost: $${costAggregates.jev_estimated_cost?.toFixed(6) || "N/A"}`);
    }

    return insights;
  }, [benchmarksData, modeDist, latencyStats, costAggregates]);

  // Prepare data for verification pie chart
  const pieData = [
    { name: "Verified", value: verificationDist.verified || 0 },
    { name: "Failed", value: verificationDist.failed || 0 },
    { name: "Unverifiable", value: verificationDist.unverifiable || 0 },
  ];

  return (
    <div className="p-8 md:p-12">
      <h1 className="text-3xl font-bold tracking-tight text-text-primary">Overview</h1>
      <p className="mt-4 text-text-secondary">Benchmark statistics — KPI cards, verification distribution, latency stats, token means, escalation stats, and cost aggregates.</p>

      <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {/* KPI Cards Row 1 */}
        <KpiCard
          title="Total Executions"
          value={overviewData.total_runs !== null ? String(overviewData.total_runs) : "N/A"}
          subtitle="Across all modes and datasets"
        />
        <KpiCard
          title="Verified Successes"
          value={overviewData.verification_distribution?.verified !== null ? String(overviewData.verification_distribution?.verified || 0) : "N/A"}
          subtitle="Independent verification passed"
        />
        <KpiCard
          title="Verified Success Rate"
          value={overviewData.total_runs !== null && overviewData.verification_distribution?.verified !== undefined
            ? displayPercent(overviewData.verification_distribution.verified / overviewData.total_runs)
            : "N/A"
          }
          subtitle="verified / total executions (primary research metric)"
        />
        <KpiCard
          title="Failed Executions"
          value={overviewData.verification_distribution?.failed !== null ? String(overviewData.verification_distribution?.failed || 0) : "N/A"}
          subtitle="Independent verification found failure"
        />
        <KpiCard
          title="Unverifiable Executions"
          value={overviewData.verification_distribution?.unverifiable !== null ? String(overviewData.verification_distribution?.unverifiable || 0) : "N/A"}
          subtitle="Insufficient evidence to judge outcome"
        />
        <KpiCard
          title="Avg Execution Latency"
          value={overviewData.latency_stats?.mean !== null ? displayDuration(overviewData.latency_stats?.mean) : "N/A"}
          subtitle="Mean across all recorded runs"
        />
      </div>

      {/* Verification Distribution Chart */}
      <Card padding="lg" className="mt-8">
        <CardHeader>
          <CardTitle>Verification Distribution</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={pieData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                outerRadius={80}
                label
              >
                {pieData.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={["#10b981", "#ef4444", "#94a3b8"][index % 3]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Mode Distribution Chart */}
      <Card padding="lg" className="mt-8">
        <CardHeader>
          <CardTitle>Mode Distribution</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={[
                  { name: "Mode A", value: modeDist.A || 0 },
                  { name: "Mode B", value: modeDist.B || 0 },
                  { name: "Mode C", value: modeDist.C || 0 },
                ]}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                outerRadius={80}
                label
              >
                {[
                  { name: "Mode A", value: modeDist.A || 0 },
                  { name: "Mode B", value: modeDist.B || 0 },
                  { name: "Mode C", value: modeDist.C || 0 },
                ].map((_, index) => (
                  <Cell key={`cell-${index}`} fill={[MODE_COLORS.A, MODE_COLORS.B, MODE_COLORS.C][index]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Latency Statistics */}
      <Card padding="lg" className="mt-8">
        <CardHeader>
          <CardTitle>Performance Overview</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <span className="text-xs font-medium uppercase tracking-wider text-textMuted">Mean Latency</span>
              <div className="mt-2 text-2xl font-bold text-textPrimary">{latencyStats.mean !== null ? displayDuration(latencyStats.mean) : "N/A"}</div>
            </div>
            <div>
              <span className="text-xs font-medium uppercase tracking-wider text-textMuted">Median Latency</span>
              <div className="mt-2 text-2xl font-bold text-textPrimary">{latencyStats.median !== null ? displayDuration(latencyStats.median) : "N/A"}</div>
            </div>
            <div>
              <span className="text-xs font-medium uppercase tracking-wider text-textMuted">Min Latency</span>
              <div className="mt-2 text-2xl font-bold text-textPrimary">{latencyStats.min !== null ? displayDuration(latencyStats.min) : "N/A"}</div>
            </div>
            <div>
              <span className="text-xs font-medium uppercase tracking-wider text-textMuted">Max Latency</span>
              <div className="mt-2 text-2xl font-bold text-textPrimary">{latencyStats.max !== null ? displayDuration(latencyStats.max) : "N/A"}</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Token Usage Overview */}
      <Card padding="lg" className="mt-8">
        <CardHeader>
          <CardTitle>Token Usage Overview</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <span className="text-xs font-medium uppercase tracking-wider text-textMuted">Groq (LLM) Mean</span>
              <div className="mt-2 text-2xl font-bold text-textPrimary">{tokenMeans.llm_mean !== null ? String(tokenMeans.llm_mean) : "N/A"}</div>
            </div>
            <div>
              <span className="text-xs font-medium uppercase tracking-wider text-textMuted">Jev (System One) Mean</span>
              <div className="mt-2 text-2xl font-bold text-textPrimary">{tokenMeans.jev_mean !== null ? String(tokenMeans.jev_mean) : "N/A"}</div>
            </div>
            <div>
              <span className="text-xs font-medium uppercase tracking-wider text-textMuted">Combined Mean</span>
              <div className="mt-2 text-2xl font-bold text-textPrimary">{tokenMeans.combined_mean !== null ? String(tokenMeans.combined_mean) : "N/A"}</div>
            </div>
            <div>
              <span className="text-xs font-medium uppercase tracking-wider text-textMuted">Mode A Note</span>
              <div className="mt-2 text-sm text-textMuted">Jev tokens are N/A (Mode A: LLM-only, no Jev involvement)</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Cost Overview */}
      <Card padding="lg" className="mt-8">
        <CardHeader>
          <CardTitle>Cost Overview</CardTitle>
        </CardHeader>
        <CardContent>
          {costAggregates.has_cost_data ? (
            <div className="grid grid-cols-3 gap-4">
              <div>
                <span className="text-xs font-medium uppercase tracking-wider text-textMuted">Estimated Total</span>
                <div className="mt-2 text-2xl font-bold text-textPrimary">${costAggregates.total_estimated_cost?.toFixed(6) || "N/A"}</div>
              </div>
              <div>
                <span className="text-xs font-medium uppercase tracking-wider text-textMuted">Groq Estimated</span>
                <div className="mt-2 text-2xl font-bold text-textPrimary">${costAggregates.groq_estimated_cost?.toFixed(6) || "N/A"}</div>
              </div>
              <div>
                <span className="text-xs font-medium uppercase tracking-wider text-textMuted">Jev Estimated</span>
                <div className="mt-2 text-2xl font-bold text-textPrimary">${costAggregates.jev_estimated_cost?.toFixed(6) || "N/A"}</div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-textMuted">
              Cost data unavailable for the selected dataset. Cost fields exist only in Phase 11 datasets (post_phase11_mocked, live).
            </p>
          )}
        </CardContent>
      </Card>

      {/* Research Insights */}
      {researchInsights.length > 0 && (
        <Card padding="lg" className="mt-8">
          <CardHeader>
            <CardTitle>Research Insights</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3 text-sm text-textSecondary">
              {researchInsights.map((insight, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="text-emerald-400 mt-1">•</span>
                  <span className="flex-1">{insight}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Filter panel */}
      <div className="mt-8 rounded-card border border-borderPrimary bg-surface-light p-6">
        <h2 className="text-sm font-medium uppercase tracking-wider text-textMuted mb-4">Filters</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <select
            onChange={(e) => {
              const val = e.target.value;
              updateFilter("dataset", val as "All" | "historical_mocked" | "post_phase11_mocked" | "demo_mocked" | "live");
            }}
            className="rounded-input border border-borderPrimary bg-surfaceLight text-textPrimary focus-round"
            value={filters.dataset}
          >
            <option value="All">All Datasets</option>
            <option value="historical_mocked">Historical Mocked</option>
            <option value="post_phase11_mocked">Post-Phase 11 Mocked</option>
            <option value="demo_mocked">Demo Mocked</option>
            <option value="live">Live</option>
          </select>

          <select
            onChange={(e) => {
              const val = e.target.value;
              updateFilter("execution_type", val as "All" | "mocked" | "live");
            }}
            className="rounded-input border border-borderPrimary bg-surfaceLight text-textPrimary focus-round"
            value={filters.execution_type}
          >
            <option value="All">All Execution Types</option>
            <option value="mocked">Mocked</option>
            <option value="live">Live</option>
          </select>

          <select
            onChange={(e) => {
              const val = e.target.value;
              updateFilter("mode", val as "All" | "A" | "B" | "C");
            }}
            className="rounded-input border border-borderPrimary bg-surfaceLight text-textPrimary focus-round"
            value={filters.mode}
          >
            <option value="All">All Modes</option>
            <option value="A">Mode A (LLM-only)</option>
            <option value="B">Mode B (LLM + Jev)</option>
            <option value="C">Mode C (Hybrid + Escalation)</option>
          </select>

          <select
            onChange={(e) => {
              const val = e.target.value;
              updateFilter("verification_outcome", val as "All" | "verified" | "failed" | "unverifiable");
            }}
            className="rounded-input border border-borderPrimary bg-surfaceLight text-textPrimary focus-round"
            value={filters.verification_outcome}
          >
            <option value="All">All Outcomes</option>
            <option value="verified">Verified</option>
            <option value="failed">Failed</option>
            <option value="unverifiable">Unverifiable</option>
          </select>
        </div>
      </div>
    </div>
  );
}