/**
 * Execution Explorer Page — Fast Decisions, Slow Thoughts FYP
 *
 * A professional AI-agent observability and debugging interface.
 * Lets researchers, supervisors, and evaluators inspect individual
 * AI-agent executions and understand:
 *
 *   - What task was executed?
 *   - Which execution mode was used?
 *   - Which tools were selected and called?
 *   - How did the execution progress?
 *   - What was the final verification result?
 *   - How long did execution take?
 *   - How many tokens were consumed?
 *   - Were there escalations?
 *   - Did any errors occur?
 *   - What does the available execution trace reveal?
 *
 * Research integrity enforced:
 *   - Verified, failed, unverifiable kept separate; unverifiable is never success/failure
 *   - Missing values → N/A, never fabricated as zero
 *   - Mode A Jev tokens null, not zero
 *   - Groq (llm_*) and Jev (jev_*) tokens remain separate
 *   - Mocked and live execution types remain distinguishable
 *   - Agent-reported success kept separate from verification
 *   - Estimated vs actual cost distinguished
 *   - No fabricated traces, tool calls, escalation events, or errors
 */

import { useMemo, useState } from "react";
import {
  useExecutions,
  useExecutionDetail,
} from "../hooks/useBenchmarkData";
import type { BenchmarksFilters } from "../types/api";
import { useFilterState } from "../components/filters/FilterPanel";
import { MODE_BG_CLASSES } from "../constants/modes";
import {
  OUTCOME_BG_CLASSES,
  OUTCOME_LABELS,
} from "../constants/verification";
import { countVerificationOutcomes } from "../utils/metric-calculators";
import {
  displayDuration,
  formatBoolean,
  formatNumber,
} from "../utils/formatters";
import { KpiCard } from "../components/kpi/KpiCard";
import { Card, CardHeader, CardContent, CardTitle } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { NoRecordsFound } from "../components/loading-error";
import {
  Search,
  ChevronLeft,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  X,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Clock,
  Cpu,
  Zap,
  Layers,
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
  | "total_estimated_cost";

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
  { key: "execution_type", header: "Exec", align: "center", sortable: true },
  { key: "outcome", header: "Verify", align: "center", sortable: true },
  { key: "agent_reported_success", header: "Agent ✓", align: "center", sortable: true },
  { key: "iterations", header: "Iter", align: "right", sortable: true },
  { key: "tool_calls", header: "Tools", align: "right", sortable: true },
  { key: "total_latency_seconds", header: "Latency", align: "right", sortable: true },
  { key: "combined_tokens", header: "Tokens", align: "right", sortable: true },
  { key: "total_estimated_cost", header: "Cost", align: "right", sortable: true },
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
    limit: 1000,
  };
}

