/**
 * Benchmark Analytics Page — Fast Decisions, Slow Thoughts FYP
 *
 * Premium research-grade analytics for benchmark experimental results.
 * Fetches records from the FastAPI backend (/api/v1/benchmarks) and experiment
 * metadata (/api/v1/experiments), then renders a professional, data-driven
 * exploration of the three agent execution modes.
 *
 * Research integrity enforced:
 * - Verified/failed/unverifiable kept separate (never merged)
 * - Unverifiable is never classified as success or failure
 * - Primary verified success rate = verified successes / total executions
 * - Agent-reported success rate kept as a separate, clearly-labelled metric
 * - Missing values → N/A, never fabricated as zero
 * - Mode A Jev tokens null, not zero
 * - Mocked/live data never mixed without explicit selection
 * - Cost data only shown when Phase 11 fields exist
 */

import { useMemo, useState } from "react";
import { useBenchmarks, useExperiments } from "../hooks/useBenchmarkData";
import { useFilterState } from "../components/filters/FilterPanel";
import type { BenchmarkRecord, BenchmarksFilters } from "../types/api";
import { MODE_COLORS, MODE_BG_CLASSES } from "../constants/modes";
import { OUTCOME_COLORS, OUTCOME_BG_CLASSES } from "../constants/verification";
import { countVerificationOutcomes } from "../utils/metric-calculators";
import { displayPercent, displayDuration, formatBoolean } from "../utils/formatters";
import { KpiCard } from "../components/kpi/KpiCard";
import { Card, CardHeader, CardContent, CardTitle } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { NoRecordsFound } from "../components/loading-error";
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  Legend,
} from "recharts";
import {
  Search,
  ChevronLeft,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
} from "lucide-react";

// ── Sortable column configuration ───────────────────────────────────────────

type SortKey =
  | "run_id"
  | "task_id"
  | "mode"
  | "execution_type"
  | "outcome"
  | "agent_reported_success"
  | "iterations"
  | "tool_calls"
  | "total_latency_seconds"
  | "combined_tokens"
  | "total_estimated_cost"
  | "dataset";

type SortDir = "asc" | "desc";

interface ColumnDef {
  key: SortKey;
  header: string;
  align?: "left" | "right" | "center";
  sortable?: boolean;
  className?: string;
}

const COLUMNS: ColumnDef[] = [
  { key: "run_id", header: "Run ID", sortable: true, className: "font-mono text-xs text-text-primary" },
  { key: "task_id", header: "Task ID", sortable: true, className: "font-mono text-xs" },
  { key: "mode", header: "Mode", align: "center", sortable: true },
  { key: "execution_type", header: "Execution", align: "center", sortable: true },
  { key: "outcome", header: "Verification", align: "center", sortable: true },
  { key: "agent_reported_success", header: "Agent Success", align: "center", sortable: true },
  { key: "iterations", header: "Iter.", align: "right", sortable: true },
  { key: "tool_calls", header: "Tool Calls", align: "right", sortable: true },
  { key: "total_latency_seconds", header: "Latency", align: "right", sortable: true },
  { key: "combined_tokens", header: "Tokens", align: "right", sortable: true },
  { key: "total_estimated_cost", header: "Est. Cost", align: "right", sortable: true },
  { key: "dataset", header: "Dataset", sortable: true },
];

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

// ── Helpers ─────────────────────────────────────────────────────────────────

/** Convert the shared FilterState into API query params (server-side filters). */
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
    verification_outcome:
      f.verification_outcome === "All" ? undefined : f.verification_outcome,
    dataset: f.dataset === "All" ? undefined : f.dataset,
    task_id: f.task_id.trim() ? f.task_id.trim() : undefined,
    // Bounded dataset (~150 rows max). Fetch the full filtered set so that
    // free-text search, multi-column sort and pagination operate client-side
    // over a consistent, fully-filtered collection.
    limit: 1000,
  };
}

