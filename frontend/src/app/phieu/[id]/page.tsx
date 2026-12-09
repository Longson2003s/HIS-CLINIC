'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { CheckCircle2, Clock, Eye, RotateCcw, Volume2 } from 'lucide-react';
import {
  clearClientTicket,
  getSavedLocalTicket,
  saveClientTicket,
} from '@/lib/queue-client-ticket';
import { usePublicQueue } from '@/lib/use-public-queue';
import type { PublicReceptionTicket } from '@/types/queue.types';

const DEFAULT_CLINIC_NAME = 'PHÒNG KHÁM CHUYÊN KHOA MẮT CLINICEYES';

export default function QueueTicketPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [ticket, setTicket] = useState<PublicReceptionTicket | null>(null);
  const { queue, connected } = usePublicQueue();

  useEffect(() => {
    const saved = getSavedLocalTicket();
    if (saved?.id === params.id) {
      setTicket(saved);
    }

    let cancelled = false;
    fetch(`/api/v1/queue/reception/ticket/${params.id}`, { cache: 'no-store' })
      .then(async (r) => {
        if (r.status === 400 || r.status === 404) {
          if (!cancelled) {
            clearClientTicket();
            router.replace('/dang-ky');
          }
          return null;
        }
        if (!r.ok) return null;
        return (await r.json()) as PublicReceptionTicket;
      })
      .then((data) => {
        if (!cancelled && data?.id) {
          setTicket(data);
          saveClientTicket(data);
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [params.id, router]);

  useEffect(() => {
    if (!queue) return;
    const found =
      (queue.reception.calling?.id === params.id ? queue.reception.calling : null) ||
      queue.reception.waiting.find((t) => t.id === params.id) ||
      queue.reception.recent.find((t) => t.id === params.id);
    if (found) {
      setTicket(found);
      saveClientTicket(found);
      return;
    }

    // Ticket disappeared from active & recent slices (e.g. Reset ngày or >8 subsequent completions):
    // re-verify directly against backend to update status or redirect cleanly.
    if (ticket && (ticket.status === 'WAITING' || ticket.status === 'CALLING')) {
      let cancelled = false;
      fetch(`/api/v1/queue/reception/ticket/${params.id}`, { cache: 'no-store' })
        .then(async (r) => {
          if (r.status === 400 || r.status === 404) {
            if (!cancelled) {
              clearClientTicket();
              router.replace('/dang-ky');
            }
            return null;
          }
          if (!r.ok) return null;
          return (await r.json()) as PublicReceptionTicket;
        })
        .then((fresh) => {
          if (!cancelled && fresh?.id) {
            setTicket(fresh);
            saveClientTicket(fresh);
          }
        })
        .catch(() => undefined);

      return () => {
        cancelled = true;
      };
    }
  }, [queue, params.id, router, ticket]);

  const clinicName = queue?.clinic?.name || DEFAULT_CLINIC_NAME;
  const ahead = queue ? queue.reception.waiting.findIndex((t) => t.id === params.id) : -1;
  const liveStatus =
    ticket && queue?.reception.calling?.id === ticket.id
      ? 'CALLING'
      : ticket?.status ?? 'WAITING';

  if (!ticket) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-[#F3FAFC] p-8 text-center text-[#164E63]">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0E7490] text-white">
          <Eye className="h-6 w-6 animate-pulse" aria-hidden="true" />
        </div>
        <p className="text-sm font-semibold">Đang tải phiếu số thứ tự...</p>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F3FAFC] px-4 py-10 text-[#0F172A]">
      <div className="w-full max-w-md">
        <article className="rounded-3xl border-2 border-dashed border-[#0891B2] bg-white p-7 text-center shadow-sm">
          <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-xl bg-[#ECFEFF] text-[#0E7490] ring-1 ring-[#CBE4EC]">
            <Eye className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="text-xs font-bold tracking-wider text-[#0E7490] uppercase">{clinicName}</p>
          <p className="mt-1 text-sm font-medium text-slate-500">Phiếu số thứ tự tiếp nhận</p>

          <p className="mt-5 text-7xl font-extrabold tracking-tight text-[#164E63] tabular-nums">
            {ticket.stt}
          </p>

          <p className="mt-3 text-xs font-medium text-slate-500 tabular-nums">
            Cấp lúc: {new Date(ticket.createdAt).toLocaleString('vi-VN')}
          </p>

          <div
            className={`mt-6 rounded-2xl px-4 py-3.5 text-sm font-semibold ${
              liveStatus === 'CALLING'
                ? 'animate-pulse bg-[#0E7490] text-white shadow-md'
                : liveStatus === 'DONE'
                  ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                  : liveStatus === 'SKIPPED'
                    ? 'bg-amber-50 text-amber-900 ring-1 ring-amber-200'
                    : 'bg-[#ECFEFF] text-[#164E63] ring-1 ring-[#CBE4EC]'
            }`}
          >
            {liveStatus === 'CALLING' ? (
              <span className="inline-flex items-center justify-center gap-2">
                <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                Đang gọi số của bạn. Vui lòng đến quầy tiếp nhận.
              </span>
            ) : ahead >= 0 ? (
              <span className="inline-flex items-center justify-center gap-2">
                <Clock className="h-4 w-4 shrink-0 text-[#0891B2]" aria-hidden="true" />
                {ahead === 0
                  ? 'Bạn là người tiếp theo. Vui lòng chuẩn bị vào quầy.'
                  : `Còn ${ahead} người trước bạn. Vui lòng theo dõi trên TV.`}
              </span>
            ) : liveStatus === 'DONE' ? (
              <span className="inline-flex items-center justify-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                Đã tiếp nhận xong. Chúc bạn khám bệnh thuận lợi.
              </span>
            ) : liveStatus === 'SKIPPED' ? (
              <span>Số đã bị bỏ qua. Vui lòng liên hệ quầy tiếp nhận hoặc lấy số mới.</span>
            ) : (
              <span>Ngồi chờ và theo dõi số trên màn hình TV phòng chờ.</span>
            )}
          </div>

          {(liveStatus === 'DONE' || liveStatus === 'SKIPPED') && (
            <Link
              href="/dang-ky"
              onClick={() => clearClientTicket()}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[#CBE4EC] bg-[#F3FAFC] px-4 py-3 text-sm font-bold text-[#0E7490] transition hover:bg-[#ECFEFF]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Lấy số thứ tự mới
            </Link>
          )}

          <p className="mt-5 flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-400">
            <span
              className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-500' : 'bg-amber-400'}`}
              aria-hidden="true"
            />
            {connected ? 'Đang đồng bộ trực tiếp với màn hình TV' : 'Đang kết nối lại...'}
          </p>
        </article>
      </div>
    </main>
  );
}
