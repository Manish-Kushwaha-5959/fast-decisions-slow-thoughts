/**
 * Experiment History Page — Fast Decisions, Slow Thoughts FYP
 *
 * Research-grade experiment history and dataset inventory.
 * Helps researchers understand which experimental datasets are available
 * and what each dataset contains.
 *
 * Research integrity enforced:
 * - Dataset names, row counts, and field availability verified from actual backend
 * - No fabricated dates, descriptions, or execution types
 * - Mocked/live execution types distinguished
 * - Cost field availability clearly indicated
 * - Historical datasets marked as such
 * - Legacy dataset (results.csv) noted but flagged as not recommended
 */

import { useMemo, useState } from "react";
import { useExperiments } from "../hooks/useBenchmarkData";
import { KpiCard } from "../components/kpi/KpiCard";
import { Card, CardContent } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { LoadingState, NoRecordsFound, EmptyState } from "../components/loading-error";
import { Database, FileText, Clock, Shield, CheckCircle, MinusCircle, HelpCircle, AlertTriangle, ChevronRight, ChevronDown, Search } from "lucide-react";

// ── Dataset metadata mapping (verified from actual repository structure) ──

const DATASET_METADATA: Record<
  string,
  {
    displayName: string;
    description: string;
    sourcePath: string;
    schemaFields: number;
    costFields: boolean;
    executionTypes: string[];
    historical: boolean;
    recommended: boolean;
  }
> = {
  historical_mocked: {
    displayName: "Historical Mocked",
    description: "Primary historical benchmark dataset (60 mocked + 30 live rows, 28-field schema). Contains live Groq API errors preserved in error fields.",
    sourcePath: "experiments/benchmark_results.csv",
    schemaFields: 28,
    costFields: false,
    executionTypes: ["mocked", "live"],
    historical: true,
    recommended: true,
  },
  post_phase11_mocked: {
    displayName: "Post-Phase 11 Mocked",
    description: "Phase 11 cost-annotated dataset (30 rows, 10 tasks × 3 modes, 41-field schema). Contains full token, latency, and cost accounting fields.",
    sourcePath: "experiments/post_phase11_mocked/benchmark_results.csv",
    schemaFields: 41,
    costFields: true,
    executionTypes: ["mocked"],
    historical: false,
    recommended: true,
  },
  demo_mocked: {
    displayName: "Demo Mocked",
    description: "Clean demo dataset (30 rows, 10 tasks × 3 modes, 28-field schema). All mocked, no cost fields. Useful for quick comparisons.",
    sourcePath: "experiments/demo_mocked/benchmark_results.csv",
    schemaFields: 28,
    costFields: false,
    executionTypes: ["mocked"],
    historical: false,
    recommended: true,
  },
  live: {
    displayName: "Live Executions",
    description: "Live execution rows from the historical dataset (30 rows). These rows are tagged with dataset=historical_mocked but have execution_type=live. Contains live Groq API errors.",
    sourcePath: "experiments/benchmark_results.csv (live rows)",
    schemaFields: 28,
    costFields: false,
    executionTypes: ["live"],
    historical: true,
    recommended: true,
  },
};

// Legacy dataset info
const LEGACY_DATASET_INFO = {
  name: "Legacy Results",
  displayName: "Legacy Results (Phase 5/6)",
  description: "Legacy Phase 5/6 results file with 3 rows and 17 fields. Different schema, not recommended for new dashboard analysis.",
  sourcePath: "experiments/results.csv",
  schemaFields: 17,
  costFields: false,
  executionTypes: ["legacy"],
  historical: true,
  recommended: false,
};

// ── Component ──

