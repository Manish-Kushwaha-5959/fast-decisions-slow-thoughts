/**
 * Escalation Analysis Page — Fast Decisions, Slow Thoughts FYP
 *
 * Research-grade escalation analysis across the three agent execution modes.
 * Displays:
 *   - Escalation overview KPIs (total events, executions with escalations, frequency, post-escalation success)
 *   - Escalations by mode (visualization)
 *   - Escalation type breakdown: tool-selection vs completion (visualization)
 *   - Escalations by task (visualization)
 *   - Escalation frequency by mode (execution group denominator)
 *   - Effectiveness: descriptive comparison of executions with vs without escalations
 *
 * Research integrity enforced:
 * - Actual escalation events are counted; evaluations without triggering events are NOT counted
 * - Verified/failed/unverifiable kept separate; unverifiable never success/failure
 * - No causal claims from descriptive comparisons (escalation effectiveness shown descriptively)
 * - Missing values → N/A, never fabricated as zero
 * - Sample sizes/context always reported alongside rates
 * - No fabricated escalation events
 */

import { useMemo, useState } from "react";
import { useBenchmarks, useExperiments } from "../hooks/useBenchmarkData";
import { useFilterState } from "../components/filters/FilterPanel";
import type { BenchmarkRecord, BenchmarksFilters } from "../types/api";
import { MODES, MODE_SHORT_NAMES, MODE_COLORS } from "../constants/modes";
import { computeEscalationSummary, countVerificationOutcomes, calculateLatencyStats } from "../utils/metric-calculators";
import { displayPercent, displayDuration } from "../utils/formatters";
import { KpiCard } from "../components/kpi/KpiCard";
import { Card, CardHeader, CardContent, CardTitle } from "../components/ui/Card";
import { NoRecordsFound } from "../components/loading-error";
import { AlertTriangle, Zap, Activity } from "lucide-react";
import {
  BarChart,
  Bar,
  Cell,
  PieChart,
  Pie,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  Legend,
} from "recharts";

const CHART_TOOLTIP_STYLE = {
  backgroundColor: "#1a1a2e",
  border: "1px solid #2a2a4a",
  borderRadius: 8,
  color: "#f1f5f9",
} as const;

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

// ── Page component ──────────────────────────────────────────────────────────

