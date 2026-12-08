"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DemoState } from "@/lib/demo/service";

const POLL_MS = 2_000;
const FRESH_MS = 6_000;

/**
 * Consulta `/api/demo/state` cada dos segundos mientras la pestaña está
 * visible. Marca como nuevos, durante unos segundos, los pagos que llegan
 * después de abrir la página.
 */
export function useDemoState() {
  const [state, setState] = useState<DemoState | null>(null);
  const [offline, setOffline] = useState(false);
  const [fresh, setFresh] = useState<Set<number>>(() => new Set());
  /** Pagos que llegaron con la página abierta, el más reciente primero. */
  const [arrivals, setArrivals] = useState<DemoState["payments"]>([]);
  const seen = useRef<Set<number> | null>(null);
  const timers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const apply = useCallback((next: DemoState) => {
    const ids = next.payments.map((payment) => payment.id);

    if (seen.current) {
      const arrived = next.payments.filter(
        (payment) => !seen.current!.has(payment.id),
      );

      if (arrived.length > 0) {
        setArrivals((current) => [...arrived, ...current]);
        setFresh((current) => new Set([...current, ...arrived.map((p) => p.id)]));
        const timer = setTimeout(() => {
          timers.current.delete(timer);
          setFresh((current) => {
            const remaining = new Set(current);
            arrived.forEach((payment) => remaining.delete(payment.id));
            return remaining;
          });
        }, FRESH_MS);
        timers.current.add(timer);
      }
    }

    seen.current = new Set(ids);
    setState(next);
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    let stopped = false;

    async function poll() {
      if (document.visibilityState === "visible") {
        controller = new AbortController();

        try {
          const response = await fetch("/api/demo/state", {
            cache: "no-store",
            signal: controller.signal,
          });
          if (!response.ok) throw new Error(String(response.status));
          apply((await response.json()) as DemoState);
          setOffline(false);
        } catch (error) {
          if ((error as Error).name !== "AbortError") setOffline(true);
        }
      }

      if (!stopped) timer = setTimeout(poll, POLL_MS);
    }

    poll();

    return () => {
      stopped = true;
      clearTimeout(timer);
      controller?.abort();
    };
  }, [apply]);

  return { state, offline, fresh, arrivals };
}
