'use client';

import { useEffect, useRef, useState } from 'react';
import { DIMENSIONS, type Focus } from './parts';
import type { ChairScene } from './scene';

interface ChairViewProps {
  focus: Focus;
  fixing: boolean;
  aside: boolean;
  color: string;
  /** 처음 시작할 때만 굴러 들어온다. 하던 테스트를 이어 할 때는 바로 보여 준다. */
  enter: boolean;
}

/** 확인할 부위를 보여 주는 3D 의자. 나중에 불러오며, 못 불러와도 질문과 답은 그대로 쓸 수 있다. */
export function ChairView({ focus, fixing, aside, color, enter }: ChairViewProps) {
  const host = useRef<HTMLDivElement>(null);
  const line = useRef<SVGPathElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const scene = useRef<ChairScene | null>(null);
  const latest = useRef({ view: { focus, fixing, aside }, enter });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    latest.current = { view: { focus, fixing, aside }, enter };
    scene.current?.update(latest.current.view);
  }, [focus, fixing, aside, enter]);

  useEffect(() => {
    let active = true;
    const start = async () => {
      try {
        const { createChairScene } = await import('./scene');
        if (!active || !host.current || !line.current || !label.current) return;
        scene.current = createChairScene({
          host: host.current,
          line: line.current,
          label: label.current,
          color,
          ...latest.current,
        });
      } catch (error) {
        // 3D를 못 쓰는 기기나 끊긴 연결에서는 그림으로 대신한다.
        console.warn('3D 의자를 불러오지 못했어요.', error);
        if (active) setFailed(true);
      }
    };
    void start();
    return () => {
      active = false;
      scene.current?.dispose();
      scene.current = null;
    };
  }, [color]);

  return (
    <div ref={host} className="chair" aria-hidden="true">
      {failed && <img src="/chair.webp" alt="" />}
      <noscript>
        <img src="/chair.webp" alt="" />
      </noscript>
      <svg className="dim">
        <path ref={line} />
      </svg>
      <span ref={label} className="dim-label">
        <span>{focus !== 'all' && DIMENSIONS[focus]}</span>
      </span>
    </div>
  );
}
