export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const backendInternalUrl = (
  process.env.BACKEND_INTERNAL_URL || 'http://127.0.0.1:4000'
).replace(/\/$/, '');

export async function GET(request: Request) {
  try {
    const upstream = await fetch(`${backendInternalUrl}/api/v1/queue/stream`, {
      method: 'GET',
      headers: {
        Accept: 'text/event-stream',
      },
      cache: 'no-store',
      signal: request.signal,
    });

    if (!upstream.ok || !upstream.body) {
      return new Response('Upstream SSE unavailable', { status: 502 });
    }

    return new Response(upstream.body, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      },
    });
  } catch {
    return new Response('SSE proxy connection failed', { status: 502 });
  }
}
