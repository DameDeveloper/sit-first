'use client';

import { DraftingCompass, Rotate3d } from 'lucide-react';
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
  /** 밝은 바탕에 배경 없이 놓는다. */
  light?: boolean;
}

/** 테스트 중에는 2D 도면을 먼저 보여 주고, 3D는 눌러서 본다. 결과 화면은 3D다. 3D를 그릴 수 없으면 도면으로 대신한다. */
export function Stage({ item, activeId, answers, fixing = false, type, parts = NO_PARTS, onParts, picker = false, light = false }: StageProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<ReturnType<typeof createScene> | null>(null);
  const [kind, setKind] = useState(KINDS[item][0]![0]);
  const [state, setState] = useState<'loading' | 'shown' | 'failed'>('loading');
  const [want3d, setWant3d] = useState(false);
  const show3d = activeId === null || want3d;
  // 한 번이라도 3D를 봐야 모형을 받는다. 만든 장면은 도면으로 돌아가도 남겨 둔다.
  const [used3d, setUsed3d] = useState(false);
  if (show3d && !used3d) setUsed3d(true);

  useEffect(() => {
    let made: ReturnType<typeof createScene> | undefined;
    let left = false;
    if (!used3d) return;
    import('./Scene')
      .then(({ createScene }) => {
        if (left || !canvas.current) return;
        made = createScene(canvas.current, item, light);
        setScene(made);
      })
      .catch(() => setState('failed'));
    return () => {
      left = true;
      made?.dispose();
    };
  }, [item, used3d, light]);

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

  const drawn = !show3d || state === 'failed';
  const names = ['model', (choosing || onParts) && 'picker', drawn && 'drawing'].filter(Boolean).join(' ');

  // 캔버스는 실패해도 남겨 둔다. 다시 받아지면 같은 자리에 그린다.
  return (
    <div className={names} data-word={WORDS[item].act}>
      <canvas ref={canvas} aria-hidden="true" hidden={drawn} />
      {drawn && (
        <Figure
          item={item}
          activeId={activeId}
          answers={answers}
          arrow={fixing && activeId ? PROMPTS[activeId]?.fix?.arrow : undefined}
          type={type}
          parts={parts}
        />
      )}
      {drawn && (
        <span className="caption" aria-hidden="true">
          개념도
        </span>
      )}
      {show3d && state === 'loading' && <p className="loading">모형을 불러오는 중이에요</p>}
      {activeId !== null && state !== 'failed' && (
        <button type="button" className="view" onClick={() => setWant3d(!want3d)}>
          {want3d ? <DraftingCompass size={16} aria-hidden="true" /> : <Rotate3d size={16} aria-hidden="true" />}
          {want3d ? '도면 보기' : '3D로 보기'}
        </button>
      )}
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
