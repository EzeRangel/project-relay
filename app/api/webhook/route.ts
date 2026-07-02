import { NextResponse } from 'next/server';
import { kapsoWebhookService } from '../../../lib/infrastructure/kapso';

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const businessId = Number(new URL(request.url).searchParams.get('businessId') || body.businessId);

    if (!businessId || isNaN(businessId)) {
      return NextResponse.json({ error: 'Missing or invalid businessId' }, { status: 400 });
    }

    const result = await kapsoWebhookService.handleMessage(businessId, body);
    return NextResponse.json(result);
  } catch (err: any) {
    console.error('Webhook error:', err);
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: err.message?.includes('Missing') ? 400 : 500 });
  }
}
