import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { BRAND, SITE } from '@/lib/meta';
import 'wanted-sans/fonts/webfonts/variable/split/WantedSansVariable.css';
import './globals.css';

export const metadata: Metadata = { metadataBase: new URL(SITE), applicationName: BRAND };
export const viewport: Viewport = { themeColor: '#eef0f0' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
