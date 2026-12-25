import { formatDay } from '@/lib/day';
import type { StepSource } from '@/lib/types';

export function Quote({ source, pull = false }: { source: StepSource; pull?: boolean }) {
  return (
    <blockquote cite={source.url} className={pull ? 'quote pull' : 'quote'}>
      <p>{source.excerpt}</p>
      <footer>
        <a href={source.url}>GenRank.com, {formatDay(source.weekStart)} 주 답변</a>
      </footer>
    </blockquote>
  );
}
