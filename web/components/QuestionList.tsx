import Link from 'next/link';
import type { AskedQuestion } from '@/lib/types';

/** 질문은 이 사이트의 질문 페이지로, 편수는 GenRank 원본으로 이어진다. */
export function QuestionList({ questions }: { questions: AskedQuestion[] }) {
  return (
    <ul className="asks">
      {questions.map(({ slug, text, url, tried, total }) => (
        <li key={slug}>
          <Link href={`/q/${slug}`}>{text}</Link>
          <a href={url} aria-label={`${total}편 중 ${tried}편, GenRank.com에서 “${text}” 답변 보기`}>
            {total}편 중 {tried}편
          </a>
        </li>
      ))}
    </ul>
  );
}
