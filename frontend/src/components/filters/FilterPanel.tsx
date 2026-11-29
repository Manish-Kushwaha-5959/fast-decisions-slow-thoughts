import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Select, Input, FilterGroup } from "./FilterComponents";
import { MODE_NAMES } from "@/constants/modes";

export interface FilterState {
  mode: "All" | "A" | "B" | "C";
  execution_type: "All" | "mocked" | "live";
  task_id: string;
  verification_outcome: "All" | "verified" | "failed" | "unverifiable";
  dataset: "All" | "historical_mocked" | "post_phase11_mocked" | "demo_mocked" | "live";
}

export const DEFAULT_FILTERS: FilterState = {
  mode: "All",
  execution_type: "All",
  task_id: "",
  verification_outcome: "All",
  dataset: "All",
};

export function useFilterState(initial?: Partial<FilterState>) {
  const [filters, setFilters] = useState<FilterState>({
    ...DEFAULT_FILTERS,
    ...initial,
  });

  const updateFilter = <K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const clearFilters = () => setFilters(DEFAULT_FILTERS);

  const hasActiveFilters = useMemo(() => {
    return (
      filters.mode !== "All" ||
      filters.execution_type !== "All" ||
      filters.task_id !== "" ||
      filters.verification_outcome !== "All" ||
      filters.dataset !== "All"
    );
  }, [filters]);

  return { filters, updateFilter, clearFilters, hasActiveFilters };
}

export function FilterPanel({
  filters,
  updateFilter,
  clearFilters,
}: {
  filters: FilterState;
  updateFilter: <K extends keyof FilterState>(key: K, value: FilterState[K]) => void;
  clearFilters: () => void;
}) {
  const handleModeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    updateFilter("mode", e.target.value as FilterState["mode"]);
  };

  const handleExecutionTypeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    updateFilter("execution_type", e.target.value as FilterState["execution_type"]);
  };

  const handleVerificationChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    updateFilter("verification_outcome", e.target.value as FilterState["verification_outcome"]);
  };

  const handleDatasetChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    updateFilter("dataset", e.target.value as FilterState["dataset"]);
  };

  const handleTaskChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    updateFilter("task_id", e.target.value);
  };

  return (
    <FilterGroup title="Filters">
      <Select
        value={filters.mode}
        onChange={handleModeChange}
        options={[
          { value: "All", label: "All Modes" },
          { value: "A", label: "Mode A (LLM-only)" },
          { value: "B", label: "Mode B (LLM + Jev)" },
          { value: "C", label: "Mode C (Hybrid + Escalation)" },
        ]}
      />
      <Select
        value={filters.execution_type}
        onChange={handleExecutionTypeChange}
        options={[
          { value: "All", label: "All Execution Types" },
          { value: "mocked", label: "Mocked" },
          { value: "live", label: "Live" },
        ]}
      />
      <Select
        value={filters.verification_outcome}
        onChange={handleVerificationChange}
        options={[
          { value: "All", label: "All Outcomes" },
          { value: "verified", label: "Verified" },
          { value: "failed", label: "Failed" },
          { value: "unverifiable", label: "Unverifiable" },
        ]}
      />
      <Select
        value={filters.dataset}
        onChange={handleDatasetChange}
        options={[
          { value: "All", label: "All Datasets" },
          { value: "historical_mocked", label: "Historical Mocked" },
          { value: "post_phase11_mocked", label: "Post-Phase 11 Mocked" },
          { value: "demo_mocked", label: "Demo Mocked" },
          { value: "live", label: "Live" },
        ]}
      />
      <Input
        value={filters.task_id}
        onChange={handleTaskChange}
        placeholder="Filter by Task ID"
        label="Task ID"
      />
      <div className="flex items-end">
        <button
          type="button"
          onClick={clearFilters}
          className="w-full rounded-button border border-borderPrimary bg-transparent px-4 py-2 text-sm font-medium text-textSecondary transition-colors hover:bg-surface700 hover:text-textPrimary focus-ring"
        >
          Clear Filters
        </button>
      </div>
    </FilterGroup>
  );
}

export function ActiveFiltersDisplay({
  filters,
  onClear,
}: {
  filters: FilterState;
  onClear: () => void;
}) {
  const activeFilters = useMemo(() => {
    const items: Array<{ key: string; label: string; value: string }> = [];
    if (filters.mode !== "All")
      items.push({ key: "mode", label: "Mode", value: MODE_NAMES[filters.mode] || filters.mode });
    if (filters.execution_type !== "All")
      items.push({ key: "execution_type", label: "Execution", value: filters.execution_type });
    if (filters.task_id)
      items.push({ key: "task_id", label: "Task", value: filters.task_id });
    if (filters.verification_outcome !== "All")
      items.push({ key: "verification_outcome", label: "Outcome", value: filters.verification_outcome });
    if (filters.dataset !== "All")
      items.push({ key: "dataset", label: "Dataset", value: filters.dataset });
    return items;
  }, [filters]);

  if (activeFilters.length === 0) return null;

  return (
    <div className="rounded-card border border-borderPrimary bg-surfaceLight p-3">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs font-medium text-textMuted">Active filters:</span>
        {activeFilters.map((f) => (
          <Badge key={f.key} variant="default" size="sm" className="gap-1">
            {f.label}: {f.value}
          </Badge>
        ))}
        <button
          onClick={onClear}
          className="text-xs text-textMuted hover:text-textPrimary"
        >
          Clear all
        </button>
      </div>
    </div>
  );
}