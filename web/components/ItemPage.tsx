import Link from 'next/link';
import { DATA, formatDay, getItem } from '@/lib/data';
import { PROMPTS, WORDS } from '@/lib/prompts';
import type { ItemKey } from '@/lib/types';
import { TestFlow } from './TestFlow';

const PATHS: Record<ItemKey, string> = { chair: '/', mattress: '/mattress' };

export function ItemPage({ itemKey }: { itemKey: ItemKey }) {
  const item = getItem(itemKey);
  const { contrast, weekFrom, weekTo } = DATA;
  const words = WORDS[itemKey];
  return (
    <>
      <header className="top">
        <p className="brand">앉아 보라길래</p>
        <nav aria-label="품목">
          {DATA.items.map(({ key, name }) => (
            <Link key={key} href={PATHS[key]} aria-current={key === itemKey ? 'page' : undefined}>
              {name}
            </Link>
          ))}
        </nav>
      </header>
      <main>
        <h1 className="finding">
          {item.name}를 물으면 AI 답변 {item.total}편 중 {item.tried}편이 직접 {words.act} 보라고 해요. {contrast.name}은{' '}
          {contrast.total}편 중 {contrast.tried}편이에요.
        </h1>
        <TestFlow key={itemKey} item={item} />
        <section className="proof" aria-labelledby="proof-title">
          <h2 id="proof-title">AI가 해 보라고 한 것</h2>
          <p>
            AI에게 {item.name}를 추천해 달라고 물은 답변 {item.total}편에서, 2편 이상이 말한 것만 뽑았어요.
          </p>
          <ol>
            {item.steps.map((step) => (
              <li key={step.id}>
                <h3>{PROMPTS[step.id]?.question.replace('{min}', String(step.minMinutes ?? ''))}</h3>
                <p className="count">
                  {step.answerTotal}편 중 {step.answerCount}편
                  {step.minMinutes !== null && `, 말한 시간은 ${step.minMinutes}~${step.maxMinutes}분`}
                </p>
                {step.sources.map((source) => (
                  <blockquote key={source.excerpt} cite={source.url}>
                    <p>{source.excerpt}</p>
                    <footer>
                      <a href={source.url}>GenRank.com, {formatDay(source.weekStart)} 주 답변</a>
                    </footer>
                  </blockquote>
                ))}
                {step.fix && (
                  <>
                    <h4>안 맞으면 {PROMPTS[step.id]?.fix?.action}</h4>
                    <p className="count">
                      {step.answerTotal}편 중 {step.fix.answerCount}편
                    </p>
                    {step.fix.sources.map((source) => (
                      <blockquote key={source.excerpt} cite={source.url}>
                        <p>{source.excerpt}</p>
                        <footer>
                          <a href={source.url}>GenRank.com, {formatDay(source.weekStart)} 주 답변</a>
                        </footer>
                      </blockquote>
                    ))}
                  </>
                )}
              </li>
            ))}
          </ol>
          <h3>AI에게 물은 말</h3>
          <ul>
            {item.questions.map((question) => (
              <li key={question.slug}>
                <a href={question.url}>{question.text}</a>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <footer className="foot">
        <p>
          출처: <a href="https://www.genrank.com">GenRank.com</a>, {formatDay(weekFrom)} 주부터 {formatDay(weekTo)} 주까지
          4주 답변. 답은 이 기기에만 저장되고 서버로 보내지 않아요.
        </p>
      </footer>
    </>
  );
}
