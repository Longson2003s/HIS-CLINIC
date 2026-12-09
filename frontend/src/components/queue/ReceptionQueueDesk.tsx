'use client';

import { useState } from 'react';
import {
  ExternalLink,
  Megaphone,
  QrCode,
  RotateCcw,
  SkipForward,
  Smartphone,
  Trash2,
  Tv,
  UserCheck,
  Users,
  Volume2,
} from 'lucide-react';
import type {
  PublicQueueSnapshot,
  PublicReceptionTicket,
  ReceptionQueueAction,
} from '@/types/queue.types';

interface ReceptionQueueDeskProps {
  queue: PublicQueueSnapshot | null;
  connected: boolean;
  busy: boolean;
  onAction: (action: ReceptionQueueAction, id?: string) => Promise<void>;
  onReceiveTicket: (ticket: PublicReceptionTicket) => void;
}

export function ReceptionQueueDesk({
  queue,
  connected,
  busy,
  onAction,
  onReceiveTicket,
}: ReceptionQueueDeskProps) {
  const [activeTab, setActiveTab] = useState<'waiting' | 'recent'>('waiting');

  const calling = queue?.reception.calling ?? null;
  const waiting = queue?.reception.waiting ?? [];
  const recent = queue?.reception.recent ?? [];
  const counts = queue?.reception.counts ?? { waiting: 0, calling: 0, done: 0 };

  return (
    <section
      aria-label="Quầy gọi số và màn hình TV"
      className="flex h-full flex-col rounded-2xl border border-[#CBE4EC] bg-white shadow-xs"
    >
      {/* Top Calling Card */}
      <div className="rounded-t-2xl bg-gradient-to-br from-[#0E7490] to-[#0891B2] p-4 text-white">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-cyan-100 uppercase">
            <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
            Quầy gọi số
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
              connected
                ? 'bg-emerald-400/20 text-emerald-100 ring-1 ring-emerald-300/40'
                : 'bg-amber-400/25 text-amber-100 ring-1 ring-amber-300/40'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-emerald-300' : 'bg-amber-300'}`}
              aria-hidden="true"
            />
            {connected ? 'TV trực tuyến' : 'Kết nối lại...'}
          </span>
        </div>

        <div className="mt-3 flex items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium text-cyan-100/85">Số đang gọi</p>
            <p className="mt-0.5 text-5xl font-extrabold leading-none tracking-tight tabular-nums">
              {calling?.stt ?? '--'}
            </p>
          </div>
          <div className="text-right text-[11px] text-cyan-100/90 tabular-nums">
            <div>
              Chờ: <strong className="text-white">{counts.waiting}</strong>
            </div>
            <div>
              Xong: <strong className="text-white">{counts.done}</strong>
            </div>
            {calling?.calledAt ? (
              <div className="mt-0.5 text-[10px] text-cyan-100/75">
                Lần {calling.announceToken} •{' '}
                {new Date(calling.calledAt).toLocaleTimeString('vi-VN', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </div>
            ) : null}
          </div>
        </div>

        {/* Primary Actions: Receive Currently Calling Ticket + Call Next */}
        <div className="mt-4 space-y-2">
          {calling ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onReceiveTicket(calling)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#059669] py-2.5 text-sm font-extrabold text-white shadow-sm ring-1 ring-emerald-300/40 transition hover:bg-[#047857] disabled:opacity-60"
            >
              <UserCheck className="h-4 w-4" aria-hidden="true" />
              Tiếp nhận số {calling.stt}
            </button>
          ) : null}

          <button
            type="button"
            disabled={busy}
            onClick={() => void onAction('next')}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-2.5 text-sm font-extrabold text-[#164E63] shadow-xs transition hover:bg-[#ECFEFF] disabled:opacity-60"
          >
            <Volume2 className="h-4 w-4 text-[#0E7490]" aria-hidden="true" />
            Gọi số tiếp
            <kbd className="rounded bg-[#ECFEFF] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0E7490]">
              F9
            </kbd>
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={busy || !calling}
              onClick={() => void onAction('recall', calling?.id)}
              title="Đọc lại số đang gọi lên loa TV"
              className="flex items-center justify-center gap-1 rounded-lg bg-[#155E75] px-2 py-2 text-[11px] font-bold text-white transition hover:bg-[#164E63] disabled:opacity-45"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Gọi lại
            </button>
            <button
              type="button"
              disabled={busy || !calling}
              onClick={() => void onAction('skip')}
              title="Bỏ qua số hiện tại và gọi số kế tiếp"
              className="flex items-center justify-center gap-1 rounded-lg bg-amber-400 px-2 py-2 text-[11px] font-extrabold text-amber-950 transition hover:bg-amber-300 disabled:opacity-45"
            >
              <SkipForward className="h-3 w-3" aria-hidden="true" />
              Bỏ qua
            </button>
          </div>
        </div>
      </div>

      {/* Waiting & Recent Tabs */}
      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex items-center justify-between gap-2 border-b border-[#E2EEF2] pb-2">
          <div role="tablist" aria-label="Danh sách số quầy tiếp nhận" className="flex gap-1">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'waiting'}
              onClick={() => setActiveTab('waiting')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                activeTab === 'waiting'
                  ? 'bg-[#ECFEFF] text-[#0E7490] ring-1 ring-[#CBE4EC]'
                  : 'text-slate-500 hover:bg-[#F3FAFC] hover:text-[#164E63]'
              }`}
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              Chờ ({waiting.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'recent'}
              onClick={() => setActiveTab('recent')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                activeTab === 'recent'
                  ? 'bg-[#ECFEFF] text-[#0E7490] ring-1 ring-[#CBE4EC]'
                  : 'text-slate-500 hover:bg-[#F3FAFC] hover:text-[#164E63]'
              }`}
            >
              Gần đây ({recent.length})
            </button>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (
                window.confirm(
                  'Xóa toàn bộ số thứ tự Quầy tiếp nhận trong ngày hôm nay? (Không ảnh hưởng hồ sơ khám bệnh HIS)',
                )
              ) {
                void onAction('reset');
              }
            }}
            title="Reset toàn bộ số thứ tự Quầy tiếp nhận hôm nay"
            aria-label="Reset số trong ngày"
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-50 disabled:opacity-45"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
            Reset
          </button>
        </div>

        {/* Scrollable Ticket List */}
        <div className="mt-2.5 max-h-56 flex-1 overflow-y-auto pr-0.5">
          {activeTab === 'waiting' ? (
            waiting.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBE4EC] bg-[#F8FCFD] px-3 py-6 text-center text-xs text-slate-500">
                Không còn khách chờ tại quầy.
              </div>
            ) : (
              <ul className="divide-y divide-[#E8F1F6]">
                {waiting.map((ticket, index) => (
                  <li key={ticket.id} className="flex items-center justify-between gap-2 py-2">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 min-w-[3rem] items-center justify-center rounded-lg bg-[#ECFEFF] font-mono text-sm font-extrabold text-[#164E63] ring-1 ring-[#CBE4EC] tabular-nums">
                        {ticket.stt}
                      </span>
                      <div className="leading-tight">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-[#0F172A]">Số {ticket.stt}</span>
                          {index === 0 ? (
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700 ring-1 ring-emerald-200 uppercase">
                              Kế tiếp
                            </span>
                          ) : null}
                        </div>
                        <span className="text-[10px] text-slate-500 tabular-nums">
                          {new Date(ticket.createdAt).toLocaleTimeString('vi-VN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onAction('call', ticket.id)}
                        className="rounded-lg border border-[#CBE4EC] bg-[#ECFEFF] px-2 py-1 text-[11px] font-bold text-[#0E7490] transition hover:bg-[#CFFAFE] disabled:opacity-50"
                      >
                        Gọi
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onReceiveTicket(ticket)}
                        className="rounded-lg bg-[#059669] px-2 py-1 text-[11px] font-bold text-white transition hover:bg-[#047857] disabled:opacity-50"
                      >
                        Tiếp nhận
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )
          ) : recent.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#CBE4EC] bg-[#F8FCFD] px-3 py-6 text-center text-xs text-slate-500">
              Chưa có số đã xử lý hoặc bỏ qua.
            </div>
          ) : (
            <ul className="divide-y divide-[#E8F1F6]">
              {recent.map((ticket) => (
                <li key={ticket.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-extrabold text-slate-700 tabular-nums">
                      {ticket.stt}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        ticket.status === 'SKIPPED'
                          ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                          : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                      }`}
                    >
                      {ticket.status === 'SKIPPED' ? 'Bỏ qua' : 'Hoàn tất'}
                    </span>
                  </div>
                  {ticket.status === 'SKIPPED' ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onAction('call', ticket.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CBE4EC] bg-[#ECFEFF] px-2 py-1 text-[11px] font-bold text-[#0E7490] transition hover:bg-[#CFFAFE] disabled:opacity-50"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Gọi lại
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Public Screen Quick Links Footer */}
        <div className="mt-3 grid grid-cols-2 gap-1.5 border-t border-[#E2EEF2] pt-3">
          <a
            href="/tv"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#CBE4EC] bg-[#ECFEFF] px-2 py-1.5 text-[11px] font-bold text-[#164E63] transition hover:bg-[#CFFAFE]"
          >
            <Tv className="h-3.5 w-3.5 text-[#0891B2]" aria-hidden="true" />
            TV Tổng hợp
            <ExternalLink className="h-2.5 w-2.5 opacity-60" aria-hidden="true" />
          </a>
          <a
            href="/tv?mode=reception"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#DCEBF0] bg-white px-2 py-1.5 text-[11px] font-semibold text-[#164E63] transition hover:bg-[#F3FAFC]"
          >
            <Tv className="h-3.5 w-3.5 text-[#0891B2]" aria-hidden="true" />
            TV Quầy TN
          </a>
          <a
            href="/qr"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#DCEBF0] bg-white px-2 py-1.5 text-[11px] font-semibold text-[#164E63] transition hover:bg-[#F3FAFC]"
          >
            <QrCode className="h-3.5 w-3.5 text-[#0891B2]" aria-hidden="true" />
            In poster QR
          </a>
          <a
            href="/dang-ky"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#DCEBF0] bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:bg-[#F3FAFC]"
          >
            <Smartphone className="h-3.5 w-3.5 text-[#0891B2]" aria-hidden="true" />
            Trang lấy số
          </a>
        </div>
      </div>
    </section>
  );
}
