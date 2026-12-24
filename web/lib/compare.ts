import { PROMPTS, WORDS } from './prompts';
import type { Answer, Answers, ItemKey, TestStep, Trial } from './types';

export interface Comparison {
  better: string[];
  worse: string[];
  same: string[];
}

export function compare(steps: TestStep[], mine: Answers, other: Answers): Comparison {
  const result: Comparison = { better: [], worse: [], same: [] };
  for (const { id } of steps) {
    const before = mine[id];
    const after = other[id];
    const short = PROMPTS[id]?.short;
    if (before === undefined || after === undefined || !short) continue;
    if (after > before) result.better.push(short);
    else if (after < before) result.worse.push(short);
    else result.same.push(short);
  }
  return result;
}

/** 고치고 다시 답해서 나아진 곳 */
export function improved(steps: TestStep[], answers: Answers, before: Answers = {}): string[] {
  return steps.flatMap(({ id }) => {
    const short = PROMPTS[id]?.short;
    const first = before[id];
    const last = answers[id];
    return short && first !== undefined && last !== undefined && last > first ? [short] : [];
  });
}

/** 고칠 수 있는 곳인데 끝내 편하지 않아서, 매장에서 찾아야 할 것 */
export function needs(steps: TestStep[], mine: Answers): { id: string; need: string }[] {
  return steps.flatMap(({ id, fix }) => {
    const need = PROMPTS[id]?.fix?.need;
    const answer = mine[id];
    return fix && need && answer !== undefined && answer < 2 ? [{ id, need }] : [];
  });
}

/** 편하지 않았지만 고치는 법이 없어, 매장에서 눈여겨볼 곳 */
export function watch(steps: TestStep[], mine: Answers): string[] {
  const covered = new Set(needs(steps, mine).map(({ id }) => id));
  return steps.flatMap(({ id }) => {
    const short = PROMPTS[id]?.short;
    const answer = mine[id];
    return short && !covered.has(id) && answer !== undefined && answer < 2 ? [short] : [];
  });
}

export function headline(key: ItemKey, { better, worse, same }: Comparison): string {
  const { mine } = WORDS[key];
  if (better.length + worse.length + same.length === 0) return '견줄 수 있는 답이 없어요';
  if (better.length === 0 && worse.length === 0) return `${mine}와 다른 곳이 없어요`;
  if (worse.length === 0) return `${mine}보다 ${better.length}곳이 나아요`;
  if (better.length === 0) return `${mine}보다 ${worse.length}곳이 못해요`;
  return `${mine}보다 ${better.length}곳은 낫고 ${worse.length}곳은 못해요`;
}

export function shareSentence(
  key: ItemKey,
  trial: Trial,
  { better, worse, same }: Comparison,
  fixed: string[],
): string {
  const { mine, act, acted } = WORDS[key];
  const opening = `AI가 직접 ${act} 보라길래 ${acted}. ${trial.name}, `;
  const closing = fixed.length > 0 ? ` 고쳐서 나아진 곳은 ${fixed.join(', ')}.` : '';
  if (better.length === 0 && worse.length === 0) return `${opening}${mine}와 모두 비슷해요.${closing}`;
  const parts = [
    better.length > 0 ? `나은 곳은 ${better.join(', ')}` : '',
    worse.length > 0 ? `못한 곳은 ${worse.join(', ')}` : '',
    same.length > 0 ? `비슷한 곳은 ${same.join(', ')}` : '',
  ].filter(Boolean);
  return `${opening}${mine}보다 ${parts.join('. ')}.${closing}`;
}

export function shareMine(key: ItemKey, fixed: string[], wanted: string[], watched: string[]): string {
  const { mine, act, acted } = WORDS[key];
  const parts = [
    fixed.length > 0 ? `고쳐서 나아진 곳은 ${fixed.join(', ')}.` : '',
    wanted.length > 0 ? `매장에서 찾을 것은 ${wanted.join(', ')}.` : '',
    watched.length > 0 ? `매장에서 특히 확인할 곳은 ${watched.join(', ')}.` : '',
  ].filter(Boolean);
  return `AI가 직접 ${act} 보라길래 ${mine}에 ${acted}. ${parts.join(' ')}`;
}

/** 내 기준을 주소 뒤(#)에 담는다. # 뒤는 서버로 보내지지 않는다. */
export function toHash(answers: Answers): string {
  return `#mine=${Object.entries(answers)
    .map(([id, answer]) => `${id}:${answer}`)
    .join(',')}`;
}

export function fromHash(hash: string, steps: TestStep[]): Answers | null {
  if (!hash.startsWith('#mine=')) return null;
  const known = new Set(steps.map((step) => step.id));
  const answers: Answers = {};
  // 메신저를 거치며 쉼표와 쌍점이 %2C, %3A로 바뀐 링크도 읽는다.
  const plain = hash.slice('#mine='.length).replace(/%2C/gi, ',').replace(/%3A/gi, ':');
  for (const pair of plain.split(',')) {
    const [id = '', value = ''] = pair.split(':');
    if (known.has(id) && /^[012]$/.test(value)) answers[id] = Number(value) as Answer;
  }
  return Object.keys(answers).length > 0 ? answers : null;
}
