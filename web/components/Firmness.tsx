import { ArrowRight } from 'lucide-react';
import type { StepSource } from '@/lib/types';
import { Lying } from './Figure';
import { Origin } from './Origin';
import { Quote } from './Quote';

const BACK = 'mattress-brands-back-pain';
const LATEX = 'home-mattresses-best-latex';
const link = (slug: string) => `https://www.genrank.com/ko-kr/q/${slug}`;

const said = (model: string, weekStart: string, questionSlug: string, excerpt: string): StepSource => ({
  questionSlug,
  weekStart,
  url: link(questionSlug),
  excerpt,
  model,
  cites: [],
});

// 2026년 12월 네 주의 GPT 답변 4편이 모두 이 논문을 링크했다. 313명, 90일, 77.2%와 43.5%는 논문 본문(Lancet 2003;362:1599-604)의 값이다.
const STUDY = 'https://pubmed.ncbi.nlm.nih.gov/14630439/';

// shortcut: 2026년 12월 6일 주부터 27일 주까지의 답변을 읽고 손으로 센 값이다. 새 주를 더하면 다시 세거나 pipeline에 규칙을 넣는다.
const COUNT = { said: 21, total: 24, period: '12월 6일 주부터 12월 27일 주까지' };
const ASKED = [
  {
    when: '허리를 물으면',
    source: said('Claude Haiku 5.5', '2026-12-27', BACK, '허리가 불편하다면 체압 분산과 척추 정렬을 동시에 잡아주는 중간 정도의 경도가 보통 권장됩니다.'),
  },
  {
    when: '라텍스를 물으면',
    source: said('Claude Haiku 5.5', '2026-12-27', LATEX, '경도: 허리가 약하면 단단한 타입, 몸을 감싸는 느낌을 원하면 부드러운 타입이 맞습니다.'),
  },
];

/** 허리를 물은 답변이 단단함을 어떻게 말했는지, 다른 말로 물으면 어떻게 달라지는지 보이고 직접 확인할 곳으로 잇는다. */
export function Firmness() {
  return (
    <section id="firm" className="tale firm" aria-labelledby="hard">
      <div>
        <h2 id="hard">
          허리가 안 좋으면 <span>딱딱한 게 좋을까요?</span>
        </h2>
        <p className="firm-count">
          <strong>
            {COUNT.said}
            <span>/{COUNT.total}</span>
          </strong>
          허리가 안 좋은 사람에게 좋은 매트리스 브랜드를 물었을 때, 딱딱할수록 좋은 건 아니라고 하거나 중간 단단함을 권한 AI
          답변이에요. <Origin url={link(BACK)} />
        </p>
      </div>
      <div className="firm-said">
        <h3>그런데 라텍스를 물으면, 같은 AI가 단단한 걸 권하기도 해요</h3>
        <div className="firm-pair">
          {ASKED.map(({ when, source }) => (
            <div key={when}>
              <h4>{when}</h4>
              <Quote source={source} />
            </div>
          ))}
        </div>
        <p className="basis">
          답변 가운데 눈에 띄는 한 쌍이에요. 질문도 소재도 달라서, 어느 쪽이 틀렸다는 뜻은 아니에요.
        </p>
        <div className="firm-study">
          <h3>GPT가 근거로 든 연구도 읽어 봤어요</h3>
          <p>
            허리가 오래 아픈 313명이 단단한 새 매트리스와 중간 단단한 새 매트리스 가운데 하나를, 어느 쪽인지 듣지 못한 채 90일
            동안 쓴 실험이에요. 허리 때문에 일상에서 겪는 불편은 중간 단단함을 쓴 쪽에서 더 많이 줄었고, 단단한 쪽에서도
            줄었어요.
          </p>
          <p>
            자기 매트리스가 단단하다고 느낀 사람은 단단한 쪽에서 열 명 중 여덟 명쯤, 중간 쪽에서도 네 명쯤이었어요.
          </p>
          <p className="basis">
            스프링 매트리스만 썼고, 더 무른 것이나 라텍스는 시험하지 않았어요. 느낀 단단함은 논문 본문의 표 2에 있어요.{' '}
            <a href={STUDY} className="origin">
              2003년 Lancet 논문 요약, PubMed
            </a>
          </p>
        </div>
      </div>
      <div className="firm-look">
        <h3>단단함 표시보다 허리 밑을 보세요</h3>
        <ol>
          <li>
            <Lying on="hard" />
            <p><strong>너무 딱딱하면</strong> 허리 밑이 떠요</p>
          </li>
          <li>
            <Lying on="even" />
            <p><strong>잘 맞으면</strong> 허리까지 고르게 닿아요</p>
          </li>
          <li>
            <Lying on="soft" />
            <p><strong>너무 무르면</strong> 골반이 꺼져요</p>
          </li>
        </ol>
        <a href={`#ask=${BACK}`} className="button">
          누워서 다섯 가지 확인하기
          <ArrowRight size={18} aria-hidden="true" />
        </a>
        <p className="basis">
          출처: GenRank.com, {COUNT.period}. 답변 {COUNT.total}편을 하나씩 읽고 셌어요. 그림은 AI 답변의 설명을 옮긴 것이고,
          진단이나 치료를 위한 안내가 아니에요.
        </p>
      </div>
    </section>
  );
}
