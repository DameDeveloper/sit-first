import { formatDay } from '@/lib/data';
import type { StepSource } from '@/lib/types';

export function Quote({ source }: { source: StepSource }) {
  return (
    <blockquote cite={source.url}>
      <p>{source.excerpt}</p>
      <footer>
        <a href={source.url}>GenRank.com, {formatDay(source.weekStart)} 주 답변</a>
      </footer>
    </blockquote>
  );
}
