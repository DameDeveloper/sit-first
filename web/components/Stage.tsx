'use client';

import { DraftingCompass, Rotate3d, Square, SquareCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PROMPTS, WORDS } from '@/lib/prompts';
import { PARTS } from '@/lib/shapes';
import type { Answers, ItemKey } from '@/lib/types';
import { Figure } from './Figure';
import type { createScene } from './Scene';
import { Segments } from './Segments';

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

const VIEWS = [
  { key: '3d', name: '3D', icon: Rotate3d },
  { key: 'drawing', name: '도면', icon: DraftingCompass },
];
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

/** 3D를 먼저 보여 주고, 테스트 중에는 2D 도면으로 바꿔 볼 수 있다. 3D를 그릴 수 없으면 도면으로 대신한다. */
export function Stage({ item, activeId, answers, fixing = false, type, parts = NO_PARTS, onParts, picker = false, light = false }: StageProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<ReturnType<typeof createScene> | null>(null);
  const [kind, setKind] = useState(KINDS[item][0]![0]);
  const [state, setState] = useState<'loading' | 'shown' | 'failed'>('loading');
  const [want3d, setWant3d] = useState(true);
  const show3d = activeId === null || want3d;

  useEffect(() => {
    let made: ReturnType<typeof createScene> | undefined;
    let left = false;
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
  }, [item, light]);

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
        <Segments
          label="보기 방식"
          className="view"
          options={VIEWS}
          value={want3d ? '3d' : 'drawing'}
          onChange={(key) => setWant3d(key === '3d')}
        />
      )}
      {onParts && (
        <div className="segments kinds parts" role="group" aria-label={`${WORDS[item].mine}에 있는 것`}>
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
                {on ? <SquareCheck size={16} aria-hidden="true" /> : <Square size={16} aria-hidden="true" />}
                {name}
              </button>
            );
          })}
        </div>
      )}
      {choosing && (
        <Segments
          label="모형 모양"
          className="kinds"
          options={KINDS[item].map(([key, name]) => ({ key, name }))}
          value={kind}
          onChange={setKind}
        >
          <span aria-hidden="true">모형 모양</span>
        </Segments>
      )}
    </div>
  );
}
