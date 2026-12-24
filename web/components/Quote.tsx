import type { ReactNode } from 'react';
import { formatDay } from '@/lib/day';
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

interface EvidenceProps {
  heading: 'h3' | 'h4';
  title: ReactNode;
  count: ReactNode;
  sources: StepSource[];
}

/** 확인할 것과 그 말을 한 답변의 문장. 넓은 화면에서는 나란히 놓는다. */
export function Evidence({ heading: Heading, title, count, sources }: EvidenceProps) {
  return (
    <div className="evidence">
      <div>
        <Heading>{title}</Heading>
        <p className="count">{count}</p>
      </div>
      <div className="quotes">
        {sources.map((source) => (
          <Quote key={source.excerpt} source={source} />
        ))}
      </div>
    </div>
  );
}
