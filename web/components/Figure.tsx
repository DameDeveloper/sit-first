'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';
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

/** 굵은 선 두 겹으로 테두리가 있는 몸이나 부품을 그린다. */
function Solid({ limbs, kind }: { limbs: [d: string, width: number][]; kind: 'body' | 'gear' }) {
  return (
    <>
      {limbs.map(([d, width]) => (
        <path key={`e${d}`} d={d} className="draw-edge" strokeWidth={width + 3} />
      ))}
      {limbs.map(([d, width]) => (
        <path key={d} d={d} className={`draw-${kind}`} strokeWidth={width} />
      ))}
    </>
  );
}

/** 방의 바닥. 그림 밖까지 넓게 깔고 .model이 잘라 낸다. 지평선이 닿는 자리보다 위에 있어야 물건이 바닥에 선다. */
function Floor({ horizon, shades }: { horizon: number; shades: [x: number, y: number, rx: number][] }) {
  return (
    <>
      <rect x="-2000" y={horizon} width="4400" height="2000" className="draw-floor" />
      {shades.map(([x, y, rx]) => (
        <ellipse key={x} cx={x} cy={y} rx={rx} ry="6" className="draw-shade" />
      ))}
    </>
  );
}

const BACK = 'M 100 60 C 88 104 120 138 114 166 C 110 190 112 206 120 220';

/** 게이밍 의자는 머리까지 올라오는 두꺼운 등받이다. */
const TALL_BACK = 'M 102 36 C 98 84 116 130 114 166 C 112 190 114 206 120 220';

function ChairScene({ type, parts, activeId }: { type?: string; parts: string[]; activeId: string | null }) {
  const raised = activeId === 'chair.part.legrest';
  const gaming = type === 'gaming';
  const back = gaming ? TALL_BACK : BACK;
  return (
    <>
      <Floor horizon={262} shades={raised ? [[166, 296, 92]] : [[166, 296, 92], [258, 290, 26]]} />
      {type === 'recliner' ? (
        <rect x="118" y="232" width="92" height="64" rx="6" className="draw-part" />
      ) : (
        <>
          <rect x="156" y="232" width="12" height="38" className="draw-part" />
          <path d="M 162 270 L 112 286 M 162 270 L 212 286 M 162 270 V 286" className="draw-line" />
          {[112, 162, 212].map((x) => (
            <circle key={x} cx={x} cy="290" r="7" className="draw-part" />
          ))}
        </>
      )}
      <Solid kind="gear" limbs={[[back, gaming ? 20 : 12]]} />
      {activeId === 'chair.part.recline' && <path d={back} transform="rotate(-24 120 220)" className="draw-dash" />}
      <rect x="116" y="214" width="96" height="18" rx="8" className="draw-part" />
      <path d="M 117 224 H 211 A 7 7 0 0 1 204 231 H 124 A 7 7 0 0 1 117 224 Z" className="draw-under" />
      {parts.includes('headrest') && <rect x="108" y="46" width="22" height="40" rx="9" className="draw-part" />}
      {parts.includes('legrest') && (
        <Solid kind="gear" limbs={[[raised ? 'M 218 230 L 300 238' : 'M 216 232 L 258 268', 10]]} />
      )}
      <circle cx="152" cy="52" r="22" className="draw-head" />
      <Solid
        kind="body"
        limbs={[
          ['M 148 90 C 146 124 138 150 142 196', 28],
          ['M 144 199 L 240 199', 28],
          // 다리 받침을 볼 때는 다리를 받침에 올린다.
          [raised ? 'M 240 199 L 298 215' : 'M 240 199 L 244 278', 22],
          [raised ? 'M 304 217 L 310 196' : 'M 244 283 L 264 284', 9],
        ]}
      />
      {/* 어깨를 감싸는 옆 날개 */}
      {gaming && <path d="M 106 82 L 138 96 Q 143 99 142 105 L 138 130 Q 137 135 132 137 L 118 142 Z" className="draw-part" />}
      <path d="M 158 174 V 214" className="draw-line" />
      <rect x="146" y="166" width="66" height="9" rx="4" className="draw-part" />
      <Solid kind="body" limbs={[['M 150 108 L 170 154 L 222 150', 13]]} />
    </>
  );
}

const PILLOW = <rect x="40" y="186" width="72" height="28" rx="13" className="draw-part" />;

