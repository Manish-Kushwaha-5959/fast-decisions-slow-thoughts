/**
 * Cost Analysis Page — Fast Decisions, Slow Thoughts FYP
 *
 * Research-grade cost analysis across the three agent execution modes.
 * Displays estimated and actual costs, provider-level breakdown, cost per task.
 *
 * Research integrity enforced:
 * - Missing values → N/A, never fabricated as zero
 * - Estimated cost ≠ actual billing (reference pricing × recorded tokens)
 * - Provider-level separation (Groq vs Jev)
 * - Cost data only shown when Phase 11 cost fields exist in the record
 * - Historical datasets without cost fields show N/A, not $0
 * - No causal claims from descriptive cost comparisons
 */

import { useMemo, useState } from "react";
import { useBenchmarks, useExperiments } from "../hooks/useBenchmarkData";
import { useFilterState } from "../components/filters/FilterPanel";
import type { BenchmarkRecord, BenchmarksFilters, ModeAggregates } from "../types/api";
import { MODES, MODE_SHORT_NAMES, MODE_COLORS, MODE_BG_CLASSES } from "../constants/modes";
import { computeModeAggregates, countVerificationOutcomes, calculateCostAggregates } from "../utils/metric-calculators";
import { displayPercent, displayCurrency } from "../utils/formatters";
import { KpiCard } from "../components/kpi/KpiCard";
import { Card, CardHeader, CardContent, CardTitle } from "../components/ui/Card";
import { NoRecordsFound } from "../components/loading-error";
import { AlertTriangle, DollarSign, PieChart as PieChartIcon, BarChart2, FileText, HelpCircle } from "lucide-react";
import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  PieChart,
  Pie,
  Legend,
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

// ── Chart tooltip style (matches existing design system) ──

const CHART_TOOLTIP_STYLE = {
  backgroundColor: "#1a1a2e",
  border: "1px solid #2a2a4a",
  borderRadius: 8,
  color: "#f1f5f9",
} as const;

// ── Pricing methodology info ──

const PRICING_INFO = {
  groqInput: 0.15,
  groqOutput: 0.60,
  jevInput: 0.042,
  jevOutput: 0.00,
  version: "2026-11-16-v1",
  groqModel: "Groq GPT-OSS 120B",
  jevModel: "Jev 1.14.0",
};

