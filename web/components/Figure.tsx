import type { Answer, ItemKey } from '@/lib/types';

const MARKS: Record<Answer, { name: string; path: string }> = {
  2: { name: 'good', path: 'M 9 1.75 A 7.25 7.25 0 1 1 9 16.25 A 7.25 7.25 0 1 1 9 1.75 Z' },
  1: { name: 'unsure', path: 'M 9 2.25 L 16.5 15.5 H 1.5 Z' },
  0: { name: 'bad', path: 'M 3 3 L 15 15 M 15 3 L 3 15' },
};

/** 답은 색이 없어도 모양으로 구분한다. ○ = 좋다, △ = 애매하다, × = 불편하다. */
export function Mark({ answer }: { answer: Answer }) {
  const { name, path } = MARKS[answer];
  return (
    <svg viewBox="0 0 18 18" className={`mark ${name}`} aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

interface TicksProps {
  tried: number;
  total: number;
  /** 여러 줄을 나란히 놓을 때 눈금의 간격이 같도록 맞출 눈금의 수 */
  widest: number;
}

/** 눈금 하나가 답변 한 편이다. 긴 눈금은 직접 해 보라고 한 답변이다. */
export function Ticks({ tried, total, widest }: TicksProps) {
  return (
    <svg viewBox={`0 0 ${widest * 8} 16`} style={{ width: `${widest * 0.5}rem` }} className="ticks" aria-hidden="true">
      {Array.from({ length: total }, (_, index) => (
        <path
          key={index}
          d={`M ${index * 8 + 2} ${index < tried ? 0 : 10} V 16`}
          className={index < tried ? 'tall' : undefined}
        />
      ))}
    </svg>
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
      <g>
        <circle cx="152" cy="52" r="23" className="body-fill" />
        <path d="M 150 104 C 152 134 140 158 144 196 L 236 196 L 242 278 L 262 282" className="body-line" />
      </g>
      <path d="M 146 170 H 208 M 158 172 V 220" className="arm-rest" />
      <g>
        <path d="M 152 112 L 172 152 L 224 150" className="arm-line" />
      </g>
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
      <g>
        <circle cx="78" cy="162" r="23" className="body-fill" />
        <path d="M 122 192 C 150 180 172 186 200 194 L 262 192 L 306 198" className="body-line" />
        <path d="M 130 176 L 172 164 L 208 178" className="arm-line" />
      </g>
    </>
  );
}

/** 공유 그림에 쓰는 품목 그림 */
export function Figure({ item }: { item: ItemKey }) {
  return (
    <svg viewBox="20 20 320 290" className="figure" aria-hidden="true">
      {item === 'chair' ? <ChairScene /> : <MattressScene />}
    </svg>
  );
}
