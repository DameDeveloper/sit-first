import { PROMPTS } from '@/lib/prompts';
import type { Answers, TestStep } from '@/lib/types';
import { Mark } from './Figure';

interface ProgressProps {
  steps: TestStep[];
  index: number;
  answers: Answers;
  /** 지난 항목을 누르면 그 단계로 돌아간다. */
  onReturn: (index: number) => void;
}

export function Progress({ steps, index, answers, onReturn }: ProgressProps) {
  return (
    <ol className="progress" aria-label={`${steps.length}단계 중 ${index + 1}단계`}>
      {steps.map(({ id }, position) => {
        const prompt = PROMPTS[id];
        const answer = position === index ? undefined : answers[id];
        const content = (
          <>
            <span>{prompt?.short}</span>
            {answer !== undefined && (
              <>
                <Mark answer={answer} />
                <span className="sr">{prompt?.labels[2 - answer]}</span>
              </>
            )}
          </>
        );
        return (
          <li key={id}>
            {position < index ? (
              <button type="button" onClick={() => onReturn(position)}>
                {content}
              </button>
            ) : (
              <div aria-current={position === index ? 'step' : undefined}>{content}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
