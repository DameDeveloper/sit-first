import type { Answers, ItemKey, Shape, TestItem, TestStep } from './types';

interface Part {
  key: string;
  name: string;
  /** 이 부분이 있을 때만 묻는 단계 */
  steps: string[];
}

/** 일부 모델에만 있는 부분 */
export const PARTS: Record<ItemKey, Part[]> = {
  chair: [
    { key: 'headrest', name: '목받침', steps: ['chair.part.headrest'] },
    { key: 'recline', name: '등 젖히기', steps: ['chair.part.recline'] },
    { key: 'legrest', name: '다리 받침', steps: ['chair.part.legrest'] },
  ],
  mattress: [
    { key: 'adjust', name: '각도 조절', steps: ['motion.part.raise', 'motion.part.noise'] },
    { key: 'fold', name: '접이식', steps: ['mattress.part.seam', 'mattress.part.floor'] },
  ],
};

/** 종류를 고르면 보통 달려 있는 부분을 미리 켠다. */
export const TYPES: Record<ItemKey, (Shape & { name: string })[]> = {
  chair: [
    { type: 'office', name: '사무용', parts: [] },
    { type: 'gaming', name: '게이밍', parts: ['headrest', 'recline'] },
    { type: 'recliner', name: '리클라이너', parts: ['recline', 'legrest'] },
  ],
  mattress: [
    { type: 'plain', name: '일반', parts: [] },
    { type: 'adjust', name: '각도 조절', parts: ['adjust'] },
    { type: 'fold', name: '접이식', parts: ['fold'] },
  ],
};

export const plainShape = (item: ItemKey): Shape => ({ type: TYPES[item][0]!.type, parts: TYPES[item][0]!.parts });

/** 답변에서 근거를 찾은 단계는 자료에서 가져오고, 못 찾은 단계는 출처 없이 만든다. */
function partStep(item: TestItem, id: string): TestStep {
  return (
    item.parts.find((step) => step.id === id) ?? {
      id,
      kind: 'part',
      minMinutes: null,
      maxMinutes: null,
      answerCount: 0,
      answerTotal: 0,
      models: [],
      sources: [],
      fix: null,
    }
  );
}

/** 이 구성에서 해 볼 단계. 시간 재기는 늘 마지막에 둔다. */
export function stepsFor(item: TestItem, parts: string[]): TestStep[] {
  const extra = PARTS[item.key]
    .filter(({ key }) => parts.includes(key))
    .flatMap(({ steps }) => steps.map((id) => partStep(item, id)));
  const timed = item.steps.filter(({ kind }) => kind === 'duration');
  return [...item.steps.filter(({ kind }) => kind !== 'duration'), ...extra, ...timed];
}

export const allSteps = (item: TestItem) =>
  stepsFor(
    item,
    PARTS[item.key].map(({ key }) => key),
  );

/** 구성이 담기지 않은 예전 링크에서, 답한 단계를 보고 구성을 알아낸다. */
export function shapeOf(item: ItemKey, answers: Answers): Shape {
  const parts = PARTS[item].filter(({ steps }) => steps.some((id) => id in answers)).map(({ key }) => key);
  const type = TYPES[item].findLast((candidate) => candidate.parts.every((part) => parts.includes(part)));
  return { type: (type ?? TYPES[item][0]!).type, parts };
}