const SUPINE_UPPER = (
  <>
    {PILLOW}
    <circle cx="78" cy="166" r="22" className="draw-head" />
    <Solid kind="body" limbs={[['M 112 197 C 134 196 146 191 156 189', 28]]} />
  </>
);

const SUPINE_LOWER = (
  <Solid
    kind="body"
    limbs={[
      ['M 156 189 C 180 185 192 198 214 199', 28],
      ['M 214 201 L 262 202 L 308 204', 20],
    ]}
  />
);

/** 옆으로 누우면 어깨와 골반이 높고 허리가 낮다. 점선은 몸의 옆선을 따라 그은 것이다. */
const SIDE = (
  <>
    <rect x="40" y="176" width="66" height="38" rx="13" className="draw-part" />
    <circle cx="80" cy="152" r="22" className="draw-head" />
    <path
      d="M 106 168 C 128 160 144 178 168 180 C 190 182 202 172 224 178 L 226 213 L 108 213 Z"
      className="draw-head"
    />
    <Solid
      kind="body"
      limbs={[
        ['M 222 190 L 266 196 L 300 184', 18],
        ['M 222 204 L 262 204 L 312 204', 18],
      ]}
    />
    <path d="M 100 162 C 130 184 148 196 168 196 C 188 196 200 194 222 196" className="draw-dash" />
  </>
);

function MattressScene({ activeId, parts }: { activeId: string | null; parts: string[] }) {
  const fold = parts.includes('fold');
  const side = activeId === 'mattress.move.turn-side' || activeId === 'mattress.part.floor';
  const raised = activeId === 'motion.part.raise';
  const tilt = raised ? 'rotate(24 150 214)' : undefined;
  return (
    <>
      <Floor horizon={fold ? 234 : 250} shades={[[180, fold ? 262 : 296, 164]]} />
      {!fold && (
        <>
          <path d="M 46 276 V 296 M 314 276 V 296" className="draw-line" />
          <rect x="30" y="262" width="300" height="14" className="draw-part" />
        </>
      )}
      {parts.includes('adjust') && <rect x="160" y="276" width="40" height="14" rx="3" className="draw-part" />}
      {raised ? (
        <>
          <rect x="150" y="214" width="184" height="48" rx="8" className="draw-part" />
          <path d="M 151 242 H 333 V 254 A 7 7 0 0 1 326 261 H 158 A 7 7 0 0 1 151 254 Z" className="draw-under" />
          <g transform={tilt}>
            <rect x="26" y="214" width="124" height="48" rx="8" className="draw-part" />
            <path d="M 27 242 H 149 V 254 A 7 7 0 0 1 142 261 H 34 A 7 7 0 0 1 27 254 Z" className="draw-under" />
          </g>
        </>
      ) : (
        <>
          <rect x="26" y="214" width="308" height="48" rx="14" className="draw-part" />
          <path d="M 27 242 H 333 V 248 A 13 13 0 0 1 320 261 H 40 A 13 13 0 0 1 27 248 Z" className="draw-under" />
          <path d="M 40 228 H 320" className="draw-dash" />
        </>
      )}
      {fold && <path d="M 134 214 V 262 M 228 214 V 262" className="draw-line" />}
      {side ? (
        SIDE
      ) : (
        <>
          <g transform={tilt}>{SUPINE_UPPER}</g>
          {SUPINE_LOWER}
        </>
      )}
    </>
  );
}

const LYING = {
  hard: { top: 'M 26 214 H 334', body: 'M 112 197 C 134 196 146 187 160 186 C 180 185 192 198 214 199', legs: 'M 214 201 L 262 202 L 308 204' },
  even: { top: 'M 26 210 H 108 C 130 210 145 202 162 202 C 182 202 196 211 216 211 C 250 210 290 212 334 212', body: 'M 112 197 C 134 196 146 190 160 189 C 180 189 192 198 214 199', legs: 'M 214 201 L 262 202 L 308 204' },
  soft: { top: 'M 26 203 H 108 C 134 206 150 214 166 221 C 184 230 198 233 214 231 C 232 228 244 217 256 212 C 280 205 300 204 334 203', body: 'M 112 191 C 134 194 150 202 168 210 C 184 218 198 222 212 220', legs: 'M 212 220 L 256 204 L 308 196' },
};

