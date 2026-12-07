import { NextResponse } from 'next/server';
import { getDemoService } from '../../../../lib/demo/factory';
import { logEvent } from '../../../../lib/log';

/**
 * Aggregated state for the public demo page, polled every two seconds.
 * Pey itself is polled at most every ten seconds, inside the service.
 */
export async function GET() {
  try {
    const service = await getDemoService();
    return NextResponse.json(await service.getState(), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    logEvent('demo.state.failed', { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
