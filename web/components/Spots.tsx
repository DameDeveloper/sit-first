'use client';

import type { CSSProperties } from 'react';
import { PROMPTS } from '@/lib/prompts';
import type { ItemKey, TestStep } from '@/lib/types';
import { Figure } from './Figure';
import { useReveal } from './useReveal';

const NO_ANSWERS = {};
/** 이름을 원의 어느 쪽에 적을지. 적지 않으면 오른쪽이다. */
const LEFT = ['chair.check.lumbar', 'chair.duration.stay'];

/** 한 곳이 아니라 온몸으로 느끼는 단계라 선을 긋지 않는다. */
const WHOLE = /(usual|stay)$/;

/** AI가 확인하라고 한 자리를 도면 위에 원으로 겹친다. 원의 넓이가 말한 답변 수다. 누르면 그 단계의 답변으로 내려간다. */
export function Spots({ item, steps }: { item: ItemKey; steps: TestStep[] }) {
  const { ref, waiting } = useReveal<HTMLDivElement>();
  const most = Math.max(...steps.map(({ answerCount }) => answerCount));
  const placed = steps
    .map((step) => {
      const points = PROMPTS[step.id]?.points ?? [];
      const middle = points.reduce((sum, { x }) => sum + x / points.length, 0);
      return { step, points, middle, radius: Math.max(9, 25 * Math.sqrt(step.answerCount / most)) };
    })
    .sort((a, b) => a.middle - b.middle);
  // 매트리스는 닿는 자리가 한곳에 몰려 있어, 원을 위에 늘어놓고 선으로 잇는다.
  const spread = item === 'mattress';
  return (
    <div ref={ref} className={waiting ? 'spots wait' : 'spots'}>
      <Figure item={item} activeId={null} answers={NO_ANSWERS} />
      <svg viewBox={item === 'chair' ? '8 16 340 288' : '8 76 340 232'} className="over">
        {placed.map(({ step, points, radius }, index) => {
          const x = spread ? 42 + index * (272 / Math.max(1, placed.length - 1)) : points[0]!.x;
          const y = spread ? 90 : points[0]!.y;
          const left = !spread && LEFT.includes(step.id);
          const name = PROMPTS[step.id]?.short ?? '';
          return (
            <a
              key={step.id}
              href={`#${step.id}`}
              aria-label={`${name}, ${step.answerTotal}편 중 ${step.answerCount}편`}
              style={{ '--at': index } as CSSProperties}
            >
              {spread && !WHOLE.test(step.id) && points.map((point) => <line key={point.x} x1={x} y1={y} x2={point.x} y2={point.y} />)}
              <circle cx={x} cy={y} r={radius} />
              <text className="number" x={x} y={y} style={{ fontSize: radius * 0.95 }}>
                {step.answerCount}
              </text>
              <text
                x={spread ? x : left ? x - radius - 6 : x + radius + 6}
                y={spread ? y - radius - 7 : y + 4}
                textAnchor={spread ? 'middle' : left ? 'end' : 'start'}
              >
                {name}
              </text>
            </a>
          );
        })}
      </svg>
      <p className="count">
        원 안의 숫자는 그 자리를 확인하라고 한 답변 수예요. 많을수록 원이 커요.
      </p>
    </div>
  );
}