/** Compare two records by a given key, handling nulls (always sorted last). */
function compareByKey(
  a: BenchmarkRecord,
  b: BenchmarkRecord,
  key: SortKey,
  dir: SortDir
): number {
  const av = a[key] as unknown;
  const bv = b[key] as unknown;

  const aNull = av === null || av === undefined;
  const bNull = bv === null || bv === undefined;
  if (aNull && bNull) return 0;
  if (aNull) return 1; // nulls last regardless of direction
  if (bNull) return -1;

  let result: number;
  if (typeof av === "number" && typeof bv === "number") {
    result = av - bv;
  } else if (typeof av === "boolean" && typeof bv === "boolean") {
    result = Number(av) - Number(bv);
  } else {
    result = String(av).localeCompare(String(bv), undefined, {
      numeric: true,
      sensitivity: "base",
    });
  }
  return dir === "asc" ? result : -result;
}

// ── Page component ──────────────────────────────────────────────────────────

export function BenchmarkAnalyticsPage() {
  // Shared server-side filter state (dataset / execution type / mode / outcome / task id)
  const { filters, updateFilter, clearFilters } = useFilterState();

  // Client-side refinements that the backend does not support:
  // task category (derived from task definitions) and free-text search.
  const [category, setCategory] = useState<string>("All");
  const [search, setSearch] = useState<string>("");
  const [sortKey, setSortKey] = useState<SortKey>("run_id");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [page, setPage] = useState<number>(0);
  const [pageSize, setPageSize] = useState<number>(10);

  // Memoise the API filter object so the query key is stable across renders.
  const apiFilters = useMemo(() => toApiFilters(filters), [filters]);

  const {
    data: benchmarksData,
    isLoading,
    isError,
    error,
  } = useBenchmarks(apiFilters);

  const { data: experiments } = useExperiments();

  // Map task_id → category from experiment metadata.
  const categoryByTask = useMemo(() => {
    const map: Record<string, string> = {};
    for (const t of experiments?.data?.task_definitions ?? []) {
      if (t.id) map[t.id] = t.category;
    }
    return map;
  }, [experiments]);

  // Distinct categories for the filter dropdown.
  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const t of experiments?.data?.task_definitions ?? []) {
      if (t.category) set.add(t.category);
    }
    return Array.from(set).sort();
  }, [experiments]);

  // Server-filtered records.
  const serverRecords: BenchmarkRecord[] = useMemo(
    () => benchmarksData?.data ?? [],
    [benchmarksData]
  );

  // Apply the client-side task-category refinement.
  const categoryRecords: BenchmarkRecord[] = useMemo(() => {
    if (category === "All") return serverRecords;
    return serverRecords.filter(
      (r) => r.task_id != null && categoryByTask[r.task_id] === category
    );
  }, [serverRecords, category, categoryByTask]);

  // ── Summary statistics (computed from the filtered record set) ────────────
  // These use the documented backend metric definitions, so they stay
  // consistent with every active filter (including task category).
  const summary = useMemo(() => {
    const total = categoryRecords.length;
    const counts = countVerificationOutcomes(categoryRecords);
    const agentReportedSuccesses = categoryRecords.filter(
      (r) => r.agent_reported_success === true
    ).length;

    return {
      total,
      verified: counts.verified,
      failed: counts.failed,
      unverifiable: counts.unverifiable,
      verifiedSuccessRate: total > 0 ? counts.verified / total : null,
      agentReportedSuccesses,
      agentReportedSuccessRate: total > 0 ? agentReportedSuccesses / total : null,
    };
  }, [categoryRecords]);

  // ── Chart data ────────────────────────────────────────────────────────────

  const verificationPie = useMemo(
    () => [
      { name: "Verified", value: summary.verified },
      { name: "Failed", value: summary.failed },
      { name: "Unverifiable", value: summary.unverifiable },
    ],
    [summary]
  );

  const modeCounts = useMemo(() => {
    const counts: Record<"A" | "B" | "C", number> = { A: 0, B: 0, C: 0 };
    for (const r of categoryRecords) {
      if (r.mode === "A" || r.mode === "B" || r.mode === "C") counts[r.mode]++;
    }
    return counts;
  }, [categoryRecords]);

  const modeCountData = useMemo(
    () => [
      { name: "Mode A", value: modeCounts.A, fill: MODE_COLORS.A },
      { name: "Mode B", value: modeCounts.B, fill: MODE_COLORS.B },
      { name: "Mode C", value: modeCounts.C, fill: MODE_COLORS.C },
    ],
    [modeCounts]
  );

  const modeRateData = useMemo(() => {
    const rows: Array<{ name: string; rate: number; count: number; fill: string }> = [];
    for (const mode of ["A", "B", "C"] as const) {
      const recs = categoryRecords.filter((r) => r.mode === mode);
      if (recs.length === 0) continue; // skip empty modes — do not imply 0% success
      const verified = recs.filter((r) => r.outcome === "verified").length;
      rows.push({
        name: `Mode ${mode}`,
        rate: Math.round((verified / recs.length) * 1000) / 10,
        count: recs.length,
        fill: MODE_COLORS[mode],
      });
    }
    return rows;
  }, [categoryRecords]);

  // ── Table pipeline: search → sort → paginate ──────────────────────────────

  const searchedRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return categoryRecords;
    return categoryRecords.filter(
      (r) =>
        (r.run_id && r.run_id.toLowerCase().includes(q)) ||
        (r.task_id && r.task_id.toLowerCase().includes(q))
    );
  }, [categoryRecords, search]);

  const sortedRecords = useMemo(() => {
    const copy = [...searchedRecords];
    copy.sort((a, b) => compareByKey(a, b, sortKey, sortDir));
    return copy;
  }, [searchedRecords, sortKey, sortDir]);

  const pageCount = Math.max(1, Math.ceil(sortedRecords.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const paginatedRecords = useMemo(
    () => sortedRecords.slice(safePage * pageSize, safePage * pageSize + pageSize),
    [sortedRecords, safePage, pageSize]
  );

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
    setPage(0);
  };

  const handleClearAll = () => {
    clearFilters();
    setCategory("All");
    setSearch("");
    setSortKey("run_id");
    setSortDir("asc");
    setPage(0);
  };

  // ── Loading / error states ────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="p-8 md:p-12">
        <h1 className="text-3xl font-bold tracking-tight text-text-primary">Benchmark Analytics</h1>
        <p className="mt-4 text-text-secondary">
          Explore benchmark records, filter experimental results, and understand the performance
          of the three agent execution modes.
        </p>
        <div className="mt-8">
          <div className="flex h-64 items-center justify-center rounded-card border border-border-primary bg-surface-light p-6">
            <span className="animate-pulse text-text-muted">Loading benchmark data...</span>
          </div>
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-8 md:p-12">
        <h1 className="text-3xl font-bold tracking-tight text-text-primary">Benchmark Analytics</h1>
        <div className="mt-8 rounded-card border border-red-500/30 bg-red-500/10 p-6">
          <p className="text-sm text-red-400">
            Error loading benchmark data: {error?.message || "Unknown error"}
          </p>
        </div>
      </div>
    );
  }

  // ── Cell renderers ────────────────────────────────────────────────────────

  const renderCell = (record: BenchmarkRecord, key: SortKey): React.ReactNode => {
    switch (key) {
      case "run_id":
        return <span className="font-mono text-xs text-text-primary">{record.run_id || "N/A"}</span>;
      case "task_id":
        return <span className="font-mono text-xs">{record.task_id || "N/A"}</span>;
      case "mode":
        return record.mode ? (
          <Badge variant="default" size="sm" className={`${MODE_BG_CLASSES[record.mode as "A" | "B" | "C"]}`}>
            {record.mode}
          </Badge>
        ) : (
          <span className="text-text-muted">N/A</span>
        );
      case "execution_type":
        return (
          <Badge
            variant="default"
            size="sm"
            className={
              record.execution_type === "live"
                ? "bg-amber-500/10 text-amber-400 border-amber-500/30"
                : "bg-surface-700 text-text-secondary"
            }
          >
            {record.execution_type ? record.execution_type : "N/A"}
          </Badge>
        );
      case "outcome":
        return record.outcome ? (
          <Badge
            variant="default"
            size="sm"
            className={`${OUTCOME_BG_CLASSES[record.outcome as "verified" | "failed" | "unverifiable"]}`}
          >
            {record.outcome}
          </Badge>
        ) : (
          <span className="text-text-muted">N/A</span>
        );
      case "agent_reported_success":
        return formatBoolean(record.agent_reported_success);
      case "iterations":
        return record.iterations ?? "N/A";
      case "tool_calls":
        return record.tool_calls ?? "N/A";
      case "total_latency_seconds":
        return displayDuration(record.total_latency_seconds);
      case "combined_tokens":
        return record.combined_tokens ?? "N/A";
      case "total_estimated_cost":
        return record.total_estimated_cost != null
          ? `$${record.total_estimated_cost.toFixed(6)}`
          : <span className="text-text-muted">N/A</span>;
      case "dataset":
        return <span className="text-xs">{record.dataset || "N/A"}</span>;
      default:
        return "N/A";
    }
  };

  return (
    <div className="p-8 md:p-12">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-text-primary">Benchmark Analytics</h1>
          <p className="mt-2 text-text-secondary">
            Explore benchmark records, filter experimental results, and understand the performance
            of the three agent execution modes.
          </p>
        </div>
        <div className="text-sm text-text-muted">
          {summary.total} matching record{summary.total === 1 ? "" : "s"}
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

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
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

          {/* Verification outcome */}
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-text-secondary">Verification</span>
            <select
              value={filters.verification_outcome}
              onChange={(e) =>
                updateFilter(
                  "verification_outcome",
                  e.target.value as "All" | "verified" | "failed" | "unverifiable"
                )
              }
              className="rounded-input border border-border-primary bg-surface-light px-3 py-2 text-sm text-text-primary focus-ring"
            >
              <option value="All">All outcomes</option>
              <option value="verified">Verified</option>
              <option value="failed">Failed</option>
              <option value="unverifiable">Unverifiable</option>
            </select>
          </label>

          {/* Task category */}
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-text-secondary">Task category</span>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(0);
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
                setPage(0);
              }}
              placeholder="e.g. kb_password_reset"
              className="rounded-input border border-border-primary bg-surface-light px-3 py-2 text-sm text-text-primary focus-ring"
            />
          </label>
        </div>
      </div>

      {/* ── Summary KPI cards ───────────────────────────────────────────── */}
      <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <KpiCard
          title="Total Executions"
          value={String(summary.total)}
          subtitle="matching current filters"
        />
        <KpiCard
          title="Verified Executions"
          value={String(summary.verified)}
          subtitle="independent verification passed"
          status="verified"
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
          title="Verified Success Rate"
          value={
            summary.verifiedSuccessRate !== null ? displayPercent(summary.verifiedSuccessRate) : "N/A"
          }
          subtitle="verified / total executions (primary metric)"
        />
        <KpiCard
          title="Agent-Reported Success Rate"
          value={
            summary.agentReportedSuccessRate !== null
              ? displayPercent(summary.agentReportedSuccessRate)
              : "N/A"
          }
          subtitle="agent self-reported / total (comparison only)"
        />
      </div>

      {/* ── Records table ───────────────────────────────────────────────── */}
      <Card padding="lg" className="mt-8">
        <CardHeader>
          <CardTitle>Benchmark Records</CardTitle>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(0);
                }}
                placeholder="Search run ID or task ID"
                className="w-64 rounded-input border border-border-primary bg-surface-light py-2 pl-8 pr-3 text-sm text-text-primary focus-ring"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {sortedRecords.length === 0 ? (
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
          ) : (
            <>
              <div className="overflow-x-auto rounded-card border border-border-primary">
                <table className="w-full text-sm">
                  <thead className="border-b border-border-primary bg-navy-800/60">
                    <tr>
                      {COLUMNS.map((col) => {
                        const isSorted = sortKey === col.key;
                        return (
                          <th
                            key={col.key}
                            onClick={() => col.sortable && handleSort(col.key)}
                            className={[
                              "whitespace-nowrap px-3 py-2 text-xs font-semibold uppercase tracking-wider text-text-muted",
                              col.align === "right"
                                ? "text-right"
                                : col.align === "center"
                                ? "text-center"
                                : "text-left",
                              col.sortable ? "cursor-pointer select-none hover:text-text-secondary" : "",
                            ].join(" ")}
                            aria-sort={
                              isSorted ? (sortDir === "asc" ? "ascending" : "descending") : "none"
                            }
                          >
                            <span
                              className={[
                                "inline-flex items-center gap-1",
                                col.align === "right"
                                  ? "flex-row-reverse"
                                  : col.align === "center"
                                  ? "justify-center"
                                  : "",
                              ].join(" ")}
                            >
                              {col.header}
                              {col.sortable &&
                                (isSorted ? (
                                  sortDir === "asc" ? (
                                    <ArrowUp className="h-3 w-3" />
                                  ) : (
                                    <ArrowDown className="h-3 w-3" />
                                  )
                                ) : (
                                  <ArrowUpDown className="h-3 w-3 opacity-40" />
                                ))}
                            </span>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-primary/50">
                    {paginatedRecords.map((record) => (
                      <tr
                        key={record.run_id}
                        className="transition-colors hover:bg-surface-700/40"
                      >
                        {COLUMNS.map((col) => (
                          <td
                            key={col.key}
                            className={[
                              "whitespace-nowrap px-3 py-2 text-text-secondary",
                              col.align === "right"
                                ? "text-right"
                                : col.align === "center"
                                ? "text-center"
                                : "text-left",
                              col.className ?? "",
                            ].join(" ")}
                          >
                            {renderCell(record, col.key)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination + page size */}
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 text-sm text-text-muted">
                  <span>
                    Showing {safePage * pageSize + 1}–
                    {Math.min((safePage + 1) * pageSize, sortedRecords.length)} of{" "}
                    {sortedRecords.length}
                  </span>
                  <span className="text-border-primary">|</span>
                  <label className="flex items-center gap-1">
                    <span>Rows</span>
                    <select
                      value={pageSize}
                      onChange={(e) => {
                        setPageSize(Number(e.target.value));
                        setPage(0);
                      }}
                      className="rounded-input border border-border-primary bg-surface-light px-2 py-1 text-sm text-text-primary focus-ring"
                    >
                      {PAGE_SIZE_OPTIONS.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    disabled={safePage <= 0}
                    className="inline-flex items-center gap-1 rounded-button border border-border-primary px-2.5 py-1.5 text-sm font-medium text-text-secondary transition-colors hover:bg-surface-700 hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Prev
                  </button>
                  <span className="px-2 text-sm text-text-muted">
                    Page {safePage + 1} of {pageCount}
                  </span>
                  <button
                    onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                    disabled={safePage >= pageCount - 1}
                    className="inline-flex items-center gap-1 rounded-button border border-border-primary px-2.5 py-1.5 text-sm font-medium text-text-secondary transition-colors hover:bg-surface-700 hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* ── Visual analytics ────────────────────────────────────────────── */}
      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        {/* Verification outcome distribution */}
        <Card padding="lg">
          <CardHeader>
            <CardTitle>Verification Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie
                  data={verificationPie}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={80}
                  paddingAngle={2}
                >
                  {verificationPie.map((entry, index) => (
                    <Cell
                      key={`cell-${entry.name}`}
                      fill={
                        [OUTCOME_COLORS.verified, OUTCOME_COLORS.failed, OUTCOME_COLORS.unverifiable][
                          index
                        ]
                      }
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#1a1a2e",
                    border: "1px solid #2a2a4a",
                    borderRadius: 8,
                    color: "#f1f5f9",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Execution count by mode */}
        <Card padding="lg">
          <CardHeader>
            <CardTitle>Executions by Mode</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={modeCountData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#2a2a4a" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: "rgba(148,163,184,0.08)" }}
                  contentStyle={{
                    backgroundColor: "#1a1a2e",
                    border: "1px solid #2a2a4a",
                    borderRadius: 8,
                    color: "#f1f5f9",
                  }}
                />
                <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                  {modeCountData.map((entry) => (
                    <Cell key={`bar-${entry.name}`} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Verified success rate by mode */}
        <Card padding="lg">
          <CardHeader>
            <CardTitle>Verified Success Rate by Mode</CardTitle>
          </CardHeader>
          <CardContent>
            {modeRateData.length === 0 ? (
              <div className="flex h-[260px] items-center justify-center text-sm text-text-muted">
                No data for current filters.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={modeRateData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2a2a4a" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis
                    domain={[0, 100]}
                    tickFormatter={(v: number) => `${v}%`}
                    tick={{ fill: "#94a3b8", fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(148,163,184,0.08)" }}
                    formatter={(value: number) => [`${value}%`, "Verified rate"]}
                    contentStyle={{
                      backgroundColor: "#1a1a2e",
                      border: "1px solid #2a2a4a",
                      borderRadius: 8,
                      color: "#f1f5f9",
                    }}
                  />
                  <Bar dataKey="rate" radius={[4, 4, 0, 0]}>
                    {modeRateData.map((entry) => (
                      <Cell key={`rate-${entry.name}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
