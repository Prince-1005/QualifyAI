"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { ActionButton } from "@/components/ui/ActionButton";

export function CopySectionButton({
  sectionTitle,
  getText,
}: {
  sectionTitle: string;
  getText: () => string;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    const body = getText().trim();
    const pageUrl =
      typeof window !== "undefined" ? window.location.href : "";
    const payload = pageUrl
      ? `${body}\n\nDossier Link: ${pageUrl}`
      : body;

    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <ActionButton
      variant="secondary"
      size="sm"
      onClick={handleCopy}
      aria-label={`Copy ${sectionTitle} with source links`}
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-[var(--verified-ink)]" />
          Copied
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5" />
          Copy
        </>
      )}
    </ActionButton>
  );
}
