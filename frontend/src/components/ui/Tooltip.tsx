import { type ReactNode } from "react";

export interface TooltipProps {
  content: ReactNode;
  children: ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
}

export function Tooltip({ content, children, side = "top", align = "center" }: TooltipProps) {
  return (
    <div className="relative inline-flex" data-tooltip={side} data-align={align}>
      {children}
      <div className="pointer-events-none absolute z-50 opacity-0 invisible transition-opacity duration-150">
        <div className="rounded-md bg-navy900 px-3 py-1.5 text-xs text-textSecondary shadow-lg border border-borderPrimary whitespace-nowrap">
          {content}
        </div>
      </div>
    </div>
  );
}