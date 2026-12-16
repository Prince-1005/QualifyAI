import type { Metadata } from "next";
import { IBM_Plex_Mono, Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { ShellHeader } from "@/components/ui/ShellHeader";
import { MotionProvider } from "@/components/ui/MotionProvider";
import { BackendWarmupProvider } from "@/components/ui/BackendWarmupProvider";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-ibm-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "QualifyAI — Editorial Company Research Terminal",
  description:
    "Autonomous B2B/B2C company research and qualification workspace with live citation guardrails.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${spaceGrotesk.variable} ${ibmPlexMono.variable}`}
    >
      <body className="flex min-h-screen flex-col bg-[var(--paper)] text-[var(--ink)] antialiased">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <MotionProvider>
          <BackendWarmupProvider>
            <ShellHeader />
            <main
              id="main-content"
              tabIndex={-1}
              className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 md:py-10 focus:outline-none"
            >
              {children}
            </main>
            <footer className="border-t-2 border-[var(--ink)] bg-[var(--paper-raised)]">
              <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--ink-muted)] sm:px-6">
                <span>QualifyAI / Evidence-Led Qualification Terminal</span>
                <span>Citations Audited Before Display</span>
              </div>
            </footer>
          </BackendWarmupProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
