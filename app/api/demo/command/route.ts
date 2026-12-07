import { NextResponse } from 'next/server';
import { isConsoleCommand } from '../../../../lib/demo/commands';
import { getDemoService } from '../../../../lib/demo/factory';
import { createRateLimiter } from '../../../../lib/demo/rateLimit';
import { logEvent } from '../../../../lib/log';

/** Per visitor: a few clicks a minute is plenty to follow the script. */
const perVisitor = createRateLimiter({ limit: 6, windowMs: 60_000 });
/** Per instance: a ceiling no crowd of visitors can push past. */
const overall = createRateLimiter({ limit: 60, windowMs: 60_000 });

/**
 * Jury console. Accepts only the key of a canonical command, never free
 * text, and runs it through the read-only console agent.
 */
export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const command = (body as { command?: unknown } | null)?.command;

  if (!isConsoleCommand(command)) {
    return NextResponse.json({ error: 'Unknown command' }, { status: 400 });
  }

  const decision = [perVisitor.check(visitorKey(request)), overall.check('all')].find(
    (result) => !result.allowed
  );

  if (decision) {
    return NextResponse.json(
      { error: 'Demasiados comandos. Espera un momento.' },
      { status: 429, headers: { 'Retry-After': String(decision.retryAfterSeconds ?? 60) } }
    );
  }

  try {
    const service = await getDemoService();
    return NextResponse.json(await service.runCommand(command));
  } catch (error) {
    logEvent('demo.console.failed', { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

/** Vercel puts the client address first in `x-forwarded-for`. */
function visitorKey(request: Request): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}
