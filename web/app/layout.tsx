import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Sans_KR } from 'next/font/google';
import type { ReactNode } from 'react';
import { BRAND, SITE } from '@/lib/meta';
import './globals.css';

const text = IBM_Plex_Sans_KR({
  weight: ['300', '400', '500', '600'],
  preload: false,
  variable: '--font-text',
});

export const metadata: Metadata = { metadataBase: new URL(SITE), applicationName: BRAND };
export const viewport: Viewport = { themeColor: '#f7f6f2' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko" className={text.variable}>
      <body>{children}</body>
    </html>
  );
}
