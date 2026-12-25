import type { Metadata } from 'next';
import { WORDS } from './prompts';
import type { AskedQuestion } from './types';

export const SITE = 'https://sit-first.vercel.app';
export const BRAND = '앉아 보라길래';

/** 페이지마다 다른 제목, 설명, 공유 그림을 한곳에서 만든다. */
export function pageMeta(path: string, title: string, description: string, image: string): Metadata {
  const images = [{ url: `/og/${image}.png`, width: 1200, height: 630, alt: title }];
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: 'website', locale: 'ko_KR', siteName: BRAND, url: path, title, description, images },
    twitter: { card: 'summary_large_image', title, description, images },
  };
}

export const tryVerb = (item: AskedQuestion['item']) => (item === 'laptop' ? '해' : WORDS[item].act);

export const percent = (tried: number, total: number) => `${((tried / total) * 100).toFixed(1)}%`;

/** 질문 하나의 결과를 한 문장으로 */
export function questionLine({ item, tried, total }: AskedQuestion): string {
  const verb = tryVerb(item);
  return tried > 0
    ? `AI 답변 ${total}편 중 ${tried}편이 직접 ${verb} 보라고 해요`
    : `AI 답변 ${total}편에서 직접 ${verb} 보라는 말은 확인되지 않았어요`;
}
