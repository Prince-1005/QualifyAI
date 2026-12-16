"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import { useBackendWarmup } from "@/components/ui/BackendWarmupProvider";

const NAV_ITEMS = [
  { href: "/", label: "Research", index: "01" },
  { href: "/history", label: "History", index: "02" },
  { href: "/integrations", label: "Telegram", index: "03" },
  { href: "/login", label: "Account", index: "04" },
];

export function ShellHeader() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const { engineState, wakeElapsedSec } = useBackendWarmup();

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    if (href === "/login") return pathname === "/login" || pathname === "/register";
    return pathname.startsWith(href);
  };

  return (
    <header className="sticky top-0 z-40 border-b-2 border-[var(--ink)] bg-[var(--paper-raised)]">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link
          href="/"
          className="group flex items-center gap-3 text-[var(--ink)]"
          onClick={() => setMenuOpen(false)}
        >
          <span
            aria-hidden="true"
            className="inline-flex h-9 w-9 items-center justify-center border-2 border-[var(--ink)] bg-[var(--signal)] font-mono text-sm font-bold text-[var(--ink)] transition-transform duration-150 group-hover:-translate-x-0.5 group-hover:-translate-y-0.5"
          >
            Q/
          </span>
          <span className="flex flex-col leading-none">
            <span className="font-display text-lg font-bold tracking-tight">
              QualifyAI
            </span>
            <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--ink-muted)]">
              Research Terminal
            </span>
          </span>
        </Link>

        {/* Desktop Nav + Live Engine Chip */}
        <div className="hidden items-center gap-3 md:flex">
          <nav aria-label="Primary" className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex items-center gap-1.5 border-2 px-3 py-1.5 font-mono text-xs font-bold uppercase tracking-[0.06em] transition-colors duration-150 ${
                    active
                      ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--paper-raised)]"
                      : "border-transparent text-[var(--ink)] hover:border-[var(--ink)] hover:bg-[var(--paper-sunk)]"
                  }`}
                >
                  <span
                    className={`text-[10px] ${
                      active ? "text-[var(--signal)]" : "text-[var(--ink-muted)]"
                    }`}
                  >
                    {item.index}
                  </span>
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <span
            role="status"
            aria-live="polite"
            title={
              engineState === "online"
                ? "Backend engine is awake and ready"
                : "Waking free-tier cloud backend"
            }
            className={`inline-flex items-center gap-2 border-2 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.07em] ${
              engineState === "online"
                ? "border-[var(--verified-border)] bg-[var(--verified-bg)] text-[var(--verified-ink)]"
                : engineState === "waking"
                ? "border-[var(--ink)] bg-[var(--signal-tint)] text-[var(--ink)]"
                : "border-[var(--ink)] bg-[var(--paper-sunk)] text-[var(--ink-muted)]"
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 ${
                engineState === "online"
                  ? "bg-[var(--verified-border)]"
                  : engineState === "waking"
                  ? "bg-[var(--signal)] ledger-pulse"
                  : "bg-[var(--ink-muted)]"
              }`}
            />
            {engineState === "online"
              ? "Engine: Online"
              : engineState === "waking"
              ? `Waking ${wakeElapsedSec}s`
              : "Connecting..."}
          </span>
        </div>

        {/* Mobile Menu Button */}
        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center border-2 border-[var(--ink)] bg-[var(--paper)] text-[var(--ink)] md:hidden"
          aria-expanded={menuOpen}
          aria-controls="mobile-primary-nav"
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Nav Drawer */}
      {menuOpen && (
        <nav
          id="mobile-primary-nav"
          aria-label="Mobile primary"
          className="border-t-2 border-[var(--ink)] bg-[var(--paper)] px-4 py-3 md:hidden"
        >
          <ul className="grid grid-cols-1 gap-2">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMenuOpen(false)}
                    className={`flex items-center justify-between border-2 px-3 py-2.5 font-mono text-xs font-bold uppercase tracking-[0.06em] ${
                      active
                        ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--paper-raised)]"
                        : "border-[var(--ink)] bg-[var(--paper-raised)] text-[var(--ink)]"
                    }`}
                  >
                    <span>{item.label}</span>
                    <span
                      className={
                        active ? "text-[var(--signal)]" : "text-[var(--ink-muted)]"
                      }
                    >
                      {item.index}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </header>
  );
}
