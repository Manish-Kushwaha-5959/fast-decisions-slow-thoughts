import { type HTMLAttributes, forwardRef } from "react";
import { clsx } from "clsx";

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: "default" | "verified" | "failed" | "unverifiable" | "modeA" | "modeB" | "modeC";
  size?: "sm" | "md";
}

const badgeVariants = {
  default: "bg-surface-700 text-text-primary",
  verified: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
  failed: "bg-red-500/10 text-red-400 border-red-500/30",
  unverifiable: "bg-slate-500/10 text-slate-400 border-slate-500/30",
  modeA: "bg-blue-500/10 text-blue-400 border-blue-500/30",
  modeB: "bg-orange-500/10 text-orange-400 border-orange-500/30",
  modeC: "bg-cyan-500/10 text-cyan-400 border-cyan-500/30",
};

export const Badge = forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, variant = "default", size = "md", children, ...props }, ref) => {
    return (
      <span
        ref={ref}
        className={clsx(
          "inline-flex items-center rounded-full border border-transparent font-medium",
          size === "sm" && "px-2 py-0.5 text-xs",
          size === "md" && "px-2.5 py-0.5 text-sm",
          badgeVariants[variant],
          className
        )}
        {...props}
      >
        {children}
      </span>
    );
  }
);

Badge.displayName = "Badge";