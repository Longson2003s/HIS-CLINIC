'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Clock, Eye, Stethoscope, Users, Volume2, VolumeX } from 'lucide-react';
import {
  buildReceptionAnnouncementText,
  buildRoomAnnouncementText,
  createAnnouncementQueue,
  playVietnameseAnnouncement,
  type AnnouncementQueueController,
} from '@/lib/queue-speech';
import { usePublicQueue } from '@/lib/use-public-queue';
import type { PublicRoomQueue } from '@/types/queue.types';

const DEFAULT_CLINIC_NAME = 'PHÒNG KHÁM CHUYÊN KHOA MẮT CLINICEYES';

function TvDisplayInner() {
  const searchParams = useSearchParams();
  const modeParam = (searchParams.get('mode') || '').trim().toLowerCase();
  const roomCodeParam = (searchParams.get('room') || '').trim().toUpperCase();

  const showReception = !roomCodeParam && modeParam !== 'rooms';
  const showRooms = modeParam !== 'reception';

  const { queue, connected } = usePublicQueue();
  const [audioBlocked, setAudioBlocked] = useState(false);
  const audioBlockedRef = useRef(false);
  const [clockLabel, setClockLabel] = useState('');
  const [flashKeys, setFlashKeys] = useState<Record<string, boolean>>({});
  const lastAnnouncedTextRef = useRef<string | null>(null);
  const seededRef = useRef(false);
  const tokenMapRef = useRef<Map<string, string>>(new Map());
  const audioQueueRef = useRef<AnnouncementQueueController | null>(null);

  useEffect(() => {
    const controller = createAnnouncementQueue(playVietnameseAnnouncement, (blocked) => {
      audioBlockedRef.current = blocked;
      setAudioBlocked(blocked);
    });
    audioQueueRef.current = controller;
    return () => {
      controller.clear();
      controller.setOnBlocked(null);
    };
  }, []);

  useEffect(() => {
    const updateClock = () => {
      setClockLabel(
        new Intl.DateTimeFormat('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        }).format(new Date()),
      );
    };
    updateClock();
    const timer = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const visibleRooms: PublicRoomQueue[] = useMemo(() => {
    const rooms = queue?.rooms ?? [];
    if (!roomCodeParam) return rooms;
    return rooms.filter((r) => r.room.code.toUpperCase() === roomCodeParam);
  }, [queue?.rooms, roomCodeParam]);

  useEffect(() => {
    if (!queue) return;

    const triggerFlash = (key: string) => {
      setFlashKeys((prev) => ({ ...prev, [key]: true }));
      window.setTimeout(() => {
        setFlashKeys((prev) => ({ ...prev, [key]: false }));
      }, 4500);
    };

    const nextKeys = new Map<string, { sig: string; text: string; active: boolean }>();

    if (showReception && queue.reception.calling) {
      const c = queue.reception.calling;
      nextKeys.set('reception', {
        sig: `${c.id}:${c.announceToken}`,
        text: buildReceptionAnnouncementText(c.stt),
        active: true,
      });
    } else {
      nextKeys.set('reception', { sig: '', text: '', active: false });
    }

    if (showRooms) {
      for (const roomQueue of visibleRooms) {
        const key = `room:${roomQueue.room.id}`;
        if (roomQueue.calling && roomQueue.calling.announceToken > 0) {
          const v = roomQueue.calling;
          nextKeys.set(key, {
            sig: `${v.id}:${v.announceToken}`,
            text: buildRoomAnnouncementText(v.stt, v.patientName, roomQueue.room.name),
            active: true,
          });
        } else {
          nextKeys.set(key, { sig: '', text: '', active: false });
        }
      }
    }

    if (!seededRef.current) {
      seededRef.current = true;
      for (const [k, info] of nextKeys.entries()) {
        tokenMapRef.current.set(k, info.sig);
      }
      return;
    }

    for (const [k, info] of nextKeys.entries()) {
      const prevSig = tokenMapRef.current.get(k) ?? '';
      if (info.sig !== prevSig) {
        tokenMapRef.current.set(k, info.sig);
        if (info.active && info.text) {
          lastAnnouncedTextRef.current = info.text;
          triggerFlash(k);
          audioQueueRef.current?.enqueue(info.text);
        }
      }
    }
  }, [queue, showReception, showRooms, visibleRooms]);

  function unlockAudio() {
    if (!audioBlockedRef.current) return;
    audioBlockedRef.current = false;
    setAudioBlocked(false);
    const replay =
      lastAnnouncedTextRef.current ||
      (showReception && queue?.reception.calling
        ? buildReceptionAnnouncementText(queue.reception.calling.stt)
        : null) ||
      (showRooms && visibleRooms[0]?.calling
        ? buildRoomAnnouncementText(
            visibleRooms[0].calling.stt,
            visibleRooms[0].calling.patientName,
            visibleRooms[0].room.name,
          )
        : null);
    if (replay) {
      audioQueueRef.current?.enqueue(replay);
    }
  }

  const clinicName = queue?.clinic?.name || DEFAULT_CLINIC_NAME;
  const receptionCalling = queue?.reception.calling ?? null;
  const receptionWaiting = queue?.reception.waiting ?? [];

  return (
    <main
      onClick={() => {
        if (audioBlocked) unlockAudio();
      }}
      className="flex min-h-screen flex-col bg-gradient-to-br from-[#082F49] via-[#0B2235] to-[#0B141D] px-6 py-5 text-white lg:px-8"
    >
      {/* Top TV Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-cyan-400/20 pb-4">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0891B2] text-white shadow-lg ring-2 ring-cyan-300/30">
            <Eye className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-bold tracking-[0.22em] text-cyan-300 uppercase">
              Màn hình gọi số phòng chờ
            </p>
            <h1 className="text-2xl font-extrabold tracking-tight text-white lg:text-3xl">
              {clinicName}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {audioBlocked ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                unlockAudio();
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-sm font-extrabold text-amber-950 shadow-lg transition hover:bg-amber-300"
            >
              <VolumeX className="h-4 w-4" aria-hidden="true" />
              Bật loa TV
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-cyan-100">
              <Volume2 className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
              Loa tự động bật
            </span>
          )}

          {clockLabel ? (
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-1.5 font-mono text-sm font-bold text-cyan-100 tabular-nums">
              <Clock className="h-4 w-4 text-cyan-300" aria-hidden="true" />
              {clockLabel}
            </span>
          ) : null}

          <span
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${
              connected
                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30'
                : 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/30'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-400' : 'bg-amber-300'}`}
              aria-hidden="true"
            />
            {connected ? 'Trực tuyến' : 'Đang kết nối...'}
          </span>
        </div>
      </header>

      {/* Main Content */}
      <section
        className={`mt-6 grid flex-1 gap-6 ${
          showReception && showRooms ? 'lg:grid-cols-12' : 'grid-cols-1'
        }`}
      >
        {/* Reception Counter Section */}
        {showReception && (
          <div
            className={`flex flex-col gap-5 ${
              showRooms ? 'lg:col-span-5' : 'mx-auto w-full max-w-5xl'
            }`}
          >
            <div
              className={`rounded-[2rem] bg-gradient-to-br from-[#0E7490] to-[#0891B2] p-8 text-center shadow-2xl ring-2 transition-all ${
                flashKeys.reception
                  ? 'scale-[1.01] ring-cyan-200'
                  : 'ring-cyan-300/30'
              }`}
            >
              <p className="text-sm font-bold tracking-[0.2em] text-cyan-100 uppercase">
                Đang gọi — Quầy tiếp nhận
              </p>
              <p
                className="mt-3 font-extrabold leading-none tracking-tight text-white tabular-nums"
                style={{ fontSize: 'clamp(4.5rem, 11vw, 9rem)' }}
              >
                {receptionCalling?.stt ?? '--'}
              </p>
              <p className="mt-4 text-sm font-semibold text-cyan-100">
                {receptionCalling
                  ? 'Mời quý khách đến quầy tiếp nhận làm thủ tục'
                  : 'Quầy tiếp nhận sẵn sàng đón khách'}
              </p>
            </div>

            <div className="flex-1 rounded-[2rem] border border-cyan-400/20 bg-white/8 p-6 backdrop-blur-xs">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-lg font-bold text-cyan-200">
                  <Users className="h-5 w-5 text-cyan-300" aria-hidden="true" />
                  Số chờ tiếp nhận
                </h2>
                <span className="rounded-full bg-cyan-400/20 px-3 py-1 text-xs font-bold text-cyan-200 tabular-nums">
                  {receptionWaiting.length} người chờ
                </span>
              </div>

              <ol className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {receptionWaiting.slice(0, 6).map((ticket, index) => (
                  <li
                    key={ticket.id}
                    className={`flex items-center justify-between rounded-2xl px-4 py-3 ${
                      index === 0
                        ? 'bg-cyan-500/25 ring-1 ring-cyan-300/50'
                        : 'bg-white/8'
                    }`}
                  >
                    <span className="text-2xl font-extrabold text-white tabular-nums">
                      {ticket.stt}
                    </span>
                    {index === 0 ? (
                      <span className="rounded-lg bg-[#059669] px-2 py-0.5 text-[10px] font-bold text-white uppercase">
                        Sắp tới
                      </span>
                    ) : null}
                  </li>
                ))}
                {receptionWaiting.length === 0 ? (
                  <li className="col-span-full py-6 text-center text-sm text-cyan-100/60">
                    Không có khách hàng đang chờ tại quầy tiếp nhận.
                  </li>
                ) : null}
              </ol>
            </div>
          </div>
        )}

        {/* Doctor Consultation Rooms Section */}
        {showRooms && (
          <div className={showReception ? 'lg:col-span-7' : 'w-full'}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-lg font-bold text-cyan-200">
                <Stethoscope className="h-5 w-5 text-cyan-300" aria-hidden="true" />
                {roomCodeParam
                  ? `Phòng khám ${roomCodeParam}`
                  : 'Hàng đợi Phòng khám Bác sĩ'}
              </h2>
              <span className="text-xs font-medium text-cyan-100/70">
                {visibleRooms.length} phòng đang hoạt động
              </span>
            </div>

            {visibleRooms.length === 0 ? (
              <div className="rounded-[2rem] border border-cyan-400/20 bg-white/8 p-10 text-center text-cyan-100/70">
                {roomCodeParam
                  ? `Không tìm thấy phòng khám mã "${roomCodeParam}".`
                  : 'Chưa có phòng khám nào đang hoạt động.'}
              </div>
            ) : (
              <div
                className={`grid gap-5 ${
                  visibleRooms.length === 1 ? 'grid-cols-1' : 'md:grid-cols-2'
                }`}
              >
                {visibleRooms.map((rq) => {
                  const roomFlash = Boolean(flashKeys[`room:${rq.room.id}`]);
                  return (
                    <article
                      key={rq.room.id}
                      className={`flex flex-col rounded-[2rem] border bg-white/8 p-6 shadow-lg transition-all ${
                        roomFlash
                          ? 'border-emerald-300 ring-2 ring-emerald-400/60'
                          : 'border-cyan-400/20'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-block rounded-lg bg-cyan-400/20 px-2.5 py-0.5 font-mono text-xs font-bold text-cyan-200">
                            {rq.room.code}
                          </span>
                          <h3 className="mt-1.5 text-xl font-extrabold text-white">
                            {rq.room.name}
                          </h3>
                        </div>
                        <div className="text-right text-xs text-cyan-100/80 tabular-nums">
                          <div>Chờ khám: {rq.counts.waiting}</div>
                          {rq.waitingClsCount > 0 ? (
                            <div className="text-amber-200">Chờ CLS: {rq.waitingClsCount}</div>
                          ) : null}
                        </div>
                      </div>

                      {/* Currently Calling in Room */}
                      <div className="mt-4 rounded-2xl bg-gradient-to-r from-[#0E7490] to-[#0891B2] p-5 shadow-md">
                        <p className="text-xs font-bold tracking-widest text-cyan-100 uppercase">
                          Đang khám / Đang gọi
                        </p>
                        {rq.calling ? (
                          <div className="mt-2 flex items-baseline gap-4">
                            <span className="text-5xl font-extrabold text-white tabular-nums">
                              #{rq.calling.stt}
                            </span>
                            <span className="truncate text-2xl font-bold text-white">
                              {rq.calling.patientName}
                            </span>
                          </div>
                        ) : (
                          <p className="mt-2 text-2xl font-bold text-cyan-100/80">-- Sẵn sàng --</p>
                        )}
                      </div>

                      {/* Next Waiting in Room */}
                      <div className="mt-4 flex-1">
                        <p className="text-xs font-bold tracking-wider text-cyan-200/80 uppercase">
                          Chờ khám tiếp theo
                        </p>
                        <ol className="mt-2.5 space-y-2">
                          {rq.waiting.slice(0, 4).map((v, idx) => (
                            <li
                              key={v.id}
                              className={`flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 ${
                                idx === 0
                                  ? 'bg-emerald-500/20 ring-1 ring-emerald-400/40'
                                  : 'bg-white/8'
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <span className="rounded-lg bg-cyan-500/30 px-2.5 py-0.5 font-mono text-base font-extrabold text-white tabular-nums">
                                  #{v.stt}
                                </span>
                                <span className="truncate text-base font-semibold text-white">
                                  {v.patientName}
                                </span>
                              </div>
                              {idx === 0 ? (
                                <span className="shrink-0 rounded-md bg-[#059669] px-2 py-0.5 text-[10px] font-bold text-white uppercase">
                                  Chuẩn bị
                                </span>
                              ) : null}
                            </li>
                          ))}
                          {rq.waiting.length === 0 ? (
                            <li className="py-3 text-sm text-cyan-100/60">
                              Chưa có bệnh nhân chờ khám.
                            </li>
                          ) : null}
                        </ol>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>
    </main>
  );
}

export default function QueueTvPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#082F49] text-cyan-100">
          Đang khởi tạo màn hình TV phòng chờ...
        </main>
      }
    >
      <TvDisplayInner />
    </Suspense>
  );
}
