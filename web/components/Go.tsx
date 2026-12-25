import { ArrowRight } from 'lucide-react';

/** 테스트로 가는 단추. 하던 것이나 결과가 있으면 TestFlow가 html에 적어 둔 상태(data-test)에 맞는 말만 보인다. */
export function Go({ start, href = '#test', arrow = false }: { start: string; href?: string; arrow?: boolean }) {
  return (
    <a href={href} className="button go">
      <span className="go-start">{start}</span>
      <span className="go-resume">이어서 하기</span>
      <span className="go-result">내 결과 보기</span>
      {arrow && <ArrowRight size={18} aria-hidden="true" />}
    </a>
  );
}
