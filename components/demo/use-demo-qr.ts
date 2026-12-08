"use client";

import { useEffect, useState } from "react";

export interface DemoQr {
  amountCents: number;
  concept: string;
  qrString: string;
  qrImage: string | null;
}

/** El QR fijo de un centavo. Se pide una vez por visita. */
export function useDemoQr() {
  const [qr, setQr] = useState<DemoQr | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/demo/qr", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json() as Promise<DemoQr>;
      })
      .then(setQr)
      .catch((error: Error) => {
        if (error.name !== "AbortError") setFailed(true);
      });

    return () => controller.abort();
  }, []);

  return { qr, failed };
}
