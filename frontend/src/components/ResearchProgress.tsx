"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  EventLedger,
  EventLedgerItem,
  LedgerState,
} from "@/components/ui/EventLedger";

export type StepStatus = "pending" | "running" | "done" | "skipped" | "error";

export interface PipelineStep {
  id: string;
  label: string;
  status: StepStatus;
  message?: string;
}

export const INITIAL_PIPELINE_STEPS: PipelineStep[] = [
  { id: "engine_wake", label: "Waking Cloud Engine", status: "pending" },
  { id: "input_guard", label: "Input & Safety Guardrail", status: "pending" },
  { id: "cache", label: "MongoDB 48h Cache Check", status: "pending" },
  { id: "search", label: "Live Web & News Search", status: "pending" },
  { id: "scrape", label: "Official Page Scraping", status: "pending" },
  { id: "extract", label: "B2B/B2C Analysis & Synthesis", status: "pending" },
  { id: "verify", label: "Citation & Hallucination Guard", status: "pending" },
  { id: "save", label: "Saving to MongoDB History", status: "pending" },
];

const COLD_START_NOTES = [
  "Cold-starting free cloud worker (~30–50s) — subsequent lookups will run immediately.",
  "Every extracted claim is audited against retrieved source URLs before display.",
  "Tip: You can upload a 5-company CSV or trigger lookups from Telegram on /integrations.",
];

function mapStepToLedgerState(status: StepStatus): LedgerState {
  if (status === "done") return "complete";
  return status;
}

export function ResearchProgress({
  steps,
  activeCompany,
}: {
  steps: PipelineStep[];
  activeCompany: string;
}) {
  const isWaking = steps.some(
    (s) => s.id === "engine_wake" && s.status === "running"
  );
  const [wakeSec, setWakeSec] = useState(0);
  const [noteIdx, setNoteIdx] = useState(0);

  useEffect(() => {
    if (!isWaking) {
      setWakeSec(0);
      return;
    }
    const secTimer = setInterval(() => {
      setWakeSec((s) => s + 1);
    }, 1000);
    const noteTimer = setInterval(() => {
      setNoteIdx((i) => (i + 1) % COLD_START_NOTES.length);
    }, 5500);
    return () => {
      clearInterval(secTimer);
      clearInterval(noteTimer);
    };
  }, [isWaking]);

  const doneCount = steps.filter(
    (s) => s.status === "done" || s.status === "skipped"
  ).length;
  const hasError = steps.some((s) => s.status === "error");
  const hasRunning = steps.some((s) => s.status === "running");
  const pct = Math.round((doneCount / steps.length) * 100);

  const ledgerItems: EventLedgerItem[] = steps.map((step, idx) => {
    const isWakeRow = step.id === "engine_wake";
    const meta = isWakeRow ? "00" : String(idx).padStart(2, "0");
    let detail = step.message;
    if (isWakeRow && step.status === "running") {
      detail = `Booting cloud backend (${String(wakeSec).padStart(2, "0")}s elapsed · free-tier cold start ~30–50s)...`;
    }
    return {
      id: step.id,
      meta,
      state: mapStepToLedgerState(step.status),
      title: step.label,
      detail,
    };
  });

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      aria-live="polite"
      aria-label="Research pipeline progress"
      className="space-y-3"
    >
      <div className="flex flex-wrap items-end justify-between gap-2 border-b-2 border-[var(--ink)] pb-2">
        <div>
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
            Pipeline Ledger
          </p>
          <h2 className="font-display text-lg font-bold tracking-tight text-[var(--ink)]">
            {hasError
              ? `Halted: ${activeCompany}`
              : isWaking
              ? `Booting Engine: ${activeCompany}`
              : hasRunning
              ? `Executing: ${activeCompany}`
              : `Completed: ${activeCompany}`}
          </h2>
        </div>
        <span className="border-2 border-[var(--ink)] bg-[var(--paper-raised)] px-2.5 py-1 font-mono text-xs font-bold tabular-nums text-[var(--ink)]">
          {doneCount}/{steps.length} · {pct}%
        </span>
      </div>

      {/* Restrained hard-edged progress meter */}
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Pipeline completion ${pct}%`}
        className="h-3 w-full border-2 border-[var(--ink)] bg-[var(--paper-raised)] overflow-hidden"
      >
        <div
          className={`h-full transition-[width] duration-300 ease-out ${
            hasError
              ? "bg-[var(--error-border)]"
              : hasRunning
              ? "bg-[var(--signal)]"
              : "bg-[var(--verified-border)]"
          }`}
          style={{ width: `${Math.max(pct, hasRunning ? 6 : 0)}%` }}
        />
      </div>

      {/* Helpful rotating margin note during cold start (>2s) */}
      {isWaking && wakeSec >= 2 && (
        <motion.div
          key={noteIdx}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2 }}
          className="border-l-4 border-[var(--signal)] bg-[var(--paper-raised)] px-3 py-2 font-mono text-[11px] text-[var(--ink-muted)]"
        >
          <span className="font-bold uppercase text-[var(--ink)]">Note: </span>
          {COLD_START_NOTES[noteIdx]}
        </motion.div>
      )}

      <EventLedger items={ledgerItems} ariaLabel="Pipeline execution steps" />
    </motion.section>
  );
}
