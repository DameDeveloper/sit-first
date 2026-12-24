import Link from 'next/link';
import type { AskedQuestion } from '@/lib/types';
import { Ticks } from './Figure';

/** 질문은 이 사이트의 질문 페이지로, 편수는 GenRank 원본으로 이어진다. */
export function QuestionList({ questions }: { questions: AskedQuestion[] }) {
  const widest = Math.max(...questions.map(({ total }) => total));
  return (
    <ul className="asks">
      {questions.map(({ slug, text, url, tried, total }) => (
        <li key={slug}>
          <Link href={`/q/${slug}`}>{text}</Link>
          <Ticks tried={tried} total={total} widest={widest} />
          <a href={url} aria-label={`${total}편 중 ${tried}편, GenRank.com에서 “${text}” 답변 보기`}>
            {total}편 중 {tried}편
          </a>
        </li>
      ))}
    </ul>
  );
}
