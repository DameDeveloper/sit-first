import Link from 'next/link';
import type { ReactNode } from 'react';
import { DATA } from '@/lib/data';
import { formatDay } from '@/lib/day';
import type { ItemKey } from '@/lib/types';
import { Go } from './Go';
import { Header } from './Header';

export const PATHS: Record<ItemKey, string> = { chair: '/', mattress: '/mattress' };

/** current는 지금 보는 품목, test는 품목 페이지가 아닐 때 '테스트 시작'이 여는 품목이다. */
export function Shell({ current, test = current, children }: { current?: ItemKey; test?: ItemKey; children: ReactNode }) {
  const { items, weekFrom, weekTo } = DATA;
  const testable = items.some(({ key, steps }) => key === test && steps.length > 0);
  return (
    <>
      <Header>
        {items.map(({ key, name }) => (
          <Link key={key} href={PATHS[key]} aria-current={key === current ? 'page' : undefined}>
            {name}
          </Link>
        ))}
        {test && testable && <Go start="테스트 시작" href={current ? '#test' : `${PATHS[test]}#test`} />}
      </Header>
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
