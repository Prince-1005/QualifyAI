import React from "react";

export type ButtonVariant = "primary" | "secondary" | "destructive";
export type ButtonSize = "md" | "sm";

export function buttonClasses(
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  className = ""
): string {
  const base =
    "inline-flex items-center justify-center gap-2 border-2 font-mono font-bold uppercase tracking-[0.05em] whitespace-nowrap cursor-pointer transition-[transform,background-color,box-shadow,color] duration-120 ease-out active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 disabled:translate-x-0 disabled:translate-y-0 disabled:shadow-none";

  const sizes: Record<ButtonSize, string> = {
    md: "min-h-11 px-4 py-2.5 text-xs",
    sm: "min-h-9 px-3 py-1.5 text-[11px]",
  };

  const variants: Record<ButtonVariant, string> = {
    primary:
      "border-[var(--ink)] bg-[var(--signal)] text-[var(--ink)] shadow-[2px_2px_0_0_var(--ink)] hover:bg-[var(--signal-hover)] hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[3px_3px_0_0_var(--ink)]",
    secondary:
      "border-[var(--ink)] bg-[var(--paper-raised)] text-[var(--ink)] shadow-[2px_2px_0_0_var(--ink)] hover:bg-[var(--paper-sunk)] hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[3px_3px_0_0_var(--ink)]",
    destructive:
      "border-[var(--error-border)] bg-[var(--error-bg)] text-[var(--error-ink)] shadow-[2px_2px_0_0_var(--error-border)] hover:bg-[var(--error-border)] hover:text-[var(--paper-raised)]",
  };

  return `${base} ${sizes[size]} ${variants[variant]} ${className}`.trim();
}

export interface ActionButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function ActionButton({
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  ...props
}: ActionButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses(variant, size, className)}
      {...props}
    />
  );
}
