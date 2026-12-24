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
      <a className="skip" href="#main">
        본문으로 건너뛰기
      </a>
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
        {/* 이전 단계와 그만두기. 테스트의 상태를 아는 TestFlow가 채운다. */}
        {current && <div id="moves" className="moves" />}
      </header>
      <main id="main">{children}</main>
      <footer className="foot">
        <p>
          출처: <a href="https://www.genrank.com">GenRank.com</a>, {formatDay(weekFrom)} 주부터 {formatDay(weekTo)}{' '}
          주까지 4주 답변. 답은 이 기기에만 저장되고 서버로 보내지 않아요.
        </p>
      </footer>
    </>
  );
}