export function CostAnalysisPage() {
  const { filters, updateFilter, clearFilters } = useFilterState();
  const [category, setCategory] = useState<string>("All");
  const [showMethodology, setShowMethodology] = useState(false);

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

  // ── Per-mode aggregates (from shared metric helpers mirroring backend) ──

  const modeAggregates = useMemo((): Record<"A" | "B" | "C", ModeAggregates> => {
    const out = {} as Record<"A" | "B" | "C", ModeAggregates>;
    for (const m of MODES) {
      out[m] = computeModeAggregates(categoryRecords, m);
    }
    return out;
  }, [categoryRecords]);

  // ── Overall cost aggregates ──

  const overallCost = useMemo(() => calculateCostAggregates(categoryRecords), [categoryRecords]);

  // ── Cost availability check ──

  const hasAnyCostData = overallCost.has_cost_data;

  // ── Chart data preparation ──

  const estimatedCostByModeData = useMemo(
    () =>
      MODES.map((m) => ({ mode: m, agg: modeAggregates[m] }))
        .filter((x) => x.agg && x.agg.has_cost_data && x.agg.total_estimated_cost != null)
        .map((x) => ({
          key: `est-cost-${x.mode}`,
          name: MODE_SHORT_NAMES[x.mode],
          value: x.agg!.total_estimated_cost as number,
          groq: x.agg!.groq_estimated_cost ?? 0,
          jev: x.agg!.jev_estimated_cost ?? 0,
          mode: x.mode,
          fill: MODE_COLORS[x.mode],
        })),
    [modeAggregates]
  );

  const actualCostByModeData = useMemo(
    () =>
      MODES.map((m) => ({ mode: m, agg: modeAggregates[m] }))
        .filter((x) => x.agg && x.agg.has_cost_data && x.agg.groq_actual_cost != null)
        .map((x) => ({
          key: `act-cost-${x.mode}`,
          name: MODE_SHORT_NAMES[x.mode],
          value: x.agg!.groq_actual_cost ?? 0,
          groq: x.agg!.groq_actual_cost ?? 0,
          jev: 0,
          mode: x.mode,
          fill: MODE_COLORS[x.mode],
        })),
    [modeAggregates]
  );

  const costPerTaskData = useMemo(
    () =>
      MODES.map((m) => ({ mode: m, agg: modeAggregates[m] }))
        .filter((x) => x.agg && x.agg.has_cost_data && x.agg.avg_cost_per_task != null)
        .map((x) => ({
          key: `cost-per-task-${x.mode}`,
          name: MODE_SHORT_NAMES[x.mode],
          value: x.agg!.avg_cost_per_task as number,
          mode: x.mode,
          fill: MODE_COLORS[x.mode],
        })),
    [modeAggregates]
  );

  const costContributionData = useMemo(() => {
    if (!hasAnyCostData || overallCost.total_estimated_cost === null) return null;
    const groqShare = overallCost.groq_estimated_cost !== null
      ? (overallCost.groq_estimated_cost / overallCost.total_estimated_cost) * 100
      : 0;
    const jevShare = overallCost.jev_estimated_cost !== null
      ? (overallCost.jev_estimated_cost / overallCost.total_estimated_cost) * 100
      : 0;
    return [
      { name: "Groq (LLM)", value: groqShare, fill: "#3b82f6" },
      { name: "Jev (System One)", value: jevShare, fill: "#f97316" },
    ];
  }, [overallCost]);

  const hasEstimatedCostComparison = estimatedCostByModeData.length > 0;
  const hasActualCostComparison = actualCostByModeData.length > 0;
  const hasCostPerTaskComparison = costPerTaskData.length > 0;

  // ── Summary statistics ──

  const summary = useMemo(() => {
    const total = categoryRecords.length;
    const counts = countVerificationOutcomes(categoryRecords);
    const verifiedSuccessRate = total > 0 ? counts.verified / total : null;

    return {
      total,
      verified: counts.verified,
      failed: counts.failed,
      unverifiable: counts.unverifiable,
      verifiedSuccessRate,
    };
  }, [categoryRecords]);

  // ── Handlers ──

  const handleClearAll = () => {
    clearFilters();
    setCategory("All");
  };

  // ── Loading / error / empty states ──

  if (isLoading) {
    return (
      <div className="p-8 md:p-12">
        <h1 className="text-3xl font-bold tracking-tight text-text-primary">Cost Analysis</h1>
        <p className="mt-4 text-text-secondary">
          Per-mode cost data: estimated vs actual cost, cost share breakdown, cost per task.
        </p>
        <div className="mt-8">
          <div className="flex h-64 items-center justify-center rounded-card border border-border-primary bg-surface-light p-6">
            <span className="animate-pulse text-text-muted">Loading cost analysis data...</span>
          </div>
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-8 md:p-12">
        <h1 className="text-3xl font-bold tracking-tight text-text-primary">Cost Analysis</h1>
        <div className="mt-8 rounded-card border border-red-500/30 bg-red-500/10 p-6">
          <p className="text-sm text-red-400">
            Error loading cost analysis data: {error?.message || "Unknown error"}
          </p>
        </div>
      </div>
    );
  }

  if (categoryRecords.length === 0) {
    return (
      <div className="p-8 md:p-12">
        <h1 className="text-3xl font-bold tracking-tight text-text-primary">Cost Analysis</h1>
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

  // ── Render ──

  return (
    <div className="p-8 md:p-12">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-text-primary">Cost Analysis</h1>
          <p className="mt-2 text-text-secondary">
            Per-mode cost data: estimated vs actual cost, provider-level breakdown, cost per task.
          </p>
        </div>
        <div className="flex items-center gap-4 text-sm text-text-muted">
          <span>{summary.total} matching execution{summary.total === 1 ? "" : "s"}</span>
          <button
            type="button"
            onClick={() => setShowMethodology(!showMethodology)}
            className="flex items-center gap-1.5 rounded-button border border-border-primary bg-transparent px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-surface-700 hover:text-text-primary focus-ring"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            Methodology
          </button>
        </div>
      </div>

      {/* Pricing methodology panel */}
      {showMethodology && (
        <div className="mt-6 rounded-card border border-violet-500/30 bg-violet-500/10 p-6">
          <div className="flex items-start gap-3">
            <FileText className="mt-0.5 h-5 w-5 shrink-0 text-violet-400" />
            <div className="text-sm text-text-secondary space-y-2">
              <p className="font-medium text-violet-300">Pricing Methodology & Limitations</p>
              <p>
                <strong>Estimated cost</strong> = reference pricing × recorded tokens (economic estimate, not billing).
                <br />
                <strong>Actual cost</strong> = measured expenditure (only when available; Groq free-tier = $0; Jev actual not established).
              </p>
              <p>
                Reference pricing (v{PRICING_INFO.version}):
                <ul className="list-disc list-inside mt-1 space-y-0.5">
                  <li>{PRICING_INFO.groqModel}: ${PRICING_INFO.groqInput}/M input, ${PRICING_INFO.groqOutput}/M output</li>
                  <li>{PRICING_INFO.jevModel}: ${PRICING_INFO.jevInput}/M input, ${PRICING_INFO.jevOutput}/M output</li>
                </ul>
              </p>
              <p>
                <strong>Data availability:</strong> Cost fields exist only in Phase 11 datasets (<code className="font-mono bg-surface-700 px-1 rounded">post_phase11_mocked</code> and <code className="font-mono bg-surface-700 px-1 rounded">live</code>).
                Historical and demo mocked datasets lack cost fields and display as N/A.
              </p>
              <p className="text-amber-400/90">
                <strong>Never compare</strong> datasets with different cost availability — missing costs are N/A, not $0.
              </p>
            </div>
          </div>
        </div>
      )}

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

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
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

          {/* Cost availability indicator */}
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-text-secondary">Cost Data</span>
            <div className="rounded-input border border-border-primary bg-surface-light px-3 py-2 text-sm">
              <span className={hasAnyCostData ? "text-emerald-400" : "text-amber-400"}>
                {hasAnyCostData ? "Available ✓" : "Unavailable — N/A"}
              </span>
            </div>
          </label>
        </div>
      </div>

      {/* ── Cost Availability Notice ────────────────────────────────────── */}
      {!hasAnyCostData && (
        <div className="mt-6 flex items-start gap-3 rounded-card border border-amber-500/30 bg-amber-500/10 p-4">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p className="text-sm text-amber-400/90">
            <strong>No cost data available</strong> for the selected dataset/filter combination.
            Cost fields exist only in Phase 11 datasets (post_phase11_mocked, live).
            Historical mocked and demo mocked datasets lack cost fields entirely.
            Select a dataset with cost fields to see cost analysis.
          </p>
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
          title={hasAnyCostData ? "Est. Total Cost" : "Est. Total Cost"}
          value={hasAnyCostData && overallCost.total_estimated_cost != null
            ? displayCurrency(overallCost.total_estimated_cost, 6)
            : "N/A"}
          subtitle="estimated economic cost (reference pricing × tokens)"
          icon={<DollarSign className="h-4 w-4" />}
        />
        <KpiCard
          title="Cost Data Availability"
          value={hasAnyCostData ? "Available" : "N/A"}
          subtitle={hasAnyCostData ? "Phase 11 cost fields present" : "No cost fields in selected data"}
          status={hasAnyCostData ? "verified" : "n-a"}
        />
      </div>

      {/* ── Estimated Cost by Mode ─────────────────────────────────────── */}
      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <Card padding="lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart2 className="h-4 w-4 text-text-muted" />
              Estimated Cost by Mode
            </CardTitle>
          </CardHeader>
          <CardContent>
            {hasEstimatedCostComparison ? (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={estimatedCostByModeData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2a2a4a" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v: number) => String(displayCurrency(v, 6))} tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: "rgba(148,163,184,0.08)" }}
                    contentStyle={CHART_TOOLTIP_STYLE}
                    formatter={(value: number, name: string) => {
                      const entry = costContributionData?.find((d) => d.name === name);
                      if (!entry) return [String(value), "Share"];
                      if (name === "value") return [String(value), "Share"];
                      if (name === "Groq (LLM)") return [String(value), "Groq Share"];
                      if (name === "Jev (System One)") return [String(value), "Jev Share"];
                      return [String(value), name];
                    }}
                  />
                  <Bar dataKey="value" radius={[4, 4, 0, 0]} stackId="a">
                    {estimatedCostByModeData.map((entry) => (
                      <Cell key={`bar-${entry.key}`} fill={entry.fill} />
                    ))}
                  </Bar>
                  <Bar dataKey="groq" radius={[4, 4, 0, 0]} stackId="a" fill="#3b82f6" fillOpacity={0.6} />
                  <Bar dataKey="jev" radius={[4, 4, 0, 0]} stackId="a" fill="#f97316" fillOpacity={0.6} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-[280px] flex-col items-center justify-center gap-2 text-sm text-text-muted">
                <DollarSign className="h-8 w-8 text-text-muted/50" />
                <p>Estimated cost data not available for the selected dataset/filter.</p>
                <p className="text-xs">Requires Phase 11 cost-annotated records.</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Actual Cost by Mode */}
        <Card padding="lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-4 w-4 text-text-muted" />
              Actual Cost by Mode
            </CardTitle>
          </CardHeader>
          <CardContent>
            {hasActualCostComparison ? (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={actualCostByModeData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2a2a4a" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v: number) => String(displayCurrency(v, 6))} tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: "rgba(148,163,184,0.08)" }}
                    contentStyle={CHART_TOOLTIP_STYLE}
                    formatter={(value: number, name: string) => {
                      const entry = actualCostByModeData.find((d) => d.name === name);
                      if (!entry) return [displayCurrency(value, 6), "Actual Total"];
                      if (name === "value") return [displayCurrency(value, 6), "Actual Total"];
                      if (name === "groq") return [displayCurrency(value, 6), "Groq Actual"];
                      if (name === "jev") return [displayCurrency(value, 6), "Jev Actual"];
                      return [displayCurrency(value, 6), name];
                    }}
                  />
                  <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                    {actualCostByModeData.map((entry) => (
                      <Cell key={`bar-${entry.key}`} fill={entry.fill} />
                    ))}
                  </Bar>
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-[280px] flex-col items-center justify-center gap-2 text-sm text-text-muted">
                <DollarSign className="h-8 w-8 text-text-muted/50" />
                <p>Actual cost data not available.</p>
                <p className="text-xs">Groq free-tier = $0; Jev actual cost not established.</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Cost Per Task */}
        <Card padding="lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <PieChartIcon className="h-4 w-4 text-text-muted" />
              Cost Per Verified Task
            </CardTitle>
          </CardHeader>
          <CardContent>
            {hasCostPerTaskComparison ? (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={costPerTaskData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2a2a4a" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v: number) => String(displayCurrency(v, 6))} tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: "rgba(148,163,184,0.08)" }}
                    contentStyle={CHART_TOOLTIP_STYLE}
                    formatter={(value: number) => [displayCurrency(value, 6), "Cost / verified task"]}
                  />
                  <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                    {costPerTaskData.map((entry) => (
                      <Cell key={`bar-${entry.key}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-[280px] flex-col items-center justify-center gap-2 text-sm text-text-muted">
                <PieChartIcon className="h-8 w-8 text-text-muted/50" />
                <p>Cost per task not available.</p>
                <p className="text-xs">Requires Phase 11 data with verified successes.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Cost Contribution Share + Provider Breakdown ────────────────── */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {/* Cost Contribution Share (Pie) */}
        <Card padding="lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <PieChartIcon className="h-4 w-4 text-text-muted" />
              Estimated Cost Contribution Share
            </CardTitle>
          </CardHeader>
          <CardContent>
            {costContributionData && costContributionData[0].value + costContributionData[1].value > 0 ? (
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie
                    data={costContributionData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={90}
                    paddingAngle={2}
                    label={({ name, value }) => `${name}: ${(value).toFixed(1)}%`}
                    labelLine={false}
                  >
                    {costContributionData.map((entry) => (
                      <Cell key={`cell-${entry.name}`} fill={entry.fill} />
                    ))}
                  </Pie>
                  <Tooltip
                    cursor={{ fill: "rgba(148,163,184,0.08)" }}
                    contentStyle={CHART_TOOLTIP_STYLE}
                    formatter={(value: number) => [`${value.toFixed(1)}%`, "Share"]}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-[280px] flex-col items-center justify-center gap-2 text-sm text-text-muted">
                <PieChartIcon className="h-8 w-8 text-text-muted/50" />
                <p>Cost contribution data not available.</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Provider-level breakdown table */}
        <Card padding="lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-4 w-4 text-text-muted" />
              Provider-Level Cost Breakdown
            </CardTitle>
          </CardHeader>
          <CardContent>
            {hasAnyCostData ? (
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
                      <td className="px-3 py-2 text-text-secondary">Est. Groq Cost</td>
                      {MODES.map((m) => (
                        <td key={m} className="px-3 py-2 text-center text-text-secondary">
                          {modeAggregates[m].has_cost_data && modeAggregates[m].groq_estimated_cost != null
                            ? displayCurrency(modeAggregates[m].groq_estimated_cost, 6)
                            : "N/A"}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 text-text-secondary">Est. Jev Cost</td>
                      {MODES.map((m) => (
                        <td key={m} className="px-3 py-2 text-center text-text-secondary">
                          {modeAggregates[m].has_cost_data && modeAggregates[m].jev_estimated_cost != null
                            ? displayCurrency(modeAggregates[m].jev_estimated_cost, 6)
                            : "N/A"}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 text-text-secondary">Est. Total Cost</td>
                      {MODES.map((m) => (
                        <td key={m} className="px-3 py-2 text-center text-text-secondary">
                          {modeAggregates[m].has_cost_data && modeAggregates[m].total_estimated_cost != null
                            ? displayCurrency(modeAggregates[m].total_estimated_cost, 6)
                            : "N/A"}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 text-text-secondary">Actual Groq Cost</td>
                      {MODES.map((m) => (
                        <td key={m} className="px-3 py-2 text-center text-text-secondary">
                          {modeAggregates[m].has_cost_data && modeAggregates[m].groq_actual_cost != null
                            ? displayCurrency(modeAggregates[m].groq_actual_cost, 6)
                            : "N/A"}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 text-text-secondary">Actual Jev Cost</td>
                      {MODES.map((m) => (
                        <td key={m} className="px-3 py-2 text-center text-text-secondary">
                          {modeAggregates[m].has_cost_data
                            ? "N/A (not available)"
                            : "N/A"}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 text-text-secondary">Actual Total Cost</td>
                      {MODES.map((m) => (
                        <td key={m} className="px-3 py-2 text-center text-text-secondary">
                          {modeAggregates[m].has_cost_data && modeAggregates[m].total_actual_cost != null
                            ? displayCurrency(modeAggregates[m].total_actual_cost, 6)
                            : "N/A"}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 text-text-secondary">Pricing Version</td>
                      {MODES.map((m) => (
                        <td key={m} className="px-3 py-2 text-center text-text-secondary">
                          {modeAggregates[m].pricing_version ?? "N/A"}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 text-text-secondary">Usage Methods</td>
                      {MODES.map((m) => (
                        <td key={m} className="px-3 py-2 text-center text-text-secondary">
                          {modeAggregates[m].usage_methods?.join(", ") ?? "N/A"}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="flex h-[280px] flex-col items-center justify-center gap-2 text-sm text-text-muted">
                <DollarSign className="h-8 w-8 text-text-muted/50" />
                <p>Provider-level cost breakdown not available.</p>
                <p className="text-xs">Requires Phase 11 cost-annotated records.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Mode-specific cost summary cards ────────────────────────────── */}
      {hasAnyCostData && (
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {MODES.map((m) => {
            const agg = modeAggregates[m];
            const bgClass = MODE_BG_CLASSES[m];
            if (!agg.has_cost_data) return null;
            return (
              <Card key={m} padding="lg" className={bgClass}>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    Mode {m} — {MODE_SHORT_NAMES[m].replace("Mode ", "")}
                    <DollarSign className="h-4 w-4" />
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <KpiCard
                    title="Est. Groq Cost"
                    value={agg.groq_estimated_cost != null ? displayCurrency(agg.groq_estimated_cost, 6) : "N/A"}
                  />
                  <KpiCard
                    title="Est. Jev Cost"
                    value={agg.jev_estimated_cost != null ? displayCurrency(agg.jev_estimated_cost, 6) : "N/A"}
                  />
                  <KpiCard
                    title="Est. Total Cost"
                    value={agg.total_estimated_cost != null ? displayCurrency(agg.total_estimated_cost, 6) : "N/A"}
                    subtitle="reference pricing × recorded tokens"
                  />
                  <div className="border-t border-border-primary/50 my-2" />
                  <KpiCard
                    title="Actual Groq Cost"
                    value={agg.groq_actual_cost != null ? displayCurrency(agg.groq_actual_cost, 6) : "N/A"}
                    subtitle={agg.groq_actual_cost === 0 ? "Groq free-tier" : undefined}
                  />
                  <KpiCard
                    title="Actual Total Cost"
                    value={agg.total_actual_cost != null ? displayCurrency(agg.total_actual_cost, 6) : "N/A"}
                  />
                  <div className="border-t border-border-primary/50 my-2" />
                  <KpiCard
                    title="Cost / Verified Task"
                    value={agg.avg_cost_per_task != null ? displayCurrency(agg.avg_cost_per_task, 6) : "N/A"}
                    subtitle="estimated total / verified successes"
                  />
                  <KpiCard
                    title="Pricing Version"
                    value={agg.pricing_version ?? "N/A"}
                    subtitle={agg.usage_methods?.join(", ") ?? "N/A"}
                  />
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* ── Research Integrity Notice ──────────────────────────────────── */}
      <div className="mt-8 rounded-card border border-border-primary bg-surface-light p-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p className="text-xs text-text-secondary">
            <strong>Research integrity notice:</strong> All cost figures shown are <strong>estimated equivalent costs</strong>
            calculated from recorded token usage × reference pricing ({PRICING_INFO.version}).
            They are <strong>not actual provider invoices</strong>. Actual costs (where shown) reflect measured expenditure:
            Groq mocked = $0 (free-tier assumption); Jev actual not established. Historical and demo mocked datasets
            lack cost fields entirely and display as N/A. Never compare datasets with different cost availability.
          </p>
        </div>
      </div>
    </div>
  );
}