"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { pingHealth } from "@/lib/api";

export type EngineState = "checking" | "waking" | "online";

interface BackendWarmupContextValue {
  engineState: EngineState;
  wakeElapsedSec: number;
  ensureBackendAwake: () => Promise<boolean>;
}

const BackendWarmupContext = createContext<BackendWarmupContextValue>({
  engineState: "checking",
  wakeElapsedSec: 0,
  ensureBackendAwake: async () => true,
});

export function BackendWarmupProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [engineState, setEngineState] = useState<EngineState>("checking");
  const [wakeElapsedSec, setWakeElapsedSec] = useState(0);
  const startTimeRef = useRef<number | null>(null);
  const isOnlineRef = useRef(false);

  // Silent background pre-warm on initial site visit
  useEffect(() => {
    let cancelled = false;
    startTimeRef.current = Date.now();

    const slowHint = setTimeout(() => {
      if (!cancelled && !isOnlineRef.current) {
        setEngineState("waking");
      }
    }, 900);

    const secTimer = setInterval(() => {
      if (!cancelled && !isOnlineRef.current && startTimeRef.current) {
        setWakeElapsedSec(
          Math.max(1, Math.floor((Date.now() - startTimeRef.current) / 1000))
        );
      }
    }, 1000);

    async function warmLoop() {
      for (let attempt = 0; attempt < 24; attempt++) {
        if (cancelled) return;
        const ok = await pingHealth(5000);
        if (cancelled) return;
        if (ok) {
          isOnlineRef.current = true;
          setEngineState("online");
          clearTimeout(slowHint);
          clearInterval(secTimer);
          return;
        }
        setEngineState("waking");
        await new Promise((r) => setTimeout(r, 3000));
      }
    }

    warmLoop();

    return () => {
      cancelled = true;
      clearTimeout(slowHint);
      clearInterval(secTimer);
    };
  }, []);

  const ensureBackendAwake = useCallback(async (): Promise<boolean> => {
    if (isOnlineRef.current) {
      // Quick sanity check in case Render slept again during a long idle tab
      const quickOk = await pingHealth(3500);
      if (quickOk) return true;
      isOnlineRef.current = false;
    }

    startTimeRef.current = Date.now();
    setWakeElapsedSec(0);
    setEngineState("waking");

    for (let attempt = 0; attempt < 25; attempt++) {
      setWakeElapsedSec(
        Math.max(0, Math.floor((Date.now() - startTimeRef.current) / 1000))
      );
      const ok = await pingHealth(5000);
      if (ok) {
        isOnlineRef.current = true;
        setEngineState("online");
        return true;
      }
      await new Promise((r) => setTimeout(r, 2500));
    }
    return false;
  }, []);

  return (
    <BackendWarmupContext.Provider
      value={{ engineState, wakeElapsedSec, ensureBackendAwake }}
    >
      {children}
    </BackendWarmupContext.Provider>
  );
}

export function useBackendWarmup() {
  return useContext(BackendWarmupContext);
}