export function EscalationAnalysisPage() {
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

  // ── Escalation summary (shared helper mirroring backend) ──────────────────

  const escalation = useMemo(
    () => computeEscalationSummary(categoryRecords),
    [categoryRecords]
  );

  const escalatedRecords = useMemo(
    () => categoryRecords.filter((r) => (r.escalation_count ?? 0) > 0),
    [categoryRecords]
  );

  const nonEscalatedRecords = useMemo(
    () => categoryRecords.filter((r) => (r.escalation_count ?? 0) === 0),
    [categoryRecords]
  );

  const escalatedStats = useMemo(
    () => countVerificationOutcomes(escalatedRecords),
    [escalatedRecords]
  );

  const nonEscalatedStats = useMemo(
    () => countVerificationOutcomes(nonEscalatedRecords),
    [nonEscalatedRecords]
  );

  const escalatedLatency = useMemo(
    () => calculateLatencyStats(escalatedRecords, "total_latency_seconds"),
    [escalatedRecords]
  );

  const nonEscalatedLatency = useMemo(
    () => calculateLatencyStats(nonEscalatedRecords, "total_latency_seconds"),
    [nonEscalatedRecords]
  );

  // ── Escalations by task (descending) ──────────────────────────────────────

  const taskEscalations = useMemo(() => {
    const map = new Map<string, { taskId: string; escalations: number; executions: number }>();
    for (const r of categoryRecords) {
      const taskId = r.task_id ?? "unknown";
      const esc = r.escalation_count ?? 0;
      if (esc <= 0) continue;
      const entry = map.get(taskId) ?? { taskId, escalations: 0, executions: 0 };
      entry.escalations += esc;
      entry.executions += 1;
      map.set(taskId, entry);
    }
    return Array.from(map.values()).sort((a, b) => b.escalations - a.escalations);
  }, [categoryRecords]);

  const taskEscalationData = useMemo(
    () =>
      taskEscalations.slice(0, 10).map((t) => ({
        key: `task-${t.taskId}`,
        name: t.taskId.replace(/_/g, " "),
        value: t.escalations,
        taskId: t.taskId,
      })),
    [taskEscalations]
  );

  // ── Chart data ────────────────────────────────────────────────────────────

  const escalationByModeData = useMemo(
    () =>
      MODES.map((m) => ({
        key: `esc-mode-${m}`,
        name: MODE_SHORT_NAMES[m],
        value: escalation.per_mode[m].count,
        mode: m,
        fill: MODE_COLORS[m],
      })),
    [escalation]
  );

  const escalationTypeData = useMemo(() => {
    let tool = 0;
    let completion = 0;
    for (const m of MODES) {
      tool += escalation.per_mode[m].tool_selection;
      completion += escalation.per_mode[m].completion;
    }
    return [
      { name: "Tool-Selection Escalations", value: tool, fill: MODE_COLORS.C },
      { name: "Completion Escalations", value: completion, fill: MODE_COLORS.B },
    ];
  }, [escalation]);

  const escalationFrequencyData = useMemo(
    () =>
      MODES.map((m) => ({
        key: `freq-mode-${m}`,
        name: MODE_SHORT_NAMES[m],
        value: escalation.per_mode[m].frequency,
        mode: m,
        fill: MODE_COLORS[m],
      })),
    [escalation]
  );

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleClearAll = () => {
    clearFilters();
    setCategory("All");
  };

  // ── Loading / error / empty states ─────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="p-8 md:p-12">
        <h1 className="text-3xl font-bold tracking-tight text-text-primary">Escalation Analysis</h1>
        <p className="mt-4 text-text-secondary">
          Analyze escalation events, breakdown by mode/task, and evaluate escalation effectiveness.
        </p>
        <div className="mt-8">
          <div className="flex h-64 items-center justify-center rounded-card border border-border-primary bg-surface-light p-6">
            <span className="animate-pulse text-text-muted">Loading escalation data...</span>
          </div>
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-8 md:p-12">
        <h1 className="text-3xl font-bold tracking-tight text-text-primary">Escalation Analysis</h1>
        <div className="mt-8 rounded-card border border-red-500/30 bg-red-500/10 p-6">
          <p className="text-sm text-red-400">
            Error loading escalation data: {error?.message || "Unknown error"}
          </p>
        </div>
      </div>
    );
  }

  const hasNoEscalations = escalation.overall.total_escalations === 0;

  if (!hasNoEscalations && categoryRecords.length === 0) {
    return (
      <div className="p-8 md:p-12">
        <h1 className="text-3xl font-bold tracking-tight text-text-primary">Escalation Analysis</h1>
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
          <h1 className="text-3xl font-bold tracking-tight text-text-primary">Escalation Analysis</h1>
          <p className="mt-2 text-text-secondary">
            Analyze uncertainty-triggered escalation events, breakdowns by mode and task, and descriptive effectiveness.
          </p>
        </div>
        <div className="text-sm text-text-muted">
          {categoryRecords.length} matching execution{categoryRecords.length === 1 ? "" : "s"}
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

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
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

          {/* Mode */}
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-text-secondary">Mode</span>
            <select
              value={filters.mode}
              onChange={(e) => updateFilter("mode", e.target.value as "All" | "A" | "B" | "C")}
              className="rounded-input border border-border-primary bg-surface-light px-3 py-2 text-sm text-text-primary focus-ring"
            >
              <option value="All">All modes</option>
              <option value="A">A — LLM-only</option>
              <option value="B">B — LLM + Jev</option>
              <option value="C">C — Hybrid + Escalation</option>
            </select>
          </label>

          {/* Task category */}
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-text-secondary">Task category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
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
              onChange={(e) => updateFilter("task_id", e.target.value)}
              placeholder="e.g. kb_password_reset"
              className="rounded-input border border-border-primary bg-surface-light px-3 py-2 text-sm text-text-primary focus-ring"
            />
          </label>
        </div>
      </div>

      {/* ── Escalation overview KPIs ────────────────────────────────────── */}
      <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Total Escalations"
          value={String(escalation.overall.total_escalations)}
          subtitle="actual escalation events recorded"
        />
        <KpiCard
          title="Executions with Escalations"
          value={String(escalatedRecords.length)}
          subtitle="executions that experienced escalation"
        />
        <KpiCard
          title="Escalation Frequency"
          value={displayPercent(escalation.overall.overall_frequency)}
          subtitle="escalations / total executions (selected set)"
        />
        <KpiCard
          title="Success Rate After Escalation"
          value={
            escalation.overall.success_rate_after_escalation != null
              ? displayPercent(escalation.overall.success_rate_after_escalation)
              : "N/A"
          }
          subtitle="escalations that succeeded / total escalations"
        />
      </div>

      {hasNoEscalations ? (
        /* ── Empty state: no escalation events recorded ─────────────────── */
        <div className="mt-8 rounded-card border border-border-primary bg-surface-light p-12 text-center">
          <Activity className="mx-auto mb-4 h-10 w-10 text-text-muted" />
          <h2 className="text-lg font-semibold text-text-primary">No escalation events recorded</h2>
          <p className="mt-2 text-sm text-text-secondary">
            No actual escalation events were found for the selected dataset and filters.
          </p>
          <p className="mt-2 text-sm text-text-secondary">
            Escalation evaluations (uncertainty checks) that did not trigger an event are evaluated separately and are not counted here.
          </p>
          <p className="mt-2 text-xs text-text-muted">
            Do not fabricate escalation events; the results above are based solely on recorded escalation fields.
          </p>
        </div>
      ) : (
        <>
          {/* ── Escalation charts ────────────────────────────────────────── */}
          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            {/* Escalations by mode */}
            <Card padding="lg">
              <CardHeader>
                <CardTitle>Escalations by Mode</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={escalationByModeData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#2a2a4a" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                    <Tooltip cursor={{ fill: "rgba(148,163,184,0.08)" }} contentStyle={CHART_TOOLTIP_STYLE} formatter={(value: number) => [Number(value), "Escalations"]} />
                    <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                      {escalationByModeData.map((entry) => (
                        <Cell key={`bar-${entry.key}`} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Escalation type breakdown */}
            <Card padding="lg">
              <CardHeader>
                <CardTitle>Escalation Type Breakdown</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={260}>
                  <PieChart>
                    <Pie
                      data={escalationTypeData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={80}
                      paddingAngle={2}
                    >
                      {escalationTypeData.map((entry) => (
                        <Cell key={`cell-${entry.name}`} fill={entry.fill} />
                      ))}
                    </Pie>
                    <Tooltip cursor={{ fill: "rgba(148,163,184,0.08)" }} contentStyle={CHART_TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          {/* ── Escalations by task + frequency ────────────────────────── */}
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            {/* Escalations by task */}
            <Card padding="lg">
              <CardHeader>
                <CardTitle>Escalations by Task</CardTitle>
              </CardHeader>
              <CardContent>
                {taskEscalationData.length === 0 ? (
                  <div className="flex h-[260px] items-center justify-center text-sm text-text-muted">
                    No task-level escalation data available.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={taskEscalationData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#2a2a4a" vertical={false} />
                      <XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                      <Tooltip cursor={{ fill: "rgba(148,163,184,0.08)" }} contentStyle={CHART_TOOLTIP_STYLE} formatter={(value: number) => [Number(value), "Escalations"]} />
                      <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                        {taskEscalationData.map((entry) => (
                          <Cell key={`bar-${entry.key}`} fill={MODE_COLORS.C} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            {/* Escalation frequency by mode */}
            <Card padding="lg">
              <CardHeader>
                <CardTitle>Escalation Frequency by Mode</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={escalationFrequencyData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#2a2a4a" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={tickFormatPercent} domain={[0, 1]} axisLine={false} tickLine={false} />
                    <Tooltip cursor={{ fill: "rgba(148,163,184,0.08)" }} contentStyle={CHART_TOOLTIP_STYLE} formatter={(value: number) => [String(value), "Escalation frequency"]} />
                    <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                      {escalationFrequencyData.map((entry) => (
                        <Cell key={`bar-${entry.key}`} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          {/* ── Escalation effectiveness (descriptive) ──────────────────── */}
          <div className="mt-8">
            <h2 className="text-sm font-medium uppercase tracking-wider text-text-muted">Escalation Effectiveness</h2>
            <p className="mt-1 text-xs text-text-muted">
              Descriptive comparison only — no causal claims are made from these results.
            </p>

            <div className="mt-4 grid gap-6 md:grid-cols-2">
              {/* With escalations */}
              <Card padding="lg">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Zap className="h-4 w-4 text-amber-400" />
                    Executions With Escalations
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-text-secondary">Verified</span>
                    <span className="font-medium text-text-primary">{escalatedStats.verified}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-text-secondary">Failed</span>
                    <span className="font-medium text-text-primary">{escalatedStats.failed}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-text-secondary">Unverifiable</span>
                    <span className="font-medium text-text-primary">{escalatedStats.unverifiable}</span>
                  </div>
                  <div className="my-2 border-t border-border-primary/50" />
                  <div className="text-sm">
                    <span className="text-text-secondary">Mean latency: </span>
                    <span className="font-medium text-text-primary">{displayDuration(escalatedLatency.mean)}</span>
                  </div>
                </CardContent>
              </Card>

              {/* Without escalations */}
              <Card padding="lg">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-emerald-400" />
                    Executions Without Escalations
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-text-secondary">Verified</span>
                    <span className="font-medium text-text-primary">{nonEscalatedStats.verified}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-text-secondary">Failed</span>
                    <span className="font-medium text-text-primary">{nonEscalatedStats.failed}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-text-secondary">Unverifiable</span>
                    <span className="font-medium text-text-primary">{nonEscalatedStats.unverifiable}</span>
                  </div>
                  <div className="my-2 border-t border-border-primary/50" />
                  <div className="text-sm">
                    <span className="text-text-secondary">Mean latency: </span>
                    <span className="font-medium text-text-primary">{displayDuration(nonEscalatedLatency.mean)}</span>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Descriptive caveat */}
            <div className="mt-4 rounded-card border border-border-primary bg-surface-light p-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <p className="text-xs text-text-secondary">
                  Differences between escalated and non-escalated executions are descriptive comparisons only.
                  They do not establish that escalation caused improved outcomes; sample sizes may be small, and
                  escalated executions may differ systematically from the comparison group.
                </p>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// Helper for YAxis percent ticks
const tickFormatPercent = (v: number) => `${Number(v) * 100}%`;
