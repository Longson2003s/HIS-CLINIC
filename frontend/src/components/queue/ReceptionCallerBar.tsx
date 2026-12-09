'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ExternalLink,
  Megaphone,
  QrCode,
  RotateCcw,
  SkipForward,
  Tv,
  Volume2,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { usePublicQueue } from '@/lib/use-public-queue';
import type { ReceptionQueueAction } from '@/types/queue.types';

export function ReceptionCallerBar() {
  const { queue, connected, refresh } = usePublicQueue();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const calling = queue?.reception.calling ?? null;
  const waitingCount = queue?.reception.counts.waiting ?? 0;

  async function runAction(action: ReceptionQueueAction, id?: string) {
    setBusy(true);
    setError('');
    try {
      await apiClient.post('/queue/reception/action', {
        action,
        ...(id ? { id } : {}),
      });
      await refresh();
    } catch (err) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || 'Không thực hiện được thao tác gọi số');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mb-5 rounded-2xl border border-[#CBE4EC] bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3.5">
          <div className="flex h-12 min-w-[4.5rem] items-center justify-center rounded-xl bg-gradient-to-br from-[#0E7490] to-[#0891B2] px-3 text-2xl font-extrabold text-white shadow-xs tabular-nums">
            {calling?.stt ?? '--'}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#164E63]">
                <Megaphone className="h-4 w-4 text-[#0891B2]" aria-hidden="true" />
                Gọi số Quầy tiếp nhận
              </span>
              <span className="rounded-full bg-[#ECFEFF] px-2.5 py-0.5 text-xs font-bold text-[#0E7490] tabular-nums">
                {waitingCount} đang chờ
              </span>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                  connected ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    connected ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                  aria-hidden="true"
                />
                {connected ? 'Đồng bộ TV' : 'Đang kết nối...'}
              </span>
            </div>
            {error ? (
              <p className="mt-0.5 text-xs font-medium text-rose-600">{error}</p>
            ) : (
              <p className="mt-0.5 text-xs text-slate-500">
                {calling
                  ? `Đang gọi STT ${calling.stt} vào quầy tiếp nhận`
                  : 'Bấm "Gọi số tiếp" để gọi khách đang chờ lên loa & TV'}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void runAction('next')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E7490] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#155E75] disabled:opacity-60"
          >
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            Gọi số tiếp
          </button>
          <button
            type="button"
            disabled={busy || !calling}
            onClick={() => void runAction('recall', calling?.id)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBE4EC] bg-[#ECFEFF] px-3 py-2 text-xs font-bold text-[#164E63] transition hover:bg-[#CFFAFE] disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Gọi lại
          </button>
          <button
            type="button"
            disabled={busy || !calling}
            onClick={() => void runAction('skip')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 transition hover:bg-amber-100 disabled:opacity-50"
          >
            <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
            Bỏ qua
          </button>
          <button
            type="button"
            disabled={busy || !calling}
            onClick={() => void runAction('complete', calling?.id)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Hoàn tất
          </button>

          <div className="mx-1 hidden h-5 w-px bg-[#DCEBF0] sm:block" aria-hidden="true" />

          <a
            href="/tv"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-xl border border-[#DCEBF0] bg-white px-2.5 py-2 text-xs font-semibold text-[#164E63] transition hover:bg-[#F3FAFC]"
          >
            <Tv className="h-3.5 w-3.5 text-[#0891B2]" aria-hidden="true" />
            TV
            <ExternalLink className="h-3 w-3 text-slate-400" aria-hidden="true" />
          </a>
          <a
            href="/qr"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-xl border border-[#DCEBF0] bg-white px-2.5 py-2 text-xs font-semibold text-[#164E63] transition hover:bg-[#F3FAFC]"
          >
            <QrCode className="h-3.5 w-3.5 text-[#0891B2]" aria-hidden="true" />
            QR
            <ExternalLink className="h-3 w-3 text-slate-400" aria-hidden="true" />
          </a>
          <Link
            href="/quay"
            className="inline-flex items-center gap-1 rounded-xl border border-[#DCEBF0] bg-white px-2.5 py-2 text-xs font-semibold text-[#0E7490] transition hover:bg-[#ECFEFF]"
          >
            Quầy đầy đủ
          </Link>
        </div>
      </div>
    </section>
  );
}
