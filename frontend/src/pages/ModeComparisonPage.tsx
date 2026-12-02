/**
 * Mode Comparison Page — Fast Decisions, Slow Thoughts FYP
 *
 * Research-grade comparison of the three agent execution modes:
 *   - Mode A: LLM-only (Groq controls all decisions)
 *   - Mode B: Hybrid LLM + Jev (Groq plans/args, Jev selects tools)
 *   - Mode C: Hybrid with uncertainty-triggered escalation (Jev final authority)
 *
 * Fetches filtered execution records from the FastAPI backend
 * (/api/v1/benchmarks) and computes mode comparisons with the shared
 * metric helpers that mirror the backend metric definitions.
 *
 * Research integrity enforced:
 * - Verified/failed/unverifiable kept separate; unverifiable never success/failure
 * - Primary verified success rate = verified successes / total executions
 * - Agent-reported success rate kept separate (comparison only, not ground truth)
 * - Missing values → N/A, never fabricated as zero
 * - Mode A Jev tokens null, not zero
 * - Groq (llm_*) and Jev (jev_*) tokens remain separate; combined = llm + jev
 * - Mocked/live executions never mixed without explicit selection
 * - Estimated vs actual cost distinguished
 * - No causal claims from descriptive comparisons
 */

import { useMemo, useState } from "react";
import { useBenchmarks, useExperiments } from "../hooks/useBenchmarkData";
import { useFilterState } from "../components/filters/FilterPanel";
import type { BenchmarkRecord, BenchmarksFilters, ModeAggregates } from "../types/api";
import { MODES, MODE_SHORT_NAMES, MODE_COLORS, MODE_BG_CLASSES } from "../constants/modes";
import { computeModeAggregates, countVerificationOutcomes, calculateLatencyStats } from "../utils/metric-calculators";
import { displayPercent, displayDuration, formatNumber, formatTokens, displayCurrency } from "../utils/formatters";
import { KpiCard } from "../components/kpi/KpiCard";
import { Card, CardHeader, CardContent, CardTitle } from "../components/ui/Card";
import { NoRecordsFound } from "../components/loading-error";
import { AlertTriangle } from "lucide-react";
import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

// ── Shared filter → API params conversion (mirrors BenchmarkAnalyticsPage) ──

function toApiFilters(f: {
  mode: "All" | "A" | "B" | "C";
  execution_type: "All" | "mocked" | "live";
  task_id: string;
  verification_outcome: "All" | "verified" | "failed" | "unverifiable";
  dataset: "All" | "historical_mocked" | "post_phase11_mocked" | "demo_mocked" | "live";
}): BenchmarksFilters {
  return {
    mode: f.mode === "All" ? undefined : f.mode,
    execution_type: f.execution_type === "All" ? undefined : f.execution_type,
    verification_outcome: f.verification_outcome === "All" ? undefined : f.verification_outcome,
    dataset: f.dataset === "All" ? undefined : f.dataset,
    task_id: f.task_id.trim() ? f.task_id.trim() : undefined,
    limit: 1000,
  };
}

// ── Chart tooltip style (matches existing design system) ────────────────────

const CHART_TOOLTIP_STYLE = {
  backgroundColor: "#1a1a2e",
  border: "1px solid #2a2a4a",
  borderRadius: 8,
  color: "#f1f5f9",
} as const;

// ── Page component ──────────────────────────────────────────────────────────

