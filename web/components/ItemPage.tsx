import Link from 'next/link';
import { DATA, getItem } from '@/lib/data';
import { PROMPTS, WORDS } from '@/lib/prompts';
import { allSteps } from '@/lib/shapes';
import type { AskedQuestion, ItemKey } from '@/lib/types';
import { Freshness } from './Freshness';
import { QuestionList } from './QuestionList';
import { Quote } from './Quote';
import { Dots } from './Dots';
import { PATHS, Shell } from './Shell';
import { Stage } from './Stage';
import { TestFlow } from './TestFlow';

const NO_ANSWERS = {};
const byRate = (a: AskedQuestion, b: AskedQuestion) => b.tried / b.total - a.tried / a.total;

export function ItemPage({ itemKey }: { itemKey: ItemKey }) {
  const item = getItem(itemKey);
  const { contrast } = DATA;
  const words = WORDS[itemKey];
  const unsaid = allSteps(item).filter(({ sources }) => sources.length === 0);
  const asked = DATA.questions.filter((question) => question.item === itemKey).sort(byRate);
  const contrasted = DATA.questions.filter((question) => question.item === contrast.key);
  const most = asked[0];
  const least = asked.at(-1);
  return (
    <Shell current={itemKey}>
      <div className="hero">
        <h1 className="finding">
          {item.name}를 물으면 AI 답변{' '}
          <a href="#asks">
            {item.total}편 중 {item.tried}편
          </a>
          이 직접 {words.act} 보라고 해요
        </h1>
        <div className="evidence">
          <Dots tried={item.tried} total={item.total} />
          <p>점 하나가 {item.name} 답변 한 편이에요.</p>
        </div>
      </div>
      {item.steps.length > 0 ? (
        <TestFlow key={itemKey} item={item} />
      ) : (
        <div className="stage">
          <Stage item={itemKey} activeId={null} answers={NO_ANSWERS} picker />
          <div>
            <h2 className="question">지금은 해 볼 단계가 없어요</h2>
            <p className="empty">
              최근 4주 {item.name} 답변에서 2편 이상이 함께 말한 단계를 찾지 못했어요. 다음 측정 주에 답변이 더해지면
              다시 나옵니다.
            </p>
            {DATA.items
              .filter((other) => other.key !== itemKey && other.steps.length > 0)
              .map((other) => (
                <Link key={other.key} href={PATHS[other.key]} className="button">
                  {other.name} 테스트 해 보기
                </Link>
              ))}
          </div>
        </div>
      )}
      <Freshness weekTo={DATA.weekTo} />
      <section className="proof" aria-labelledby="proof-title">
        <h2 id="proof-title">AI가 해 보라고 한 것</h2>
        <p>
          AI에게 {item.name}를 추천해 달라고 물은 답변 {item.total}편에서, 2편 이상이 말한 것만 뽑았어요.
        </p>
        <p>견주려고 {contrast.name}도 같은 방식으로 물어봤어요.</p>
        <div className="versus">
          {[item, contrast].map(({ name, tried, total }) => (
            <figure key={name}>
              <Dots tried={tried} total={total} />
              <figcaption>
                {name} {total}편 중 {tried}편
              </figcaption>
            </figure>
          ))}
        </div>
        <ol>
          {item.steps.map((step) => (
            <li key={step.id}>
              <h3>{PROMPTS[step.id]?.question.replace('{min}', String(step.minMinutes ?? ''))}</h3>
              <p className="count">
                {step.answerTotal}편 중 {step.answerCount}편
                {step.minMinutes !== null && `, 말한 시간은 ${step.minMinutes}~${step.maxMinutes}분`}
              </p>
              {step.sources.map((source) => (
                <Quote key={source.excerpt} source={source} />
              ))}
              {step.fix && (
                <>
                  <h4>안 맞으면 {PROMPTS[step.id]?.fix?.action}</h4>
                  <p className="count">
                    {step.answerTotal}편 중 {step.fix.answerCount}편
                  </p>
                  {step.fix.sources.map((source) => (
                    <Quote key={source.excerpt} source={source} />
                  ))}
                </>
              )}
            </li>
          ))}
        </ol>
        <h2>종류에 따라 더 확인하는 것</h2>
        <p>
          {unsaid.map(({ id }) => PROMPTS[id]?.short).join(', ')} 단계는 AI 답변에서 근거를 찾지 못해, 일반적인 확인으로
          더했어요.
        </p>
        <ol>
          {item.parts.map((step) => (
            <li key={step.id}>
              <h3>{PROMPTS[step.id]?.question}</h3>
              <p className="count">
                {step.answerTotal !== item.total && '모션베드를 물은 답변 '}
                {step.answerTotal}편 중 {step.answerCount}편
              </p>
              {step.sources.map((source) => (
                <Quote key={source.excerpt} source={source} />
              ))}
            </li>
          ))}
        </ol>
        <h2 id="asks">AI에게 물은 말</h2>
        {most && least && most !== least && (
          <p>
            같은 {item.name}도 묻는 말에 따라 달라요. “{most.text}”에는 {most.total}편 중 {most.tried}편이 {words.act}{' '}
            보라고 했고, “{least.text}”에는 {least.total}편 중 {least.tried}편이었어요.
          </p>
        )}
        <h3>
          직접 {words.act} 보라고 한 {item.name} 답변
        </h3>
        <QuestionList questions={asked} />
        <h3>
          {contrast.tried === 0
            ? `직접 해 보라는 말이 없었던 ${contrast.name} 답변`
            : `직접 해 보라고 한 ${contrast.name} 답변`}
        </h3>
        <QuestionList questions={contrasted} />
      </section>
    </Shell>
  );
}
