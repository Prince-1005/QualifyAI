import React from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";

export function AlertBanner({
  tone = "error",
  title,
  children,
  className = "",
}: {
  tone?: "error" | "success" | "info";
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const styles = {
    error: {
      box: "border-[var(--error-border)] bg-[var(--error-bg)] text-[var(--error-ink)]",
      Icon: AlertCircle,
      role: "alert" as const,
    },
    success: {
      box: "border-[var(--verified-border)] bg-[var(--verified-bg)] text-[var(--verified-ink)]",
      Icon: CheckCircle2,
      role: "status" as const,
    },
    info: {
      box: "border-[var(--ink)] bg-[var(--paper-sunk)] text-[var(--ink)]",
      Icon: Info,
      role: "status" as const,
    },
  }[tone];

  const Icon = styles.Icon;
  return (
    <div
      role={styles.role}
      className={`flex items-start gap-3 border-2 px-4 py-3 text-sm ${styles.box} ${className}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1 space-y-0.5">
        {title && (
          <p className="font-mono text-xs font-bold uppercase tracking-[0.06em]">
            {title}
          </p>
        )}
        <div className="text-sm leading-snug">{children}</div>
      </div>
    </div>
  );
}
