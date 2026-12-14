import React from "react";
import { AlertTriangle, Check, HelpCircle } from "lucide-react";
import type { ConfidenceLevel } from "@/lib/api";

export function ConfidenceStamp({ level }: { level: ConfidenceLevel }) {
  if (level === "Verified") {
    return (
      <span className="inline-flex items-center gap-1 border border-[var(--verified-border)] bg-[var(--verified-bg)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--verified-ink)]">
        <Check className="h-3 w-3 shrink-0" />
        Verified
      </span>
    );
  }
  if (level === "Inferred") {
    return (
      <span className="inline-flex items-center gap-1 border border-[var(--inferred-border)] bg-[var(--inferred-bg)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--inferred-ink)]">
        <AlertTriangle className="h-3 w-3 shrink-0" />
        Inferred
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 border border-[var(--neutral-border)] bg-[var(--neutral-bg)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--neutral-ink)]">
      <HelpCircle className="h-3 w-3 shrink-0" />
      Not found
    </span>
  );
}

export function ClassificationStamp({
  category,
}: {
  category: "B2B" | "B2C" | "Both" | "Not found";
}) {
  const isKnown = category !== "Not found";
  return (
    <span
      className={`inline-flex items-center border-2 px-3 py-1 font-mono text-xs font-bold uppercase tracking-[0.08em] ${
        isKnown
          ? "border-[var(--ink)] bg-[var(--signal)] text-[var(--ink)]"
          : "border-[var(--neutral-border)] bg-[var(--neutral-bg)] text-[var(--neutral-ink)]"
      }`}
    >
      {category === "Both" ? "B2B + B2C" : category}
    </span>
  );
}
