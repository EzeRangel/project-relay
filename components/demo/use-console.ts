"use client";

import { useRef, useState } from "react";

export interface ConsoleCommand {
  key: string;
  label: string;
  text: string;
}

export interface ConsoleExchange {
  id: number;
  key: string;
  text: string;
  reply: string;
}

/**
 * Corre los comandos canónicos del negocio contra el backend real.
 * La consola no puede cobrar: el agente que la atiende tiene cobros de
 * solo lectura (`lib/demo/console.ts`).
 */
export function useConsole() {
  const [exchanges, setExchanges] = useState<ConsoleExchange[]>([]);
  const [running, setRunning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const nextId = useRef(0);

  async function run(command: ConsoleCommand) {
    setRunning(command.key);
    setError(null);

    try {
      const response = await fetch("/api/demo/command", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ command: command.key }),
      });
      const body = (await response.json()) as {
        text?: string;
        reply?: string;
        error?: string;
      };

      if (!response.ok) {
        setError(body.error ?? "No se pudo enviar el mensaje. Intenta de nuevo.");
        return;
      }

      nextId.current += 1;
      const exchange = {
        id: nextId.current,
        key: command.key,
        text: body.text ?? command.text,
        reply: body.reply ?? "",
      };
      setExchanges((current) => [exchange, ...current].slice(0, 4));
    } catch {
      setError("No se pudo enviar el mensaje. Intenta de nuevo.");
    } finally {
      setRunning(null);
    }
  }

  return { exchanges, running, error, run };
}
