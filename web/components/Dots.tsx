'use client';

import type { CSSProperties } from 'react';
import { useReveal } from './useReveal';

/** 점 하나가 답변 한 편. 채운 점은 그렇게 말한 답변이다. 같은 내용이 옆의 글에 있어 낭독하지 않는다. */
export function Dots({ tried, total }: { tried: number; total: number }) {
  const { ref, waiting } = useReveal<HTMLSpanElement>();
  return (
    <span ref={ref} className={`dots${total > 60 ? ' dense' : ''}${waiting ? ' wait' : ''}`} aria-hidden="true">
      {Array.from({ length: total }, (_, index) => (
        <i
          key={index}
          className={index < tried ? 'on' : undefined}
          style={{ '--at': index / total } as CSSProperties}
        />
      ))}
    </span>
  );
}
