import Link from 'next/link';
import type { ReactNode } from 'react';
import { DATA } from '@/lib/data';
import { formatDay } from '@/lib/day';
import { BRAND } from '@/lib/meta';
import type { ItemKey } from '@/lib/types';

export const PATHS: Record<ItemKey, string> = { chair: '/', mattress: '/mattress' };

export function Shell({ current, children }: { current?: ItemKey; children: ReactNode }) {
  const { items, weekFrom, weekTo } = DATA;
  return (
    <>
      <header className="top">
        <p className="brand">
          <Link href="/">{BRAND}</Link>
        </p>
        <nav aria-label="품목">
          {items.map(({ key, name }) => (
            <Link key={key} href={PATHS[key]} aria-current={key === current ? 'page' : undefined}>
              {name}
            </Link>
          ))}
        </nav>
      </header>
      <main>{children}</main>
      <footer className="foot">
        <p>
          출처: AI의 답변을 매주 모으는 <a href="https://www.genrank.com">GenRank.com</a>, {formatDay(weekFrom)} 주부터 {formatDay(weekTo)} 주까지
          4주 답변. 답은 이 기기에만 저장되고 서버로 보내지 않아요.
        </p>
      </footer>
    </>
  );
}
