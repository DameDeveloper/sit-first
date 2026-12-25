'use client';

import type { CSSProperties } from 'react';
import { useReveal } from './useReveal';

/** 비율만큼 아래에서 차오르는 막대. 값은 옆의 글에 있다. */
export function Bar({ part }: { part: number }) {
  const { ref, waiting } = useReveal<HTMLDivElement>();
  return (
    <div ref={ref} className={waiting ? 'bar wait' : 'bar'} aria-hidden="true">
      <i style={{ '--part': part } as CSSProperties} />
    </div>
  );
}
