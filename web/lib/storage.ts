import type { Answer, Answers, ItemKey, Shape, Skips, Trial } from './types';

/** 진행 중인 테스트. name이 null이면 내 기준을 만드는 중이다. */
export interface Run {
  name: string | null;
  shape?: Shape;
  index: number;
  answers: Answers;
  /** 시간을 재기 시작한 때(ms). 화면이 꺼졌다 켜져도 이 값으로 남은 시간을 계산한다. */
  startedAt: number | null;
  /** 고치는 법을 보고 있는지 */
  fixing?: boolean;
  before?: Answers;
  skipped?: Skips;
}

export interface Saved {
  mine: Answers | null;
  /** 내 기준을 만들며 고치기 전에 한 답 */
  before?: Answers;
  /** 내 기준을 잰 의자나 매트리스의 구성 */
  shape?: Shape;
  /** 내 기준에서 답 대신 남긴 까닭 */
  skipped?: Skips;
  trials: Trial[];
  run: Run | null;
  /** 다음 테스트에 쓸, 마지막으로 고른 질문. 이미 끝낸 기록의 질문(shape.ask)은 바꾸지 않는다. */
  ask?: string;
}

export const FIRST_RUN: Run = { name: null, index: 0, answers: {}, startedAt: null };
export const EMPTY: Saved = { mine: null, trials: [], run: FIRST_RUN };

export const keyOf = (item: ItemKey) => `sit-first.v1.${item}`;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAnswers(value: unknown): value is Answers {
  return isRecord(value) && Object.values(value).every((v): v is Answer => v === 0 || v === 1 || v === 2);
}

const isSkips = (value: unknown): value is Skips =>
  isRecord(value) && Object.values(value).every((v) => v === 'absent' || v === 'untested');

const isMaybeSkips = (value: unknown) => value === undefined || isSkips(value);

const isBefore = (value: unknown) => value === undefined || isAnswers(value);

function isShape(value: unknown): value is Shape {
  return (
    isRecord(value) &&
    typeof value.type === 'string' &&
    Array.isArray(value.parts) &&
    value.parts.every((part) => typeof part === 'string') &&
    (value.ask === undefined || typeof value.ask === 'string')
  );
}

const isMaybeShape = (value: unknown) => value === undefined || isShape(value);

function isTrial(value: unknown): value is Trial {
  return isRecord(value) && typeof value.name === 'string' && isAnswers(value.answers) && isBefore(value.before) && isMaybeShape(value.shape) && isMaybeSkips(value.skipped);
}

function isRun(value: unknown): value is Run {
  return (
    isRecord(value) &&
    (value.name === null || typeof value.name === 'string') &&
    Number.isInteger(value.index) &&
    isAnswers(value.answers) &&
    (value.startedAt === null || typeof value.startedAt === 'number') &&
    (value.fixing === undefined || typeof value.fixing === 'boolean') &&
    isBefore(value.before) &&
    isMaybeShape(value.shape) &&
    isMaybeSkips(value.skipped)
  );
}

export function load(item: ItemKey): Saved | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(keyOf(item)) ?? 'null');
    if (!isRecord(value)) return null;
    const mine = isAnswers(value.mine) ? value.mine : null;
    const before = mine && isAnswers(value.before) ? value.before : undefined;
    const shape = isShape(value.shape) ? value.shape : undefined;
    const skipped = mine && isSkips(value.skipped) ? value.skipped : undefined;
    const trials = Array.isArray(value.trials) ? value.trials.filter(isTrial) : [];
    const ask = typeof value.ask === 'string' ? value.ask : undefined;
    const run = isRun(value.run) ? value.run : null;
    // 내 기준도 진행 중인 테스트도 없으면 처음부터 시작한다.
    return { mine, before, shape, skipped, trials, ask, run: run ?? (mine || trials.length > 0 ? null : FIRST_RUN) };
  } catch {
    return null;
  }
}

/** 저장에 실패하면 false. 개인정보 보호 모드에서는 저장이 막힐 수 있다. */
export function save(item: ItemKey, saved: Saved): boolean {
  try {
    localStorage.setItem(keyOf(item), JSON.stringify(saved));
    return true;
  } catch {
    return false;
  }
}