/** 매트리스의 단단함에 따라 누운 몸의 허리 밑이 어떻게 되는지 나란히 견주는 작은 그림. 뜻은 곁의 글이 말한다. */
export function Lying({ on }: { on: keyof typeof LYING }) {
  const { top, body, legs } = LYING[on];
  return (
    <svg viewBox="20 128 320 142" className="lying" aria-hidden="true">
      <path d={`${top} V 254 Q 334 262 326 262 H 34 Q 26 262 26 254 Z`} className="draw-part" />
      {on === 'hard' && <path d="M 122 213 C 138 210 148 201 160 200 C 176 200 186 210 200 213 Z" className="lying-gap" />}
      <rect x="40" y={on === 'soft' ? 176 : 184} width="68" height="28" rx="13" className="draw-part" />
      <circle cx="78" cy={on === 'soft' ? 158 : 166} r="22" className="draw-head" />
      <Solid kind="body" limbs={[[body, 28], [legs, 20]]} />
    </svg>
  );
}

function Note({ x, y, children, to }: { x: number; y: number; children: string; to?: [number, number][] }) {
  return (
    <>
      {to?.map(([tx, ty]) => (
        <path key={`${tx}-${ty}`} d={`M ${x} ${y + 6} L ${tx} ${ty}`} className="draw-lead" />
      ))}
      <text x={x} y={y} textAnchor="middle" className={y > 270 ? 'draw-note on-floor' : 'draw-note'}>
        {children}
      </text>
    </>
  );
}

/** 단계마다 확인할 곳 하나만 짚는다. */
const NOTES: Record<string, React.ReactNode> = {
  'chair.check.lumbar': (
    <Note x={60} y={136} to={[[112, 162]]}>
      허리 자리
    </Note>
  ),
  'chair.check.knee-back': (
    <>
      <path d="M 212 240 H 230 M 212 233 V 247 M 230 233 V 247" className="draw-mark" />
      <Note x={290} y={238} to={[[232, 240]]}>
        손가락 틈
      </Note>
    </>
  ),
  'chair.check.feet': (
    <>
      <path d="M 232 294 H 272" className="draw-mark" />
      <Note x={298} y={262} to={[[266, 290]]}>
        발바닥
      </Note>
    </>
  ),
  'chair.check.armrest': (
    <>
      <path d="M 150 104 H 262" className="draw-dash" />
      <path d="M 150 170 H 210" className="draw-mark" />
      <Note x={290} y={96}>
        어깨 높이
      </Note>
      <Note x={266} y={176} to={[[212, 172]]}>
        팔걸이
      </Note>
    </>
  ),
  'chair.duration.stay': (
    <>
      <circle cx="278" cy="76" r="28" className="draw-mark" />
      <path d="M 278 58 V 76 L 292 84" className="draw-mark" />
      <Note x={278} y={128}>
        시간 재기
      </Note>
    </>
  ),
  'chair.part.headrest': (
    <Note x={56} y={134} to={[[108, 80]]}>
      목받침
    </Note>
  ),
  'chair.part.recline': (
    <>
      <path d="M 88 82 C 70 84 52 94 42 110 M 40 98 L 42 111 L 55 110" className="draw-mark" />
      <Note x={56} y={150}>
        젖히기
      </Note>
    </>
  ),
  'chair.part.legrest': (
    <Note x={298} y={276} to={[[280, 240]]}>
      종아리
    </Note>
  ),
  'mattress.posture.usual': (
    <Note x={200} y={136}>
      평소 자세
    </Note>
  ),
  'mattress.move.turn-side': (
    <>
      <path d="M 148 140 C 170 106 214 106 236 140 M 224 136 L 236 141 L 238 127" className="draw-mark" />
      <Note x={192} y={102}>
        돌아눕기
      </Note>
    </>
  ),
  'mattress.check.back-gap': (
    <>
      <path d="M 170 204 V 214 M 163 204 H 177 M 163 214 H 177" className="draw-mark" />
      <Note x={190} y={136} to={[[172, 200]]}>
        허리 밑
      </Note>
    </>
  ),
  'mattress.check.pressure': (
    <>
      <circle cx="122" cy="204" r="18" className="draw-mark" />
      <circle cx="212" cy="206" r="18" className="draw-mark" />
      <Note x={132} y={124} to={[[123, 184]]}>
        어깨
      </Note>
      <Note x={232} y={136} to={[[216, 187]]}>
        엉덩이
      </Note>
    </>
  ),
  'mattress.duration.stay': (
    <>
      <circle cx="278" cy="132" r="24" className="draw-mark" />
      <path d="M 278 117 V 132 L 290 139" className="draw-mark" />
      <Note x={278} y={176}>
        시간 재기
      </Note>
    </>
  ),
  'motion.part.raise': (
    <>
      <path d="M 30 206 C 26 180 32 158 46 140 M 33 143 L 47 139 L 47 153" className="draw-mark" />
      <Note x={160} y={112}>
        상체 각도
      </Note>
    </>
  ),
  'motion.part.noise': (
    <>
      <path d="M 150 272 C 144 280 144 288 150 296 M 210 272 C 216 280 216 288 210 296" className="draw-mark" />
      <Note x={256} y={292} to={[[214, 286]]}>
        모터
      </Note>
    </>
  ),
  'mattress.part.seam': (
    <>
      <path d="M 134 214 V 262 M 228 214 V 262" className="draw-mark" />
      <Note x={182} y={128} to={[[134, 214], [228, 214]]}>
        접히는 선
      </Note>
    </>
  ),
  'mattress.part.floor': (
    <>
      <path d="M 108 264 H 232" className="draw-mark" />
      <Note x={272} y={296} to={[[228, 266]]}>
        바닥
      </Note>
    </>
  ),
};

