import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Freshness } from '@/components/Freshness';
import { Mark } from '@/components/Figure';
import { Origin } from '@/components/Origin';
import { QuestionList } from '@/components/QuestionList';
import { Row } from '@/components/Report';
import { Quote } from '@/components/Quote';
import { PATHS, Shell } from '@/components/Shell';
import { DATA, getItem } from '@/lib/data';
import { formatDay } from '@/lib/day';
import { pageMeta, questionLine, tryVerb } from '@/lib/meta';
import { PROMPTS, WORDS } from '@/lib/prompts';
import type { AskedQuestion } from '@/lib/types';

interface Props {
  params: Promise<{ slug: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  return DATA.questions.map(({ slug }) => ({ slug }));
}

async function findQuestion({ params }: Props): Promise<AskedQuestion> {
  const { slug } = await params;
  return DATA.questions.find((question) => question.slug === slug) ?? notFound();
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const question = await findQuestion(props);
  const { slug, text, steps, tried, total, item } = question;
  const parts = steps.map(({ id, answerCount }) => `${PROMPTS[id]?.short} ${answerCount}편`).join(', ');
  const description =
    steps.length > 0
      ? `“${text}”라고 물었을 때 AI가 직접 확인하라고 한 것은 ${parts}. 답변에서 옮긴 문장과 출처를 함께 봅니다.`
      : `“${text}”라고 물으면 ${tried > 0 ? `${total}편 중 ${tried}편만 직접 ${tryVerb(item)} 보라고 하고, 무엇을 확인할지는 잘 말하지 않습니다` : '이번 수집 범위에서는 직접 해 보라는 답변이 확인되지 않았습니다'}. 다르게 물으면 답이 어떻게 달라지는지 비교합니다.`;
  return pageMeta(`/q/${slug}`, `“${text}” ${questionLine(question)}`, description, slug);
}

function Tally({ weeks, item }: Pick<AskedQuestion, 'weeks' | 'item'>) {
  // 답변 수가 다른 주도 원의 크기가 같도록 가장 많은 주에 맞춘다.
  const widest = Math.max(...weeks.map(({ total }) => total));
  return (
    <div className="tally">
      <ol>
        {weeks.map(({ weekStart, tried, total }) => (
          <li key={weekStart}>
            <span>{formatDay(weekStart)} 주</span>
            <svg viewBox={`0 0 ${widest * 26} 26`} style={{ width: `${widest * 1.625}rem` }} aria-hidden="true">
              {Array.from({ length: total }, (_, index) => (
                <Mark key={index} answer={index < tried ? 2 : 0} x={13 + index * 26} y={13} r={10} />
              ))}
            </svg>
            <span>
              {total}편 중 {tried}편
            </span>
          </li>
        ))}
      </ol>
      <p>원 하나가 답변 한 편이에요. 채운 원은 직접 {tryVerb(item)} 보라고 한 답변입니다.</p>
    </div>
  );
}

function Said({ question }: { question: AskedQuestion }) {
  const { steps, tryExcerpt, tried, total, item } = question;
  const verb = tryVerb(item);
  if (steps.length > 0) {
    return (
      <>
        <h2 className="report-title">{verb} 보고 확인하라고 한 것</h2>
        <p className="intro">이 질문의 답변 가운데 2편 이상이 말한 것만 뽑았어요.</p>
        <ol className="rows">
          {steps.map((step) => (
            <Row
              key={step.id}
              title={PROMPTS[step.id]?.question.replace('{min}', String(step.minMinutes ?? ''))}
              count={step.answerCount}
              total={total}
              most={Math.max(...steps.map(({ answerCount }) => answerCount))}
              note={`${total}편 중 ${step.answerCount}편. 말한 AI: ${step.models.map(({ name }) => name).join(', ')}`}
              url={question.url}
              sources={[step.source]}
            />
          ))}
        </ol>
      </>
    );
  }
  if (tryExcerpt) {
    return (
      <>
        <h2 className="report-title">무엇을 확인할지는 잘 말하지 않아요</h2>
        <p className="intro">
          {verb} 보라고 한 답변은 {total}편 중 {tried}편이고, 어디를 확인할지까지 같은 말을 한 답변은 2편이 안 돼요.
        </p>
        <Quote source={tryExcerpt} pull />
      </>
    );
  }
  const chair = getItem('chair');
  return (
    <>
      <h2 className="report-title">직접 해 보라는 답변은 확인되지 않았어요</h2>
      <p className="intro">
        이번 수집 범위에서는 써 보거나 들어 보라는 답변도 확인되지 않았어요. 참고로 의자 답변은 {chair.total}편 중{' '}
        {chair.tried}편이 앉아 보라고 했지만, 질문이 달라 같은 조건의 비교는 아니에요.{' '}
        <Origin url={DATA.questions.find(({ item }) => item === 'chair')?.url} />
      </p>
    </>
  );
}

export default async function QuestionPage(props: Props) {
  const question = await findQuestion(props);
  const testKey = question.item === 'laptop' ? 'chair' : question.item;
  const others = DATA.questions
    .filter(({ slug }) => slug !== question.slug)
    .sort((a, b) => b.tried / b.total - a.tried / a.total);
  const same = others.filter(({ item }) => item === question.item);
  const rest = others.filter(({ item }) => item !== question.item);
  return (
    <Shell test={testKey}>
      <div className="ask">
        <div>
          <p>AI에게 이렇게 물으면</p>
          <h1 className="question">“{question.text}”</h1>
          <p className="lead">
            {questionLine(question)}. <Origin url={question.url} />
          </p>
          <a href={`${PATHS[testKey]}${question.item === testKey && DATA.questions.filter(({ item }) => item === testKey).length > 1 ? `#ask=${question.slug}` : '#test'}`} className="button">
            {question.item === 'laptop' && '대신 '}
            {WORDS[testKey].mine}로 해 보기
          </a>
        </div>
        <Tally weeks={question.weeks} item={question.item} />
      </div>
      <Freshness weekTo={DATA.weekTo} />
      <section className="report">
        <Said question={question} />
      </section>
      <section className="asked">
        <h2 className="section-title">다르게 물으면</h2>
        <p className="intro">직접 해 보라고 한 답변이 많은 순서예요.</p>
        {same.length > 0 && (
          <>
            <h3>같은 품목</h3>
            <QuestionList questions={same} />
          </>
        )}
        <h3>다른 품목</h3>
        <QuestionList questions={rest} />
      </section>
    </Shell>
  );
}
