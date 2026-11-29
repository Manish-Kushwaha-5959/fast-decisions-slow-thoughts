import { clsx } from "clsx";
import { Loader2, AlertCircle, CircleX, FileQuestion } from "lucide-react";

interface LoadingStateProps {
  message?: string;
  size?: "sm" | "md" | "lg";
  variant?: "spinner" | "skeleton" | "progress";
}

export function LoadingState({ message = "Loading...", size = "md", variant = "spinner" }: LoadingStateProps) {
  const iconSize = size === "sm" ? "h-4 w-4" : size === "md" ? "h-6 w-6" : "h-8 w-8";

  return (
    <div
      className={clsx(
        "flex items-center justify-center",
        size === "lg" && "py-12",
        size === "md" && "py-8",
        size === "sm" && "py-4"
      )}
    >
      {variant === "spinner" && (
        <div className="flex items-center gap-2">
          <Loader2 className={clsx("animate-spin text-violet-500", iconSize)} />
          <span className="text-text-muted">{message}</span>
        </div>
      )}
      {variant === "skeleton" && (
        <div className={clsx("rounded-lg bg-surface-800/50", size === "lg" ? "h-32 w-full animate-pulse" : "h-16 w-full animate-pulse")} />
      )}
      {variant === "progress" && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-800">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-violet-500" />
        </div>
      )}
    </div>
  );
}

export interface ErrorStateProps {
  error: Error | string;
  retry?: () => void;
  title?: string;
  code?: string;
  status?: number;
}

export function ErrorState({ error, retry, title = "An error occurred", code, status }: ErrorStateProps) {
  const message = typeof error === "string" ? error : error.message;

  return (
    <div className="rounded-card border border-border-primary bg-surface-light p-6 text-center">
      <AlertCircle className="mx-auto mb-3 h-10 w-10 text-red-500" />
      <h3 className="text-lg font-semibold text-text-primary">{title}</h3>
      <p className="mt-2 text-sm text-text-secondary">{message}</p>
      {code && (
        <p className="mt-1 text-xs font-mono text-text-muted">
          Code: {code}
          {status ? ` (HTTP ${status})` : ""}
        </p>
      )}
      {retry && (
        <button
          onClick={retry}
          className="mt-4 inline-flex items-center gap-2 rounded-button border border-violet-500/30 bg-violet-500/10 px-4 py-2 text-sm font-medium text-violet-400 transition-colors hover:bg-violet-500/20 focus-ring"
        >
          Retry
        </button>
      )}
    </div>
  );
}

interface EmptyStateProps {
  title?: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}

export function EmptyState({
  title = "No data available",
  description = "There are no records matching the current filters.",
  icon,
  action,
}: EmptyStateProps) {
  return (
    <div className="rounded-card border border-border-primary bg-surface-light p-12 text-center">
      {icon && <div className="mx-auto mb-4 text-text-muted">{icon}</div>}
      <h3 className="text-lg font-semibold text-text-primary">{title}</h3>
      <p className="mt-2 text-sm text-text-secondary">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function NoRecordsFound({ action }: { action?: React.ReactNode }) {
  return (
    <div className="rounded-card border border-border-primary bg-surface-light p-8 text-center">
      <FileQuestion className="mx-auto mb-3 h-10 w-10 text-text-muted" />
      <h3 className="text-base font-semibold text-text-primary">No records found</h3>
      <p className="mt-1 text-sm text-text-secondary">No records match the selected filters.</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function NetworkError({ retry }: { retry?: () => void }) {
  return (
    <div className="rounded-card border border-border-primary bg-surface-light p-6 text-center">
      <CircleX className="mx-auto mb-3 h-8 w-8 text-red-500" />
      <h3 className="text-lg font-semibold text-text-primary">Network Error</h3>
      <p className="mt-2 text-sm text-text-secondary">
        Unable to connect to the backend server. Please make sure it is running.
      </p>
      {retry && (
        <button
          onClick={retry}
          className="mt-4 inline-flex items-center gap-2 rounded-button border border-violet-500/30 bg-violet-500/10 px-4 py-2 text-sm font-medium text-violet-400 transition-colors hover:bg-violet-500/20 focus-ring"
        >
          Retry
        </button>
      )}
    </div>
  );
}