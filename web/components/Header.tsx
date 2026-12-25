'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { BRAND } from '@/lib/meta';

/** 맨 위에서는 그대로 두고, 내리면 감추고, 올리면 얇게 다시 보인다. 자리 높이는 바꾸지 않아 본문이 밀리지 않는다. */
export function Header({ children }: { children: ReactNode }) {
  const [bar, setBar] = useState<'full' | 'thin' | 'away'>('full');
  useEffect(() => {
    let last = scrollY;
    const follow = () => {
      const moved = scrollY - last;
      if (scrollY < 64) setBar('full');
      // 손떨림이나 고무줄 스크롤에 깜박이지 않게 조금 움직인 것은 넘긴다.
      else if (Math.abs(moved) < 6) return;
      else setBar(moved > 0 ? 'away' : 'thin');
      last = scrollY;
    };
    follow();
    addEventListener('scroll', follow, { passive: true });
    return () => removeEventListener('scroll', follow);
  }, []);
  return (
    <header className="top" data-bar={bar}>
      <p className="brand">
        <Link href="/">{BRAND}</Link>
      </p>
      <nav aria-label="품목과 테스트">{children}</nav>
    </header>
  );
}
