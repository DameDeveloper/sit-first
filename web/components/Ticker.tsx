'use client';

import { animate, useInView, useReducedMotion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { percent } from '@/lib/meta';

/** 화면에 들어오면 0에서 세어 올라가는 비율. 낭독기에는 끝난 값만 읽힌다. */
export function Ticker({ tried, total }: { tried: number; total: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true });
  const still = useReducedMotion();
  useEffect(() => {
    const node = ref.current;
    if (!node || !seen || still) return;
    const run = animate(0, tried, {
      duration: 1.4,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (count) => {
        node.textContent = percent(count, total);
      },
    });
    return () => run.stop();
  }, [seen, still, tried, total]);
  return (
    <>
      <span ref={ref} aria-hidden="true">
        {percent(tried, total)}
      </span>
      <span className="sr">{percent(tried, total)}</span>
    </>
  );
}
