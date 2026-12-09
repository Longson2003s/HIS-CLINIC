import type { PublicReceptionTicket } from '@/types/queue.types';

const STORAGE_KEY = 'cliniceyes_queue_ticket_v1';
const SESSION_KEY = 'cliniceyes_queue_ticket_id_v1';
const DEVICE_STORAGE_KEY = 'cliniceyes_queue_device_id_v1';
const TICKET_COOKIE_NAME = 'hq_ticket_id';
const DEVICE_COOKIE_NAME = 'hq_device_id';
const CACHE_NAME = 'cliniceyes-queue-ticket-cache-v1';
const CACHE_URL = '/__local_queue_ticket_backup__';

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function setCookie(name: string, value: string, maxAgeSeconds = 86400) {
  if (typeof document === 'undefined') return;
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAgeSeconds}; SameSite=Lax`;
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `dev-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return '';
  const fromCookie = getCookie(DEVICE_COOKIE_NAME);
  let fromStorage: string | null = null;
  try {
    fromStorage = window.localStorage.getItem(DEVICE_STORAGE_KEY);
  } catch {
    fromStorage = null;
  }

  const deviceId = fromStorage || fromCookie || generateId();
  try {
    window.localStorage.setItem(DEVICE_STORAGE_KEY, deviceId);
  } catch {
    // ignore storage quota errors
  }
  setCookie(DEVICE_COOKIE_NAME, deviceId, 86400 * 30);
  return deviceId;
}

export function saveClientTicket(ticket: PublicReceptionTicket) {
  if (typeof window === 'undefined') return;
  const serialized = JSON.stringify(ticket);
  try {
    window.localStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    // ignore
  }
  try {
    window.sessionStorage.setItem(SESSION_KEY, ticket.id);
  } catch {
    // ignore
  }
  setCookie(TICKET_COOKIE_NAME, ticket.id, 86400);

  if ('caches' in window) {
    window.caches
      .open(CACHE_NAME)
      .then((cache) =>
        cache.put(
          CACHE_URL,
          new Response(serialized, {
            headers: { 'Content-Type': 'application/json' },
          }),
        ),
      )
      .catch(() => undefined);
  }
}

export function getSavedLocalTicket(): PublicReceptionTicket | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PublicReceptionTicket;
    return parsed?.id ? parsed : null;
  } catch {
    return null;
  }
}

export async function resolveSavedTicketId(): Promise<string | null> {
  if (typeof window === 'undefined') return null;

  const local = getSavedLocalTicket();
  if (local?.id) return local.id;

  try {
    const session = window.sessionStorage.getItem(SESSION_KEY);
    if (session) return session;
  } catch {
    // ignore
  }

  const cookieId = getCookie(TICKET_COOKIE_NAME);
  if (cookieId) return cookieId;

  if ('caches' in window) {
    try {
      const cache = await window.caches.open(CACHE_NAME);
      const res = await cache.match(CACHE_URL);
      if (res) {
        const data = (await res.json()) as PublicReceptionTicket;
        if (data?.id) {
          saveClientTicket(data);
          return data.id;
        }
      }
    } catch {
      // ignore
    }
  }

  return null;
}

export function clearClientTicket() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
  setCookie(TICKET_COOKIE_NAME, '', 0);
  if ('caches' in window) {
    window.caches.delete(CACHE_NAME).catch(() => undefined);
  }
}
