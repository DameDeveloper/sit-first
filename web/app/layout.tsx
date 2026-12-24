import type { Metadata, Viewport } from 'next';
import { Do_Hyeon, IBM_Plex_Sans_KR } from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';

const sign = Do_Hyeon({ weight: '400', preload: false, variable: '--font-sign' });
const text = IBM_Plex_Sans_KR({ weight: ['400', '600'], preload: false, variable: '--font-text' });

export const metadata: Metadata = { applicationName: '앉아 보라길래' };
export const viewport: Viewport = { themeColor: '#f3c9c4' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko" className={`${sign.variable} ${text.variable}`}>
      <body>{children}</body>
    </html>
  );
}