interface FigureProps {
  item: ItemKey;
  activeId: string | null;
  answers: Answers;
  /** 고치는 중이면 움직일 부품을 가리킨다. */
  arrow?: FixPrompt['arrow'];
  type?: string;
  parts?: string[];
}

/** 지금 확인하는 자리로 다가간 화면 틀. 그 자리는 틀 안에서 같은 비율의 위치에 남는다. */
function frame(item: ItemKey, activeId: string | null, zoom: number): string {
  const [x, y, width, height] = item === 'chair' ? [8, 16, 340, 288] : [8, 76, 340, 232];
  const point = activeId ? PROMPTS[activeId]?.points[0] : undefined;
  if (!point) return `${x} ${y} ${width} ${height}`;
  return [point.x - (point.x - x) / zoom, point.y - (point.y - y) / zoom, width / zoom, height / zoom].join(' ');
}

export function Figure({ item, activeId, answers, arrow, type, parts = [] }: FigureProps) {
  // 허리 밑 틈은 점이 가려서 치수선만 둔다.
  const active =
    activeId && !arrow && activeId !== 'mattress.check.back-gap' ? (PROMPTS[activeId]?.points ?? []) : [];
  // 좁은 화면의 그림과 옆으로 긴 매트리스는 이미 틀에 꽉 차서, 다가가면 머리나 발이 잘린다.
  const [zoom, setZoom] = useState(1);
  const still = useReducedMotion();
  useEffect(() => {
    const wide = matchMedia('(min-width: 52rem)');
    const fit = () => setZoom(wide.matches && item === 'chair' ? 1.15 : 1);
    fit();
    wide.addEventListener('change', fit);
    return () => wide.removeEventListener('change', fit);
  }, [item]);
  return (
    <motion.svg
      initial={false}
      animate={{ viewBox: frame(item, activeId, zoom) }}
      transition={{ duration: still ? 0 : 0.8, ease: [0.16, 1, 0.3, 1] }}
      className="figure"
      aria-hidden="true"
    >
      {item === 'chair' ? (
        <ChairScene type={type} parts={parts} activeId={activeId} />
      ) : (
        <MattressScene activeId={activeId} parts={parts} />
      )}
      {activeId && !arrow && NOTES[activeId]}
      {Object.entries(answers)
        .filter(([id]) => id !== activeId)
        .flatMap(([id, answer]) =>
          (PROMPTS[id]?.points ?? []).map((point) => (
            <Mark key={`${id}-${point.x}`} answer={answer} x={point.x} y={point.y} r={8} />
          )),
        )}
      {active.map((point) => (
        <g key={`${activeId}-${point.x}`}>
          <circle cx={point.x} cy={point.y} r="10" className="touch-wave" />
          <circle cx={point.x} cy={point.y} r="6" className="touch" />
        </g>
      ))}
      {arrow && (
        <path
          d="M 0 -30 V 30 M -13 -18 L 0 -32 L 13 -18 M -13 18 L 0 32 L 13 18"
          transform={`translate(${arrow.x} ${arrow.y}) rotate(${arrow.axis === 'x' ? 90 : 0})`}
          className="adjust"
        />
      )}
    </motion.svg>
  );
}
