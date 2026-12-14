import React from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Clock,
  ExternalLink,
  HelpCircle,
  Loader2,
  SkipForward,
} from "lucide-react";

export type LedgerState =
  | "pending"
  | "running"
  | "complete"
  | "skipped"
  | "warning"
  | "not_found"
  | "error";

export interface EventLedgerItem {
  id: string;
  /** Short sequence index or formatted timestamp, e.g. "01" or "Dec 14" */
  meta: string;
  state: LedgerState;
  title: string;
  detail?: string;
  sourceUrl?: string;
  sourceLabel?: string;
  badgeText?: string;
  /** Optional interactive selection handler (used in History report index) */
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
    spineDotClass: string;
    textClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  pending: {
    label: "Pending",
    markerClass:
      "border-[var(--neutral-border)] bg-[var(--paper-raised)] text-[var(--neutral-ink)]",
    rowClass: "bg-[var(--paper)]/70",
    spineDotClass: "border-[var(--neutral-border)] bg-[var(--paper-raised)]",
    textClass: "text-[var(--ink-muted)]",
    Icon: Clock,
  },
  running: {
    label: "Running",
    markerClass:
      "border-[var(--ink)] bg-[var(--signal)] text-[var(--ink)] ledger-pulse",
    rowClass: "bg-[var(--signal-tint)]",
    spineDotClass: "border-[var(--ink)] bg-[var(--signal)] ledger-pulse",
    textClass: "text-[var(--ink)]",
    Icon: Loader2,
  },
  complete: {
    label: "Complete",
    markerClass:
      "border-[var(--verified-border)] bg-[var(--verified-bg)] text-[var(--verified-ink)]",
    rowClass: "bg-[var(--paper-raised)]",
    spineDotClass: "border-[var(--verified-border)] bg-[var(--verified-border)]",
    textClass: "text-[var(--ink)]",
    Icon: Check,
  },
  skipped: {
    label: "Cached",
    markerClass:
      "border-[var(--neutral-border)] bg-[var(--neutral-bg)] text-[var(--neutral-ink)]",
    rowClass: "bg-[var(--paper-sunk)]/55",
    spineDotClass: "border-[var(--neutral-border)] bg-[var(--neutral-bg)]",
    textClass: "text-[var(--ink-muted)]",
    Icon: SkipForward,
  },
  warning: {
    label: "Inferred",
    markerClass:
      "border-[var(--inferred-border)] bg-[var(--inferred-bg)] text-[var(--inferred-ink)]",
    rowClass: "bg-[var(--inferred-bg)]/25",
    spineDotClass: "border-[var(--inferred-border)] bg-[var(--inferred-bg)]",
    textClass: "text-[var(--ink)]",
    Icon: AlertTriangle,
  },
  not_found: {
    label: "Not found",
    markerClass:
      "border-dashed border-[var(--neutral-border)] bg-[var(--neutral-bg)] text-[var(--neutral-ink)]",
    rowClass: "bg-[var(--paper)]",
    spineDotClass: "border-dashed border-[var(--neutral-border)] bg-[var(--paper)]",
    textClass: "text-[var(--ink-muted)]",
    Icon: HelpCircle,
  },
  error: {
    label: "Error",
    markerClass:
      "border-[var(--error-border)] bg-[var(--error-bg)] text-[var(--error-ink)]",
    rowClass: "bg-[var(--error-bg)]/45",
    spineDotClass: "border-[var(--error-border)] bg-[var(--error-border)]",
    textClass: "text-[var(--error-ink)]",
    Icon: AlertCircle,
  },
};

