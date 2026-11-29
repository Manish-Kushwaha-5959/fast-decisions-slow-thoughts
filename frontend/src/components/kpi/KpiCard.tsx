import { type ReactNode } from "react";
import { DollarSign } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card, CardHeader, CardContent } from "@/components/ui/Card";

interface KpiCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  delta?: {
    label: string;
    value: number | null;
    positive?: boolean;
  };
  icon?: ReactNode;
  status?: "default" | "verified" | "failed" | "unverifiable" | "n-a";
}

export function KpiCard({
  title,
  value,
  subtitle,
  delta,
  icon,
  status = "default",
}: KpiCardProps) {
  const isNA = value === "N/A" || value === null || value === undefined;

  return (
    <Card variant="default" padding="lg">
      <CardHeader>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium uppercase tracking-wider text-textMuted">
            {title}
          </span>
          {icon && <span className="ml-auto">{icon}</span>}
        </div>
        <Badge variant={status === "n-a" ? "unverifiable" : status} size="sm">
          {status === "n-a" ? "N/A" : ""}
        </Badge>
      </CardHeader>
      <CardContent className="mt-4 flex items-baseline gap-2">
        <span className="text-2xl font-bold text-textPrimary md:text-3xl">
          {isNA ? "N/A" : value}
        </span>
        {subtitle && <span className="ml-1 text-textMuted">{subtitle}</span>}
      </CardContent>
      {delta && (
        <div className="mt-3 flex items-center gap-2">
          <DollarSign className="h-3 w-3 text-textMuted" />
          <Badge variant="default" size="sm">
            {delta.label}
          </Badge>
          {delta.value === null || delta.value === undefined ? (
            <span className="ml-1 text-textMuted">no change</span>
          ) : (
            <Badge
              variant={delta.positive ? "verified" : delta.value === 0 ? "unverifiable" : "failed"}
              size="sm"
            >
              {delta.value > 0 ? `+${delta.value}` : delta.value}
            </Badge>
          )}
        </div>
      )}
    </Card>
  );
}

export interface StatTileProps {
  title: string;
  value: string | number;
  trend?: { label: string; value: number | null; positive?: boolean };
  color?: "blue" | "orange" | "aqua" | "violet" | "green" | "red" | "gray";
}

export function StatTile({ title, value, trend, color = "blue" }: StatTileProps) {
  const colorMap = {
    blue: "bg-blue500/10 text-blue400 border-blue500/30",
    orange: "bg-orange500/10 text-orange400 border-orange500/30",
    aqua: "bg-cyan500/10 text-cyan400 border-cyan500/30",
    violet: "bg-violet500/10 text-violet400 border-violet500/30",
    green: "bg-emerald500/10 text-emerald400 border-emerald500/30",
    red: "bg-red500/10 text-red400 border-red500/30",
    gray: "bg-surface700 text-textSecondary border-surface700",
  } as const;

  return (
    <Card variant="default" padding="lg">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-textMuted">
          {title}
        </span>
        <div className="rounded-full border px-3 py-1 text-xs font-medium">{colorMap[color]}</div>
      </div>
      <div className="mt-2 text-2xl font-bold text-textPrimary">{value}</div>
      {trend && (
        <div className="mt-2 flex items-center gap-1">
          <DollarSign className="h-3 w-3 text-textMuted" />
          <span className="text-xs text-textMuted">{trend.label}</span>
          {trend.value === null ? (
            <span className="ml-1 text-textMuted">—</span>
          ) : (
            <span className={`ml-1 text-xs font-medium ${trend.positive ? "text-emerald400" : "text-red400"}`}>
              {trend.value > 0 ? `+${trend.value}` : trend.value}
            </span>
          )}
        </div>
      )}
    </Card>
  );
}

export function DollarTile({ title, value, unit = "USD" }: { title: string; value: string | number; unit?: string }) {
  return (
    <Card variant="default" padding="lg">
      <span className="text-xs font-medium uppercase tracking-wider text-textMuted">
        {title}
      </span>
      <div className="mt-1 flex items-baseline gap-1">
        <span className="text-xl font-bold text-textPrimary">{value}</span>
        <span className="text-xs text-textMuted">{unit}</span>
      </div>
    </Card>
  );
}