import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Springy } from '@/components/Springy';
import { BRAND, SITE } from '@/lib/meta';
import '@fontsource/ibm-plex-sans-kr/400.css';
import '@fontsource/ibm-plex-sans-kr/500.css';
import '@fontsource/ibm-plex-sans-kr/600.css';
import '@fontsource/ibm-plex-sans-kr/700.css';
import './globals.css';

export const metadata: Metadata = { metadataBase: new URL(SITE), applicationName: BRAND };
export const viewport: Viewport = { themeColor: '#f2efe6' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>
        {children}
        <Springy />
      </body>
    </html>
  );
}
