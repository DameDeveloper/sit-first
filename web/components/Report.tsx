import { Plus } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import type { StepSource } from '@/lib/types';
import { Dots } from './Dots';
import { Origin } from './Origin';
import { Quote } from './Quote';

interface RowProps {
  /** 그림(Spots)에서 눌러 내려올 자리 */
  id?: string;
  title: ReactNode;
  count: number;
  total: number;
  /** 이 목록에서 가장 많이 말한 편수. 숫자 크기를 여기에 맞춘다. */
  most: number;
  note: string;
  /** 숫자를 센 GenRank 질문. 여러 질문을 모아 셌으면 없다. */
  url?: string;
  sources: StepSource[];
  fix?: { action: string; count: number; sources: StepSource[] };
}

/** 단계 하나를 큰 숫자, 점, 답변에서 옮긴 문장으로 보여 준다. */
export function Row({ id, title, count, total, most, note, url, sources, fix }: RowProps) {
  const [lead, ...others] = sources;
  return (
    <li id={id} className="row" style={{ '--weight': count / most } as CSSProperties}>
      <div>
        <p className="ratio" aria-hidden="true">
          {count}
          <span>/{total}</span>
        </p>
        <Dots tried={count} total={total} />
        <p className="count">
          {note}. <Origin url={url} />
        </p>
      </div>
      <div>
        <h3>{title}</h3>
        {lead && <Quote source={lead} pull />}
        {others.length > 0 && (
          <details className="fold">
            <summary>
              근거 {others.length}개 더 보기
              <Plus aria-hidden="true" />
            </summary>
            {others.map((source) => (
              <Quote key={source.excerpt} source={source} />
            ))}
          </details>
        )}
        {fix && (
          <details className="fold">
            <summary>
              안 맞으면 {fix.action}
              <Plus aria-hidden="true" />
            </summary>
            <p className="count">
              조절하는 기준을 말한 답변 {total}편 중 {fix.count}편. <Origin url={url} />
            </p>
            {fix.sources.map((source) => (
              <Quote key={source.excerpt} source={source} />
            ))}
          </details>
        )}
      </div>
    </li>
  );
}
