import Link from 'next/link';

export default function HomePage() {
  const modules = [
    {
      title: 'Tiếp nhận & Phân luồng',
      role: 'RECEPTIONIST',
      href: '/reception',
      desc: 'Tra cứu SĐT/CCCD dưới 1 giây, tạo lượt khám & xếp hàng đợi phòng chuyên khoa.',
    },
    {
      title: 'Bàn khám Bác sĩ (< 30s)',
      role: 'DOCTOR',
      href: '/doctor',
      desc: 'Sinh hiệu, bệnh sử, chỉ định CLS, chốt ICD-10 & kê đơn tối ưu phím tắt.',
    },
    {
      title: 'Cận lâm sàng (CLS)',
      role: 'DOCTOR / CLS',
      href: '/cls',
      desc: 'Kiểm soát chặt cờ is_paid = true trước khi thực hiện & trả kết quả về màn hình bác sĩ.',
    },
    {
      title: 'Dashboard Tổng quan & Xuất Báo cáo',
      role: 'ADMIN / CASHIER / DOCTOR',
      href: '/reports',
      desc: 'Tổng quan KPI, biểu đồ doanh thu, xuất Excel báo cáo doanh thu, chỉ định dịch vụ & đơn đẩy cổng BYT.',
    },
    {
      title: 'Thu ngân / Viện phí',
      role: 'CASHIER',
      href: '/cashier',
      desc: 'Giao diện thu tiền Công khám / CLS / Thuốc, in phiếu thu, lịch sử thu & tổng thu Ngày / Tháng / Năm.',
    },
    {
      title: 'Nhà thuốc & Bán lẻ',
      role: 'CASHIER / DOCTOR',
      href: '/pharmacy',
      desc: 'Hiển thị đầy đủ danh mục thuốc chuẩn BYT, kê đơn bán lẻ thu tiền, trừ tồn kho & phát thuốc theo đơn.',
    },
    {
      title: 'Quản trị & Danh mục BYT',
      role: 'ADMIN',
      href: '/admin',
      desc: 'Import Excel thuốc & DMKT, liên kết DMKT chuẩn BYT, điều chỉnh giá & liên thông đơn thuốc quốc gia.',
    },
  ];

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <div className="mb-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-teal-100 bg-white p-8 shadow-sm">
        <div>
          <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
            Hoàn tất 6/6 Phân hệ — Sẵn sàng vận hành Outpatient Clinic HIS
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900">
            HIS Phòng Khám Ngoại Trú (Outpatient Clinic)
          </h1>
          <p className="mt-2 max-w-2xl text-slate-600">
            State-driven Architecture • PostgreSQL JSONB • Redis + BullMQ • Liên thông Cổng Đơn
            thuốc Quốc gia (<code className="font-mono text-teal-700">donthuocquocgia.vn</code>)
          </p>
        </div>
        <Link
          href="/login"
          className="rounded-xl bg-teal-600 px-6 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-700"
        >
          Đăng nhập Hệ thống →
        </Link>
      </div>

      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {modules.map((item) => (
          <Link
            key={item.title}
            href={item.href}
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs transition hover:border-teal-400 hover:shadow-sm"
          >
            <div className="text-xs font-semibold uppercase tracking-wider text-teal-700">
              {item.role}
            </div>
            <h2 className="mt-2 text-lg font-semibold text-slate-900">{item.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.desc}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
