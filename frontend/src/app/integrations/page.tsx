"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "motion/react";
import { Check, Copy, KeyRound, Loader2, RefreshCw } from "lucide-react";
import { apiFetch, UserPublic } from "@/lib/api";
import { ActionButton } from "@/components/ui/ActionButton";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { EventLedger, EventLedgerItem } from "@/components/ui/EventLedger";

interface LinkCodeResponse {
  telegram_link_code: string;
  expires_in_minutes?: number;
}

export default function IntegrationsPage() {
  const [user, setUser] = useState<UserPublic | null>(null);
  const [linkResult, setLinkResult] = useState<LinkCodeResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshLinkStatus = useCallback(async (showSpinner = false) => {
    if (showSpinner) setCheckingStatus(true);
    try {
      const me = await apiFetch<UserPublic>("/auth/me");
      setUser(me);
      if (me.telegram_chat_id) {
        setLinkResult(null);
      }
    } catch {
      // Unauthenticated users will see an error when requesting a code
    } finally {
      if (showSpinner) setCheckingStatus(false);
    }
  }, []);

  useEffect(() => {
    refreshLinkStatus(false);
  }, [refreshLinkStatus]);

  // Poll /auth/me every 3s while waiting for the user to send /link <code> in Telegram
  useEffect(() => {
    if (!linkResult || user?.telegram_chat_id) return;
    const timer = setInterval(() => {
      refreshLinkStatus(false);
    }, 3000);
    return () => clearInterval(timer);
  }, [linkResult, user?.telegram_chat_id, refreshLinkStatus]);

  async function handleLinkTelegram(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setCopied(false);
    try {
      const res = await apiFetch<LinkCodeResponse>("/auth/link-bot", {
        method: "POST",
      });
      setLinkResult(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to generate link code"
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleCopyCommand() {
    if (!linkResult) return;
    const cmd = `/link ${linkResult.telegram_link_code}`;
    try {
      await navigator.clipboard.writeText(cmd);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const isLinked = Boolean(user?.telegram_chat_id);

  const flowSteps: EventLedgerItem[] = [
    {
      id: "step-generate",
      meta: "01",
      state: isLinked || linkResult ? "complete" : "pending",
      badgeText: isLinked ? "Done" : linkResult ? "Issued" : "Step 1",
      title: "Generate a short-lived linking code",
      detail: "Sign in first, then request a 6-digit code from the backend.",
    },
    {
      id: "step-send",
      meta: "02",
      state: isLinked ? "complete" : linkResult ? "running" : "pending",
      badgeText: isLinked ? "Linked" : linkResult ? "Waiting" : "Step 2",
      title: "Send the /link command to your Telegram bot",
      detail: isLinked
        ? `Connected to Telegram chat ID ${user?.telegram_chat_id}.`
        : linkResult
        ? `Message /link ${linkResult.telegram_link_code} within ${
            linkResult.expires_in_minutes ?? 10
          } minutes. Checking automatically...`
        : "Open your bot chat in Telegram and send /link <code>.",
    },
    {
      id: "step-research",
      meta: "03",
      state: isLinked ? "complete" : "pending",
      badgeText: isLinked ? "Ready" : "Step 3",
      title: "Run lookups directly from Telegram",
      detail:
        "Send /research <company> or upload a CSV (max 5 rows) to receive a summary and PDF.",
    },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="space-y-8"
    >
      <section className="border-b-2 border-[var(--ink)] pb-5">
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
          03 // Channel Linking
        </p>
        <h1 className="mt-1 font-display text-4xl font-bold tracking-tight text-[var(--ink)]">
          Telegram Bot Integration
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--ink-muted)]">
          Link your Telegram chat to your QualifyAI account so lookups triggered
          in Telegram are saved to your web History.
        </p>
      </section>

      {error && (
        <AlertBanner tone="error" title="Linking Error">
          {error}
        </AlertBanner>
      )}

      {isLinked && (
        <AlertBanner tone="success" title="Telegram Connected">
          Your account is linked to Telegram chat ID{" "}
          <code className="font-mono font-bold">{user?.telegram_chat_id}</code>.
          Any <code>/research</code> or CSV lookup sent to your bot will sync to
          your History.
        </AlertBanner>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <form
          onSubmit={handleLinkTelegram}
          className="border-2 border-[var(--ink)] bg-[var(--paper-raised)] p-6 hard-offset space-y-5 lg:col-span-2"
        >
          <div className="border-b-2 border-[var(--ink)] pb-3">
            <h2 className="font-display text-lg font-bold text-[var(--ink)]">
              {isLinked ? "Re-link Telegram" : "Issue Link Code"}
            </h2>
            <p className="mt-1 font-mono text-[11px] text-[var(--ink-muted)]">
              Expires automatically in 10 minutes.
            </p>
          </div>

          <ActionButton
            type="submit"
            variant="primary"
            disabled={loading}
            className="w-full"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 ledger-spin" />
            ) : (
              <KeyRound className="h-4 w-4" />
            )}
            {loading
              ? "Generating..."
              : isLinked
              ? "Generate New Link Code"
              : "Generate Telegram Link Code"}
          </ActionButton>

          {linkResult && (
            <div className="border-2 border-[var(--ink)] bg-[var(--signal-tint)] p-4 space-y-3">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                Send this command to your bot
              </p>
              <div className="flex items-center justify-between gap-2 border-2 border-[var(--ink)] bg-[var(--paper-raised)] px-3 py-2.5">
                <code className="font-mono text-base font-bold text-[var(--ink)]">
                  /link {linkResult.telegram_link_code}
                </code>
                <ActionButton
                  variant="secondary"
                  size="sm"
                  onClick={handleCopyCommand}
                  aria-label="Copy Telegram link command"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </ActionButton>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-[11px] text-[var(--ink-muted)]">
                  Valid for {linkResult.expires_in_minutes ?? 10} minutes.
                </p>
                <ActionButton
                  variant="secondary"
                  size="sm"
                  disabled={checkingStatus}
                  onClick={() => refreshLinkStatus(true)}
                >
                  <RefreshCw
                    className={`h-3 w-3 ${checkingStatus ? "ledger-spin" : ""}`}
                  />
                  Check status
                </ActionButton>
              </div>
            </div>
          )}
        </form>

        <section className="space-y-3 lg:col-span-3">
          <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
            Linking Sequence
          </h2>
          <EventLedger items={flowSteps} ariaLabel="Telegram linking steps" />
        </section>
      </div>
    </motion.div>
  );
}
