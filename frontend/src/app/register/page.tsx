"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { Loader2, UserPlus } from "lucide-react";
import { apiFetch, UserPublic } from "@/lib/api";
import { ActionButton } from "@/components/ui/ActionButton";
import { AlertBanner } from "@/components/ui/AlertBanner";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch<UserPublic>("/auth/register", {
        method: "POST",
        body: JSON.stringify({ name, email, password }),
      });
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <motion.form
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      onSubmit={handleRegister}
      className="mx-auto max-w-md border-2 border-[var(--ink)] bg-[var(--paper-raised)] p-6 hard-offset space-y-5"
    >
      <div className="border-b-2 border-[var(--ink)] pb-3">
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
          04 // New Operator
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[var(--ink)]">
          Create Account
        </h1>
      </div>

      {error && (
        <AlertBanner tone="error" title="Registration Error">
          {error}
        </AlertBanner>
      )}

      <div className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="register-name"
            className="block font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--ink)]"
          >
            Full name
          </label>
          <input
            id="register-name"
            type="text"
            autoComplete="name"
            required
            minLength={2}
            maxLength={80}
            placeholder="Alex Rivera"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full min-h-11 border-2 border-[var(--ink)] bg-[var(--paper)] px-3 py-2 font-mono text-sm text-[var(--ink)]"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="register-email"
            className="block font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--ink)]"
          >
            Email address
          </label>
          <input
            id="register-email"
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
            htmlFor="register-password"
            className="block font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--ink)]"
          >
            Password
          </label>
          <input
            id="register-password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={128}
            aria-describedby="password-hint"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full min-h-11 border-2 border-[var(--ink)] bg-[var(--paper)] px-3 py-2 font-mono text-sm text-[var(--ink)]"
          />
          <p
            id="password-hint"
            className="font-mono text-[11px] text-[var(--ink-muted)]"
          >
            Minimum 8 characters. Hashed with Argon2 before storage.
          </p>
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
          <UserPlus className="h-4 w-4" />
        )}
        {submitting ? "Creating Account..." : "Register"}
      </ActionButton>

      <p className="border-t-2 border-[var(--ink)] pt-4 text-center font-mono text-xs text-[var(--ink-muted)]">
        Already registered?{" "}
        <Link
          href="/login"
          className="font-bold text-[var(--ink)] underline decoration-2 underline-offset-2 hover:bg-[var(--signal)]"
        >
          Sign In
        </Link>
      </p>
    </motion.form>
  );
}
