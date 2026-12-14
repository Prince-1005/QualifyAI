import React from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Clock,
  ExternalLink,
  Loader2,
  SkipForward,
} from "lucide-react";

export type LedgerState =
  | "pending"
  | "running"
  | "complete"
  | "skipped"
  | "warning"
  | "error";

export interface EventLedgerItem {
  id: string;
  /** Short sequence index or formatted timestamp, e.g. "01" or "15:42" */
  meta: string;
  state: LedgerState;
  title: string;
  detail?: string;
  sourceUrl?: string;
  sourceLabel?: string;
  badgeText?: string;
  /** Optional interactive selection handler (used in History ledger) */
  onSelect?: () => void;
  selected?: boolean;
  /** Optional sibling trailing action slot (never nested inside the select button) */
  trailing?: React.ReactNode;
}

const STATE_CONFIG: Record<
  LedgerState,
  {
    label: string;
    markerClass: string;
    rowClass: string;
    textClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  pending: {
    label: "Pending",
    markerClass:
      "border-[var(--neutral-border)] bg-[var(--paper-raised)] text-[var(--neutral-ink)]",
    rowClass: "border-l-[var(--neutral-border)] bg-[var(--paper)]/70",
    textClass: "text-[var(--ink-muted)]",
    Icon: Clock,
  },
  running: {
    label: "Running",
    markerClass:
      "border-[var(--ink)] bg-[var(--signal)] text-[var(--ink)] ledger-pulse",
    rowClass: "border-l-[var(--signal)] bg-[var(--signal-tint)]",
    textClass: "text-[var(--ink)]",
    Icon: Loader2,
  },
  complete: {
    label: "Complete",
    markerClass:
      "border-[var(--verified-border)] bg-[var(--verified-bg)] text-[var(--verified-ink)]",
    rowClass: "border-l-[var(--verified-border)] bg-[var(--paper-raised)]",
    textClass: "text-[var(--ink)]",
    Icon: Check,
  },
  skipped: {
    label: "Cached",
    markerClass:
      "border-[var(--neutral-border)] bg-[var(--neutral-bg)] text-[var(--neutral-ink)]",
    rowClass: "border-l-[var(--neutral-border)] bg-[var(--paper-sunk)]/60",
    textClass: "text-[var(--ink-muted)]",
    Icon: SkipForward,
  },
  warning: {
    label: "Inferred",
    markerClass:
      "border-[var(--inferred-border)] bg-[var(--inferred-bg)] text-[var(--inferred-ink)]",
    rowClass: "border-l-[var(--inferred-border)] bg-[var(--inferred-bg)]/35",
    textClass: "text-[var(--ink)]",
    Icon: AlertTriangle,
  },
  error: {
    label: "Error",
    markerClass:
      "border-[var(--error-border)] bg-[var(--error-bg)] text-[var(--error-ink)]",
    rowClass: "border-l-[var(--error-border)] bg-[var(--error-bg)]/50",
    textClass: "text-[var(--error-ink)]",
    Icon: AlertCircle,
  },
};

export function EventLedger({
  items,
  ariaLabel,
  className = "",
}: {
  items: EventLedgerItem[];
  ariaLabel: string;
  className?: string;
}) {
  return (
    <ol
      aria-label={ariaLabel}
      className={`border-2 border-[var(--ink)] bg-[var(--paper-raised)] divide-y-2 divide-[var(--ink)] ${className}`}
    >
      {items.map((item) => {
        const cfg = STATE_CONFIG[item.state];
        const Icon = cfg.Icon;
        const isInteractive = Boolean(item.onSelect);

        const bodyColumns = (
          <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-[4.5rem_auto_1fr] sm:items-center sm:gap-3">
            {/* [sequence or timestamp] */}
            <div className="flex items-center justify-between gap-2 sm:block">
              <span className="font-mono text-xs font-semibold tabular-nums text-[var(--ink-muted)]">
                {item.meta}
              </span>
              {/* Compact mobile state tag */}
              <span
                className={`inline-flex items-center gap-1 border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.06em] sm:hidden ${cfg.markerClass}`}
              >
                <Icon
                  className={`h-3 w-3 ${
                    item.state === "running" ? "ledger-spin" : ""
                  }`}
                />
                {item.badgeText || cfg.label}
              </span>
            </div>

            {/* [status marker] desktop */}
            <span
              className={`hidden h-6 w-fit min-w-[5.75rem] items-center justify-center gap-1.5 border px-2 font-mono text-[10px] font-bold uppercase tracking-[0.06em] sm:inline-flex ${cfg.markerClass}`}
            >
              <Icon
                className={`h-3 w-3 shrink-0 ${
                  item.state === "running" ? "ledger-spin" : ""
                }`}
              />
              {item.badgeText || cfg.label}
            </span>

            {/* [event title] + stacked detail */}
            <div className="min-w-0">
              <p className={`text-sm font-semibold leading-snug ${cfg.textClass}`}>
                {item.title}
              </p>
              {item.detail && (
                <p className="mt-0.5 font-mono text-[11px] leading-snug text-[var(--ink-muted)] break-words">
                  {item.detail}
                </p>
              )}
            </div>
          </div>
        );

        const actions = (item.sourceUrl || item.trailing) && (
          <div className="flex shrink-0 items-center gap-2 sm:justify-end">
            {item.sourceUrl && (
              <a
                href={item.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 border border-[var(--ink)] bg-[var(--paper)] px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.05em] text-[var(--ink)] hover:bg-[var(--signal)]"
              >
                {item.sourceLabel || "Source"}
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
            {item.trailing}
          </div>
        );

        return (
          <li
            key={item.id}
            className={`border-l-[6px] transition-colors duration-150 ${cfg.rowClass} ${
              item.selected
                ? "bg-[var(--signal-tint)] border-l-[var(--signal)] outline-2 -outline-offset-2 outline-[var(--ink)]"
                : ""
            }`}
          >
            <div className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-4">
              {isInteractive ? (
                <button
                  type="button"
                  onClick={item.onSelect}
                  aria-pressed={item.selected}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  {bodyColumns}
                </button>
              ) : (
                <div className="min-w-0 flex-1">{bodyColumns}</div>
              )}
              {actions}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
