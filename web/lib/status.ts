import type { Answer, Answers, Skip, Skips } from './types';

export type Status = 'better' | 'worse' | 'same' | 'unknown' | 'absent';

/** 한 항목을 견준 상태. 한쪽에 그 기능이 없으면 absent, 답이 비었으면 unknown이다. */
export function status(mine: Answer | undefined, other: Answer | undefined, absent: boolean): Status {
  if (absent) return 'absent';
  if (mine === undefined || other === undefined) return 'unknown';
  return other > mine ? 'better' : other < mine ? 'worse' : 'same';
}

/** 다음에 답할 단계. 뒤에서 먼저 찾고, 없으면 앞에 빠뜨린 단계로 간다. 다 답했으면 -1이다. */
export function nextStep(ids: string[], from: number, answers: Answers, skipped: Skips = {}): number {
  const left = (id: string) => answers[id] === undefined && skipped[id] === undefined;
  const after = ids.findIndex((id, index) => index > from && left(id));
  return after === -1 ? ids.findIndex(left) : after;
}

/** 답 하나를 남기거나 지운다. 답과 '답하지 않은 까닭'은 함께 남지 않는다. */
export function mark(
  answers: Answers,
  skipped: Skips | undefined,
  id: string,
  value: Answer | Skip | undefined,
): { answers: Answers; skipped: Skips } {
  const next = { answers: { ...answers }, skipped: { ...skipped } };
  delete next.answers[id];
  delete next.skipped[id];
  if (typeof value === 'number') next.answers[id] = value;
  else if (value) next.skipped[id] = value;
  return next;
}
