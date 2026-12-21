"use client";

import { useMemo } from "react";
import { motion } from "motion/react";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  ShieldAlert,
} from "lucide-react";
import {
  API_BASE,
  CompanyBrief,
  DescribedEvidenceField,
  EvidenceField,
  HistoryRecord,
} from "@/lib/api";
import { buttonClasses } from "@/components/ui/ActionButton";
import { CopySectionButton } from "@/components/ui/CopySectionButton";
import {
  ClassificationStamp,
  ConfidenceStamp,
} from "@/components/ui/StatusBadge";
import { EventLedger, EventLedgerItem } from "@/components/ui/EventLedger";

const NOT_FOUND_FIELD: EvidenceField = {
  value: "Not found",
  source_url: "",
  confidence: "Not found",
};

const NOT_FOUND_DESC: DescribedEvidenceField = {
  value: "Not found",
  description: "",
  source_url: "",
  confidence: "Not found",
};

function SourceLink({
  url,
  label = "Source",
}: {
  url: string;
  label?: string;
}) {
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

function computeArchiveStats(brief: CompanyBrief) {
  let verified = 0;
  let inferred = 0;
  let notFound = 0;
  const urls = new Set<string>();

  const tally = (conf: string, url?: string) => {
    if (conf === "Verified") verified += 1;
    else if (conf === "Inferred") inferred += 1;
    else notFound += 1;
    if (url && url.trim()) urls.add(url.trim());
  };

  tally(brief.summary.confidence, brief.summary.source_url);
  tally(brief.company_size.confidence, brief.company_size.source_url);
  if (brief.gst_number) {
    tally(brief.gst_number.confidence, brief.gst_number.source_url);
  }
  if (brief.industry_sector) {
    tally(brief.industry_sector.confidence, brief.industry_sector.source_url);
  }
  if (brief.industry_category) {
    tally(brief.industry_category.confidence, brief.industry_category.source_url);
  }
  if (brief.industry_type) {
    tally(brief.industry_type.confidence, brief.industry_type.source_url);
  }
  brief.classification.evidence.forEach((e) => tally(e.confidence, e.source_url));
  brief.locations.forEach((l) => tally(l.confidence, l.source_url));
  brief.recent_news.forEach((n) => tally(n.confidence, n.source_url));
  brief.competitors.forEach((c) => tally(c.confidence, c.source_url));
  brief.decision_makers.forEach((d) => tally(d.confidence, d.source_url));
  (brief.representatives_hr || []).forEach((r) =>
    tally(r.confidence, r.source_url)
  );

  return {
    verified,
    inferred,
    notFound,
    totalClaims: verified + inferred + notFound,
    uniqueSources: urls.size,
  };
}

export function BriefCard({ record }: { record: HistoryRecord }) {
  const { brief } = record;
  const cat = brief.classification.category;
  const stats = useMemo(() => computeArchiveStats(brief), [brief]);
  const sectionPrefix = `brief-${record.id}`;

  const gst = brief.gst_number || NOT_FOUND_FIELD;
  const sector = brief.industry_sector || NOT_FOUND_DESC;
  const category = brief.industry_category || NOT_FOUND_DESC;
  const indType = brief.industry_type || NOT_FOUND_DESC;
  const reps = brief.representatives_hr || [];
  const interviewQs = brief.interview_questions || [];

  const verdict =
    cat === "Both"
      ? `${brief.company_name} is both a B2B and B2C company.`
      : cat === "Not found"
      ? `${brief.company_name} business model was not found in retrieved sources.`
      : `${brief.company_name} is a ${cat} company.`;

  const generatedLabel = (() => {
    try {
      return new Date(record.created_at).toLocaleString(undefined, {
        year: "numeric",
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
        : "not_found",
    badgeText: item.confidence,
    title: item.value,
    sourceUrl: item.source_url || undefined,
    sourceLabel: "Article",
  }));

  const tocItems = [
    { id: `${sectionPrefix}-01`, num: "01", label: "Classification" },
    { id: `${sectionPrefix}-02`, num: "02", label: "Company profile" },
    { id: `${sectionPrefix}-03`, num: "03", label: "Recent news" },
    { id: `${sectionPrefix}-04`, num: "04", label: "Competitors" },
    { id: `${sectionPrefix}-05`, num: "05", label: "Decision makers" },
    { id: `${sectionPrefix}-06`, num: "06", label: "HR / Representatives" },
    { id: `${sectionPrefix}-07`, num: "07", label: "Meeting prep" },
    { id: `${sectionPrefix}-08`, num: "08", label: "Interview questions" },
  ];

  const formatFieldLine = (label: string, f: EvidenceField) =>
    `${label}: ${f.value} [${f.confidence}]${f.source_url ? ` (${f.source_url})` : ""}`;

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: "easeOut" }}
      className="border-2 border-[var(--ink)] bg-[var(--paper-raised)] hard-offset"
    >
      {/* Report Masthead */}
      <header className="border-b-2 border-[var(--ink)] bg-[var(--paper-sunk)]/55 p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2.5 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
              <span>Bulletin // {brief.normalized_domain || record.domain}</span>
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
                  Cached &lt;48h
                </span>
              )}
            </div>

            <h2 className="font-display text-3xl font-bold leading-[1.02] tracking-tight text-[var(--ink)] sm:text-4xl break-words">
              {brief.company_name}
            </h2>

            <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
              <ClassificationStamp category={cat} />
              <span
                className={`inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.06em] ${
                  brief.citation_audit_passed
                    ? "border-[var(--verified-border)] bg-[var(--verified-bg)] text-[var(--verified-ink)]"
                    : "border-[var(--inferred-border)] bg-[var(--inferred-bg)] text-[var(--inferred-ink)]"
                }`}
              >
                {brief.citation_audit_passed ? (
                  <CheckCircle2 className="h-3 w-3 shrink-0" />
                ) : (
                  <ShieldAlert className="h-3 w-3 shrink-0" />
                )}
                {brief.citation_audit_passed
                  ? "Citation audit passed"
                  : "Unverified claims downgraded"}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-1.5 shrink-0">
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--ink-muted)]">
              Export brief
            </span>
            <div
              className="flex flex-wrap items-center gap-2"
              role="group"
              aria-label={`Export ${brief.company_name} brief`}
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
        </div>
      </header>

      {/* Main Bulletin + Evidence Margin Rail */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_14.5rem]">
        {/* Primary Reading Column */}
        <div className="min-w-0 divide-y-2 divide-[var(--ink)]">
          {/* 01 / Classification */}
          <section id={`${sectionPrefix}-01`} className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                01 / Classification
              </h3>
              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px] tabular-nums text-[var(--ink-muted)]">
                  {brief.classification.evidence.length} evidence item
                  {brief.classification.evidence.length === 1 ? "" : "s"}
                </span>
                <CopySectionButton
                  sectionTitle="Classification"
                  getText={() =>
                    [
                      `${brief.company_name} — 01 / Classification`,
                      verdict,
                      brief.classification.rationale,
                      ...brief.classification.evidence.map((ev) =>
                        formatFieldLine("• Evidence", ev)
                      ),
                    ]
                      .filter(Boolean)
                      .join("\n")
                  }
                />
              </div>
            </div>

            <div className="border-2 border-[var(--ink)] bg-[var(--signal-tint)] border-l-[6px] border-l-[var(--signal)] p-4 space-y-2">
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
              <ul className="border border-[var(--ink)]/45 divide-y divide-[var(--ink)]/25 bg-[var(--paper)]">
                {brief.classification.evidence.map((ev, i) => (
                  <li
                    key={i}
                    className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <span className="text-sm text-[var(--ink)] leading-relaxed">
                      {ev.value}
                    </span>
                    <div className="flex shrink-0 flex-wrap items-center gap-2 pt-0.5">
                      <ConfidenceStamp level={ev.confidence} />
                      <SourceLink url={ev.source_url} />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="border border-dashed border-[var(--neutral-border)] bg-[var(--paper)] px-4 py-3 font-mono text-xs text-[var(--ink-muted)]">
                Not found in retrieved sources. No direct pricing or customer-type evidence was returned.
              </p>
            )}
          </section>

          {/* 02 / Company profile + GST + Industry Taxonomies */}
          <section id={`${sectionPrefix}-02`} className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                02 / Company profile &amp; registration
              </h3>
              <CopySectionButton
                sectionTitle="Company profile"
                getText={() =>
                  [
                    `${brief.company_name} — 02 / Company Profile`,
                    formatFieldLine("Summary", brief.summary),
                    formatFieldLine("Company Size", brief.company_size),
                    formatFieldLine("GST Number", gst),
                    `${formatFieldLine("Industry Sector", sector)}${
                      sector.description ? ` — ${sector.description}` : ""
                    }`,
                    `${formatFieldLine("Industry Category", category)}${
                      category.description ? ` — ${category.description}` : ""
                    }`,
                    `${formatFieldLine("Industry Type", indType)}${
                      indType.description ? ` — ${indType.description}` : ""
                    }`,
                    ...brief.locations.map((l) => formatFieldLine("Location", l)),
                  ].join("\n")
                }
              />
            </div>

            <div className="grid border border-[var(--ink)]/45 bg-[var(--paper)] md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--ink)]/30">
              <div className="p-4 space-y-2 md:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                    Summary
                  </span>
                  <ConfidenceStamp level={brief.summary.confidence} />
                </div>
                <p className="text-sm leading-relaxed text-[var(--ink)]">
                  {brief.summary.value === "Not found"
                    ? "Not found in retrieved sources."
                    : brief.summary.value}
                </p>
                <SourceLink url={brief.summary.source_url} />
              </div>

              <div className="p-4 space-y-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                      Company size
                    </span>
                    <ConfidenceStamp level={brief.company_size.confidence} />
                  </div>
                  <p className="font-mono text-sm font-semibold text-[var(--ink)]">
                    {brief.company_size.value === "Not found"
                      ? "Not found in retrieved sources."
                      : brief.company_size.value}
                  </p>
                  <SourceLink url={brief.company_size.source_url} />
                </div>

                <div className="border-t border-dashed border-[var(--ink)]/35 pt-3 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                      GST Number
                    </span>
                    <ConfidenceStamp level={gst.confidence} />
                  </div>
                  <p className="font-mono text-sm font-bold text-[var(--ink)] break-all">
                    {gst.value === "Not found"
                      ? "Not found in retrieved sources."
                      : gst.value}
                  </p>
                  <SourceLink url={gst.source_url} />
                </div>
              </div>
            </div>

            {/* Industry Sector / Category / Type Grid */}
            <div className="grid border border-[var(--ink)]/45 bg-[var(--paper)] md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--ink)]/30">
              {[
                { label: "Industry Sector", item: sector },
                { label: "Industry Category", item: category },
                { label: "Industry Type", item: indType },
              ].map(({ label, item }) => (
                <div key={label} className="p-4 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                      {label}
                    </span>
                    <ConfidenceStamp level={item.confidence} />
                  </div>
                  <p className="font-display text-base font-bold text-[var(--ink)]">
                    {item.value === "Not found"
                      ? "Not found in retrieved sources."
                      : item.value}
                  </p>
                  {item.description && (
                    <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                      {item.description}
                    </p>
                  )}
                  <SourceLink url={item.source_url} />
                </div>
              ))}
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
                <ul className="border border-[var(--ink)]/45 divide-y divide-[var(--ink)]/25 bg-[var(--paper)]">
                  {brief.locations.map((loc, i) => (
                    <li
                      key={i}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm"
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

          {/* 03 / Recent news */}
          <section id={`${sectionPrefix}-03`} className="p-5 sm:p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                03 / Recent news
              </h3>
              <CopySectionButton
                sectionTitle="Recent news"
                getText={() =>
                  [
                    `${brief.company_name} — 03 / Recent News`,
                    ...(brief.recent_news.length > 0
                      ? brief.recent_news.map((n, i) =>
                          formatFieldLine(`0${i + 1}`, n)
                        )
                      : ["Not found in retrieved sources."]),
                  ].join("\n")
                }
              />
            </div>
            {newsItems.length === 0 ? (
              <p className="border border-dashed border-[var(--neutral-border)] bg-[var(--paper)] px-4 py-3 font-mono text-xs text-[var(--ink-muted)]">
                Not found in retrieved sources.
              </p>
            ) : (
              <EventLedger items={newsItems} ariaLabel="Recent news ledger" />
            )}
          </section>

          {/* 04 / Competitors & 05 / Decision makers */}
          <section className="grid divide-y-2 md:grid-cols-2 md:divide-y-0 md:divide-x-2 divide-[var(--ink)]">
            <div id={`${sectionPrefix}-04`} className="p-5 sm:p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                  04 / Competitors
                </h3>
                <CopySectionButton
                  sectionTitle="Competitors"
                  getText={() =>
                    [
                      `${brief.company_name} — 04 / Key Competitors`,
                      ...(brief.competitors.length > 0
                        ? brief.competitors.map(
                            (c) =>
                              `• ${c.name}: ${c.reason} [${c.confidence}]${
                                c.source_url ? ` (${c.source_url})` : ""
                              }`
                          )
                        : ["Not found in retrieved sources."]),
                    ].join("\n")
                  }
                />
              </div>
              {brief.competitors.length === 0 ? (
                <p className="font-mono text-xs text-[var(--ink-muted)]">
                  Not found in retrieved sources.
                </p>
              ) : (
                <ul className="border border-[var(--ink)]/45 divide-y divide-[var(--ink)]/25 bg-[var(--paper)]">
                  {brief.competitors.map((c, i) => (
                    <li key={i} className="p-3.5 space-y-1.5">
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

            <div id={`${sectionPrefix}-05`} className="p-5 sm:p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                  05 / Decision makers
                </h3>
                <CopySectionButton
                  sectionTitle="Decision makers"
                  getText={() =>
                    [
                      `${brief.company_name} — 05 / Decision Makers`,
                      ...(brief.decision_makers.length > 0
                        ? brief.decision_makers.map(
                            (dm) =>
                              `• ${dm.name} — ${dm.role} [${dm.confidence}]${
                                dm.source_url ? ` (${dm.source_url})` : ""
                              }`
                          )
                        : ["Not found in retrieved sources."]),
                    ].join("\n")
                  }
                />
              </div>
              {brief.decision_makers.length === 0 ? (
                <p className="font-mono text-xs text-[var(--ink-muted)]">
                  Not found in retrieved sources. Public leadership contacts are never invented.
                </p>
              ) : (
                <ul className="border border-[var(--ink)]/45 divide-y divide-[var(--ink)]/25 bg-[var(--paper)]">
                  {brief.decision_makers.map((dm, i) => (
                    <li key={i} className="p-3.5 space-y-1.5">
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

          {/* 06 / Representative & HR Contacts */}
          <section id={`${sectionPrefix}-06`} className="p-5 sm:p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                06 / Representative &amp; HR contacts
              </h3>
              <CopySectionButton
                sectionTitle="Representative and HR contacts"
                getText={() =>
                  [
                    `${brief.company_name} — 06 / Representative & HR Contacts`,
                    ...(reps.length > 0
                      ? reps.map(
                          (r) =>
                            `• ${r.name} (${r.designation}) | Mobile: ${r.mobile_number} | Email: ${r.email_id} [${r.confidence}]${
                              r.source_url ? ` (${r.source_url})` : ""
                            }`
                        )
                      : ["Not found in retrieved sources."]),
                  ].join("\n")
                }
              />
            </div>

            {reps.length === 0 ? (
              <p className="border border-dashed border-[var(--neutral-border)] bg-[var(--paper)] px-4 py-3 font-mono text-xs text-[var(--ink-muted)]">
                Not found in retrieved sources. Public phone numbers and emails are never invented.
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {reps.map((rep, i) => (
                  <div
                    key={i}
                    className="border border-[var(--ink)]/50 bg-[var(--paper)] p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-display text-base font-bold text-[var(--ink)]">
                        {rep.name}
                      </span>
                      <ConfidenceStamp level={rep.confidence} />
                    </div>
                    <p className="font-mono text-xs text-[var(--ink-muted)]">
                      {rep.designation}
                    </p>
                    <dl className="border-t border-dashed border-[var(--ink)]/30 pt-2 space-y-1 font-mono text-xs">
                      <div className="flex justify-between gap-2">
                        <dt className="text-[var(--ink-muted)]">Mobile</dt>
                        <dd className="text-[var(--ink)]">{rep.mobile_number}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-[var(--ink-muted)]">Email</dt>
                        <dd className="text-[var(--ink)] break-all">{rep.email_id}</dd>
                      </div>
                    </dl>
                    <SourceLink url={rep.source_url} />
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 07 / Meeting preparation */}
          <section
            id={`${sectionPrefix}-07`}
            className="p-5 sm:p-6 space-y-5 bg-[var(--paper-sunk)]/30"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                07 / Meeting preparation
              </h3>
              <CopySectionButton
                sectionTitle="Meeting preparation"
                getText={() =>
                  [
                    `${brief.company_name} — 07 / Meeting Preparation`,
                    "Discovery Questions:",
                    ...brief.meeting_prep.discovery_questions.map(
                      (q, i) => `0${i + 1}. ${q}`
                    ),
                    "Likely Objections & Responses:",
                    ...brief.meeting_prep.likely_objections.map(
                      (o, i) =>
                        `Objection 0${i + 1}: ${o.objection}\nResponse: ${o.suggested_response}`
                    ),
                  ].join("\n")
                }
              />
            </div>

            <div className="space-y-2">
              <h4 className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--ink)]">
                Discovery questions
              </h4>
              {brief.meeting_prep.discovery_questions.length === 0 ? (
                <p className="font-mono text-xs text-[var(--ink-muted)]">
                  Not found in retrieved sources.
                </p>
              ) : (
                <ol className="border border-[var(--ink)]/50 divide-y divide-[var(--ink)]/25 bg-[var(--paper-raised)]">
                  {brief.meeting_prep.discovery_questions.map((q, i) => (
                    <li key={i} className="flex items-start gap-3 px-4 py-3 text-sm">
                      <span className="shrink-0 bg-[var(--ink)] px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[var(--signal)]">
                        0{i + 1}
                      </span>
                      <span className="leading-relaxed text-[var(--ink)]">{q}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div className="space-y-2">
              <h4 className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--ink)]">
                Likely objections &amp; responses
              </h4>
              {brief.meeting_prep.likely_objections.length === 0 ? (
                <p className="font-mono text-xs text-[var(--ink-muted)]">
                  Not found in retrieved sources.
                </p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {brief.meeting_prep.likely_objections.map((o, i) => (
                    <div
                      key={i}
                      className="border border-[var(--ink)]/50 bg-[var(--paper-raised)] p-4 space-y-2"
                    >
                      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--error-ink)]">
                        Objection 0{i + 1}
                      </p>
                      <p className="text-sm font-semibold leading-snug text-[var(--ink)]">
                        {o.objection}
                      </p>
                      <div className="border-t border-dashed border-[var(--ink)]/45 pt-2">
                        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--verified-ink)]">
                          Suggested response
                        </p>
                        <p className="mt-1 text-sm leading-relaxed text-[var(--ink-muted)]">
                          {o.suggested_response}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* 08 / Interview questions */}
          <section id={`${sectionPrefix}-08`} className="p-5 sm:p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                08 / Interview questions (5 questions to ask the interviewer)
              </h3>
              <CopySectionButton
                sectionTitle="Interview questions"
                getText={() =>
                  [
                    `${brief.company_name} — 08 / Interview Questions`,
                    ...(interviewQs.length > 0
                      ? interviewQs.map((q, i) => `0${i + 1}. ${q}`)
                      : ["Not found in retrieved sources."]),
                  ].join("\n")
                }
              />
            </div>

            {interviewQs.length === 0 ? (
              <p className="border border-dashed border-[var(--neutral-border)] bg-[var(--paper)] px-4 py-3 font-mono text-xs text-[var(--ink-muted)]">
                No interview questions generated for this cached brief. Run with Force live refresh to populate.
              </p>
            ) : (
              <ol className="border border-[var(--ink)]/50 divide-y divide-[var(--ink)]/25 bg-[var(--paper)]">
                {interviewQs.map((q, i) => (
                  <li key={i} className="flex items-start gap-3 px-4 py-3 text-sm">
                    <span className="shrink-0 border border-[var(--ink)] bg-[var(--signal)] px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[var(--ink)]">
                      0{i + 1}
                    </span>
                    <span className="leading-relaxed text-[var(--ink)]">{q}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        {/* Evidence Archive Margin Rail */}
        <aside
          aria-label="Evidence archive summary"
          className="order-first border-b-2 border-[var(--ink)] bg-[var(--paper)] p-5 lg:order-none lg:border-b-0 lg:border-l-2 space-y-6"
        >
          <div className="space-y-2.5">
            <h3 className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              Evidence Archive
            </h3>
            <dl className="divide-y divide-[var(--ink)]/25 border border-[var(--ink)]/45 bg-[var(--paper-raised)] font-mono text-xs">
              <div className="flex items-center justify-between px-3 py-2">
                <dt className="text-[var(--ink-muted)]">Unique sources</dt>
                <dd className="font-bold tabular-nums text-[var(--ink)]">
                  {stats.uniqueSources}
                </dd>
              </div>
              <div className="flex items-center justify-between px-3 py-2">
                <dt className="text-[var(--verified-ink)]">Verified</dt>
                <dd className="font-bold tabular-nums text-[var(--verified-ink)]">
                  {stats.verified}
                </dd>
              </div>
              <div className="flex items-center justify-between px-3 py-2">
                <dt className="text-[var(--inferred-ink)]">Inferred</dt>
                <dd className="font-bold tabular-nums text-[var(--inferred-ink)]">
                  {stats.inferred}
                </dd>
              </div>
              <div className="flex items-center justify-between px-3 py-2">
                <dt className="text-[var(--neutral-ink)]">Not found</dt>
                <dd className="font-bold tabular-nums text-[var(--neutral-ink)]">
                  {stats.notFound}
                </dd>
              </div>
            </dl>
            <p className="text-[11px] leading-snug text-[var(--ink-muted)]">
              Counts reflect fields extracted in this bulletin. Missing entries mean no direct source was retrieved.
            </p>
          </div>

          <nav aria-label="Bulletin sections" className="hidden lg:block space-y-2">
            <h3 className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              Jump to section
            </h3>
            <ul className="space-y-1 font-mono text-[11px]">
              {tocItems.map((sec) => (
                <li key={sec.id}>
                  <a
                    href={`#${sec.id}`}
                    className="flex items-center gap-2 border-l-2 border-transparent py-1 pl-2 text-[var(--ink-muted)] transition-colors hover:border-[var(--signal)] hover:text-[var(--ink)]"
                  >
                    <span className="font-bold text-[var(--ink)]">{sec.num}</span>
                    <span>{sec.label}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </aside>
      </div>
    </motion.article>
  );
}
