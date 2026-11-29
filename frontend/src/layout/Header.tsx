import { Menu } from "lucide-react";

interface HeaderProps {
  onMenuToggle: () => void;
}

export function Header({ onMenuToggle }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-border-primary bg-navy-900/80 backdrop-blur-xl">
      <div className="flex items-center justify-between px-4 py-3 md:px-6">
        <div className="flex items-center gap-3">
          {/* Hamburger — only visible on mobile/tablet */}
          <button
            onClick={onMenuToggle}
            className="focus-ring rounded-md p-2 text-text-secondary hover:bg-surface-800 hover:text-text-primary md:hidden"
            aria-label="Toggle navigation"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="text-sm font-semibold text-text-primary md:text-base">
            Fast Decisions, Slow Thoughts
          </div>
        </div>

        <div className="flex items-center gap-4">
          <span className="hidden text-xs text-text-muted md:inline">
            Research Dashboard
          </span>
          <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2.5 py-0.5 text-xs font-medium text-violet-400">
            v1
          </span>
        </div>
      </div>
    </header>
  );
}