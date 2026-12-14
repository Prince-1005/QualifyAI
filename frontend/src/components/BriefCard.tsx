"use client";

import { motion } from "motion/react";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  ShieldAlert,
} from "lucide-react";
import { API_BASE, HistoryRecord } from "@/lib/api";
import { buttonClasses } from "@/components/ui/ActionButton";
import {
  ClassificationStamp,
  ConfidenceStamp,
} from "@/components/ui/StatusBadge";
import { EventLedger, EventLedgerItem } from "@/components/ui/EventLedger";

function SourceLink({ url, label = "Source" }: { url: string; label?: string }) {
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 border border-[var(--ink)] bg-[var(--paper)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.05em] text-[var(--ink)] transition-colors hover:bg-[var(--signal)]"
    >
      {label}
      <ExternalLink className="h-3 w-3 shrink-0" />
    </a>
  );
}

export function BriefCard({ record }: { record: HistoryRecord }) {
  const { brief } = record;
  const cat = brief.classification.category;
  const verdict =
    cat === "Both"
      ? `${brief.company_name} is both a B2B and B2C company.`
      : cat === "Not found"
      ? `${brief.company_name} business model could not be confirmed.`
      : `${brief.company_name} is a ${cat} company.`;

  const generatedLabel = (() => {
    try {
      return new Date(record.created_at).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "";
    }
  })();

  const newsItems: EventLedgerItem[] = brief.recent_news.map((item, idx) => ({
    id: `news-${idx}`,
    meta: `N${String(idx + 1).padStart(2, "0")}`,
    state:
      item.confidence === "Verified"
        ? "complete"
        : item.confidence === "Inferred"
        ? "warning"
        : "pending",
    badgeText: item.confidence,
    title: item.value,
    sourceUrl: item.source_url || undefined,
    sourceLabel: "Article",
  }));

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className="border-2 border-[var(--ink)] bg-[var(--paper-raised)] hard-offset"
    >
      {/* Masthead */}
      <header className="border-b-2 border-[var(--ink)] bg-[var(--paper-sunk)]/50 p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
              <span>Dossier // {brief.normalized_domain || record.domain}</span>
              <span aria-hidden="true">·</span>
              <span>Channel: {record.channel}</span>
              {generatedLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{generatedLabel}</span>
                </>
              )}
              {record.is_cached_hit && (
                <span className="border border-[var(--ink)] bg-[var(--paper-raised)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--ink)]">
                  Cache Hit &lt;48h
                </span>
              )}
            </div>

            <h2 className="font-display text-3xl font-bold leading-[1.02] tracking-tight text-[var(--ink)] sm:text-4xl break-words">
              {brief.company_name}
            </h2>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <ClassificationStamp category={cat} />
              <span
                className={`inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.06em] ${
                  brief.citation_audit_passed
                    ? "border-[var(--verified-border)] bg-[var(--verified-bg)] text-[var(--verified-ink)]"
                    : "border-[var(--inferred-border)] bg-[var(--inferred-bg)] text-[var(--inferred-ink)]"
                }`}
              >
                {brief.citation_audit_passed ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <ShieldAlert className="h-3 w-3" />
                )}
                {brief.citation_audit_passed
                  ? "Citation Audit Passed"
                  : "Unverified Claims Downgraded"}
              </span>
            </div>
          </div>

          <div
            className="flex flex-wrap items-center gap-2 shrink-0"
            role="group"
            aria-label="Export brief"
          >
            {(["pdf", "csv", "json"] as const).map((fmt) => (
              <a
                key={fmt}
                href={`${API_BASE}/history/${record.id}/export?format=${fmt}`}
                className={buttonClasses("secondary", "sm")}
                aria-label={`Export ${brief.company_name} brief as ${fmt.toUpperCase()}`}
              >
                <Download className="h-3.5 w-3.5" />
                {fmt.toUpperCase()}
              </a>
            ))}
          </div>
        </div>
      </header>

      <div className="divide-y-2 divide-[var(--ink)]">
        {/* 01 — B2B / B2C Classification Verdict Block */}
        <section className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              01 // Business Model Classification &amp; Evidence
            </h3>
            <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
              {brief.classification.evidence.length} Evidence Item
              {brief.classification.evidence.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="border-2 border-[var(--ink)] bg-[var(--signal-tint)] border-l-[8px] border-l-[var(--signal)] p-4 space-y-2">
            <p className="font-display text-xl font-bold leading-snug text-[var(--ink)]">
              {verdict}
            </p>
            {brief.classification.rationale && (
              <p className="text-sm leading-relaxed text-[var(--ink)]">
                {brief.classification.rationale}
              </p>
            )}
          </div>

          {brief.classification.evidence.length > 0 ? (
            <ul className="border-2 border-[var(--ink)] divide-y-2 divide-[var(--ink)]">
              {brief.classification.evidence.map((ev, i) => (
                <li
                  key={i}
                  className="flex flex-col gap-2 bg-[var(--paper)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <span className="text-sm text-[var(--ink)] leading-snug">
                    {ev.value}
                  </span>
                  <div className="flex shrink-0 items-center gap-2">
                    <ConfidenceStamp level={ev.confidence} />
                    <SourceLink url={ev.source_url} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="border-2 border-dashed border-[var(--neutral-border)] bg-[var(--paper)] px-4 py-3 font-mono text-xs text-[var(--ink-muted)]">
              No direct pricing or customer-type evidence found in retrieved sources.
            </p>
          )}
        </section>

        {/* 02 — Company Profile Grid */}
        <section className="p-5 sm:p-6 space-y-4">
          <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
            02 // Company Profile
          </h3>
          <div className="grid gap-0 border-2 border-[var(--ink)] md:grid-cols-3 divide-y-2 md:divide-y-0 md:divide-x-2 divide-[var(--ink)]">
            <div className="p-4 space-y-2 bg-[var(--paper)] md:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                  Summary
                </span>
                <ConfidenceStamp level={brief.summary.confidence} />
              </div>
              <p className="text-sm leading-relaxed text-[var(--ink)]">
                {brief.summary.value}
              </p>
              <SourceLink url={brief.summary.source_url} />
            </div>

            <div className="p-4 space-y-2 bg-[var(--paper)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                  Company Size
                </span>
                <ConfidenceStamp level={brief.company_size.confidence} />
              </div>
              <p className="font-mono text-sm font-semibold text-[var(--ink)]">
                {brief.company_size.value}
              </p>
              <SourceLink url={brief.company_size.source_url} />
            </div>
          </div>

          <div className="space-y-2">
            <h4 className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--ink-muted)]">
              Locations &amp; HQ
            </h4>
            {brief.locations.length === 0 ? (
              <p className="font-mono text-xs text-[var(--ink-muted)]">
                Not found in retrieved sources.
              </p>
            ) : (
              <ul className="border-2 border-[var(--ink)] divide-y-2 divide-[var(--ink)]">
                {brief.locations.map((loc, i) => (
                  <li
                    key={i}
                    className="flex flex-wrap items-center justify-between gap-2 bg-[var(--paper)] px-4 py-2.5 text-sm"
                  >
                    <span className="text-[var(--ink)]">{loc.value}</span>
                    <div className="flex items-center gap-2">
                      <ConfidenceStamp level={loc.confidence} />
                      <SourceLink url={loc.source_url} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* 03 — Recent News (Event Ledger) */}
        <section className="p-5 sm:p-6 space-y-3">
          <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
            03 // Recent News Ledger
          </h3>
          {newsItems.length === 0 ? (
            <p className="border-2 border-dashed border-[var(--neutral-border)] bg-[var(--paper)] px-4 py-3 font-mono text-xs text-[var(--ink-muted)]">
              No recent news articles found.
            </p>
          ) : (
            <EventLedger items={newsItems} ariaLabel="Recent news articles" />
          )}
        </section>

        {/* 04 — Competitors & Decision Makers */}
        <section className="grid divide-y-2 md:grid-cols-2 md:divide-y-0 md:divide-x-2 divide-[var(--ink)]">
          <div className="p-5 sm:p-6 space-y-3">
            <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              04 // Key Competitors
            </h3>
            {brief.competitors.length === 0 ? (
              <p className="font-mono text-xs text-[var(--ink-muted)]">Not found.</p>
            ) : (
              <ul className="border-2 border-[var(--ink)] divide-y-2 divide-[var(--ink)]">
                {brief.competitors.map((c, i) => (
                  <li key={i} className="bg-[var(--paper)] p-3.5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-display text-base font-bold text-[var(--ink)]">
                        {c.name}
                      </span>
                      <ConfidenceStamp level={c.confidence} />
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                      {c.reason}
                    </p>
                    <SourceLink url={c.source_url} />
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="p-5 sm:p-6 space-y-3">
            <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              05 // Decision-Makers
            </h3>
            {brief.decision_makers.length === 0 ? (
              <p className="font-mono text-xs text-[var(--ink-muted)]">
                Not found in public primary sources.
              </p>
            ) : (
              <ul className="border-2 border-[var(--ink)] divide-y-2 divide-[var(--ink)]">
                {brief.decision_makers.map((dm, i) => (
                  <li key={i} className="bg-[var(--paper)] p-3.5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-display text-base font-bold text-[var(--ink)]">
                        {dm.name}
                      </span>
                      <ConfidenceStamp level={dm.confidence} />
                    </div>
                    <p className="font-mono text-xs text-[var(--ink-muted)]">
                      {dm.role}
                    </p>
                    <SourceLink url={dm.source_url} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* 06 — Tailored Meeting Prep */}
        <section className="p-5 sm:p-6 space-y-5 bg-[var(--paper-sunk)]/35">
          <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
            06 // Tailored Meeting Preparation
          </h3>

          <div className="space-y-2">
            <h4 className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--ink)]">
              Discovery Questions
            </h4>
            {brief.meeting_prep.discovery_questions.length === 0 ? (
              <p className="font-mono text-xs text-[var(--ink-muted)]">None generated.</p>
            ) : (
              <ol className="border-2 border-[var(--ink)] divide-y-2 divide-[var(--ink)] bg-[var(--paper-raised)]">
                {brief.meeting_prep.discovery_questions.map((q, i) => (
                  <li key={i} className="flex items-start gap-3 px-4 py-3 text-sm">
                    <span className="shrink-0 font-mono text-xs font-bold text-[var(--signal)] bg-[var(--ink)] px-1.5 py-0.5 tabular-nums">
                      0{i + 1}
                    </span>
                    <span className="text-[var(--ink)] leading-snug">{q}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div className="space-y-2">
            <h4 className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--ink)]">
              Likely Objections &amp; Suggested Responses
            </h4>
            {brief.meeting_prep.likely_objections.length === 0 ? (
              <p className="font-mono text-xs text-[var(--ink-muted)]">None generated.</p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {brief.meeting_prep.likely_objections.map((o, i) => (
                  <div
                    key={i}
                    className="border-2 border-[var(--ink)] bg-[var(--paper-raised)] p-4 space-y-2"
                  >
                    <p className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--error-ink)]">
                      Objection 0{i + 1}
                    </p>
                    <p className="text-sm font-semibold text-[var(--ink)] leading-snug">
                      {o.objection}
                    </p>
                    <div className="border-t border-dashed border-[var(--ink)] pt-2">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--verified-ink)]">
                        Response
                      </p>
                      <p className="mt-1 text-sm text-[var(--ink-muted)] leading-snug">
                        {o.suggested_response}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </motion.article>
  );
}
