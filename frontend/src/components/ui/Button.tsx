import { type ButtonHTMLAttributes, forwardRef } from "react";
import { clsx } from "clsx";
import { Loader2 } from "lucide-react";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger" | "link";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  icon?: React.ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { className, variant = "primary", size = "md", loading = false, icon, children, disabled, ...props },
    ref
  ) => {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={clsx(
          "inline-flex items-center justify-center gap-2 rounded-button font-medium transition-all focus-ring disabled:opacity-50 disabled:cursor-not-allowed",
          size === "sm" && "px-2 py-1 text-xs",
          size === "md" && "px-3 py-1.5 text-sm",
          size === "lg" && "px-4 py-2 text-base",
          variant === "primary" && "bg-violet-600 text-white hover:bg-violet-500 active:bg-violet-700",
          variant === "secondary" && "bg-surface-700 text-text-primary hover:bg-surface-600 active:bg-surface-800",
          variant === "outline" && "border border-border-primary bg-transparent text-text-primary hover:bg-surface-light hover:border-violet-500",
          variant === "ghost" && "bg-transparent text-text-primary hover:bg-surface-light",
          variant === "danger" && "bg-red-600 text-white hover:bg-red-500 active:bg-red-700",
          variant === "link" && "text-violet-400 hover:text-violet-300 underline-offset-4 hover:underline",
          className
        )}
        {...props}
      >
        {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : icon}
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";