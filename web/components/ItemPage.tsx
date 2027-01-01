import { Plus } from 'lucide-react';
import Link from 'next/link';
import { DATA, getItem } from '@/lib/data';
import { formatDay } from '@/lib/day';
import { percent } from '@/lib/meta';
import { PROMPTS, WORDS } from '@/lib/prompts';
import { allSteps, stepsFor } from '@/lib/shapes';
import type { AskedQuestion, ItemKey } from '@/lib/types';
import { Freshness } from './Freshness';
import { Firmness } from './Firmness';
import { First } from './First';
import { Go } from './Go';
import { Origin } from './Origin';
import { Protocol } from './Protocol';
import { QuestionList } from './QuestionList';
import { Row } from './Report';
import { PATHS, Shell } from './Shell';
import { Spots } from './Spots';
import { Stage } from './Stage';
import { TestFlow } from './TestFlow';

const NO_ANSWERS = {};
const COUNTS = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
const byRate = (a: AskedQuestion, b: AskedQuestion) => b.tried / b.total - a.tried / a.total;

/** 질문이 하나뿐이면 고를 것이 없다. */
const NO_ASKS: AskedQuestion[] = [];

export function ItemPage({ itemKey }: { itemKey: ItemKey }) {
  const item = getItem(itemKey);
  const { contrast } = DATA;
  const words = WORDS[itemKey];
  const unsaid = allSteps(item).filter(({ sources }) => sources.length === 0);
  const asked = DATA.questions.filter((question) => question.item === itemKey).sort(byRate);
  const contrasted = DATA.questions.filter((question) => question.item === contrast.key);
  const most = asked[0];
  const least = asked.at(-1);
  // 질문이 하나뿐인 품목은 묻는 말에 따른 차이를 보일 수 없어, 다른 품목의 차이를 빌려 온다.
  const other = DATA.items.find(({ key }) => key !== itemKey);
  const others = DATA.questions.filter((question) => question.item === other?.key).sort(byRate);
  const period = `${formatDay(DATA.weekFrom)} 주부터 ${formatDay(DATA.weekTo)} 주까지`;
  const mostSaid = Math.max(...item.steps.map(({ answerCount }) => answerCount));
  const top = item.steps.find(({ answerCount }) => answerCount === mostSaid);
  const first = stepsFor(item, [])[0];
  const steps = COUNTS[item.steps.length] ?? item.steps.length;
  // 질문이 하나뿐이면 그 말을 그대로 보여 준다. 줄여 말하면 묻지 않은 것까지 답한 것처럼 보인다.
  const only = asked.length === 1 ? asked[0] : undefined;
  const askedAs = only ? `“${only.text}”라고` : `${item.name}를 추천해 달라고`;
  const origin = (
    <>
      출처: GenRank.com, {period}.{' '}
      {only ? <a href={only.url}>원본 답변 보기</a> : <a href="#asks">질문 {asked.length}개와 원본 보기</a>}
    </>
  );
  return (
    <Shell current={itemKey}>
      <section className="hero">
        <div className="pitch">
          <h1>
            {words.title[0]} <span>{words.title[1]}</span>
          </h1>
          <p>
            {words.lead}{' '}
            {item.steps.length > 0 && `${steps} 가지 질문으로 ${words.store}와 비교해 드려요.`}
          </p>
        </div>
        <Stage item={itemKey} activeId={null} answers={NO_ANSWERS} light />
        <div className="hero-foot">
          {first && <First step={first} store={words.store} />}
          <details className="how-counted">
            <summary>이 기준은 어떻게 만들었나요?</summary>
            <p>
              AI에게 {askedAs} 물은 답변 {item.total}편에서, 2편 이상이 확인해 보라고 한 것만 골랐어요.
              질문 {asked.length}개, {period}의 답변이에요. <a href="#proof-title">근거 보기</a>
            </p>
          </details>
          <p className="evidence">
            <strong>
              <span aria-hidden="true">
                {item.tried} / {item.total}
              </span>
              <span className="sr">
                {item.total}편 중 {item.tried}편
              </span>
            </strong>
            <a href="#asks">직접 {words.act} 보기를 권한 AI 답변</a>
            <span>{percent(item.tried, item.total)}</span>
            <small>{origin}</small>
          </p>
        </div>
      </section>
      {top && most && least && (
        <section id="intro" className="tale" aria-labelledby="why">
          <h2 id="why">
            {words.act} 보라고는 하는데, <span>무엇을 볼지는 흩어져 있어요</span>
          </h2>
          <div>
            <ol className="facts">
              <li>
                <strong>
                  {most.tried}
                  <span>/{most.total}</span>
                </strong>
                <p>“{most.text}”라고 물었을 때, 직접 {words.act} 보라고 한 AI 답변이에요. <Origin url={most.url} /></p>
              </li>
              {!only && (
                <li>
                  <strong>
                    {least.tried}
                    <span>/{least.total}</span>
                  </strong>
                  <p>
                    “{least.text}”라고 물었을 때예요. 같은 {item.name}도 묻는 말에 따라 {words.act} 보라는 말을 못 들을 수
                    있어요. <Origin url={least.url} />
                  </p>
                </li>
              )}
              {only && other && others.length > 1 && (
                <li>
                  <strong>
                    {others[0]!.tried}
                    <span>/{others[0]!.total}</span> <span className="sr">대</span> {others.at(-1)!.tried}
                    <span>/{others.at(-1)!.total}</span>
                  </strong>
                  <p>
                    묻는 말에 따라 이 말을 못 들을 수도 있어요. {other.name}는 “{others[0]!.text}”라고 물으면 {others[0]!.tried}편이{' '}
                    {WORDS[other.key].act} 보라고 했어요. <Origin url={others[0]!.url} /> “{others.at(-1)!.text}”라고 물으면{' '}
                    {others.at(-1)!.tried}편이에요. <Origin url={others.at(-1)!.url} />{' '}
                    <Link href={`${PATHS[other.key]}#steps`}>물어볼 말을 골라 놓치는 확인 보기</Link>
                  </p>
                </li>
              )}
              <li>
                <strong>
                  {top.answerCount}
                  <span>/{top.answerTotal}</span>
                </strong>
                <p>
                  {only ? `${item.name} 답변에서 ` : `질문 ${asked.length}개의 답변을 모두 모으면, `}가장 많이 나온 확인인 ‘{PROMPTS[top.id]?.short}’도 이만큼만 말했어요. 답변 하나만 읽으면 나머지를 놓치기
                  쉬워요. <Origin url={only?.url} />
                </p>
              </li>
              <li>
                <strong>{item.steps.length}단계</strong>
                <p>그래서 흩어진 말을 모아 순서를 만들었어요. 기억에만 기대지 않고, {words.act}서 답한 기록으로 고르도록요.</p>
              </li>
            </ol>
            <p className="basis">{origin}</p>
          </div>
        </section>
      )}
      {itemKey === 'mattress' && <Firmness />}
      {item.steps.length > 0 ? (
        <>
          {asked.length > 1 ? (
            <Protocol item={item} asks={asked} period={period} />
          ) : (
            <section id="steps" className="tale" aria-labelledby="how">
              <div>
                <h2 id="how">{steps} 단계로 확인해 보세요</h2>
                <p>
                  한 화면에 질문 하나씩 나와요. 중간에 닫아도 답은 이 기기에 남아서 이어서 할 수 있어요.
                </p>
                <Go start="테스트 시작하기" arrow />
              </div>
              <ol className="course">
                {item.steps.map((step, index) => (
                  <li key={step.id}>
                    <span aria-hidden="true">{index + 1}</span>
                    <div>
                      <h3>{PROMPTS[step.id]?.question.replace('{min}', String(step.minMinutes ?? ''))}</h3>
                      <p>{PROMPTS[step.id]?.how}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}
          <section id="compare" className="tale" aria-labelledby="versus">
            <h2 id="versus">
              집과 매장을 <span>한곳씩 비교해요</span>
            </h2>
            <ol className="course">
              <li>
                <span aria-hidden="true">1</span>
                <div>
                  <h3>{words.mine}로 내 기준을 만들어요</h3>
                  <p>불편한 곳은 매장에서 찾거나 눈여겨볼 것으로 남아요.</p>
                </div>
              </li>
              <li>
                <span aria-hidden="true">2</span>
                <div>
                  <h3>{words.store}도 같은 순서로 확인해요</h3>
                  <p>질문과 답이 같아서 그대로 비교할 수 있어요.</p>
                </div>
              </li>
              <li>
                <span aria-hidden="true">3</span>
                <div>
                  <h3>더 편함, 비슷함, 더 불편으로 갈려요</h3>
                  <p>한쪽이라도 답이 없으면 미확인으로 두고, 점수를 매기거나 어림하지 않아요.</p>
                </div>
              </li>
            </ol>
          </section>
          <TestFlow key={itemKey} item={item} asks={asked.length > 1 ? asked : NO_ASKS} period={period} />
        </>
      ) : (
        <div className="stage">
          <div className="scene">
            <Stage item={itemKey} activeId={null} answers={NO_ANSWERS} picker />
          </div>
          <div className="panel">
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
      <section id="data" className="report" aria-labelledby="proof-title">
        <div className="opening">
          <h2 id="proof-title" className="report-title">
            AI가 해 보라고 한 것
          </h2>
          <p className="intro">
            AI에게 {askedAs} 물은 답변 {item.total}편에서, 2편 이상이 말한 것만 뽑았어요.
            <small className="basis">{origin}</small>
          </p>
          {item.steps.length > 0 && <Spots item={itemKey} steps={item.steps} />}
        </div>
        <ol className="rows">
          {item.steps.map((step) => (
            <Row
              key={step.id}
              id={step.id}
              title={PROMPTS[step.id]?.question.replace('{min}', String(step.minMinutes ?? ''))}
              count={step.answerCount}
              total={step.answerTotal}
              most={mostSaid}
              note={`${step.answerTotal}편 중 ${step.answerCount}편${
                step.minMinutes === null ? '' : `, 말한 시간은 ${step.minMinutes}~${step.maxMinutes}분`
              }. 말한 AI: ${step.models.map(({ name }) => name).join(', ')}`}
              url={only?.url}
              sources={step.sources}
              fix={
                step.fix
                  ? { action: PROMPTS[step.id]?.fix?.action ?? '', count: step.fix.answerCount, sources: step.fix.sources }
                  : undefined
              }
            />
          ))}
        </ol>
        {item.parts.length > 0 && (
          <>
            <h2 className="sub-title">AI가 종류에 따라 더 말한 것</h2>
            <p className="intro">모든 {item.name}에 있지는 않은 기능이에요. 이것도 AI 답변에서 찾았어요.</p>
            <ol className="rows">
              {item.parts.map((step) => (
                <Row
                  key={step.id}
                  title={PROMPTS[step.id]?.question}
                  count={step.answerCount}
                  total={step.answerTotal}
                  most={mostSaid}
                  note={`${step.answerTotal === item.total ? '' : '모션베드를 물은 답변 '}${step.answerTotal}편 중 ${step.answerCount}편. 말한 AI: ${step.models.map(({ name }) => name).join(', ')}`}
                  url={step.answerTotal === item.total ? only?.url : step.sources[0]?.url}
                  sources={step.sources}
                />
              ))}
            </ol>
          </>
        )}
      </section>
      {unsaid.length > 0 && (
        <section className="added" aria-labelledby="added">
          <h2 id="added">저희가 더한 확인</h2>
          <div>
            <p>AI 답변에서는 근거를 찾지 못했지만, 이런 종류라면 확인할 만해서 테스트에 넣었어요.</p>
            <ul>
              {unsaid.map(({ id }) => (
                <li key={id}>
                  <strong>{PROMPTS[id]?.question}</strong>
                  <span>{PROMPTS[id]?.how}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
      <section id="sources" className="asked" aria-labelledby="origin">
        <h2 id="origin" className="section-title">
          어디서 왔고, 어떻게 골랐나요
        </h2>
        <div className="method">
          <p>
            AI의 답변을 매주 모으는 <a href="https://www.genrank.com">GenRank.com</a>에서 {period} 4주 동안의 답변을 받았어요.
          </p>
          <p>
            단계는 답변 문장을 정해 둔 규칙으로 골랐고, 2편 미만이 말한 것은 뺐어요. 답변 하나가 여러 단계를 말할 수 있어
            단계별 편수를 더하면 전체보다 클 수 있어요.
          </p>
          <Freshness weekTo={DATA.weekTo} />
        </div>
        <h3 id="asks">AI에게 물은 말</h3>
        <h4>
          직접 {words.act} 보라고 한 {item.name} 답변
        </h4>
        <QuestionList questions={asked} />
        <aside className="aside" aria-labelledby="contrast">
          <h3 id="contrast">다른 제품군의 답변도 살펴봤어요</h3>
          <p>질문 수와 내용이 서로 달라요. 같은 조건으로 비교한 실험이 아니니 참고로만 봐 주세요.</p>
          <ul>
            {[
              { ...item, questions: asked },
              { ...contrast, questions: contrasted },
            ].map(({ name, tried, total, questions }) => (
              <li key={name}>
                <strong>{name}</strong>
                <span className="meter" aria-hidden="true">
                  <i style={{ width: percent(tried, total) }} />
                </span>
                <span>
                  {total}편 중 {tried}편 ({percent(tried, total)})
                </span>
                <small>
                  질문 {questions.length}개의 답변{questions.length === 1 && <>. <Origin url={questions[0]!.url} /></>}
                </small>
              </li>
            ))}
          </ul>
          <details className="fold">
            <summary>
              {contrast.name}에 대해 물은 말 {contrasted.length}개 보기
              <Plus aria-hidden="true" />
            </summary>
            <QuestionList questions={contrasted} />
          </details>
        </aside>
      </section>
    </Shell>
  );
}