export function EventLedger({
  items,
  ariaLabel,
  spine = true,
  compact = false,
  className = "",
}: {
  items: EventLedgerItem[];
  ariaLabel: string;
  /** Draw a continuous ruled vertical spine connecting ordered rows */
  spine?: boolean;
  /** Narrow rail mode for side-by-side report index */
  compact?: boolean;
  className?: string;
}) {
  return (
    <ol
      aria-label={ariaLabel}
      className={`border-2 border-[var(--ink)] bg-[var(--paper-raised)] divide-y divide-[var(--ink)]/35 ${className}`}
    >
      {items.map((item, idx) => {
        const cfg = STATE_CONFIG[item.state];
        const Icon = cfg.Icon;
        const isInteractive = Boolean(item.onSelect);
        const isFirst = idx === 0;
        const isLast = idx === items.length - 1;

        const statePill = (extraClass = "") => (
          <span
            className={`inline-flex items-center gap-1 border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.06em] whitespace-nowrap ${cfg.markerClass} ${extraClass}`}
          >
            <Icon
              className={`h-3 w-3 shrink-0 ${
                item.state === "running" ? "ledger-spin" : ""
              }`}
            />
            {item.badgeText || cfg.label}
          </span>
        );

        const bodyColumns = compact ? (
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--ink-muted)]">
                {item.meta}
              </span>
              {statePill()}
            </div>
            <p className={`font-display text-sm font-bold leading-snug ${cfg.textClass}`}>
              {item.title}
            </p>
            {item.detail && (
              <p className="font-mono text-[11px] leading-snug text-[var(--ink-muted)] break-words">
                {item.detail}
              </p>
            )}
          </div>
        ) : (
          <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-[4rem_6.25rem_1fr] sm:items-start sm:gap-3">
            {/* [timestamp / sequence] */}
            <div className="flex items-center justify-between gap-2 sm:block sm:pt-0.5">
              <span className="font-mono text-xs font-semibold tabular-nums text-[var(--ink-muted)]">
                {item.meta}
              </span>
              {statePill("sm:hidden")}
            </div>

            {/* [state marker] desktop */}
            <div className="hidden sm:flex sm:pt-0.5">{statePill("w-full justify-center")}</div>

            {/* [event title] + stacked detail */}
            <div className="min-w-0">
              <p className={`text-sm font-semibold leading-snug ${cfg.textClass}`}>
                {item.title}
              </p>
              {item.detail && (
                <p className="mt-0.5 font-mono text-[11px] leading-relaxed text-[var(--ink-muted)] break-words">
                  {item.detail}
                </p>
              )}
            </div>
          </div>
        );

        const actions = (item.sourceUrl || item.trailing) && (
          <div
            className={`flex shrink-0 items-center gap-2 ${
              compact ? "pt-1" : "sm:justify-end"
            }`}
          >
            {item.sourceUrl && (
              <a
                href={item.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 border border-[var(--ink)] bg-[var(--paper)] px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.05em] text-[var(--ink)] transition-colors hover:bg-[var(--signal)]"
              >
                {item.sourceLabel || "Source"}
                <ExternalLink className="h-3 w-3 shrink-0" />
              </a>
            )}
            {item.trailing}
          </div>
        );

        return (
          <li
            key={item.id}
            className={`relative flex items-stretch transition-colors duration-200 ${cfg.rowClass} ${
              item.selected
                ? "bg-[var(--signal-tint)] ring-2 ring-inset ring-[var(--ink)]"
                : ""
            }`}
          >
            {/* Ruled vertical spine for ordered evidence/event sequences */}
            {spine && (
              <div
                aria-hidden="true"
                className="relative flex w-7 shrink-0 flex-col items-center bg-[var(--paper-sunk)]/35 border-r border-[var(--ink)]/25"
              >
                <span
                  className={`w-[2px] flex-1 ${
                    isFirst ? "bg-transparent" : "bg-[var(--ink)]/45"
                  }`}
                />
                <span
                  className={`h-2.5 w-2.5 shrink-0 border-2 ${cfg.spineDotClass}`}
                />
                <span
                  className={`w-[2px] flex-1 ${
                    isLast ? "bg-transparent" : "bg-[var(--ink)]/45"
                  }`}
                />
              </div>
            )}

            <div
              className={`min-w-0 flex-1 flex flex-col gap-2 px-3 py-3 ${
                compact ? "" : "sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-4"
              }`}
            >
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