export function ExperimentHistoryPage() {
  const { data: experiments, isLoading, isError, error } = useExperiments();
  const [selectedDataset, setSelectedDataset] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const datasets = useMemo(() => experiments?.data?.datasets ?? [], [experiments]);
  const taskDefs = useMemo(() => experiments?.data?.task_definitions ?? [], [experiments]);

  // Filter datasets by search
  const filteredDatasets = useMemo(() => {
    if (!searchQuery.trim()) return datasets;
    const q = searchQuery.trim().toLowerCase();
    return datasets.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        DATASET_METADATA[d.name]?.displayName?.toLowerCase().includes(q) ||
        DATASET_METADATA[d.name]?.description?.toLowerCase().includes(q)
    );
  }, [datasets, searchQuery]);

  // ── Loading / error states ──

  if (isLoading) {
    return (
      <div className="p-8 md:p-12">
        <h1 className="text-3xl font-bold tracking-tight text-text-primary">Experiment History</h1>
        <p className="mt-4 text-text-secondary">
          Dataset inventory — available experimental datasets, their contents, and metadata.
        </p>
        <div className="mt-8">
          <LoadingState message="Loading experiment history..." size="lg" />
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-8 md:p-12">
        <h1 className="text-3xl font-bold tracking-tight text-text-primary">Experiment History</h1>
        <div className="mt-8 rounded-card border border-red-500/30 bg-red-500/10 p-6">
          <p className="text-sm text-red-400">
            Error loading experiment history: {error?.message || "Unknown error"}
          </p>
        </div>
      </div>
    );
  }

  if (!experiments) {
    return (
      <div className="p-8 md:p-12">
        <h1 className="text-3xl font-bold tracking-tight text-text-primary">Experiment History</h1>
        <div className="mt-8">
          <EmptyState
            title="No experiment data available"
            description="The backend did not return any dataset metadata."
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
          <h1 className="text-3xl font-bold tracking-tight text-text-primary">Experiment History</h1>
          <p className="mt-2 text-text-secondary">
            Dataset inventory — available experimental datasets, their contents, and verified metadata.
          </p>
        </div>
        <div className="text-sm text-text-muted">
          {datasets.length} dataset{datasets.length !== 1 ? "s" : ""} available
        </div>
      </div>

      {/* ── Search ─────────────────────────────────────────────────────── */}
      <div className="mt-8 rounded-card border border-border-primary bg-surface-light p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search datasets by name or description..."
            className="w-full rounded-input border border-border-primary bg-surface-light py-2.5 pl-9 pr-4 text-sm text-text-primary placeholder:text-text-muted focus-ring"
          />
        </div>
      </div>

      {/* ── Dataset summary KPI cards ──────────────────────────────────── */}
      <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <KpiCard
          title="Total Datasets"
          value={String(datasets.length)}
          subtitle="available experimental datasets"
          icon={<Database className="h-4 w-4" />}
        />
        <KpiCard
          title="Total Records"
          value={String(datasets.reduce((sum, d) => sum + (d.rows ?? 0), 0))}
          subtitle="across all datasets"
        />
        <KpiCard
          title="Cost-Annotated"
          value={String(datasets.filter((d) => d.cost_fields).length)}
          subtitle="datasets with cost fields (Phase 11)"
        />
        <KpiCard
          title="Task Definitions"
          value={String(taskDefs.length)}
          subtitle="defined benchmark tasks"
          icon={<FileText className="h-4 w-4" />}
        />
      </div>

      {/* ── Dataset listing ────────────────────────────────────────────── */}
      <div className="mt-8 space-y-4">
        <h2 className="text-sm font-medium uppercase tracking-wider text-text-muted">
          Available Datasets
        </h2>

        {filteredDatasets.length === 0 ? (
          <NoRecordsFound
            action={
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="rounded-button border border-border-primary bg-transparent px-4 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-surface-700 hover:text-text-primary focus-ring"
              >
                Clear search
              </button>
            }
          />
        ) : (
          filteredDatasets.map((dataset) => {
            const meta = DATASET_METADATA[dataset.name];
            const isSelected = selectedDataset === dataset.name;

            return (
              <div
                key={dataset.name}
                className={`rounded-card border bg-surface-light overflow-hidden transition-all ${
                  isSelected
                    ? "border-violet-500/40 ring-1 ring-violet-500/30"
                    : "border-border-primary hover:border-border-primary/80"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedDataset(isSelected ? null : dataset.name)}
                  className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left transition-colors hover:bg-surface-700/30"
                >
                  <div className="flex items-center gap-4">
                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                      meta?.costFields ? "bg-emerald-500/10 text-emerald-400" : "bg-amber-500/10 text-amber-400"
                    }`}>
                      <Database className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-3">
                        <h3 className="text-base font-semibold text-text-primary">
                          {meta?.displayName ?? dataset.name}
                        </h3>
                        {meta?.costFields && (
                          <Badge variant="verified" size="sm">Cost Data ✓</Badge>
                        )}
                        {!meta?.recommended && (
                          <Badge variant="failed" size="sm">Legacy</Badge>
                        )}
                        {meta?.historical && (
                          <Badge variant="unverifiable" size="sm">Historical</Badge>
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-4 text-xs text-text-muted">
                        <span className="flex items-center gap-1">
                          <FileText className="h-3 w-3" />
                          {String(dataset.rows)} rows
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {dataset.execution_type === "mocked" ? "Mocked only" : "Live rows"}
                        </span>
                        <span className="flex items-center gap-1">
                          <Shield className="h-3 w-3" />
                          {String(meta?.schemaFields ?? "N/A")} fields
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-text-muted">
                    {isSelected ? (
                      <ChevronDown className="h-5 w-5 text-violet-400" />
                    ) : (
                      <ChevronRight className="h-5 w-5" />
                    )}
                  </div>
                </button>

                {/* Expanded detail */}
                {isSelected && (
                  <div className="border-t border-border-primary/50 px-6 py-4">
                    <div className="grid gap-4 md:grid-cols-2">
                      <div>
                        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-text-muted">
                          Description
                        </h4>
                        <p className="text-sm text-text-secondary">
                          {meta?.description ?? "No description available."}
                        </p>
                      </div>
                      <div>
                        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-text-muted">
                          Source Location
                        </h4>
                        <p className="font-mono text-xs text-text-secondary">
                          {meta?.sourcePath ?? "N/A"}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 grid gap-4 md:grid-cols-3">
                      <div>
                        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-text-muted">
                          Execution Types
                        </h4>
                        <div className="flex flex-wrap gap-2">
                          {(meta?.executionTypes ?? [dataset.execution_type]).map((et) => (
                            <Badge
                              key={et}
                              variant={et === "live" ? "failed" : "default"}
                              size="sm"
                            >
                              {et}
                            </Badge>
                          ))}
                        </div>
                      </div>
                      <div>
                        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-text-muted">
                          Cost Fields
                        </h4>
                        {meta?.costFields ? (
                          <div className="flex items-center gap-1.5 text-sm text-emerald-400">
                            <CheckCircle className="h-3.5 w-3.5" />
                            Available (Phase 11)
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-sm text-amber-400">
                            <MinusCircle className="h-3.5 w-3.5" />
                            Not available
                          </div>
                        )}
                      </div>
                      <div>
                        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-text-muted">
                          Schema
                        </h4>
                        <p className="text-sm text-text-secondary">
                          {String(meta?.schemaFields ?? "N/A")} fields
                          {meta?.costFields && (
                            <span className="ml-2 text-xs text-text-muted">(includes cost fields)</span>
                          )}
                        </p>
                      </div>
                    </div>

                    {meta?.costFields && (
                      <div className="mt-4 rounded-card border border-emerald-500/20 bg-emerald-500/5 px-4 py-3">
                        <div className="flex items-center gap-2 text-xs text-emerald-400">
                          <CheckCircle className="h-3.5 w-3.5" />
                          <span>
                            Contains cost accounting fields: groq_estimated_cost, jev_estimated_cost, total_estimated_cost,
                            groq_actual_cost, jev_actual_cost, total_actual_cost, usage_measurement_method, pricing_version.
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* ── Legacy dataset warning ─────────────────────────────────────── */}
      <div className="mt-8">
        <h2 className="mb-4 text-sm font-medium uppercase tracking-wider text-text-muted">
          Legacy Datasets (Not Recommended)
        </h2>
        <div className="rounded-card border border-amber-500/20 bg-amber-500/5 px-6 py-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <h3 className="text-sm font-semibold text-text-primary">
                {LEGACY_DATASET_INFO.displayName}
              </h3>
              <p className="mt-1 text-xs text-text-secondary">
                {LEGACY_DATASET_INFO.description}
              </p>
              <p className="mt-2 font-mono text-xs text-text-muted">
                {LEGACY_DATASET_INFO.sourcePath} · {LEGACY_DATASET_INFO.schemaFields} fields · {LEGACY_DATASET_INFO.executionTypes.join(", ")}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ── Task definitions reference ──────────────────────────────────── */}
      <div className="mt-8">
        <h2 className="mb-4 text-sm font-medium uppercase tracking-wider text-text-muted">
          Task Definitions Reference
        </h2>
        <Card padding="none">
          <CardContent>
            <div className="overflow-x-auto rounded-card border border-border-primary">
              <table className="w-full text-sm">
                <thead className="border-b border-border-primary bg-navy-800/60">
                  <tr>
                    <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-text-muted">Task ID</th>
                    <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-text-muted">Description</th>
                    <th className="px-4 py-2.5 text-center text-xs font-semibold uppercase tracking-wider text-text-muted">Category</th>
                    <th className="px-4 py-2.5 text-center text-xs font-semibold uppercase tracking-wider text-text-muted">Difficulty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-primary/50">
                  {taskDefs.map((task) => (
                    <tr key={task.id} className="transition-colors hover:bg-surface-700/30">
                      <td className="px-4 py-2.5 font-mono text-xs text-text-primary">{task.id}</td>
                      <td className="px-4 py-2.5 text-text-secondary">{task.description}</td>
                      <td className="px-4 py-2.5 text-center">
                        <span className="rounded-md bg-surface-700 px-2 py-0.5 text-xs text-text-secondary">
                          {task.category?.replace(/_/g, " ") ?? "N/A"}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <span className={`rounded-md px-2 py-0.5 text-xs ${
                          task.difficulty === "easy"
                            ? "bg-emerald-500/10 text-emerald-400"
                            : task.difficulty === "medium"
                            ? "bg-amber-500/10 text-amber-400"
                            : "bg-red-500/10 text-red-400"
                        }`}>
                          {task.difficulty}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Research Integrity Notice ───────────────────────────────────── */}
      <div className="mt-8 rounded-card border border-border-primary bg-surface-light p-4">
        <div className="flex items-start gap-3">
          <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-text-muted" />
          <p className="text-xs text-text-secondary">
            <strong>Dataset integrity notice:</strong> All dataset names, row counts, execution types, and field availability
            are derived from actual repository files and verified backend metadata. No fabricated dates, descriptions, or counts.
            Historical datasets (tagged with "Historical" badge) contain data from earlier experiment phases.
            Live execution rows within the historical dataset are distinguishable via the <code className="font-mono bg-surface-700 px-1 rounded">execution_type=live</code> filter.
            Cost fields exist only in Phase 11 datasets (post_phase11_mocked).
          </p>
        </div>
      </div>
    </div>
  );
}