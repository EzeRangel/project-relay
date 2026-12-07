import { NextResponse } from 'next/server';
import { getDemoService } from '../../../../lib/demo/factory';
import { logEvent } from '../../../../lib/log';

/**
 * Clears demo data between rehearsals. Requires
 * `Authorization: Bearer <DEMO_RESET_TOKEN>`; with no token configured the
 * endpoint is disabled for everyone.
 */
export async function POST(request: Request) {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ?? null;

  try {
    const service = await getDemoService();
    const outcome = await service.reset(token);

    switch (outcome.status) {
      case 'disabled':
        return NextResponse.json({ error: 'Reset is disabled' }, { status: 503 });
      case 'forbidden':
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      case 'reset':
        return NextResponse.json(outcome);
    }
  } catch (error) {
    logEvent('demo.reset.failed', { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
