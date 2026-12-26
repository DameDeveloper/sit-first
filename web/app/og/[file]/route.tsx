import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import type { ReactNode } from 'react';
import { DATA } from '@/lib/data';
import { formatDay } from '@/lib/day';
import { BRAND, questionLine } from '@/lib/meta';
import { WORDS } from '@/lib/prompts';
import type { AskedQuestion, ItemKey, TestItem } from '@/lib/types';

export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return [...DATA.items.map(({ key }) => key), ...DATA.questions.map(({ slug }) => slug)].map((name) => ({
    file: `${name}.png`,
  }));
}

/** 3D 모형을 미리 그린 그림(og-art/). 공유 그림은 빌드 때 그려 WebGL을 쓸 수 없다. */
async function artUrl(item: ItemKey): Promise<string> {
  const art = await readFile(join(process.cwd(), 'og-art', `${item}.jpg`));
  return `data:image/jpeg;base64,${art.toString('base64')}`;
}

function Dots({ question: { tried, total } }: { question: AskedQuestion }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, width: 1040 }}>
      {Array.from({ length: total }, (_, index) => (
        <div
          key={index}
          style={{
            width: 64,
            height: 64,
            borderRadius: 32,
            border: '6px solid #111111',
            background: index < tried ? '#111111' : '#f7f6f2',
          }}
        />
      ))}
    </div>
  );
}

async function draw(item: TestItem | undefined, question: AskedQuestion | undefined) {
  const source = `출처: GenRank.com, ${formatDay(DATA.weekFrom)} 주부터 ${formatDay(DATA.weekTo)} 주까지`;
  let headline: string[] = [];
  let details: string[] = [];
  let picture: ReactNode = null;
  if (item) {
    const { title, act } = WORDS[item.key];
    headline = title;
    details = [
      `AI 답변 ${item.total}편 중 ${item.tried}편이`,
      `직접 ${act} 보기를 권했어요.`,
    ];
    // 의자는 위아래가 잘리게 크게, 매트리스는 제목에 닿지 않게 통째로 놓는다.
    const [width, height, top] = item.key === 'chair' ? [660, 630, 0] : [610, 582, 24];
    picture = <img src={await artUrl(item.key)} width={width} height={height} alt="" style={{ position: 'absolute', top, right: 0 }} />;
  } else if (question) {
    headline = [`“${question.text}”`];
    details = [questionLine(question)];
    picture = <Dots question={question} />;
  }
  const font = await readFile(join(process.cwd(), 'og-art/share-font.ttf'));
  return new ImageResponse(
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        width: '100%',
        height: '100%',
        padding: '52px 64px 44px',
        background: '#f7f6f2',
        color: '#111111',
        fontFamily: 'SitFirst Share',
        wordBreak: 'keep-all',
      }}
    >
      {item && picture}
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', flexGrow: 1 }}>
        <div style={{ display: 'flex', flexDirection: 'column', width: item ? 600 : 1072 }}>
          {headline.map((line) => (
            <div key={line} style={{ fontSize: item ? 90 : 72, lineHeight: 1.15, letterSpacing: '-0.03em', textWrap: 'balance' }}>
              {line}
            </div>
          ))}
          <div style={{ display: 'flex', flexDirection: 'column', fontSize: item ? 38 : 42, lineHeight: 1.35, marginTop: item ? 28 : 20 }}>
            {details.map((line) => (
              <div key={line}>{line}</div>
            ))}
          </div>
        </div>
        {!item && picture}
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: item ? 'column' : 'row',
          justifyContent: 'space-between',
          fontSize: item ? 23 : 28,
          lineHeight: 1.4,
          marginTop: item ? 0 : 28,
        }}
      >
        <div>{BRAND}</div>
        <div>{source}</div>
      </div>
    </div>,
    { width: 1200, height: 630, fonts: [{ name: 'SitFirst Share', data: font, weight: 800, style: 'normal' }] },
  );
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const name = (await params).file.replace(/\.png$/, '');
  return draw(
    DATA.items.find(({ key }) => key === name),
    DATA.questions.find(({ slug }) => slug === name),
  );
}
