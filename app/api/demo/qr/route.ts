import { NextResponse } from 'next/server';
import { getDemoService } from '../../../../lib/demo/factory';
import { logEvent } from '../../../../lib/log';

/**
 * The fixed one-cent demo QR. Public: paying it is what the jury does.
 * Created lazily on the first request and reused after that.
 */
export async function GET() {
  try {
    const service = await getDemoService();
    const qr = await service.getDemoQr();

    return NextResponse.json(
      {
        amountCents: qr.amountCents,
        concept: qr.concept,
        qrString: qr.qrString,
        qrImage: qr.qrImage,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    logEvent('demo.qr.failed', { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json({ error: 'El QR de la demo no está disponible' }, { status: 503 });
  }
}
