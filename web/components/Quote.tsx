import { formatDay } from '@/lib/day';
import type { StepSource } from '@/lib/types';

export function Quote({ source, pull = false }: { source: StepSource; pull?: boolean }) {
  return (
    <blockquote cite={source.url} className={pull ? 'quote pull' : 'quote'}>
      <p>{source.excerpt}</p>
      <footer>
        <a href={source.url}>
          {source.model}, GenRank.com {formatDay(source.weekStart)} 주 답변
        </a>
        {source.cites.length > 0 && <span className="cites">이 답변이 인용한 곳: {source.cites.join(', ')}</span>}
      </footer>
    </blockquote>
  );
}
