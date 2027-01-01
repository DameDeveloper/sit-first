'use client';

import { ArrowRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { plan } from '@/lib/protocol';
import { PROMPTS, WORDS } from '@/lib/prompts';
import type { AskedQuestion, TestItem } from '@/lib/types';
import { Origin } from './Origin';
import { Quote } from './Quote';

/** 처음에는 확인을 몇 가지만 말한 질문을 골라 둔다. 나온 것과 놓치는 것이 함께 보인다. */
const partial = (asks: AskedQuestion[]) =>
  asks.filter(({ steps }) => steps.length > 0).sort((a, b) => a.steps.length - b.steps.length || a.tried - b.tried)[0] ?? asks[0];

/** AI에게 물어볼 말을 고르면, 그 질문의 답변이 말한 확인과 놓치는 확인을 나눠 테스트 순서를 짠다. */
export function Protocol({ item, asks, period }: { item: TestItem; asks: AskedQuestion[]; period: string }) {
  const [slug, setSlug] = useState(partial(asks)?.slug);
  const question = asks.find((one) => one.slug === slug);
  if (!question) return null;
  const { act } = WORDS[item.key];
  const steps = plan(item, [], question);
  const said = steps.filter((step) => step.said);
  const missed = steps.filter((step) => !step.said);
  const title = (id: string, minutes: number | null) => PROMPTS[id]?.question.replace('{min}', String(minutes ?? ''));
  return (
    <section id="steps" className="tale protocol" aria-labelledby="how">
      <div>
        <h2 id="how">
          AI에게 뭐라고 <span>물어보실 건가요?</span>
        </h2>
        <p>같은 {item.name}도 묻는 말에 따라 확인하라는 곳이 달라요. 고르면 놓치는 것까지 채워 순서를 짜 드려요.</p>
        <fieldset className="choices">
          <legend className="sr">AI에게 물어볼 말</legend>
          {asks.map(({ slug: key, text, tried, total }) => (
            <label key={key}>
              <input type="radio" name="ask" value={key} checked={key === slug} onChange={() => setSlug(key)} />
              <span>{text}</span>
              <small>
                {total}편 중 {tried}편이 {act} 보라고 함
              </small>
            </label>
          ))}
        </fieldset>
      </div>
      <div className="planned">
        <div role="status">
          <h3>
            {said.length === 0
              ? '이렇게 물으면 무엇을 확인할지는 듣기 어려워요'
              : missed.length === 0
                ? `이렇게 물으면 ${said.length}가지가 모두 나와요`
                : `이렇게 물으면 ${missed.length}가지를 놓치기 쉬워요`}
          </h3>
          <p>
            직접 {act} 보라고 한 답변은 {question.total}편 중 {question.tried}편이에요.
            {question.models.length > 0 &&
              (question.models.length === question.modelTotal
                ? ` AI ${question.modelTotal}종이 모두 한 번은 그렇게 말했어요.`
                : ` AI ${question.modelTotal}종 중 ${question.models.length}종(${question.models.map(({ name }) => name).join(', ')})이 그렇게 말했어요.`)}{' '}
            <Origin url={question.url} />
          </p>
        </div>
        {said.length > 0 && (
          <>
            <h4>이 질문의 답변에 나온 확인</h4>
            <p className="basis">직접 {act} 보라는 말 없이 확인할 곳만 알려 준 답변도 함께 셌어요.</p>
            <ol className="course">
              {said.map((step, index) => (
                <li key={step.id}>
                  <span aria-hidden="true">{index + 1}</span>
                  <div>
                    <h5>{title(step.id, step.minMinutes)}</h5>
                    <p>
                      {question.total}편 중 {step.said!.answerCount}편. 말한 AI: {step.said!.models.map(({ name }) => name).join(', ')}.{' '}
                      <Origin url={question.url} />
                    </p>
                    <details className="fold">
                      <summary>
                        답변 문장 보기
                        <Plus aria-hidden="true" />
                      </summary>
                      <Quote source={step.said!.source} />
                    </details>
                  </div>
                </li>
              ))}
            </ol>
          </>
        )}
        {missed.length > 0 && (
          <>
            <h4>{said.length > 0 ? '이렇게 물었다면 놓쳤을 확인' : '그래서 기본 순서로 확인해요'}</h4>
            <p className="basis">
              이 질문의 답변에서는 2편이 안 돼, 질문 {asks.length}개의 답변을 모두 모아 더했어요.
            </p>
            <ol className="course added-steps">
              {missed.map((step, index) => (
                <li key={step.id}>
                  <span aria-hidden="true">{said.length + index + 1}</span>
                  <div>
                    <h5>{title(step.id, step.minMinutes)}</h5>
                    <p>
                      모두 모은 {step.answerTotal}편 중 {step.answerCount}편. <Origin />
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </>
        )}
        <a href={`#ask=${question.slug}`} className="button">
          이 순서로 확인하기
          <ArrowRight size={18} aria-hidden="true" />
        </a>
        <p className="basis">
          출처: GenRank.com, {period}. <a href={question.url}>이 질문의 원본 답변 보기</a>. 질문마다 내용이 달라, 같은 조건으로
          비교한 실험은 아니에요.
        </p>
      </div>
    </section>
  );
}
