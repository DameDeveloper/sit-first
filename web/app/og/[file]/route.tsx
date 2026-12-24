import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import type { ReactNode } from 'react';
import { Figure } from '@/components/Figure';
import { DATA } from '@/lib/data';
import { formatDay } from '@/lib/day';
import { BRAND, questionLine, tryVerb } from '@/lib/meta';
import type { AskedQuestion, ItemKey, TestItem } from '@/lib/types';

export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return [...DATA.items.map(({ key }) => key), ...DATA.questions.map(({ slug }) => slug)].map((name) => ({
    file: `${name}.png`,
  }));
}

/** 그림에 쓰는 글자만 담은 글꼴을 받는다. 실패하면 글자가 깨진 그림이 나가지 않게 빌드를 멈춘다. */
async function loadFont(letters: string): Promise<ArrayBuffer> {
  const query = `family=Do+Hyeon&text=${encodeURIComponent([...new Set(letters)].join(''))}`;
  const css = await fetch(`https://fonts.googleapis.com/css2?${query}`);
  const url = /src: url\((.+?)\) format\('(?:truetype|opentype)'\)/.exec(await css.text())?.[1];
  const font = url ? await fetch(url) : null;
  if (!css.ok || !font?.ok) throw new Error('공유 그림에 쓸 글꼴을 받지 못했습니다.');
  return font.arrayBuffer();
}

/** 화면의 그림을 그대로 쓴다. 그림 안에서는 CSS 변수를 읽지 못해 값으로 바꿔 넣는다. */
async function figureUrl(item: ItemKey): Promise<string> {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const css = await readFile(join(process.cwd(), 'app/globals.css'), 'utf8');
  const colors = new Map([...css.matchAll(/(--[\w-]+): (#\w+);/g)].map(([, name = '', value = '']) => [name, value]));
  const style = css.replace(/var\((--[\w-]+)\)/g, (whole, name: string) => colors.get(name) ?? whole);
  const markup = renderToStaticMarkup(<Figure item={item} activeId={null} answers={{}} />)
    .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="580" ')
    .replace('>', `><style>${style}</style>`);
  return `data:image/svg+xml;base64,${Buffer.from(markup).toString('base64')}`;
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
            border: '6px solid #12352d',
            background: index < tried ? '#12352d' : '#ffffff',
          }}
        />
      ))}
    </div>
  );
}

async function draw(item: TestItem | undefined, question: AskedQuestion | undefined) {
  const source = `출처: GenRank.com, ${formatDay(DATA.weekFrom)} 주부터 ${formatDay(DATA.weekTo)} 주까지`;
  let headline = '';
  let detail = '';
  let picture: ReactNode = null;
  if (item) {
    const { contrast } = DATA;
    headline = `AI가 직접 ${tryVerb(item.key)} 보라길래`;
    detail = `${item.name} 답변 ${item.total}편 중 ${item.tried}편. ${contrast.name}은 ${contrast.total}편 중 ${contrast.tried}편.`;
    picture = <img src={await figureUrl(item.key)} width={508} height={460} alt="" />;
  } else if (question) {
    headline = `“${question.text}”`;
    detail = questionLine(question);
    picture = <Dots question={question} />;
  }
  const font = await loadFont(headline + detail + source + BRAND);
  return new ImageResponse(
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        width: '100%',
        height: '100%',
        padding: '56px 72px 48px',
        background: '#f3c9c4',
        color: '#12352d',
        fontFamily: 'Do Hyeon',
        wordBreak: 'keep-all',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: item ? 'row' : 'column',
          alignItems: item ? 'center' : 'flex-start',
          justifyContent: 'space-between',
          flexGrow: 1,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', width: item ? 500 : 1056 }}>
          <div style={{ fontSize: item ? 92 : 72, lineHeight: 1.15, textWrap: 'balance' }}>{headline}</div>
          <div style={{ fontSize: 42, lineHeight: 1.35, marginTop: 20 }}>{detail}</div>
        </div>
        {picture}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 28, marginTop: 28 }}>
        <div>{BRAND}</div>
        <div>{source}</div>
      </div>
    </div>,
    { width: 1200, height: 630, fonts: [{ name: 'Do Hyeon', data: font, weight: 400, style: 'normal' }] },
  );
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const name = (await params).file.replace(/\.png$/, '');
  return draw(
    DATA.items.find(({ key }) => key === name),
    DATA.questions.find(({ slug }) => slug === name),
  );
}
