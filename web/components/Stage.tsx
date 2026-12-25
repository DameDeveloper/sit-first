'use client';

import { useEffect, useRef, useState } from 'react';
import { PROMPTS, WORDS } from '@/lib/prompts';
import { PARTS } from '@/lib/shapes';
import type { Answers, ItemKey } from '@/lib/types';
import { Figure } from './Figure';
import type { createScene } from './Scene';

export const KINDS: Record<ItemKey, [string, string][]> = {
  chair: [
    ['mesh', '메시'],
    ['pad', '패드'],
    ['spine', '척추 뼈대'],
  ],
  mattress: [
    ['spring', '스프링'],
    ['foam', '메모리폼'],
    ['latex', '라텍스'],
  ],
};

const NO_PARTS: string[] = [];
/** 모형이 하나뿐이라 모양을 고를 수 없는 종류 */
const SINGLE = ['gaming', 'recliner', 'fold', 'adjust'];

interface StageProps {
  item: ItemKey;
  activeId: string | null;
  answers: Answers;
  fixing?: boolean;
  /** 종류(shapes.ts의 TYPES) */
  type?: string;
  /** 달린 부분. onParts가 있으면 모형 위에서 켜고 끈다. */
  parts?: string[];
  onParts?: (parts: string[]) => void;
  /** 모형 모양 고르기. 답에 영향이 없어 테스트 중에는 감춘다. */
  picker?: boolean;
}

/** 3D 모형 무대. 3D를 그릴 수 없으면 선 그림(Figure)으로 대신한다. */
export function Stage({ item, activeId, answers, fixing = false, type, parts = NO_PARTS, onParts, picker = false }: StageProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<ReturnType<typeof createScene> | null>(null);
  const [kind, setKind] = useState(KINDS[item][0]![0]);
  const [state, setState] = useState<'loading' | 'shown' | 'failed'>('loading');

  useEffect(() => {
    let made: ReturnType<typeof createScene> | undefined;
    let left = false;
    import('./Scene')
      .then(({ createScene }) => {
        if (left || !canvas.current) return;
        made = createScene(canvas.current, item);
        setScene(made);
      })
      .catch(() => setState('failed'));
    return () => {
      left = true;
      made?.dispose();
    };
  }, [item]);

  useEffect(() => {
    // 늦게 끝난 이전 요청이 지금 고른 모형의 상태를 덮지 않게 한다.
    let stale = false;
    scene
      ?.show({ kind, type, activeId, answers, fixing, parts })
      .then(() => !stale && setState('shown'))
      .catch(() => !stale && setState('failed'));
    return () => {
      stale = true;
    };
  }, [scene, kind, type, activeId, answers, fixing, parts]);

  const choosing = picker && !SINGLE.includes(type ?? '');

  // 캔버스는 실패해도 남겨 둔다. 다시 받아지면 같은 자리에 그린다.
  return (
    <div className={choosing || onParts ? 'model picker' : 'model'} data-word={WORDS[item].act}>
      <canvas ref={canvas} aria-hidden="true" hidden={state === 'failed'} />
      {state === 'failed' && (
        <Figure
          item={item}
          activeId={activeId}
          answers={answers}
          arrow={fixing && activeId ? PROMPTS[activeId]?.fix?.arrow : undefined}
        />
      )}
      {state === 'loading' && <p className="loading">모형을 불러오는 중이에요</p>}
      {onParts && (
        <div className="kinds parts" role="group" aria-label={`${WORDS[item].mine}에 있는 것`}>
          {PARTS[item].map(({ key, name }) => {
            const on = parts.includes(key);
            return (
              <button
                key={key}
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => onParts(on ? parts.filter((part) => part !== key) : [...parts, key])}
              >
                {name}
              </button>
            );
          })}
        </div>
      )}
      {choosing && (
        <div className="kinds" role="group" aria-label="모형 모양">
          <span aria-hidden="true">모형 모양</span>
          {KINDS[item].map(([key, name]) => (
            <button key={key} type="button" aria-pressed={key === kind} onClick={() => setKind(key)}>
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
