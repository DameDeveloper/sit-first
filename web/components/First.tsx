import { PROMPTS } from '@/lib/prompts';
import type { Answer, TestStep } from '@/lib/types';
import { Mark } from './Figure';
import { Go } from './Go';

const CHOICES: Answer[] = [2, 1, 0];

/**
 * 첫 화면에서 첫 질문에 바로 답한다. 답은 주소(#test=2)로 넘겨 TestFlow가 받는다. 하던 것이나 결과가 있으면
 * Go처럼 html의 상태(data-test)를 보고 이어서 하는 단추로 바뀐다.
 */
export function First({ step, store }: { step: TestStep; store: string }) {
  const prompt = PROMPTS[step.id];
  if (!prompt) return null;
  return (
    <div className="first">
      <section aria-labelledby="first" className="first-ask">
        <h2 id="first">{prompt.question.replace('{min}', String(step.minMinutes ?? ''))}</h2>
        <p>{prompt.how}</p>
        <div className="answers">
          {CHOICES.map((answer, position) => (
            <a key={answer} href={`#test=${answer}`} className="answer">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <Mark answer={answer} />
              </svg>
              {prompt.labels[position]}
            </a>
          ))}
        </div>
      </section>
      <Go start="" arrow />
      <p className="basis">
        <span className="go-start">답은 이 기기에 남아요. 매장에서 다시 열면 {store}와 비교할 수 있어요.</span>
        <span className="go-resume">하던 테스트가 이 기기에 남아 있어요.</span>
        <span className="go-result">결과가 이 기기에 남아 있어요. 매장에서 열면 이어서 비교할 수 있어요.</span>
      </p>
    </div>
  );
}
