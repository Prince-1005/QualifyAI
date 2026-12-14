"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { Loader2, LogIn, LogOut } from "lucide-react";
import { apiFetch, UserPublic } from "@/lib/api";
import { ActionButton, buttonClasses } from "@/components/ui/ActionButton";
import { AlertBanner } from "@/components/ui/AlertBanner";

export default function LoginPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserPublic | null>(null);
  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<UserPublic>("/auth/me")
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setChecking(false));
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const u = await apiFetch<UserPublic>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setUser(u);
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    setSubmitting(true);
    try {
      await apiFetch("/auth/logout", { method: "POST" });
      setUser(null);
    } finally {
      setSubmitting(false);
    }
  }

  if (checking) {
    return (
      <div
        role="status"
        className="mx-auto max-w-md border-2 border-[var(--ink)] bg-[var(--paper-raised)] p-6 font-mono text-xs uppercase tracking-[0.06em] text-[var(--ink-muted)] flex items-center gap-2"
      >
        <Loader2 className="h-4 w-4 ledger-spin" />
        Checking session...
      </div>
    );
  }

  if (user) {
    return (
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="mx-auto max-w-lg border-2 border-[var(--ink)] bg-[var(--paper-raised)] p-6 hard-offset space-y-5"
      >
        <div className="border-b-2 border-[var(--ink)] pb-3">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
            04 // Active Session
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[var(--ink)]">
            Signed In
          </h1>
        </div>

        <dl className="divide-y-2 divide-[var(--ink)] border-2 border-[var(--ink)] bg-[var(--paper)] text-sm">
          <div className="flex flex-wrap justify-between gap-2 px-4 py-3">
            <dt className="font-mono text-[11px] font-bold uppercase text-[var(--ink-muted)]">
              Name
            </dt>
            <dd className="font-semibold text-[var(--ink)]">{user.name}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2 px-4 py-3">
            <dt className="font-mono text-[11px] font-bold uppercase text-[var(--ink-muted)]">
              Email
            </dt>
            <dd className="font-mono text-[var(--ink)]">{user.email}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2 px-4 py-3">
            <dt className="font-mono text-[11px] font-bold uppercase text-[var(--ink-muted)]">
              Telegram Link
            </dt>
            <dd className="font-mono text-[var(--ink)]">
              {user.telegram_chat_id ? "Linked" : "Not linked"}
            </dd>
          </div>
        </dl>

        <div className="flex flex-wrap gap-3">
          <Link href="/" className={buttonClasses("primary", "md", "flex-1")}>
            Open Research
          </Link>
          <ActionButton
            variant="secondary"
            onClick={handleLogout}
            disabled={submitting}
            className="flex-1"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </ActionButton>
        </div>
      </motion.section>
    );
  }

  return (
    <motion.form
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      onSubmit={handleLogin}
      className="mx-auto max-w-md border-2 border-[var(--ink)] bg-[var(--paper-raised)] p-6 hard-offset space-y-5"
    >
      <div className="border-b-2 border-[var(--ink)] pb-3">
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
          04 // Account Access
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[var(--ink)]">
          Sign In
        </h1>
      </div>

      {error && (
        <AlertBanner tone="error" title="Authentication Failed">
          {error}
        </AlertBanner>
      )}

      <div className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="login-email"
            className="block font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--ink)]"
          >
            Email address
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            required
            placeholder="you@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full min-h-11 border-2 border-[var(--ink)] bg-[var(--paper)] px-3 py-2 font-mono text-sm text-[var(--ink)]"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="login-password"
            className="block font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--ink)]"
          >
            Password
          </label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            required
            placeholder="Enter password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full min-h-11 border-2 border-[var(--ink)] bg-[var(--paper)] px-3 py-2 font-mono text-sm text-[var(--ink)]"
          />
        </div>
      </div>

      <ActionButton
        type="submit"
        variant="primary"
        disabled={submitting}
        className="w-full"
      >
        {submitting ? (
          <Loader2 className="h-4 w-4 ledger-spin" />
        ) : (
          <LogIn className="h-4 w-4" />
        )}
        {submitting ? "Signing In..." : "Sign In"}
      </ActionButton>

      <p className="border-t-2 border-[var(--ink)] pt-4 text-center font-mono text-xs text-[var(--ink-muted)]">
        No account yet?{" "}
        <Link
          href="/register"
          className="font-bold text-[var(--ink)] underline decoration-2 underline-offset-2 hover:bg-[var(--signal)]"
        >
          Register
        </Link>
      </p>
    </motion.form>
  );
}
