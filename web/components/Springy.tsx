'use client';

import { animate } from 'framer-motion';
import { useEffect } from 'react';

const SPRING = { type: 'spring', stiffness: 500, damping: 14 } as const;

/**
 * 모든 링크와 버튼에 탄성 있는 호버·누름을 준다. 문서에 한 번만 걸어, 서버 컴포넌트의 링크와
 * 나중에 생기는 버튼까지 따로 손대지 않고 받는다. 동작 줄이기를 켠 사람에게는 걸지 않는다.
 */
export function Springy() {
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const stop = new AbortController();
    const listen = <K extends keyof DocumentEventMap>(type: K, scale: (event: DocumentEventMap[K]) => number | null) =>
      document.addEventListener(
        type,
        (event) => {
          const element = (event.target as Element).closest<HTMLElement>('a, button:not(:disabled)');
          const next = element && scale(event);
          if (element && next !== null) animate(element, { scale: next }, SPRING);
        },
        { signal: stop.signal },
      );
    // 안쪽 글자 사이를 오가는 것은 새로 들어온 것으로 치지 않는다.
    const crossed = (event: PointerEvent) =>
      !(event.target as Element).closest('a, button')?.contains(event.relatedTarget as Node | null);
    listen('pointerover', (event) => (event.pointerType === 'mouse' && crossed(event) ? 1.05 : null));
    listen('pointerout', (event) => (crossed(event) ? 1 : null));
    listen('pointerdown', () => 0.92);
    listen('pointerup', (event) => (event.pointerType === 'mouse' ? 1.05 : 1));
    listen('pointercancel', () => 1);
    listen('keydown', (event) => (event.key === 'Enter' || event.key === ' ' ? 0.92 : null));
    listen('keyup', (event) => (event.key === 'Enter' || event.key === ' ' ? 1 : null));
    return () => stop.abort();
  }, []);
  return null;
}
