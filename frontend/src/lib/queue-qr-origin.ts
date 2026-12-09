export interface ResolveQrOriginOptions {
  queryOrigin?: string | null;
  envOrigin?: string | null;
  forwardedProto?: string | null;
  forwardedHost?: string | null;
  host?: string | null;
  fallbackOrigin: string;
}

function normalizeHttpOrigin(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function resolveQrOrigin(opts: ResolveQrOriginOptions): string {
  const fromQuery = normalizeHttpOrigin(opts.queryOrigin);
  if (fromQuery) return fromQuery;

  const fromEnv = normalizeHttpOrigin(opts.envOrigin);
  if (fromEnv) return fromEnv;

  const host = opts.forwardedHost?.split(',')[0]?.trim() || opts.host?.trim();
  const proto =
    opts.forwardedProto?.split(',')[0]?.trim()?.replace(/:$/, '') ||
    (opts.fallbackOrigin.startsWith('https:') ? 'https' : 'http');

  if (host) {
    const fromHeaders = normalizeHttpOrigin(`${proto}://${host}`);
    if (fromHeaders) return fromHeaders;
  }

  return normalizeHttpOrigin(opts.fallbackOrigin) ?? 'http://localhost:3001';
}
