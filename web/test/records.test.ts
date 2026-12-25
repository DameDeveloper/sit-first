import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compare, counted, fromHash, toHash } from '../lib/compare.ts';
import { mark, status } from '../lib/status.ts';
import { load } from '../lib/storage.ts';

const stored = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: (key: string) => stored.get(key) ?? null },
});

test('답이 비면 미확인, 기능이 없으면 견주지 않는다', () => {
  assert.equal(status(1, 2, false), 'better');
  assert.equal(status(2, 0, false), 'worse');
  assert.equal(status(0, 0, false), 'same');
  assert.equal(status(2, undefined, false), 'unknown');
  assert.equal(status(2, undefined, true), 'absent');
});

test('답과 까닭은 함께 남지 않는다', () => {
  const passed = mark({ a: 2 }, {}, 'a', 'untested');
  assert.deepEqual(passed, { answers: {}, skipped: { a: 'untested' } });
  assert.deepEqual(mark(passed.answers, passed.skipped, 'a', 0), { answers: { a: 0 }, skipped: {} });
  assert.deepEqual(mark({ a: 0 }, undefined, 'a', undefined), { answers: {}, skipped: {} });
});

test('까닭 칸이 없던 때의 기록을 그대로 읽고, 새 칸도 다시 읽는다', () => {
  const trial = { name: '매장', answers: { a: 2 } };
  stored.set('sit-first.v1.chair', JSON.stringify({ mine: { a: 1 }, trials: [trial], run: null }));
  assert.deepEqual(load('chair')?.mine, { a: 1 });
  assert.deepEqual(load('chair')?.trials, [trial]);

  const skipped = { b: 'absent' };
  stored.set('sit-first.v1.chair', JSON.stringify({ mine: { a: 1 }, skipped, trials: [{ ...trial, skipped }], run: null }));
  assert.deepEqual(load('chair')?.skipped, skipped);
  assert.deepEqual(load('chair')?.trials[0]?.skipped, skipped);
});

const steps = ['chair.check.lumbar', 'chair.check.feet', 'chair.check.armrest'].map((id) => ({ id })) as Parameters<
  typeof compare
>[0];

test('미확인은 세고, 없는 부분은 뺀다', () => {
  const result = compare(steps, { 'chair.check.lumbar': 1 }, { 'chair.check.lumbar': 2 }, new Set(['chair.check.armrest']));
  assert.deepEqual(result, { better: ['허리받침'], worse: [], same: [], unknown: ['발바닥'] });
  assert.equal(counted(result), '견준 곳 1개, 미확인 1개');
});

test('링크는 없는 부분까지 옮기고, 예전 링크도 읽는다', () => {
  const answers = { 'chair.check.lumbar': 2 } as const;
  const skipped = { 'chair.check.armrest': 'absent', 'chair.check.feet': 'untested' } as const;
  assert.deepEqual(fromHash(toHash(answers, skipped), steps), { answers, skipped: { 'chair.check.armrest': 'absent' } });
  assert.deepEqual(fromHash('#mine=chair.check.lumbar:2', steps), { answers, skipped: {} });
});