/** Compare two records by a given key, handling nulls (always sorted last). */
function compareByKey<T extends Record<string, unknown>>(
  a: T,
  b: T,
  key: SortKey,
  dir: SortDir
): number {
  const av = a[key] as unknown;
  const bv = b[key] as unknown;

  const aNull = av === null || av === undefined;
  const bNull = bv === null || bv === undefined;
  if (aNull && bNull) return 0;
  if (aNull) return 1;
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

// ── Detail panel sub-components ─────────────────────────────────────────────

function DetailSection({ title, icon, children }: { title: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mb-6 rounded-card border border-border-primary bg-surface-light">
      <div className="flex items-center gap-2 border-b border-border-primary px-4 py-2.5">
        {icon && <span className="text-text-muted">{icon}</span>}
        <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
      </div>
      <div className="px-4 py-3">{children}</div>
    </div>
  );
}

function FieldRow({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-start gap-4 py-1">
      <span className="w-36 shrink-0 text-xs text-text-muted">{label}</span>
      <span className={mono ? "font-mono text-xs text-text-secondary" : "text-sm text-text-secondary"}>
        {value ?? <span className="italic text-text-muted">N/A</span>}
      </span>
    </div>
  );
}

function OutcomeBadge({ outcome }: { outcome: string | null | undefined }) {
  if (!outcome) return <span className="text-xs italic text-text-muted">N/A</span>;
  const o = outcome as "verified" | "failed" | "unverifiable";
  return (
    <Badge variant="default" size="sm" className={OUTCOME_BG_CLASSES[o]}>
      {OUTCOME_LABELS[o] || outcome}
    </Badge>
  );
}

function ModeBadge({ mode }: { mode: string | null | undefined }) {
  if (!mode) return <span className="text-xs italic text-text-muted">N/A</span>;
  const m = mode as "A" | "B" | "C";
  return (
    <Badge variant="default" size="sm" className={MODE_BG_CLASSES[m]}>
      {m}
    </Badge>
  );
}

function ExecTypeBadge({ executionType }: { executionType: string | null | undefined }) {
  if (!executionType) return <span className="text-xs italic text-text-muted">N/A</span>;
  return (
    <Badge
      variant="default"
      size="sm"
      className={
        executionType === "live"
          ? "bg-amber-500/10 text-amber-400 border-amber-500/30"
          : "bg-surface-700 text-text-secondary"
      }
    >
      {executionType}
    </Badge>
  );
}

// ── Timeline builder ────────────────────────────────────────────────────────

interface TimelineEvent {
  label: string;
  detail?: string;
  status: "success" | "warning" | "error" | "info";
  icon: React.ReactNode;
}

function buildTimeline(detail: {
  iterations?: number | null;
  tool_calls?: number | null;
  termination_reason?: string | null;
  error?: string | null;
  outcome?: string | null;
  escalation_count?: number | null;
  raw_execution?: {
    tool_calls?: Array<Record<string, unknown>> | null;
    iterations?: number | null;
    success?: boolean | null;
    termination_reason?: string | null;
  } | null;
}): TimelineEvent[] {
  const events: TimelineEvent[] = [];

  // Execution started
  events.push({
    label: "Execution started",
    status: "info",
    icon: <PlayIcon />,
  });

  // Tool calls from raw_execution
  const rawToolCalls = detail.raw_execution?.tool_calls;
  if (rawToolCalls && Array.isArray(rawToolCalls) && rawToolCalls.length > 0) {
    for (let i = 0; i < rawToolCalls.length; i++) {
      const tc = rawToolCalls[i] as Record<string, unknown>;
      const toolName = tc.tool_name ?? tc.name ?? "unknown";
      const execStatus = tc.execution_status ?? (tc.success === true ? "success" : tc.success === false ? "error" : "unknown");
      const decision = tc.decision_summary ?? tc.reasoning ?? undefined;
      events.push({
        label: `Tool call #${i + 1}: ${String(toolName)}`,
        detail: decision ? String(decision) : undefined,
        status: execStatus === "success" ? "success" : execStatus === "error" ? "error" : "info",
        icon: <ZapIcon />,
      });
    }
  } else if (detail.tool_calls != null && detail.tool_calls > 0) {
    events.push({
      label: `${detail.tool_calls} tool call${detail.tool_calls > 1 ? "s" : ""} executed`,
      status: "success",
      icon: <ZapIcon />,
    });
  }

  // Iterations
  const iters = detail.raw_execution?.iterations ?? detail.iterations;
  if (iters != null && iters > 0) {
    events.push({
      label: `${iters} iteration${iters > 1 ? "s" : ""}`,
      status: "info",
      icon: <LayersIcon />,
    });
  }

  // Escalations
  if (detail.escalation_count != null && detail.escalation_count > 0) {
    events.push({
      label: `${detail.escalation_count} escalation${detail.escalation_count > 1 ? "s" : ""}`,
      status: "warning",
      icon: <AlertIcon />,
    });
  }

  // Error
  if (detail.error) {
    events.push({
      label: "Execution error",
      detail: detail.error,
      status: "error",
      icon: <XIcon />,
    });
  }

  // Outcome
  if (detail.outcome) {
    const o = detail.outcome;
    events.push({
      label: `Verification: ${o}`,
      status: o === "verified" ? "success" : o === "failed" ? "error" : "warning",
      icon: o === "verified" ? <CheckIcon /> : o === "failed" ? <XIcon /> : <AlertIcon />,
    });
  }

  // Termination
  if (detail.termination_reason) {
    events.push({
      label: `Termination: ${detail.termination_reason}`,
      status: "info",
      icon: <ClockIcon />,
    });
  }

  return events;
}

function PlayIcon() { return <Clock className="h-3.5 w-3.5" />; }
function ZapIcon() { return <Zap className="h-3.5 w-3.5" />; }
function LayersIcon() { return <Layers className="h-3.5 w-3.5" />; }
function AlertIcon() { return <AlertTriangle className="h-3.5 w-3.5" />; }
function XIcon() { return <XCircle className="h-3.5 w-3.5" />; }
function CheckIcon() { return <CheckCircle className="h-3.5 w-3.5" />; }
function ClockIcon() { return <Clock className="h-3.5 w-3.5" />; }

function Timeline({ events }: { events: TimelineEvent[] }) {
  const statusStyles: Record<string, string> = {
    success: "border-emerald-500/30 bg-emerald-500/5",
    warning: "border-amber-500/30 bg-amber-500/5",
    error: "border-red-500/30 bg-red-500/5",
    info: "border-border-primary bg-surface-700/30",
  };
  const statusIconColor: Record<string, string> = {
    success: "text-emerald-400",
    warning: "text-amber-400",
    error: "text-red-400",
    info: "text-text-muted",
  };
  return (
    <div className="relative">
      {/* Vertical line */}
      <div className="absolute left-[11px] top-2 bottom-2 w-px bg-border-primary" />
      {events.map((evt, i) => (
        <div key={i} className="relative mb-3 flex items-start gap-3 pl-0">
          <div className={`relative z-10 flex h-6 w-6 items-center justify-center rounded-full border ${statusStyles[evt.status]}`}>
            <span className={statusIconColor[evt.status]}>{evt.icon}</span>
          </div>
          <div className="flex-1 pt-0.5">
            <div className="text-xs font-medium text-text-primary">{evt.label}</div>
            {evt.detail && (
              <div className="mt-1 max-w-md break-words rounded bg-surface-700/50 px-2 py-1 font-mono text-xs text-text-muted">
                {evt.detail}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Execution detail panel ──────────────────────────────────────────────────

function ExecutionDetailPanel({
  runId,
  onClose,
}: {
  runId: string;
  onClose: () => void;
}) {
  const { data, isLoading, isError, error } = useExecutionDetail(runId);
  const [expandedToolIdx, setExpandedToolIdx] = useState<number | null>(null);

  if (isLoading) {
    return (
      <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
        <div className="flex h-full w-full max-w-2xl flex-col overflow-y-auto bg-navy-900 shadow-2xl">
          <div className="flex items-center justify-between border-b border-border-primary px-6 py-4">
            <h2 className="text-lg font-semibold text-text-primary">Execution Detail</h2>
            <button onClick={onClose} className="rounded-button p-1.5 text-text-muted hover:text-text-primary">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="flex flex-1 items-center justify-center">
            <span className="animate-pulse text-text-muted">Loading execution detail...</span>
          </div>
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
        <div className="flex h-full w-full max-w-2xl flex-col overflow-y-auto bg-navy-900 shadow-2xl">
          <div className="flex items-center justify-between border-b border-border-primary px-6 py-4">
            <h2 className="text-lg font-semibold text-text-primary">Execution Detail</h2>
            <button onClick={onClose} className="rounded-button p-1.5 text-text-muted hover:text-text-primary">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="flex flex-1 items-center justify-center p-6">
            <div className="rounded-card border border-red-500/30 bg-red-500/10 p-6 text-center">
              <p className="text-sm text-red-400">Error loading execution detail: {error?.message || "Unknown error"}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
        <div className="flex h-full w-full max-w-2xl flex-col overflow-y-auto bg-navy-900 shadow-2xl">
          <div className="flex items-center justify-between border-b border-border-primary px-6 py-4">
            <h2 className="text-lg font-semibold text-text-primary">Execution Detail</h2>
            <button onClick={onClose} className="rounded-button p-1.5 text-text-muted hover:text-text-primary">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="flex flex-1 items-center justify-center">
            <span className="text-text-muted">No data available.</span>
          </div>
        </div>
      </div>
    );
  }

  const record = data.data;
  const verification = data.verification;
  const taskDef = data.task_definition;
  const rawExec = record.raw_execution;

  const timelineEvents = useMemo(
    () =>
      buildTimeline({
        iterations: record.iterations,
        tool_calls: record.tool_calls,
        termination_reason: record.termination_reason,
        error: record.error,
        outcome: record.outcome,
        escalation_count: record.escalation_count,
        raw_execution: rawExec as unknown as {
          tool_calls?: Array<Record<string, unknown>> | null;
          iterations?: number | null;
          success?: boolean | null;
          termination_reason?: string | null;
        },
      }),
    [record, rawExec]
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={onClose}>
      <div
        className="flex h-full w-full max-w-2xl flex-col overflow-y-auto bg-navy-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border-primary bg-navy-900/95 px-6 py-4 backdrop-blur-sm">
          <div>
            <h2 className="text-lg font-semibold text-text-primary">Execution Detail</h2>
            <p className="font-mono text-xs text-text-muted">{runId}</p>
          </div>
          <button onClick={onClose} className="rounded-button p-1.5 text-text-muted hover:bg-surface-700 hover:text-text-primary">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 px-6 py-4">
          {/* ── 1. Execution metadata ─────────────────────────────── */}
          <DetailSection title="Execution Metadata" icon={<Cpu className="h-4 w-4" />}>
            <FieldRow label="Run ID" value={<span className="font-mono text-xs text-text-primary">{record.run_id}</span>} mono />
            <FieldRow label="Task ID" value={record.task_id || "N/A"} mono />
            {taskDef?.description && <FieldRow label="Description" value={taskDef.description} />}
            {taskDef?.category && <FieldRow label="Category" value={taskDef.category.replace(/_/g, " ")} />}
            {taskDef?.difficulty && <FieldRow label="Difficulty" value={taskDef.difficulty} />}
            <FieldRow label="Mode" value={<ModeBadge mode={record.mode} />} />
            <FieldRow label="Execution Type" value={<ExecTypeBadge executionType={record.execution_type} />} />
            <FieldRow label="Dataset" value={record.dataset} />
            <FieldRow label="Timestamp" value={record.timestamp ? new Date(record.timestamp).toLocaleString() : "N/A"} />
            <FieldRow label="Repetition" value={record.repetition ?? "N/A"} />
          </DetailSection>

          {/* ── 2. Execution outcome ──────────────────────────────── */}
          <DetailSection title="Execution Outcome" icon={<CheckCircle className="h-4 w-4" />}>
            <FieldRow label="Verification" value={<OutcomeBadge outcome={record.outcome} />} />
            <FieldRow label="Agent Success" value={formatBoolean(record.agent_reported_success)} />
            {verification?.reason && <FieldRow label="Reason" value={verification.reason} />}
            {verification?.checks && verification.checks.length > 0 && (
              <div className="mt-3">
                <div className="mb-2 text-xs font-medium text-text-muted">Verification Checks</div>
                {verification.checks.map((check, i) => {
                  const c = check as Record<string, unknown>;
                  const name = c.name ?? c.check ?? `Check ${i + 1}`;
                  const passed = c.passed ?? c.success;
                  return (
                    <div key={i} className="mb-1 flex items-center gap-2 text-xs">
                      {passed === true ? (
                        <CheckCircle className="h-3.5 w-3.5 text-emerald-400" />
                      ) : passed === false ? (
                        <XCircle className="h-3.5 w-3.5 text-red-400" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5 text-text-muted" />
                      )}
                      <span className="text-text-secondary">{String(name)}</span>
                      {c.detail != null && <span className="ml-auto max-w-xs truncate text-text-muted">{String(c.detail)}</span>}
                    </div>
                  );
                })}
              </div>
            )}
            {record.outcome === "unverifiable" && (
              <div className="mt-2 rounded border border-slate-500/30 bg-slate-500/10 px-3 py-2 text-xs text-slate-400">
                This execution is <strong>unverifiable</strong> — insufficient evidence to judge.
                It is neither a success nor a failure.
              </div>
            )}
          </DetailSection>

          {/* ── 3. Performance metrics ────────────────────────────── */}
          <DetailSection title="Performance Metrics" icon={<Clock className="h-4 w-4" />}>
            <FieldRow label="Total Latency" value={displayDuration(record.total_latency_seconds)} />
            <FieldRow label="LLM (Groq) Latency" value={displayDuration(record.llm_latency_seconds)} />
            <FieldRow label="Jev Latency" value={displayDuration(record.jev_latency_seconds)} />
            <FieldRow label="Tool Latency" value={displayDuration(record.tool_latency_seconds)} />
            <FieldRow label="Iterations" value={record.iterations ?? "N/A"} />
            <FieldRow label="Tool Calls" value={record.tool_calls ?? "N/A"} />
            <FieldRow label="Tool Failures" value={record.tool_execution_failures ?? "N/A"} />
            <div className="my-2 border-t border-border-primary/50" />
            <FieldRow label="LLM Input Tokens" value={formatNumber(record.llm_input_tokens)} />
            <FieldRow label="LLM Output Tokens" value={formatNumber(record.llm_output_tokens)} />
            <FieldRow label="LLM Total Tokens" value={formatNumber(record.llm_total_tokens)} />
            <FieldRow label="Jev Input Tokens" value={formatNumber(record.jev_input_tokens)} />
            <FieldRow label="Jev Output Tokens" value={formatNumber(record.jev_output_tokens)} />
            <FieldRow label="Jev Total Tokens" value={formatNumber(record.jev_total_tokens)} />
            <FieldRow label="Combined Tokens" value={formatNumber(record.combined_tokens)} />
            <div className="my-2 border-t border-border-primary/50" />
            <FieldRow
              label="Est. Groq Cost"
              value={record.mode_cost?.groq_estimated_cost != null ? `$${record.mode_cost.groq_estimated_cost.toFixed(6)}` : "N/A"}
            />
            <FieldRow
              label="Est. Jev Cost"
              value={record.mode_cost?.jev_estimated_cost != null ? `$${record.mode_cost.jev_estimated_cost.toFixed(6)}` : "N/A"}
            />
            <FieldRow
              label="Est. Total Cost"
              value={record.mode_cost?.total_estimated_cost != null ? `$${record.mode_cost.total_estimated_cost.toFixed(6)}` : "N/A"}
            />
            <FieldRow
              label="Actual Groq Cost"
              value={record.mode_cost?.groq_actual_cost != null ? `$${record.mode_cost.groq_actual_cost.toFixed(6)}` : "N/A"}
            />
            <FieldRow
              label="Actual Total Cost"
              value={record.mode_cost?.total_actual_cost != null ? `$${record.mode_cost.total_actual_cost.toFixed(6)}` : "N/A"}
            />
          </DetailSection>

          {/* ── 4. Tool execution information ────────────────────── */}
          <DetailSection title="Tool Execution" icon={<Zap className="h-4 w-4" />}>
            {rawExec?.tool_calls && Array.isArray(rawExec.tool_calls) && rawExec.tool_calls.length > 0 ? (
              <div>
                {rawExec.tool_calls.map((tc, i) => {
                  const t = tc as Record<string, unknown>;
                  const toolName = t.tool_name ?? t.name ?? "unknown";
                  const execStatus = t.execution_status ?? (t.success === true ? "success" : t.success === false ? "error" : "unknown");
                  const latency = t.latency_seconds;
                  const args = t.arguments ?? t.args;
                  const result = t.result;
                  const isExpanded = expandedToolIdx === i;

                  return (
                    <div key={i} className="mb-2 rounded-card border border-border-primary bg-surface-700/20">
                      <button
                        onClick={() => setExpandedToolIdx(isExpanded ? null : i)}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left"
                      >
                        <ChevronRight
                          className={`h-4 w-4 text-text-muted transition-transform ${isExpanded ? "rotate-90" : ""}`}
                        />
                        <span className="font-mono text-xs text-text-primary">{String(toolName)}</span>
                        <Badge
                          variant="default"
                          size="sm"
                          className={
                            execStatus === "success"
                              ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                              : execStatus === "error"
                              ? "bg-red-500/10 text-red-400 border-red-500/30"
                              : "bg-surface-700 text-text-secondary"
                          }
                        >
                          {String(execStatus)}
                        </Badge>
                        {latency != null && (
                          <span className="ml-auto text-xs text-text-muted">
                            {displayDuration(latency as number)}
                          </span>
                        )}
                      </button>
                      {isExpanded && (
                        <div className="border-t border-border-primary/50 px-3 py-2">
                          {t.iteration != null && (
                            <div className="mb-1 text-xs text-text-muted">Iteration: {String(t.iteration)}</div>
                          )}
                          {args != null && (
                            <div className="mb-2">
                              <div className="mb-0.5 text-xs text-text-muted">Arguments:</div>
                              <pre className="overflow-x-auto rounded bg-navy-900/80 p-2 font-mono text-xs text-text-secondary">
                                {JSON.stringify(args, null, 2)}
                              </pre>
                            </div>
                          )}
                          {result != null && (
                            <div>
                              <div className="mb-0.5 text-xs text-text-muted">Result:</div>
                              <pre className="max-h-40 overflow-y-auto rounded bg-navy-900/80 p-2 font-mono text-xs text-text-secondary">
                                {typeof result === "string" ? result : JSON.stringify(result, null, 2)}
                              </pre>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-2 text-xs italic text-text-muted">
                No tool calls recorded for this execution.
              </div>
            )}
          </DetailSection>

          {/* ── 5. Escalation information ────────────────────────── */}
          <DetailSection title="Escalation Information" icon={<AlertTriangle className="h-4 w-4" />}>
            {record.escalation_count != null && record.escalation_count > 0 ? (
              <>
                <FieldRow label="Total Escalations" value={record.escalation_count} />
                <FieldRow label="Tool-Selection Escalations" value={record.tool_selection_escalations ?? "N/A"} />
                <FieldRow label="Completion Escalations" value={record.completion_escalations ?? "N/A"} />
                <FieldRow label="Escalations Succeeded" value={record.escalation_succeeded_count ?? "N/A"} />
              </>
            ) : (
              <div className="py-2 text-xs italic text-text-muted">
                No escalations recorded for this execution.
              </div>
            )}
          </DetailSection>

          {/* ── 6. Errors and exceptions ─────────────────────────── */}
          <DetailSection title="Errors & Exceptions" icon={<AlertTriangle className="h-4 w-4" />}>
            {record.error ? (
              <div className="rounded border border-red-500/30 bg-red-500/10 p-3">
                <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-red-400">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Execution Error
                </div>
                <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded bg-navy-900/80 p-2 font-mono text-xs text-red-300">
                  {record.error}
                </pre>
              </div>
            ) : (
              <div className="py-2 text-xs italic text-text-muted">
                No errors recorded for this execution.
              </div>
            )}
            {record.tool_execution_failures != null && record.tool_execution_failures > 0 && (
              <div className="mt-2 rounded border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-400">
                {record.tool_execution_failures} tool execution failure(s) occurred.
              </div>
            )}
          </DetailSection>

          {/* ── 7. Execution trace / timeline ────────────────────── */}
          <DetailSection title="Execution Trace" icon={<Clock className="h-4 w-4" />}>
            {timelineEvents.length > 0 ? (
              <Timeline events={timelineEvents} />
            ) : (
              <div className="py-2 text-xs italic text-text-muted">
                Detailed execution trace unavailable for this record.
              </div>
            )}
          </DetailSection>
        </div>
      </div>
    </div>
  );
}

// ── Main page component ─────────────────────────────────────────────────────

export function ExecutionExplorerPage() {
  const { filters, updateFilter, clearFilters } = useFilterState();
  const [search, setSearch] = useState<string>("");
  const [sortKey, setSortKey] = useState<SortKey>("run_id");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [page, setPage] = useState<number>(0);
  const [pageSize, setPageSize] = useState<number>(10);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);

  const apiFilters = useMemo(() => toApiFilters(filters), [filters]);

  const {
    data: executionsData,
    isLoading,
    isError,
    error,
  } = useExecutions(apiFilters);

  const records = useMemo(() => executionsData?.data ?? [], [executionsData]);

  // ── Summary statistics (computed from the filtered record set) ────────────
  const summary = useMemo(() => {
    const total = records.length;
    const counts = countVerificationOutcomes(records);
    const agentReportedSuccesses = records.filter(
      (r) => r.agent_reported_success === true
    ).length;
    const latencies = records
      .map((r) => r.total_latency_seconds)
      .filter((v): v is number => v != null && Number.isFinite(v));
    const avgLatency =
      latencies.length > 0
        ? latencies.reduce((a, b) => a + b, 0) / latencies.length
        : null;

    return {
      total,
      verified: counts.verified,
      failed: counts.failed,
      unverifiable: counts.unverifiable,
      verifiedSuccessRate: total > 0 ? counts.verified / total : null,
      agentReportedSuccesses,
      agentReportedSuccessRate: total > 0 ? agentReportedSuccesses / total : null,
      avgLatency,
    };
  }, [records]);

  // ── Table pipeline: search → sort → paginate ──────────────────────────────

  const searchedRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return records;
    return records.filter(
      (r) =>
        (r.run_id && r.run_id.toLowerCase().includes(q)) ||
        (r.task_id && r.task_id.toLowerCase().includes(q))
    );
  }, [records, search]);

  const sortedRecords = useMemo(() => {
    const copy = [...searchedRecords];
    copy.sort((a, b) => compareByKey(a as unknown as Record<string, unknown>, b as unknown as Record<string, unknown>, sortKey, sortDir));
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
    setSearch("");
    setSortKey("run_id");
    setSortDir("asc");
    setPage(0);
    setSelectedRunId(null);
  };

  // ── Loading / error states ────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="p-8 md:p-12">
        <h1 className="text-3xl font-bold tracking-tight text-text-primary">Execution Explorer</h1>
        <p className="mt-2 text-text-secondary">
          Investigate individual AI-agent executions — tasks, tools, performance, and traces.
        </p>
        <div className="mt-8">
          <div className="flex h-64 items-center justify-center rounded-card border border-border-primary bg-surface-light p-6">
            <span className="animate-pulse text-text-muted">Loading execution data...</span>
          </div>
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-8 md:p-12">
        <h1 className="text-3xl font-bold tracking-tight text-text-primary">Execution Explorer</h1>
        <div className="mt-8 rounded-card border border-red-500/30 bg-red-500/10 p-6">
          <p className="text-sm text-red-400">
            Error loading execution data: {error?.message || "Unknown error"}
          </p>
        </div>
      </div>
    );
  }

  // ── Cell renderers ────────────────────────────────────────────────────────

  const renderCell = (record: (typeof records)[number], key: SortKey): React.ReactNode => {
    switch (key) {
      case "run_id":
        return <span className="font-mono text-xs text-text-primary">{record.run_id || "N/A"}</span>;
      case "task_id":
        return <span className="font-mono text-xs">{record.task_id || "N/A"}</span>;
      case "mode":
        return <ModeBadge mode={record.mode} />;
      case "execution_type":
        return <ExecTypeBadge executionType={record.execution_type} />;
      case "outcome":
        return <OutcomeBadge outcome={record.outcome} />;
      case "agent_reported_success":
        return formatBoolean(record.agent_reported_success);
      case "iterations":
        return record.iterations ?? "N/A";
      case "tool_calls":
        return record.tool_calls ?? "N/A";
      case "total_latency_seconds":
        return displayDuration(record.total_latency_seconds);
      case "combined_tokens":
        return formatNumber(record.combined_tokens);
      case "total_estimated_cost":
        return record.total_estimated_cost != null
          ? `$${record.total_estimated_cost.toFixed(6)}`
          : <span className="text-text-muted">N/A</span>;
      default:
        return "N/A";
    }
  };

  return (
    <div className="p-8 md:p-12">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-text-primary">Execution Explorer</h1>
          <p className="mt-2 text-text-secondary">
            Investigate individual AI-agent executions — tasks, tools, performance, errors, and traces.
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

          {/* Search */}
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-text-secondary">Search</span>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(0);
                }}
                placeholder="Run ID or Task ID"
                className="w-full rounded-input border border-border-primary bg-surface-light py-2 pl-8 pr-3 text-sm text-text-primary focus-ring"
              />
            </div>
          </label>
        </div>
      </div>

      {/* ── Summary KPI cards ───────────────────────────────────────────── */}
      <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <KpiCard
          title="Total Executions"
          value={String(summary.total)}
          subtitle="matching current filters"
        />
        <KpiCard
          title="Verified"
          value={String(summary.verified)}
          subtitle="independent verification passed"
          status="verified"
        />
        <KpiCard
          title="Failed"
          value={String(summary.failed)}
          subtitle="independent verification found failure"
          status="failed"
        />
        <KpiCard
          title="Unverifiable"
          value={String(summary.unverifiable)}
          subtitle="insufficient evidence to judge"
          status="unverifiable"
        />
        <KpiCard
          title="Avg Latency"
          value={summary.avgLatency !== null ? displayDuration(summary.avgLatency) : "N/A"}
          subtitle="mean execution latency"
        />
      </div>

      {/* ── Records table ───────────────────────────────────────────────── */}
      <Card padding="lg" className="mt-8">
        <CardHeader>
          <CardTitle>Execution Records</CardTitle>
          <span className="text-xs text-text-muted">
            Select a row to inspect details
          </span>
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
                        onClick={() => setSelectedRunId(record.run_id)}
                        className="cursor-pointer transition-colors hover:bg-surface-700/40"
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

      {/* ── Detail panel ────────────────────────────────────────────────── */}
      {selectedRunId && (
        <ExecutionDetailPanel runId={selectedRunId} onClose={() => setSelectedRunId(null)} />
      )}
    </div>
  );
}