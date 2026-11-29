/**
 * Safe display helpers for null/undefined values.
 */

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