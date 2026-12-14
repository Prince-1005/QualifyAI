"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { Loader2, Trash2 } from "lucide-react";
import { apiFetch, HistoryRecord } from "@/lib/api";
import { BriefCard } from "@/components/BriefCard";
import { ActionButton, buttonClasses } from "@/components/ui/ActionButton";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { EventLedger, EventLedgerItem } from "@/components/ui/EventLedger";

export default function HistoryPage() {
  const [items, setItems] = useState<HistoryRecord[]>([]);
  const [selected, setSelected] = useState<HistoryRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<HistoryRecord[]>("/history");
      setItems(data);
      setSelected((prev) => {
        if (prev && data.some((d) => d.id === prev.id)) {
          return prev;
        }
        return data[0] || null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load history");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  async function handleDelete(item: HistoryRecord) {
    setDeletingId(item.id);
    setError(null);
    try {
      await apiFetch(`/history/${item.id}`, { method: "DELETE" });
      const next = items.filter((i) => i.id !== item.id);
      setItems(next);
      if (selected?.id === item.id) {
        setSelected(next[0] || null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete report");
    } finally {
      setDeletingId(null);
    }
  }

  const ledgerItems: EventLedgerItem[] = items.map((item) => {
    const dt = (() => {
      try {
        return new Date(item.created_at).toLocaleDateString(undefined, {
          month: "short",
          day: "2-digit",
        });
      } catch {
        return "--";
      }
    })();

    const category = item.brief.classification.category;
    const state =
      category === "Not found"
        ? "not_found"
        : item.brief.citation_audit_passed
        ? "complete"
        : "warning";

    return {
      id: item.id,
      meta: dt,
      state,
      badgeText: category === "Both" ? "B2B+B2C" : category,
      title: item.company_name,
      detail: `${item.domain} · ${item.channel}${
        item.is_cached_hit ? " · cached" : ""
      }`,
      selected: selected?.id === item.id,
      onSelect: () => setSelected(item),
      trailing: (
        <ActionButton
          variant="destructive"
          size="sm"
          disabled={deletingId === item.id}
          aria-label={`Delete report for ${item.company_name}`}
          onClick={() => handleDelete(item)}
        >
          {deletingId === item.id ? (
            <Loader2 className="h-3.5 w-3.5 ledger-spin" />
          ) : (
            <Trash2 className="h-3.5 w-3.5" />
          )}
          Delete report
        </ActionButton>
      ),
    };
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="space-y-6"
    >
      <section className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-[var(--ink)] pb-5">
        <div>
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
            02 // Evidence Archive Index
          </p>
          <h1 className="mt-1 font-display text-4xl font-bold tracking-tight text-[var(--ink)]">
            Research History
          </h1>
        </div>
        <Link href="/" className={buttonClasses("primary", "sm")}>
          Run research
        </Link>
      </section>

      {error && (
        <AlertBanner tone="error" title="History Error">
          {error}
        </AlertBanner>
      )}

      {loading ? (
        <div
          role="status"
          className="flex items-center gap-3 border-2 border-[var(--ink)] bg-[var(--paper-raised)] px-4 py-6 font-mono text-xs uppercase tracking-[0.06em] text-[var(--ink-muted)]"
        >
          <Loader2 className="h-4 w-4 ledger-spin text-[var(--ink)]" />
          Loading saved reports from MongoDB...
        </div>
      ) : items.length === 0 ? (
        <div className="border-2 border-dashed border-[var(--ink)] bg-[var(--paper-raised)] p-8 text-center space-y-3">
          <p className="font-display text-xl font-bold text-[var(--ink)]">
            No saved reports yet
          </p>
          <p className="text-sm text-[var(--ink-muted)]">
            Run a single-company lookup or CSV batch on the Research page to
            archive your first bulletin.
          </p>
          <div className="pt-2">
            <Link href="/" className={buttonClasses("primary", "md")}>
              Run research
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[20.5rem_1fr] lg:items-start">
          {/* Side Report Index Rail */}
          <aside
            aria-label="Report index"
            className="space-y-2 lg:sticky lg:top-20"
          >
            <div className="flex items-center justify-between">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                Report index ({items.length})
              </p>
            </div>
            <EventLedger
              items={ledgerItems}
              ariaLabel="Saved company research reports"
              compact
              spine
            />
          </aside>

          {/* Selected Intelligence Bulletin */}
          <section aria-label="Selected company bulletin" className="min-w-0">
            {selected ? (
              <BriefCard record={selected} />
            ) : (
              <div className="border-2 border-dashed border-[var(--ink)] bg-[var(--paper-raised)] p-6 font-mono text-xs text-[var(--ink-muted)]">
                Select a report from the index to inspect its evidence bulletin.
              </div>
            )}
          </section>
        </div>
      )}
    </motion.div>
  );
}
