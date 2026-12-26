import { PROMPTS, WORDS } from './prompts.ts';
import { status } from './status.ts';
import type { Answer, Answers, ItemKey, Skips, TestStep, Trial } from './types';

export interface Comparison {
  better: string[];
  worse: string[];
  same: string[];
  /** 한쪽이라도 답이 없는 곳 */
  unknown: string[];
}

/** absent는 어느 한쪽에 그 기능이 없는 단계다. 견줄 것에서 뺀다. */
export function compare(steps: TestStep[], mine: Answers, other: Answers, absent: Set<string>): Comparison {
  const result: Comparison = { better: [], worse: [], same: [], unknown: [] };
  for (const { id } of steps) {
    const short = PROMPTS[id]?.short;
    const found = status(mine[id], other[id], absent.has(id));
    if (short && found !== 'absent') result[found].push(short);
  }
  return result;
}

/** "비교한 곳 3개, 미확인 2개" */
export function counted({ better, worse, same, unknown }: Comparison): string {
  const done = `비교한 곳 ${better.length + worse.length + same.length}개`;
  return unknown.length > 0 ? `${done}, 미확인 ${unknown.length}개` : done;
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
  if (better.length + worse.length + same.length === 0) return '비교할 수 있는 답이 없어요';
  if (better.length === 0 && worse.length === 0) return `비교한 ${same.length}곳은 ${mine}와 비슷해요`;
  if (worse.length === 0) return `${mine}보다 ${better.length}곳이 더 편해요`;
  if (better.length === 0) return `${mine}보다 ${worse.length}곳이 더 불편해요`;
  return `${mine}보다 ${better.length}곳은 더 편하고 ${worse.length}곳은 더 불편해요`;
}

export function shareSentence(
  key: ItemKey,
  trial: Trial,
  result: Comparison,
  fixed: string[],
): string {
  const { better, worse, same, unknown } = result;
  const { mine, act, acted } = WORDS[key];
  const opening = `AI가 직접 ${act} 보라길래 ${acted}. ${trial.name}, `;
  const missed = unknown.length > 0 ? ` 확인 못 한 곳은 ${unknown.join(', ')}.` : '';
  const closing = `${missed}${fixed.length > 0 ? ` 조절해서 나아진 곳은 ${fixed.join(', ')}.` : ''}`;
  if (better.length === 0 && worse.length === 0) return `${opening}비교한 ${same.length}곳은 ${mine}와 비슷해요.${closing}`;
  const parts = [
    better.length > 0 ? `더 편한 곳은 ${better.join(', ')}` : '',
    worse.length > 0 ? `더 불편한 곳은 ${worse.join(', ')}` : '',
    same.length > 0 ? `비슷한 곳은 ${same.join(', ')}` : '',
  ].filter(Boolean);
  return `${opening}${mine}보다 ${parts.join('. ')}.${closing}`;
}

export function shareMine(key: ItemKey, fixed: string[], wanted: string[], watched: string[]): string {
  const { mine, act, acted } = WORDS[key];
  const parts = [
    fixed.length > 0 ? `조절해서 나아진 곳은 ${fixed.join(', ')}.` : '',
    wanted.length > 0 ? `매장에서 찾을 것은 ${wanted.join(', ')}.` : '',
    watched.length > 0 ? `매장에서 특히 확인할 곳은 ${watched.join(', ')}.` : '',
  ].filter(Boolean);
  return `AI가 직접 ${act} 보라길래 ${mine}에 ${acted}. ${parts.join(' ')}`;
}

/** 내 기준을 주소 뒤(#)에 담는다. # 뒤는 서버로 보내지지 않는다. */
export function toHash(answers: Answers, skipped: Skips = {}): string {
  // 없는 부분(x)도 담아야 옮긴 기기에서 '미확인'으로 바뀌지 않는다.
  const absent = Object.keys(skipped).filter((id) => skipped[id] === 'absent');
  const pairs = [...Object.entries(answers).map(([id, answer]) => `${id}:${answer}`), ...absent.map((id) => `${id}:x`)];
  return `#mine=${pairs.join(',')}`;
}

export function fromHash(hash: string, steps: TestStep[]): { answers: Answers; skipped: Skips } | null {
  if (!hash.startsWith('#mine=')) return null;
  const known = new Set(steps.map((step) => step.id));
  const answers: Answers = {};
  const skipped: Skips = {};
  // 메신저를 거치며 쉼표와 쌍점이 %2C, %3A로 바뀐 링크도 읽는다.
  const plain = hash.slice('#mine='.length).replace(/%2C/gi, ',').replace(/%3A/gi, ':');
  for (const pair of plain.split(',')) {
    const [id = '', value = ''] = pair.split(':');
    if (known.has(id) && /^[012]$/.test(value)) answers[id] = Number(value) as Answer;
    else if (known.has(id) && value === 'x') skipped[id] = 'absent';
  }
  return Object.keys(answers).length > 0 ? { answers, skipped } : null;
}
