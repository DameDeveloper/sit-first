'use client';

import { animate } from 'framer-motion';
import { useEffect } from 'react';

const SPRING = { type: 'spring', stiffness: 500, damping: 14 } as const;
const PRIMARY = '.button:not(.quiet, :disabled)';

/**
 * 주요 단추에만 탄성 있는 호버·누름을 준다. 나머지는 CSS로 색만 바뀐다. 문서에 한 번만 걸어,
 * 서버 컴포넌트의 단추와 나중에 생기는 단추까지 따로 손대지 않고 받는다. 동작 줄이기를 켠 사람에게는 걸지 않는다.
 */
export function Springy() {
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const stop = new AbortController();
    const listen = <K extends keyof DocumentEventMap>(type: K, scale: (event: DocumentEventMap[K]) => number | null) =>
      document.addEventListener(
        type,
        (event) => {
          const element = (event.target as Element).closest<HTMLElement>(PRIMARY);
          const next = element && scale(event);
          if (!element || next === null) return;
          // 넓은 단추는 같은 배율이면 화면 밖으로 나가므로, 움직이는 폭을 비슷하게 맞춘다.
          const soften = Math.min(1, 160 / element.offsetWidth);
          animate(element, { scale: 1 + (next - 1) * soften }, SPRING);
        },
        { signal: stop.signal },
      );
    // 안쪽 글자 사이를 오가는 것은 새로 들어온 것으로 치지 않는다.
    const crossed = (event: PointerEvent) =>
      !(event.target as Element).closest(PRIMARY)?.contains(event.relatedTarget as Node | null);
    listen('pointerover', (event) => (event.pointerType === 'mouse' && crossed(event) ? 1.02 : null));
    listen('pointerout', (event) => (crossed(event) ? 1 : null));
    listen('pointerdown', () => 0.96);
    listen('pointerup', (event) => (event.pointerType === 'mouse' ? 1.02 : 1));
    listen('pointercancel', () => 1);
    listen('keydown', (event) => (event.key === 'Enter' || event.key === ' ' ? 0.96 : null));
    listen('keyup', (event) => (event.key === 'Enter' || event.key === ' ' ? 1 : null));
    return () => stop.abort();
  }, []);
  return null;
}
