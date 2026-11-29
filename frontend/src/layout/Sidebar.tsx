import { clsx } from "clsx";

export interface NavItem {
  title: string;
  href: string;
  icon?: string;
  description?: string;
}

export const SIDEBAR_NAV_ITEMS: NavItem[] = [
  { title: "Overview", href: "/", description: "Benchmark statistics" },
  { title: "Benchmark Analytics", href: "/benchmark-analytics", description: "Record listings" },
  { title: "Mode Comparison", href: "/mode-comparison", description: "Compare A/B/C metrics" },
  { title: "Execution Explorer", href: "/execution-explorer", description: "Execution records" },
  { title: "Escalation Analysis", href: "/escalation-analysis", description: "Escalation breakdown" },
  { title: "Cost Analysis", href: "/cost-analysis", description: "Per-mode cost data" },
  { title: "Experiment History", href: "/experiment-history", description: "Experiment history" },
  { title: "Architecture", href: "/architecture", description: "System overview" },
];

export interface SidebarProps {
  activePage: string;
  onPageChange: (page: string) => void;
}

export function Sidebar({ activePage, onPageChange }: SidebarProps) {
  return (
    <aside className="w-64 shrink-0 border-r border-borderPrimary bg-navy900 text-sm">
      <nav className="flex h-full flex-col overflow-y-auto px-3 py-4">
        <div className="mb-6 px-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-textMuted">
            FYP
          </div>
          <div className="mt-1 text-lg font-bold text-textPrimary">
            Fast Decisions
          </div>
          <div className="text-lg font-bold text-textPrimary">
            Slow Thoughts
          </div>
        </div>

        <ul className="flex flex-col gap-1">
          {SIDEBAR_NAV_ITEMS.map((item) => {
            const isActive = item.href === "/" ? activePage === "/" : activePage === item.href;
            return (
              <li key={item.href}>
                <button
                  onClick={() => onPageChange(item.href)}
                  className={clsx(
                    "w-full rounded-md px-3 py-2 text-left text-sm font-medium transition-colors focus-ring focus:bg-surface700 focus:text-textPrimary",
                    isActive
                      ? "bg-surface700 text-textPrimary"
                      : "text-textMuted hover:bg-surface800 hover:text-textSecondary"
                  )}
                >
                  {item.title}
                </button>
              </li>
            );
          })}
        </ul>

        <div className="mt-auto border-t border-borderPrimary pt-4 text-xs text-textMuted">
          <div>AI Benchmarking</div>
          <div className="mt-1">Research Prototype</div>
        </div>
      </nav>
    </aside>
  );
}