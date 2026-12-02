/**
 * Mode Summary Card — shared reusable card for per-mode metrics.
 * Used by Mode Comparison and Cost Analysis pages.
 *
 * Research integrity:
 * - Verified/failed/unverifiable kept separate
 * - Missing values displayed as N/A, never zero
 * - Mode A Jev tokens shown as N/A
 */

import { Badge } from "@/components/ui/Badge";
import { Card, CardHeader, CardContent, CardTitle } from "@/components/ui/Card";
import { MODE_BG_CLASSES, MODE_SHORT_NAMES } from "@/constants/modes";
import { formatNumber } from "@/utils/formatters";
import { displayPercent, displayDuration, displayCurrency } from "@/utils/formatters";
import { KpiCard } from "@/components/kpi/KpiCard";
import type { ModeAggregates } from "@/types/api";

interface ModeSummaryCardProps {
  mode: "A" | "B" | "C";
  aggregate: ModeAggregates;
}

export function ModeSummaryCard({ mode, aggregate }: ModeSummaryCardProps) {
  const bgClass = MODE_BG_CLASSES[mode];
  const shortName = MODE_SHORT_NAMES[mode];

  const renderWhen = (value: number | null | undefined): boolean =>
    value !== null && value !== undefined && !Number.isNaN(value);

  const hasCostData = aggregate.has_cost_data;

  return (
    <Card padding="lg" className={bgClass}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {shortName}
          <Badge variant={mode === "A" ? "modeA" : mode === "B" ? "modeB" : "modeC"} size="sm">{mode}</Badge>
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Run count */}
        <KpiCard title="Total Executions" value={String(aggregate.run_count)} subtitle={MODE_SHORT_NAMES[mode]} />

        {/* Verified success rate & agent rate */}
        <div className="grid grid-cols-2 gap-2">
          <KpiCard
            title="Verified Success Rate"
            value={aggregate.verified_success_rate !== null ? displayPercent(aggregate.verified_success_rate) : "N/A"}
            subtitle="verified / total (primary metric)"
            status="verified"
          />
          <KpiCard
            title="Agent-Reported Rate"
            value={aggregate.agent_reported_success_rate !== null ? displayPercent(aggregate.agent_reported_success_rate) : "N/A"}
            subtitle="agent self-reported / total (comparison only, not ground truth)"
          />
        </div>

        {/* Verified / failed / unverifiable breakdown */}
        <div className="grid grid-cols-3 gap-2">
          <KpiCard title="Verified" value={String(aggregate.verified_successes)} status="verified" />
          <KpiCard title="Failed" value={String(aggregate.verified_failures)} status="failed" />
          <KpiCard title="Unverifiable" value={String(aggregate.unverifiable)} status="unverifiable" />
        </div>

        {/* Latency */}
        {renderWhen(aggregate.latency_mean) && (
          <KpiCard title="Avg Latency" value={displayDuration(aggregate.latency_mean)} subtitle="mean execution latency" />
        )}

        {/* LLM and Jev tokens */}
        <div className="grid grid-cols-2 gap-2">
          <KpiCard title="LLM Tokens" value={aggregate.llm_tokens_mean != null ? formatNumber(aggregate.llm_tokens_mean) : "N/A"} />
          <KpiCard title="Jev Tokens" value={aggregate.jev_tokens_mean != null ? formatNumber(aggregate.jev_tokens_mean) : "N/A"} />
        </div>

        {/* Combined tokens */}
        {aggregate.combined_tokens_mean !== null && (
          <KpiCard title="Combined Tokens" value={formatNumber(aggregate.combined_tokens_mean)} />
        )}

        {/* Escalations only when > 0 */}
        {Number(aggregate.escalation_count ?? 0) > 0 && (
          <KpiCard title="Escalations" value={String(Number(aggregate.escalation_count ?? 0))} />
        )}

        {/* Cost where available */}
        {hasCostData && aggregate.groq_estimated_cost !== null && (
          <KpiCard title="Est. Groq Cost" value={displayCurrency(aggregate.groq_estimated_cost, 6)} />
        )}

        {hasCostData && aggregate.jev_estimated_cost !== null && (
          <KpiCard title="Est. Jev Cost" value={displayCurrency(aggregate.jev_estimated_cost, 6)} />
        )}

        {hasCostData && aggregate.total_estimated_cost !== null && (
          <KpiCard title="Est. Total Cost" value={displayCurrency(aggregate.total_estimated_cost, 6)} />
        )}
      </CardContent>
    </Card>
  );
}