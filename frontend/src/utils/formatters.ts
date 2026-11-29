/**
 * Utility functions for formatting values in the UI.
 * Mirrors backend formatting conventions — missing values render as "N/A".
 */

export function safeNumber(value: unknown): number | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value === "number") {
    if (Number.isFinite(value)) return value;
    return null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed)) return parsed;
    return null;
  }
  if (typeof value === "boolean") {
    return value ? 1 : 0;
  }
  return null;
}

export function safeInteger(value: unknown): number | null {
  const n = safeNumber(value);
  if (n === null) return null;
  return Math.trunc(n);
}

export function safeFloat(value: unknown): number | null {
  return safeNumber(value);
}

export function safeString(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  const s = String(value).trim();
  return s || null;
}

export function safeBoolean(value: unknown): boolean | null {
  if (value === undefined || value === null) return null;
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const lower = value.toLowerCase();
    if (lower === "true" || lower === "1" || lower === "yes") return true;
    if (lower === "false" || lower === "0" || lower === "no") return false;
    return null;
  }
  if (typeof value === "number") return value !== 0;
  return null;
}

/** Calculate percentage safely, returning null if denominator is 0 or missing. */
export function safePercent(numerator: number | null, denominator: number | null): number | null {
  if (numerator === null || denominator === null || denominator === 0) {
    return null;
  }
  return (numerator / denominator) * 100;
}

/** Calculate rate safely, returning null if denominator is 0 or missing. */
export function safeRate(numerator: number | null, denominator: number | null): number | null {
  if (numerator === null || denominator === null || denominator === 0) {
    return null;
  }
  return numerator / denominator;
}

/** Replace null/undefined with "N/A" — never show "0" for missing data. */
export function displayValue<T>(
  value: T | null | undefined,
  fallback = "N/A"
): string | T {
  if (value === null || value === undefined || value === "") {
    return fallback;
  }
  return value;
}

export function displayNumber(value: number | null | undefined): string | number {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "N/A";
  }
  return value;
}

export function displayBoolean(value: boolean | null | undefined): string {
  if (value === null || value === undefined) return "N/A";
  return value ? "Yes" : "No";
}

export function displayPercent(value: number | null | undefined, decimals = 1): string | number {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "N/A";
  }
  return `${(value * 100).toFixed(decimals)}%`;
}

export function displayCurrency(value: number | null | undefined, decimals = 6): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "N/A";
  }
  return `$${value.toFixed(decimals)}`;
}

export function displayDuration(value: number | null | undefined): string | number {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "N/A";
  }
  if (value < 0.001) return `${(value * 1_000_000).toFixed(1)}µs`;
  if (value < 1) return `${(value * 1000).toFixed(1)}ms`;
  return `${value.toFixed(2)}s`;
}

export function formatNumber(value: number | null | undefined, decimals = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "N/A";
  return value.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

export function formatFloat(value: number | null | undefined, decimals = 3): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "N/A";
  return value.toFixed(decimals);
}

export function formatPercentUI(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "N/A";
  return `${(value * 100).toFixed(decimals)}%`;
}

export function formatCurrencyUI(value: number | null | undefined, decimals = 6): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "N/A";
  return `$${value.toFixed(decimals)}`;
}

export function formatLatency(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "N/A";
  if (value < 0.001) return `${(value * 1_000_000).toFixed(1)}µs`;
  if (value < 1) return `${(value * 1000).toFixed(1)}ms`;
  return `${value.toFixed(2)}s`;
}

export function formatTokens(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "N/A";
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
  return value.toLocaleString();
}

export function formatRunId(value: string | null | undefined): string {
  if (!value) return "N/A";
  return value;
}

export function formatMode(value: "A" | "B" | "C" | null | undefined): string {
  if (!value) return "N/A";
  return `Mode ${value}`;
}

export function formatExecutionType(value: "mocked" | "live" | null | undefined): string {
  if (!value) return "N/A";
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function formatVerificationOutcome(value: "verified" | "failed" | "unverifiable" | null | undefined): string {
  if (!value) return "N/A";
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function formatDataset(value: string | null | undefined): string {
  if (!value) return "N/A";
  return value.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatTimestamp(value: string | null | undefined): string {
  if (!value) return "N/A";
  try {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "N/A";
    return date.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "N/A";
  }
}

export function formatBoolean(value: boolean | null | undefined): string {
  if (value === null || value === undefined) return "N/A";
  return value ? "Yes" : "No";
}