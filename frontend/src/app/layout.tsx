import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'HIS Phòng Khám Ngoại Trú | Quản Lý Khám Chữa Bệnh & Liên Thông BYT',
  description:
    'Hệ thống phần mềm y tế phòng khám ngoại trú tích hợp Cổng Đơn thuốc Quốc gia (donthuocquocgia.vn)',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
