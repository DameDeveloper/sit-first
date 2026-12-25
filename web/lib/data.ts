import raw from '@/data/steps.json';
import { PROMPTS } from './prompts';
import { allSteps } from './shapes';
import type { ItemKey, StepsFile, TestItem } from './types';

export const DATA = raw as StepsFile;

// 출처가 없거나 물을 말이 없는 단계가 섞이면 빌드를 멈춘다.
for (const item of DATA.items) {
  const known = allSteps(item);
  for (const { id } of known) if (!PROMPTS[id]) throw new Error(`문구가 없는 단계입니다: ${id}`);
  for (const step of [...item.steps, ...item.parts]) {
    if (!known.some(({ id }) => id === step.id)) throw new Error(`종류에 넣지 않은 단계입니다: ${step.id}`);
    if (step.sources.length === 0) throw new Error(`출처가 없는 단계입니다: ${step.id}`);
    if (!PROMPTS[step.id]) throw new Error(`문구가 없는 단계입니다: ${step.id}`);
    if (step.fix && (step.fix.sources.length === 0 || !PROMPTS[step.id]?.fix)) {
      throw new Error(`출처나 문구가 없는 고치는 법입니다: ${step.id}`);
    }
  }
}

for (const question of DATA.questions) {
  for (const { id, source } of question.steps) {
    if (!source || !PROMPTS[id]) throw new Error(`출처나 문구가 없는 단계입니다: ${question.slug} ${id}`);
  }
}

export function getItem(key: ItemKey): TestItem {
  const item = DATA.items.find((candidate) => candidate.key === key);
  if (!item) throw new Error(`자료에 없는 품목입니다: ${key}`);
  return item;
}