export function ModeComparisonPage() {
  const { filters, updateFilter, clearFilters } = useFilterState();
  const [category, setCategory] = useState<string>("All");

  const apiFilters = useMemo(() => toApiFilters(filters), [filters]);

  const {
    data: benchmarksData,
    isLoading,
    isError,
    error,
  } = useBenchmarks(apiFilters);

  const { data: experiments } = useExperiments();

  const records = useMemo(() => benchmarksData?.data ?? [], [benchmarksData]);

  // Map task_id → category from experiment metadata.
  const categoryByTask = useMemo(() => {
    const map: Record<string, string> = {};
    for (const t of experiments?.data?.task_definitions ?? []) {
      if (t.id) map[t.id] = t.category;
    }
    return map;
  }, [experiments]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const t of experiments?.data?.task_definitions ?? []) {
      if (t.category) set.add(t.category);
    }
    return Array.from(set).sort();
  }, [experiments]);

  // Apply client-side task-category refinement.
  const categoryRecords: BenchmarkRecord[] = useMemo(() => {
    if (category === "All") return records;
    return records.filter(
      (r) => r.task_id != null && categoryByTask[r.task_id] === category
    );
  }, [records, category, categoryByTask]);

  // ── Per-mode aggregates (from shared metric helpers mirroring backend) ─────

  const modeAggregates = useMemo((): Record<"A" | "B" | "C", ModeAggregates> => {
    const out = {} as Record<"A" | "B" | "C", ModeAggregates>;
    for (const m of MODES) {
      out[m] = computeModeAggregates(categoryRecords, m);
    }
    return out;
  }, [categoryRecords]);

  // ── Task coverage per mode (for fair-comparison notice) ───────────────────

  const taskCoverage = useMemo(() => {
    return MODES.map((m) => {
      const recs = categoryRecords.filter((r) => r.mode === m);
      const taskIds = new Set<string>();
      for (const r of recs) {
        if (r.task_id) taskIds.add(r.task_id);
      }
      return { mode: m, runs: recs.length, tasks: taskIds.size };
    });
  }, [categoryRecords]);

  const taskCoverageWarning = useMemo(() => {
    const withTasks = taskCoverage.filter((t) => t.tasks > 0);
    if (withTasks.length < 2) return null;
    const maxTasks = Math.max(...withTasks.map((t) => t.tasks));
    const minTasks = Math.min(...withTasks.map((t) => t.tasks));
    if (minTasks === maxTasks) {
      // Equal task coverage — no warning needed.
      return null;
    }
    const unequal = withTasks.filter((t) => t.tasks === minTasks);
    const label = (m: string) => MODE_SHORT_NAMES[m as "A" | "B" | "C"];
    const detail = unequal
      .map((t) => `${label(t.mode)} covered ${t.tasks} task${t.tasks === 1 ? "" : "s"}`)
      .join("; ");
    return `Task coverage differs between modes in the selected dataset/filter (${detail}). Mode comparisons may mix task sets — interpret cross-mode differences cautiously.`;
  }, [taskCoverage]);

  // ── Summary statistics (computed from the filtered record set) ────────────

  const summary = useMemo(() => {
    const total = categoryRecords.length;
    const counts = countVerificationOutcomes(categoryRecords);
    const agentReportedSuccesses = categoryRecords.filter(
      (r) => r.agent_reported_success === true
    ).length;
    const latency = calculateLatencyStats(categoryRecords, "total_latency_seconds");
    const totalEscalations = categoryRecords.reduce(
      (acc, r) => acc + (r.escalation_count ?? 0),
      0
    );
    const verifiedSuccessRate = total > 0 ? counts.verified / total : null;
    const agentReportedSuccessRate =
      total > 0 ? agentReportedSuccesses / total : null;

    return {
      total,
      verified: counts.verified,
      failed: counts.failed,
      unverifiable: counts.unverifiable,
      verifiedSuccessRate,
      agentReportedSuccesses,
      agentReportedSuccessRate,
      avgLatency: latency.mean,
      totalEscalations,
    };
  }, [categoryRecords]);

  // ── Chart data ────────────────────────────────────────────────────────────

  const verifiedRateData = useMemo(
    () =>
      MODES.map((m) => ({ mode: m, agg: modeAggregates[m] }))
        .filter((x) => x.agg && x.agg.run_count > 0)
        .map((x) => ({
          key: `verified-${x.mode}`,
          name: MODE_SHORT_NAMES[x.mode],
          value: (x.agg!.verified_success_rate ?? 0) * 100,
          verified_rate: x.agg!.verified_success_rate ?? null,
          agent_rate: x.agg!.agent_reported_success_rate ?? null,
          run_count: x.agg!.run_count,
          mode: x.mode,
          fill: MODE_COLORS[x.mode],
        })),
    [modeAggregates]
  );

  const latencyData = useMemo(
    () =>
      MODES.map((m) => ({ mode: m, agg: modeAggregates[m] }))
        .filter((x) => x.agg && x.agg.run_count > 0)
        .map((x) => ({
          key: `latency-${x.mode}`,
          name: MODE_SHORT_NAMES[x.mode],
          mean: x.agg!.latency_mean,
          median: x.agg!.latency_median,
          min: x.agg!.latency_min,
          max: x.agg!.latency_max,
          mode: x.mode,
          fill: MODE_COLORS[x.mode],
        })),
    [modeAggregates]
  );

  const tokenData = useMemo(
    () =>
      MODES.map((m) => ({ mode: m, agg: modeAggregates[m] }))
        .filter((x) => x.agg && x.agg.run_count > 0)
        .map((x) => ({
          key: `token-${x.mode}`,
          name: MODE_SHORT_NAMES[x.mode],
          value: x.agg!.combined_tokens_mean,
          llm: x.agg!.llm_tokens_mean,
          jev: x.agg!.jev_tokens_mean,
          mode: x.mode,
          fill: MODE_COLORS[x.mode],
        })),
    [modeAggregates]
  );

  const escalationData = useMemo(
    () =>
      MODES.map((m) => ({ mode: m, agg: modeAggregates[m] }))
        .filter((x) => x.agg && x.agg.run_count > 0)
        .map((x) => ({
          key: `escalation-${x.mode}`,
          name: MODE_SHORT_NAMES[x.mode],
          value: Number(x.agg!.escalation_count ?? 0),
          mode: x.mode,
          fill: MODE_COLORS[x.mode],
        })),
    [modeAggregates]
  );

  const costData = useMemo(
    () =>
      MODES.map((m) => ({ mode: m, agg: modeAggregates[m] }))
        .filter((x) => x.agg && x.agg.has_cost_data && x.agg.total_estimated_cost != null)
        .map((x) => ({
          key: `cost-${x.mode}`,
          name: MODE_SHORT_NAMES[x.mode],
          value: x.agg!.total_estimated_cost as number,
          mode: x.mode,
          fill: MODE_COLORS[x.mode],
        })),
    [modeAggregates]
  );

  const hasCostComparison = costData.length > 0;

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleClearAll = () => {
    clearFilters();
    setCategory("All");
  };

  // ── Loading / error states ────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="p-8 md:p-12">
        <h1 className="text-3xl font-bold tracking-tight text-text-primary">Mode Comparison</h1>
        <p className="mt-4 text-text-secondary">
          Compare the three agent execution modes across verified success, latency, token usage, escalations, and cost.
        </p>
        <div className="mt-8">
          <div className="flex h-64 items-center justify-center rounded-card border border-border-primary bg-surface-light p-6">
            <span className="animate-pulse text-text-muted">Loading mode comparison data...</span>
          </div>
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-8 md:p-12">
        <h1 className="text-3xl font-bold tracking-tight text-text-primary">Mode Comparison</h1>
        <div className="mt-8 rounded-card border border-red-500/30 bg-red-500/10 p-6">
          <p className="text-sm text-red-400">
            Error loading mode comparison data: {error?.message || "Unknown error"}
          </p>
        </div>
      </div>
    );
  }

  // ── Empty state ───────────────────────────────────────────────────────────

  if (categoryRecords.length === 0) {
    return (
      <div className="p-8 md:p-12">
        <h1 className="text-3xl font-bold tracking-tight text-text-primary">Mode Comparison</h1>
        <div className="mt-8">
          <NoRecordsFound
            action={
              <button
                type="button"
                onClick={handleClearAll}
                className="rounded-button border border-border-primary bg-transparent px-4 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-surface-700 hover:text-text-primary focus-ring"
              >
                Clear all filters
              </button>
            }
          />
        </div>
      </div>
    );
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="p-8 md:p-12">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-text-primary">Mode Comparison</h1>
          <p className="mt-2 text-text-secondary">
            Compare Mode A (LLM-only), Mode B (LLM + Jev hybrid), and Mode C (Hybrid + escalation) across verified success, latency, token usage, escalations, and cost.
          </p>
        </div>
        <div className="text-sm text-text-muted">
          {summary.total} matching execution{summary.total === 1 ? "" : "s"}
        </div>
      </div>

      {/* ── Filters ─────────────────────────────────────────────────────── */}
      <div className="mt-8 rounded-card border border-border-primary bg-surface-light p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-medium uppercase tracking-wider text-text-muted">Filters</h2>
          <button
            type="button"
            onClick={handleClearAll}
            className="rounded-button border border-border-primary bg-transparent px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-surface-700 hover:text-text-primary focus-ring"
          >
            Clear all filters
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Dataset */}
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-text-secondary">Dataset</span>
            <select
              value={filters.dataset}
              onChange={(e) =>
                updateFilter(
                  "dataset",
                  e.target.value as
                    | "All"
                    | "historical_mocked"
                    | "post_phase11_mocked"
                    | "demo_mocked"
                    | "live"
                )
              }
              className="rounded-input border border-border-primary bg-surface-light px-3 py-2 text-sm text-text-primary focus-ring"
            >
              <option value="All">All datasets</option>
              <option value="historical_mocked">Historical Mocked</option>
              <option value="post_phase11_mocked">Post-Phase 11 Mocked</option>
              <option value="demo_mocked">Demo Mocked</option>
              <option value="live">Live</option>
            </select>
          </label>

          {/* Execution type */}
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-text-secondary">Execution type</span>
            <select
              value={filters.execution_type}
              onChange={(e) =>
                updateFilter("execution_type", e.target.value as "All" | "mocked" | "live")
              }
              className="rounded-input border border-border-primary bg-surface-light px-3 py-2 text-sm text-text-primary focus-ring"
            >
              <option value="All">All types</option>
              <option value="mocked">Mocked</option>
              <option value="live">Live</option>
            </select>
          </label>

          {/* Task category */}
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-text-secondary">Task category</span>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
              }}
              className="rounded-input border border-border-primary bg-surface-light px-3 py-2 text-sm text-text-primary focus-ring"
            >
              <option value="All">All categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </label>

          {/* Task ID */}
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-text-secondary">Task ID</span>
            <input
              type="text"
              value={filters.task_id}
              onChange={(e) => {
                updateFilter("task_id", e.target.value);
              }}
              placeholder="e.g. kb_password_reset"
              className="rounded-input border border-border-primary bg-surface-light px-3 py-2 text-sm text-text-primary focus-ring"
            />
          </label>
        </div>
      </div>

      {/* ── Task coverage warning (fair comparison) ─────────────────────── */}
      {taskCoverageWarning && (
        <div className="mt-6 flex items-start gap-3 rounded-card border border-amber-500/30 bg-amber-500/10 p-4">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p className="text-sm text-amber-400/90">{taskCoverageWarning}</p>
        </div>
      )}

      {/* ── Summary KPI cards ───────────────────────────────────────────── */}
      <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <KpiCard
          title="Total Executions"
          value={String(summary.total)}
          subtitle="matching current filters"
        />
        <KpiCard
          title="Verified Success Rate"
          value={displayPercent(summary.verifiedSuccessRate)}
          subtitle="verified / total executions (primary metric)"
          status="verified"
        />
        <KpiCard
          title="Agent-Reported Success Rate"
          value={displayPercent(summary.agentReportedSuccessRate)}
          subtitle="agent self-reported / total (comparison only, not ground truth)"
        />
        <KpiCard
          title="Failed Executions"
          value={String(summary.failed)}
          subtitle="independent verification found failure"
          status="failed"
        />
        <KpiCard
          title="Unverifiable Executions"
          value={String(summary.unverifiable)}
          subtitle="insufficient evidence to judge"
          status="unverifiable"
        />
        <KpiCard
          title="Total Escalations"
          value={String(summary.totalEscalations)}
          subtitle="across all modes in selected filters"
        />
        <KpiCard
          title="Average Latency"
          value={displayDuration(summary.avgLatency)}
          subtitle="mean total execution latency (seconds)"
        />
      </div>

      {/* ── Comparison visualizations ────────────────────────────────────── */}
      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        {/* Verified success rate by mode */}
        <Card padding="lg">
          <CardHeader>
            <CardTitle>Verified Success Rate by Mode</CardTitle>
          </CardHeader>
          <CardContent>
            {verifiedRateData.length === 0 ? (
              <div className="flex h-[260px] items-center justify-center text-sm text-text-muted">
                No execution data for the current filters.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={verifiedRateData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2a2a4a" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tickFormatter={(v: number) => `${v}%`} tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: "rgba(148,163,184,0.08)" }}
                    contentStyle={CHART_TOOLTIP_STYLE}
                    formatter={(value: number) => [`${Number(value).toFixed(1)}%`, "Verified success rate"]}
                  />
                  <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                    {verifiedRateData.map((entry) => (
                      <Cell key={`bar-${entry.key}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Latency comparison by mode */}
        <Card padding="lg">
          <CardHeader>
            <CardTitle>Execution Latency by Mode</CardTitle>
          </CardHeader>
          <CardContent>
            {latencyData.length === 0 ? (
              <div className="flex h-[260px] items-center justify-center text-sm text-text-muted">
                No latency data for the current filters.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={latencyData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2a2a4a" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v: number) => String(displayDuration(v))} tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: "rgba(148,163,184,0.08)" }}
                    contentStyle={CHART_TOOLTIP_STYLE}
                    formatter={(value: number) => [displayDuration(value), "Mean latency"]}
                  />
                  <Bar dataKey="mean" radius={[4, 4, 0, 0]}>
                    {latencyData.map((entry) => (
                      <Cell key={`bar-${entry.key}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Token usage by mode */}
        <Card padding="lg">
          <CardHeader>
            <CardTitle>Token Usage by Mode</CardTitle>
          </CardHeader>
          <CardContent>
            {tokenData.length === 0 ? (
              <div className="flex h-[260px] items-center justify-center text-sm text-text-muted">
                No token data for the current filters.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={tokenData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2a2a4a" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v: number) => formatTokens(v)} tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: "rgba(148,163,184,0.08)" }}
                    contentStyle={CHART_TOOLTIP_STYLE}
                    formatter={(value: number) => [formatTokens(value), "Combined tokens (mean)"]}
                  />
                  <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                    {tokenData.map((entry) => (
                      <Cell key={`bar-${entry.key}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Secondary charts: escalations + cost ────────────────────────── */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card padding="lg">
          <CardHeader>
            <CardTitle>Escalations by Mode</CardTitle>
          </CardHeader>
          <CardContent>
            {escalationData.length === 0 ? (
              <div className="flex h-[260px] items-center justify-center text-sm text-text-muted">
                No escalation data for the current filters.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={escalationData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2a2a4a" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: "rgba(148,163,184,0.08)" }}
                    contentStyle={CHART_TOOLTIP_STYLE}
                    formatter={(value: number) => [Number(value), "Escalations"]}
                  />
                  <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                    {escalationData.map((entry) => (
                      <Cell key={`bar-${entry.key}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card padding="lg">
          <CardHeader>
            <CardTitle>Estimated Cost by Mode</CardTitle>
          </CardHeader>
          <CardContent>
            {hasCostComparison ? (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={costData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2a2a4a" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v: number) => String(displayCurrency(v))} tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: "rgba(148,163,184,0.08)" }}
                    contentStyle={CHART_TOOLTIP_STYLE}
                    formatter={(value: number) => [displayCurrency(value), "Estimated cost"]}
                  />
                  <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                    {costData.map((entry) => (
                      <Cell key={`bar-${entry.key}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-[260px] flex-col items-center justify-center gap-2 text-sm text-text-muted">
                <p>Cost data is not available for the selected dataset/filter.</p>
                <p className="text-xs">Estimated and actual cost comparisons require Phase 11 cost-annotated records.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Mode-specific summary cards ─────────────────────────────────── */}
      <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {MODES.map((m) => {
          const agg = modeAggregates[m];
          const bgClass = MODE_BG_CLASSES[m];
          return (
            <Card key={m} padding="lg" className={bgClass}>
              <CardHeader>
                <CardTitle>
                  Mode {m} — {MODE_SHORT_NAMES[m].replace("Mode ", "")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ModeSummaryCardInner mode={m} aggregate={agg} hasCostData={agg.has_cost_data} />
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* ── Mode comparison table ───────────────────────────────────────── */}
      <Card padding="lg" className="mt-8">
        <CardHeader>
          <CardTitle>Mode Metrics Comparison</CardTitle>
          <span className="text-xs text-text-muted">Research-grade metric comparison — values computed from the filtered record set</span>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-card border border-border-primary">
            <table className="w-full text-sm">
              <thead className="border-b border-border-primary bg-navy-800/60">
                <tr>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-text-muted">Metric</th>
                  {MODES.map((m) => (
                    <th key={m} className="px-3 py-2 text-center text-xs font-semibold uppercase tracking-wider text-text-muted">
                      Mode {m}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border-primary/50">
                <tr>
                  <td className="px-3 py-2 text-text-secondary">Total executions</td>
                  {MODES.map((m) => (
                    <td key={m} className="px-3 py-2 text-center text-text-secondary">{modeAggregates[m].run_count}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-3 py-2 text-text-secondary">Verified successes</td>
                  {MODES.map((m) => (
                    <td key={m} className="px-3 py-2 text-center text-text-secondary">{modeAggregates[m].verified_successes}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-3 py-2 text-text-secondary">Verified failures</td>
                  {MODES.map((m) => (
                    <td key={m} className="px-3 py-2 text-center text-text-secondary">{modeAggregates[m].verified_failures}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-3 py-2 text-text-secondary">Unverifiable</td>
                  {MODES.map((m) => (
                    <td key={m} className="px-3 py-2 text-center text-text-secondary">{modeAggregates[m].unverifiable}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-3 py-2 text-text-secondary">Agent-reported successes</td>
                  {MODES.map((m) => (
                    <td key={m} className="px-3 py-2 text-center text-text-secondary">{modeAggregates[m].agent_reported_successes}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-3 py-2 text-text-secondary">Verified success rate</td>
                  {MODES.map((m) => (
                    <td key={m} className="px-3 py-2 text-center text-text-secondary">
                      {modeAggregates[m].verified_success_rate != null ? displayPercent(modeAggregates[m].verified_success_rate) : "N/A"}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-3 py-2 text-text-secondary">Agent-reported success rate</td>
                  {MODES.map((m) => (
                    <td key={m} className="px-3 py-2 text-center text-text-secondary">
                      {modeAggregates[m].agent_reported_success_rate != null ? displayPercent(modeAggregates[m].agent_reported_success_rate) : "N/A"}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-3 py-2 text-text-secondary">Avg latency (mean)</td>
                  {MODES.map((m) => (
                    <td key={m} className="px-3 py-2 text-center text-text-secondary">{displayDuration(modeAggregates[m].latency_mean)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-3 py-2 text-text-secondary">Median latency</td>
                  {MODES.map((m) => (
                    <td key={m} className="px-3 py-2 text-center text-text-secondary">{displayDuration(modeAggregates[m].latency_median)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-3 py-2 text-text-secondary">LLM tokens (mean)</td>
                  {MODES.map((m) => (
                    <td key={m} className="px-3 py-2 text-center text-text-secondary">{formatNumber(modeAggregates[m].llm_tokens_mean)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-3 py-2 text-text-secondary">Jev tokens (mean)</td>
                  {MODES.map((m) => (
                    <td key={m} className="px-3 py-2 text-center text-text-secondary">{formatNumber(modeAggregates[m].jev_tokens_mean)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-3 py-2 text-text-secondary">Combined tokens (mean)</td>
                  {MODES.map((m) => (
                    <td key={m} className="px-3 py-2 text-center text-text-secondary">{formatNumber(modeAggregates[m].combined_tokens_mean)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-3 py-2 text-text-secondary">Escalations</td>
                  {MODES.map((m) => (
                    <td key={m} className="px-3 py-2 text-center text-text-secondary">{Number(modeAggregates[m].escalation_count ?? 0)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-3 py-2 text-text-secondary">Estimated total cost</td>
                  {MODES.map((m) => (
                    <td key={m} className="px-3 py-2 text-center text-text-secondary">
                      {modeAggregates[m].has_cost_data && modeAggregates[m].total_estimated_cost != null
                        ? displayCurrency(modeAggregates[m].total_estimated_cost, 6)
                        : "N/A"}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ── Mode-specific summary card (inner content) ──────────────────────────────

function ModeSummaryCardInner({
  mode,
  aggregate,
  hasCostData,
}: {
  mode: "A" | "B" | "C";
  aggregate: ModeAggregates;
  hasCostData: boolean;
}) {
  const bgClass = MODE_BG_CLASSES[mode];

  return (
    <div className={bgClass}>
      <div className="space-y-4">
        <KpiCard
          title="Total Executions"
          value={String(aggregate.run_count)}
          subtitle={MODE_SHORT_NAMES[mode]}
        />
        <KpiCard
          title="Verified Success Rate"
          value={aggregate.verified_success_rate != null ? displayPercent(aggregate.verified_success_rate) : "N/A"}
          subtitle="verified / total (primary metric)"
          status="verified"
        />
        <KpiCard
          title="Agent-Reported Success Rate"
          value={aggregate.agent_reported_success_rate != null ? displayPercent(aggregate.agent_reported_success_rate) : "N/A"}
          subtitle="agent self-reported / total (comparison only, not ground truth)"
        />
        <KpiCard
          title="Avg Latency"
          value={displayDuration(aggregate.latency_mean)}
          subtitle="mean execution latency"
        />
        <div className="grid grid-cols-2 gap-2">
          <KpiCard title="LLM Tokens" value={formatNumber(aggregate.llm_tokens_mean)} />
          <KpiCard title="Jev Tokens" value={formatNumber(aggregate.jev_tokens_mean)} />
        </div>
        <KpiCard
          title="Escalations"
          value={String(Number(aggregate.escalation_count ?? 0))}
          subtitle="escalation events recorded"
        />
        {hasCostData && aggregate.total_estimated_cost != null && (
          <KpiCard title="Est. Total Cost" value={displayCurrency(aggregate.total_estimated_cost, 6)} subtitle="estimated total cost" />
        )}
      </div>
    </div>
  );
}
