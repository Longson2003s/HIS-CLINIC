import type { Metadata } from 'next';
import { PreferencesHydrator } from '@/components/ui/PreferencesHydrator';
import './globals.css';

export const metadata: Metadata = {
  title: 'HIS Phòng Khám Ngoại Trú | Quản Lý Khám Chữa Bệnh & Liên Thông BYT',
  description:
    'Hệ thống phần mềm y tế phòng khám ngoại trú tích hợp Cổng Đơn thuốc Quốc gia (donthuocquocgia.vn)',
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('his_theme');var d=t==='dark'||(!t&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d){document.documentElement.classList.add('dark');document.documentElement.style.colorScheme='dark';}else{document.documentElement.classList.remove('dark');document.documentElement.style.colorScheme='light';}var l=localStorage.getItem('his_locale');if(l==='en'||l==='vi'){document.documentElement.lang=l;}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700;800&family=Noto+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400;1,600;1,700&family=Noto+Serif:ital,wght@0,400;0,600;0,700;1,400;1,700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[var(--color-background)] text-[var(--color-ink)] antialiased selection:bg-cyan-100 selection:text-cyan-950 dark:selection:bg-cyan-900 dark:selection:text-cyan-100">
        <PreferencesHydrator />
        {children}
      </body>
    </html>
  );
}
