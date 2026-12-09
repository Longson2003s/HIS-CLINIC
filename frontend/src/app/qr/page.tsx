'use client';

import { useEffect, useMemo, useState } from 'react';
import { Eye, Globe, Printer } from 'lucide-react';
import type { PublicQueueSnapshot } from '@/types/queue.types';

const DEFAULT_CLINIC_NAME = 'PHÒNG KHÁM CHUYÊN KHOA MẮT CLINICEYES';
const DEFAULT_SUBTITLE = 'Hệ thống cấp số thứ tự khám bệnh';

export default function QueueQrPosterPage() {
  const [clinicName, setClinicName] = useState(DEFAULT_CLINIC_NAME);
  const [subtitle, setSubtitle] = useState(DEFAULT_SUBTITLE);
  const [baseOrigin, setBaseOrigin] = useState('');

  useEffect(() => {
    const envOrigin = process.env.NEXT_PUBLIC_QUEUE_BASE_URL?.trim();
    setBaseOrigin(envOrigin || window.location.origin);

    fetch('/api/v1/queue/public', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: PublicQueueSnapshot | null) => {
        if (data?.clinic?.name) setClinicName(data.clinic.name);
        if (data?.clinic?.subtitle) setSubtitle(data.clinic.subtitle);
      })
      .catch(() => undefined);
  }, []);

  const normalizedOrigin = useMemo(() => {
    const raw = baseOrigin.trim();
    if (!raw) return '';
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
      return '';
    } catch {
      return '';
    }
  }, [baseOrigin]);

  const targetUrl = normalizedOrigin ? `${normalizedOrigin}/dang-ky` : '';
  const qrSrc = normalizedOrigin
    ? `/api/queue/qr?origin=${encodeURIComponent(normalizedOrigin)}`
    : '/api/queue/qr';

  return (
    <main className="min-h-screen bg-[#F3FAFC] px-4 py-10 text-center text-[#0F172A] print:bg-white print:p-0">
      <div className="mx-auto max-w-xl">
        <div className="mb-5 rounded-2xl border border-[#CBE4EC] bg-white p-4 text-left shadow-xs print:hidden">
          <label
            htmlFor="qr-base-origin"
            className="flex items-center gap-1.5 text-xs font-bold text-[#164E63]"
          >
            <Globe className="h-3.5 w-3.5 text-[#0891B2]" aria-hidden="true" />
            Địa chỉ gốc in trên mã QR (IP LAN hoặc link HTTPS phòng khám)
          </label>
          <input
            id="qr-base-origin"
            type="url"
            value={baseOrigin}
            onChange={(e) => setBaseOrigin(e.target.value)}
            placeholder="https://cliniceyes.trycloudflare.com hoặc http://192.168.1.10:3001"
            className="mt-2 w-full rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] px-3 py-2 text-sm text-[#0F172A]"
          />
          {baseOrigin.trim() && !normalizedOrigin ? (
            <p role="alert" className="mt-1.5 text-xs font-semibold text-amber-700">
              URL không hợp lệ — chỉ chấp nhận địa chỉ bắt đầu bằng http:// hoặc https://. Đang tạm
              dùng địa chỉ mặc định của máy chủ.
            </p>
          ) : (
            <p className="mt-1.5 text-[11px] text-slate-500">
              Khung cấu hình này sẽ tự ẩn khi bấm In poster QR.
            </p>
          )}
        </div>

        <article className="rounded-[2rem] border border-[#CBE4EC] bg-white p-8 shadow-sm print:border-0 print:shadow-none">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0E7490] text-white shadow-sm">
            <Eye className="h-7 w-7" aria-hidden="true" />
          </div>
          <p className="text-xs font-bold tracking-[0.18em] text-[#0891B2] uppercase">
            {subtitle}
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#164E63] sm:text-3xl">
            {clinicName}
          </h1>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            Quét mã QR bằng camera điện thoại để lấy số thứ tự vào Quầy tiếp nhận, sau đó ngồi chờ
            và theo dõi trên màn hình TV.
          </p>

          <div className="mx-auto mt-6 inline-block rounded-3xl border-2 border-[#CBE4EC] bg-white p-4 shadow-xs">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qrSrc} alt="Mã QR đăng ký lấy số thứ tự khám bệnh" className="h-72 w-72" />
          </div>

          <p className="mt-4 break-all font-mono text-xs text-slate-500">{targetUrl}</p>
        </article>

        <button
          type="button"
          onClick={() => window.print()}
          className="mt-6 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#0E7490] px-8 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#155E75] print:hidden"
        >
          <Printer className="h-4 w-4" aria-hidden="true" />
          In poster QR
        </button>
      </div>
    </main>
  );
}
