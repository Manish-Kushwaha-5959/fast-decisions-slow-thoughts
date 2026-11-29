import { clsx } from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * Simple, dependency-free data table.
 * Sorting/filtering state is handled by the caller; this is presentational.
 * Tables will be extended in Session 03 when page implementations land.
 */

export interface TableColumn<TData> {
  key: string;
  header: string;
  render?: (row: TData) => React.ReactNode;
  width?: string;
  align?: "left" | "center" | "right";
}

interface SimpleTableProps<TData> {
  data: TData[];
  columns: TableColumn<TData>[];
  rowKey?: (row: TData) => string;
  onRowClick?: (row: TData) => void;
  emptyMessage?: string;
}

export function SimpleTable<TData>({
  data,
  columns,
  rowKey,
  onRowClick,
  emptyMessage = "No records to display.",
}: SimpleTableProps<TData>) {
  return (
    <div className="rounded-card border border-borderPrimary bg-surfaceLight overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 border-b border-borderPrimary bg-navy900/80 backdrop-blur-sm">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={clsx(
                    "whitespace-nowrap px-3 py-2 text-xs font-semibold uppercase tracking-wider text-textMuted",
                    col.align === "center" && "text-center",
                    col.align === "right" && "text-right",
                    col.align !== "center" && col.align !== "right" && "text-left"
                  )}
                  style={col.width ? { width: col.width } : undefined}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-borderPrimary/50">
            {data.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-3 py-8 text-center text-sm text-textMuted"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              data.map((row, rowIndex) => (
                <tr
                  key={rowKey ? rowKey(row) : rowIndex}
                  className={clsx(
                    "transition-colors",
                    onRowClick ? "cursor-pointer hover:bg-surface700/50" : "hover:bg-surface700/30"
                  )}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={clsx(
                        "whitespace-nowrap px-3 py-2 text-textSecondary",
                        col.align === "center" && "text-center",
                        col.align === "right" && "text-right"
                      )}
                    >
                      {col.render ? col.render(row) : String((row as Record<string, unknown>)[col.key] ?? "N/A")}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export interface SimplePaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}

export function SimplePagination({ page, pageSize, total, onPageChange }: SimplePaginationProps) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="flex items-center justify-between border-t border-borderPrimary px-4 py-3">
      <div className="text-sm text-textMuted">
        Page {page + 1} of {pageCount} — {total} total
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={() => onPageChange(0)}
          disabled={page <= 0}
          className="rounded-md p-1.5 text-textSecondary hover:bg-surface700 disabled:opacity-50 disabled:cursor-not-allowed"
          aria-label="First page"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 0}
          className="rounded-md px-2 py-1.5 text-sm font-medium text-textSecondary hover:bg-surface700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Prev
        </button>
        <button
          onClick={() => onPageChange(page + 1)}
          disabled={page >= pageCount - 1}
          className="rounded-md px-2 py-1.5 text-sm font-medium text-textSecondary hover:bg-surface700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Next
        </button>
        <button
          onClick={() => onPageChange(pageCount - 1)}
          disabled={page >= pageCount - 1}
          className="rounded-md p-1.5 text-textSecondary hover:bg-surface700 disabled:opacity-50 disabled:cursor-not-allowed"
          aria-label="Last page"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}