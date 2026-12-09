import QRCode from 'qrcode';
import { resolveQrOrigin } from '@/lib/queue-qr-origin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = resolveQrOrigin({
    queryOrigin: url.searchParams.get('origin'),
    envOrigin: process.env.NEXT_PUBLIC_QUEUE_BASE_URL,
    forwardedProto: request.headers.get('x-forwarded-proto'),
    forwardedHost: request.headers.get('x-forwarded-host'),
    host: request.headers.get('host'),
    fallbackOrigin: url.origin,
  });

  const png = await QRCode.toBuffer(`${origin}/dang-ky`, {
    width: 640,
    margin: 1,
    color: { dark: '#0E7490', light: '#ffffff' },
  });

  return new Response(new Uint8Array(png), {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'no-store',
    },
  });
}
