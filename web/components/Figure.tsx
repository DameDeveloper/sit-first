import { PROMPTS, type FixPrompt } from '@/lib/prompts';
import type { Answer, Answers, ItemKey } from '@/lib/types';

/** 답을 색이 아니라 채운 정도로 나타낸다. 꽉 참 = 좋다, 반 = 애매하다, 빔 = 불편하다. */
export function Mark({ answer, x = 12, y = 12, r = 9 }: { answer: Answer; x?: number; y?: number; r?: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} className="mark-ring" />
      {answer === 2 && <circle cx={x} cy={y} r={r} className="mark-fill" />}
      {answer === 1 && <path d={`M ${x} ${y - r} A ${r} ${r} 0 0 0 ${x} ${y + r} Z`} className="mark-fill" />}
    </g>
  );
}

function ChairScene() {
  return (
    <>
      <path d="M 40 298 H 330" className="floor" />
      <path d="M 96 62 C 84 104 116 138 110 166 C 106 190 108 206 116 222" className="seat-line" />
      <path d="M 116 224 H 204" className="seat-line" />
      <path d="M 162 232 V 270 M 112 286 C 130 270 194 270 212 286" className="leg-line" />
      <circle cx="112" cy="289" r="7" className="wheel" />
      <circle cx="162" cy="289" r="7" className="wheel" />
      <circle cx="212" cy="289" r="7" className="wheel" />
      <circle cx="152" cy="52" r="23" className="body-fill" />
      <path d="M 150 104 C 152 134 140 158 144 196 L 236 196 L 242 278 L 262 282" className="body-line" />
      <path d="M 146 170 H 208 M 158 172 V 220" className="arm-rest" />
      <path d="M 152 112 L 172 152 L 224 150" className="arm-line" />
    </>
  );
}

function MattressScene() {
  return (
    <>
      <path d="M 24 298 H 336" className="floor" />
      <path d="M 44 274 V 292 M 316 274 V 292" className="leg-line" />
      <rect x="26" y="214" width="308" height="60" rx="16" className="seat-fill" />
      <path d="M 38 244 H 322" className="quilt" />
      <rect x="40" y="186" width="70" height="26" rx="13" className="pillow" />
      <circle cx="78" cy="162" r="23" className="body-fill" />
      <path d="M 122 192 C 150 180 172 186 200 194 L 262 192 L 306 198" className="body-line" />
      <path d="M 130 176 L 172 164 L 208 178" className="arm-line" />
    </>
  );
}

interface FigureProps {
  item: ItemKey;
  activeId: string | null;
  answers: Answers;
  /** 고치는 중이면 움직일 부품을 가리킨다. */
  arrow?: FixPrompt['arrow'];
}

export function Figure({ item, activeId, answers, arrow }: FigureProps) {
  const active = activeId && !arrow ? (PROMPTS[activeId]?.points ?? []) : [];
  return (
    <svg viewBox="20 20 320 290" className="figure" aria-hidden="true">
      {item === 'chair' ? <ChairScene /> : <MattressScene />}
      {Object.entries(answers)
        .filter(([id]) => id !== activeId)
        .flatMap(([id, answer]) =>
          (PROMPTS[id]?.points ?? []).map((point) => (
            <Mark key={`${id}-${point.x}`} answer={answer} x={point.x} y={point.y} r={8} />
          )),
        )}
      {active.map((point) => (
        <g key={`${activeId}-${point.x}`}>
          <circle cx={point.x} cy={point.y} r="15" className="touch-wave" />
          <circle cx={point.x} cy={point.y} r="12" className="touch" />
        </g>
      ))}
      {arrow && (
        <path
          d="M 0 -30 V 30 M -13 -18 L 0 -32 L 13 -18 M -13 18 L 0 32 L 13 18"
          transform={`translate(${arrow.x} ${arrow.y}) rotate(${arrow.axis === 'x' ? 90 : 0})`}
          className="adjust"
        />
      )}
    </svg>
  );
}
