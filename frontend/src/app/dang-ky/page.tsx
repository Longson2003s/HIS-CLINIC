'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarDays, Eye, Ticket as TicketIcon } from 'lucide-react';
import {
  clearClientTicket,
  getOrCreateDeviceId,
  resolveSavedTicketId,
  saveClientTicket,
} from '@/lib/queue-client-ticket';
import type { PublicQueueSnapshot, PublicReceptionTicket } from '@/types/queue.types';

const DEFAULT_CLINIC_NAME = 'PHÒNG KHÁM CHUYÊN KHOA MẮT CLINICEYES';

export default function QueueRegisterPage() {
  const router = useRouter();
  const [clinicName, setClinicName] = useState(DEFAULT_CLINIC_NAME);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [checkingExisting, setCheckingExisting] = useState(true);

  const todayLabel = useMemo(
    () =>
      new Intl.DateTimeFormat('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        weekday: 'long',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }).format(new Date()),
    [],
  );

  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        const pubRes = await fetch('/api/v1/queue/public', { cache: 'no-store' });
        if (pubRes.ok) {
          const pub = (await pubRes.json()) as PublicQueueSnapshot;
          if (!cancelled && pub?.clinic?.name) {
            setClinicName(pub.clinic.name);
          }
        }
      } catch {
        // fallback to default clinic name
      }

      try {
        const savedId = await resolveSavedTicketId();
        const deviceId = getOrCreateDeviceId();
        const params = new URLSearchParams();
        if (savedId) params.set('id', savedId);
        if (deviceId) params.set('deviceId', deviceId);

        const res = await fetch(`/api/v1/queue/reception/my-ticket?${params.toString()}`, {
          cache: 'no-store',
        });
        if (res.ok) {
          const data = (await res.json()) as { ticket?: PublicReceptionTicket | null };
          if (!cancelled && data.ticket?.id) {
            saveClientTicket(data.ticket);
            router.replace(`/phieu/${data.ticket.id}`);
            return;
          }
          if (savedId && !data.ticket) {
            clearClientTicket();
          }
        }
      } catch {
        const savedId = await resolveSavedTicketId();
        if (!cancelled && savedId) {
          router.replace(`/phieu/${savedId}`);
          return;
        }
      }

      if (!cancelled) {
        setCheckingExisting(false);
      }
    }

    void init();
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const savedId = await resolveSavedTicketId();
      const deviceId = getOrCreateDeviceId();
      const res = await fetch('/api/v1/queue/reception/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(savedId ? { ticketId: savedId } : {}),
          deviceId,
        }),
      });
      const data = (await res.json()) as PublicReceptionTicket & { message?: string };
      if (!res.ok || !data?.id) {
        setError(data?.message || 'Không đăng ký được số thứ tự. Vui lòng thử lại.');
        return;
      }
      saveClientTicket(data);
      router.replace(`/phieu/${data.id}`);
    } catch {
      setError('Mất kết nối máy chủ. Vui lòng kiểm tra Wi-Fi phòng khám và thử lại.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F3FAFC] px-4 py-10 text-[#0F172A]">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0E7490] text-white shadow-md ring-4 ring-[#ECFEFF]">
            <Eye className="h-7 w-7" aria-hidden="true" />
          </div>
          <p className="text-xs font-bold tracking-wider text-[#0E7490] uppercase">{clinicName}</p>
          <h1 className="mt-1.5 text-3xl font-extrabold tracking-tight text-[#164E63]">
            Đăng ký lấy số
          </h1>
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[#CBE4EC] bg-white px-3.5 py-1 text-xs font-medium text-slate-600">
            <CalendarDays className="h-3.5 w-3.5 text-[#0891B2]" aria-hidden="true" />
            {todayLabel}
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-3xl border border-[#CBE4EC] bg-white p-6 shadow-sm"
        >
          <div className="rounded-2xl bg-[#ECFEFF] p-4 text-center text-sm leading-relaxed text-[#164E63]">
            Bấm nút bên dưới để nhận số thứ tự vào <strong>Quầy tiếp nhận</strong>, sau đó ngồi chờ
            và theo dõi trên màn hình TV.
          </div>

          {error ? (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700"
            >
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={loading || checkingExisting}
            className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-[#0E7490] py-4 text-lg font-bold text-white shadow-sm transition hover:bg-[#155E75] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <TicketIcon className="h-5 w-5" aria-hidden="true" />
            {checkingExisting
              ? 'Đang kiểm tra số thứ tự...'
              : loading
                ? 'Đang cấp số...'
                : 'Lấy số thứ tự'}
          </button>
        </form>
      </div>
    </main>
  );
}
