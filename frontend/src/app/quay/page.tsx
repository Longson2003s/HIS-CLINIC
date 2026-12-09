'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  QrCode,
  RotateCcw,
  SkipForward,
  Smartphone,
  Trash2,
  Tv,
  Users,
  Volume2,
} from 'lucide-react';
import { AppShell } from '@/components/layout';
import { ClinicalNotice } from '@/components/ui';
import { apiClient } from '@/lib/api';
import { usePublicQueue } from '@/lib/use-public-queue';
import type { PublicReceptionTicket, ReceptionQueueAction } from '@/types/queue.types';

export default function QueueCounterPage() {
  const { queue, connected, refresh } = usePublicQueue();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const calling = queue?.reception.calling ?? null;
  const waiting = queue?.reception.waiting ?? [];
  const recent = queue?.reception.recent ?? [];
  const counts = queue?.reception.counts ?? { waiting: 0, calling: 0, done: 0 };

  function notify(type: 'ok' | 'err', text: string) {
    setNotice({ type, text });
    window.setTimeout(() => setNotice(null), 4500);
  }

  async function runAction(action: ReceptionQueueAction, id?: string, successText?: string) {
    setBusy(true);
    try {
      const { data } = await apiClient.post<{
        ticket?: PublicReceptionTicket | null;
        ok?: boolean;
      }>('/queue/reception/action', {
        action,
        ...(id ? { id } : {}),
      });
      await refresh();

      if (action === 'next') {
        if (data?.ticket) {
          notify('ok', `Đã gọi số ${data.ticket.stt} lên TV`);
        } else {
          notify('err', 'Không còn số đang chờ tại Quầy tiếp nhận');
        }
        return;
      }

      if (action === 'skip') {
        if (data?.ticket) {
          notify('ok', `Đã bỏ qua và gọi số tiếp theo ${data.ticket.stt}`);
        } else {
          notify('err', 'Đã bỏ qua số hiện tại — không còn số chờ tiếp theo');
        }
        return;
      }

      if (successText) notify('ok', successText);
    } catch (err) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      notify('err', msg || 'Không thể thực hiện thao tác gọi số');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell title="Quầy gọi số & Màn hình TV" allowedRoles={['RECEPTIONIST', 'ADMIN']}>
      {/* Quick Public Screens Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DCEBF0] bg-white px-4 py-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 ${
              connected
                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-500' : 'bg-amber-500'}`}
              aria-hidden="true"
            />
            {connected ? 'Đồng bộ realtime với TV' : 'Đang kết nối lại...'}
          </span>
          <span className="text-slate-500 tabular-nums">
            Đang chờ: <strong className="text-[#164E63]">{counts.waiting}</strong> • Đã tiếp nhận:{' '}
            <strong className="text-emerald-700">{counts.done}</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/tv"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E7490] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#155E75]"
          >
            <Tv className="h-3.5 w-3.5" aria-hidden="true" />
            Mở TV Tổng hợp
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
          <a
            href="/tv?mode=reception"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBE4EC] bg-[#ECFEFF] px-3 py-2 text-xs font-bold text-[#164E63] transition hover:bg-[#CFFAFE]"
          >
            <Tv className="h-3.5 w-3.5 text-[#0891B2]" aria-hidden="true" />
            TV chỉ Quầy tiếp nhận
          </a>
          <a
            href="/qr"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCEBF0] bg-white px-3 py-2 text-xs font-bold text-[#164E63] transition hover:bg-[#F3FAFC]"
          >
            <QrCode className="h-3.5 w-3.5 text-[#0891B2]" aria-hidden="true" />
            In poster QR
          </a>
          <a
            href="/dang-ky"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCEBF0] bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-[#F3FAFC]"
          >
            <Smartphone className="h-3.5 w-3.5 text-[#0891B2]" aria-hidden="true" />
            Trang lấy số
          </a>
        </div>
      </div>

      <ClinicalNotice notice={notice} />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Calling Control Card */}
        <section className="space-y-5 lg:col-span-5">
          <div className="rounded-3xl bg-gradient-to-br from-[#0E7490] to-[#0891B2] p-7 text-white shadow-md">
            <p className="text-xs font-bold tracking-[0.2em] text-cyan-100 uppercase">
              Số đang gọi — Quầy tiếp nhận
            </p>
            <p className="mt-3 text-7xl font-extrabold tracking-tight tabular-nums">
              {calling?.stt ?? '--'}
            </p>
            <p className="mt-2 text-xs text-cyan-100/90 tabular-nums">
              {calling?.calledAt
                ? `Gọi lúc ${new Date(calling.calledAt).toLocaleTimeString('vi-VN')} (Lần ${calling.announceToken})`
                : 'Chưa có số nào đang gọi'}
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void runAction('next', undefined, 'Đã gọi số tiếp theo lên TV')}
                className="flex items-center justify-center gap-2 rounded-2xl bg-white py-3.5 text-sm font-extrabold text-[#164E63] shadow-xs transition hover:bg-[#ECFEFF] disabled:opacity-60"
              >
                <Volume2 className="h-4 w-4 text-[#0E7490]" aria-hidden="true" />
                Gọi số tiếp
              </button>
              <button
                type="button"
                disabled={busy || !calling}
                onClick={() =>
                  void runAction('recall', calling?.id, `Đã phát loa gọi lại số ${calling?.stt}`)
                }
                className="flex items-center justify-center gap-2 rounded-2xl bg-[#155E75] py-3.5 text-sm font-bold text-white transition hover:bg-[#164E63] disabled:opacity-50"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Gọi lại
              </button>
              <button
                type="button"
                disabled={busy || !calling}
                onClick={() => void runAction('skip', undefined, 'Đã bỏ qua và gọi số kế tiếp')}
                className="flex items-center justify-center gap-2 rounded-2xl bg-amber-400 py-3.5 text-sm font-extrabold text-amber-950 transition hover:bg-amber-300 disabled:opacity-50"
              >
                <SkipForward className="h-4 w-4" aria-hidden="true" />
                Bỏ qua
              </button>
              <button
                type="button"
                disabled={busy || !calling}
                onClick={() =>
                  void runAction('complete', calling?.id, `Đã hoàn tất số ${calling?.stt}`)
                }
                className="flex items-center justify-center gap-2 rounded-2xl bg-[#059669] py-3.5 text-sm font-bold text-white transition hover:bg-[#047857] disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Hoàn tất
              </button>
            </div>
          </div>

          {/* Recent / Skipped Tickets Recovery */}
          <div className="rounded-2xl border border-[#DCEBF0] bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-[#164E63]">
              Phiếu đã xử lý / bỏ qua gần đây ({recent.length})
            </h2>
            <ul className="mt-3 divide-y divide-[#E2EEF2]">
              {recent.map((ticket) => (
                <li key={ticket.id} className="flex items-center justify-between py-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-lg font-extrabold text-slate-700 tabular-nums">
                      {ticket.stt}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                        ticket.status === 'SKIPPED'
                          ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                          : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                      }`}
                    >
                      {ticket.status === 'SKIPPED' ? 'Đã bỏ qua' : 'Hoàn tất'}
                    </span>
                  </div>
                  {ticket.status === 'SKIPPED' ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runAction(
                          'call',
                          ticket.id,
                          `Đã gọi lại phiếu bị bỏ qua ${ticket.stt}`,
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CBE4EC] bg-[#ECFEFF] px-2.5 py-1.5 text-xs font-bold text-[#0E7490] transition hover:bg-[#CFFAFE]"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Gọi lại
                    </button>
                  ) : null}
                </li>
              ))}
              {recent.length === 0 ? (
                <li className="py-4 text-xs text-slate-500">Chưa có phiếu nào đã hoàn tất hoặc bỏ qua.</li>
              ) : null}
            </ul>
          </div>
        </section>

        {/* Right: Waiting Tickets List */}
        <section className="rounded-2xl border border-[#DCEBF0] bg-white p-6 shadow-xs lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2EEF2] pb-3.5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#164E63]">
              <Users className="h-4 w-4 text-[#0891B2]" aria-hidden="true" />
              Danh sách chờ Quầy tiếp nhận ({waiting.length})
            </h2>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (
                  window.confirm(
                    'Xóa toàn bộ số thứ tự Quầy tiếp nhận trong ngày hôm nay? (Không ảnh hưởng hồ sơ khám bệnh HIS)',
                  )
                ) {
                  void runAction('reset', undefined, 'Đã reset danh sách số Quầy tiếp nhận hôm nay');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Reset ngày
            </button>
          </div>

          <ul className="mt-3 divide-y divide-[#E2EEF2]">
            {waiting.map((ticket, index) => (
              <li key={ticket.id} className="flex items-center justify-between py-3.5">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 min-w-[4rem] items-center justify-center rounded-xl bg-[#ECFEFF] font-mono text-2xl font-extrabold text-[#164E63] ring-1 ring-[#CBE4EC] tabular-nums">
                    {ticket.stt}
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#0F172A]">
                        Phiếu số {ticket.stt}
                      </span>
                      {index === 0 ? (
                        <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200 uppercase">
                          Tiếp theo
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-slate-500 tabular-nums">
                      Lấy số lúc {new Date(ticket.createdAt).toLocaleTimeString('vi-VN')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runAction('call', ticket.id, `Đã gọi số ${ticket.stt} lên TV`)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E7490] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#155E75] disabled:opacity-60"
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Gọi số này
                </button>
              </li>
            ))}
            {waiting.length === 0 ? (
              <li className="py-10 text-center text-sm text-slate-500">
                Hiện không còn bệnh nhân chờ tại Quầy tiếp nhận.
              </li>
            ) : null}
          </ul>
        </section>
      </div>
    </AppShell>
  );
}
