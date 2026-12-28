import { stepsFor } from './shapes.ts';
import type { AskedQuestion, TestItem, TestStep } from './types';

export type SaidStep = AskedQuestion['steps'][number];

/** said는 고른 질문의 답변에서 이 확인을 말한 결과다. 없으면 다른 질문의 답변이나 저희가 더한 확인이다. */
export type PlannedStep = TestStep & { said?: SaidStep };

/** 고른 질문을 찾는다. 다른 주에 빠졌거나 모르는 질문이면 없는 것으로 본다. */
export const findAsk = (asks: AskedQuestion[], slug: string | undefined) => asks.find((question) => question.slug === slug);

/**
 * 고른 질문의 답변이 말한 확인을 많이 말한 순서로 앞에 두고, 나머지를 뒤에 더한다. 시간 재기는 다른 단계로 가면
 * 멈추므로 앞부분의 마지막에 둔다. 빼지는 않는다. 다른 질문으로 잰 기록과도 견줄 수 있어야 한다.
 */
export function plan(item: TestItem, parts: string[], question?: AskedQuestion): PlannedStep[] {
  const base = stepsFor(item, parts);
  if (!question) return base;
  const steps: PlannedStep[] = base.map((step) => ({ ...step, said: question.steps.find(({ id }) => id === step.id) }));
  const last = ({ kind }: TestStep) => Number(kind === 'duration');
  const said = steps.filter((step) => step.said);
  said.sort((a, b) => last(a) - last(b) || b.said!.answerCount - a.said!.answerCount);
  return [...said, ...steps.filter((step) => !step.said)];
}
