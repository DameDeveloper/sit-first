import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compare, counted, fromHash, toHash } from '../lib/compare.ts';
import { mark, nextStep, status } from '../lib/status.ts';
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

test('다음 단계는 뒤에서 먼저 찾고, 빠뜨린 단계가 있으면 끝내지 않는다', () => {
  const ids = ['a', 'b', 'c', 'd'];
  assert.equal(nextStep(ids, 0, { a: 2 }), 1);
  // 앞으로 돌아가 고쳐도 이미 답한 단계는 다시 묻지 않는다.
  assert.equal(nextStep(ids, 0, { a: 0, b: 1 }, { c: 'untested' }), 3);
  // 건너뛰어 마지막에 답하면 빠뜨린 곳으로 돌아간다.
  assert.equal(nextStep(ids, 3, { a: 0, d: 1 }), 1);
  assert.equal(nextStep(ids, 3, { a: 0, b: 1, d: 1 }, { c: 'absent' }), -1);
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
  assert.equal(counted(result), '비교한 곳 1개, 미확인 1개');
});

test('링크는 구성과 답하지 않은 까닭까지 옮기고, 예전 링크도 읽는다', () => {
  const item = { key: 'chair', steps, parts: [] } as unknown as Parameters<typeof fromHash>[1];
  const answers = { 'chair.check.lumbar': 2 } as const;
  const skipped = { 'chair.check.armrest': 'absent', 'chair.part.recline': 'untested' } as const;
  const shape = { type: 'gaming', parts: ['headrest', 'recline', 'legrest'] };
  assert.deepEqual(fromHash(toHash(answers, skipped, shape), item), { answers, skipped, shape });
  assert.deepEqual(fromHash(encodeURI(toHash(answers, skipped, shape)).replaceAll(',', '%2C').replaceAll(':', '%3A'), item)?.shape, shape);
  assert.deepEqual(fromHash('#mine=chair.check.lumbar:2,type:sofa,part:wheel', item), {
    answers,
    skipped: {},
    shape: { type: 'office', parts: [] },
  });
  assert.deepEqual(fromHash('#mine=chair.check.lumbar:2,chair.part.recline:1,chair.part.headrest:0', item)?.shape, {
    type: 'gaming',
    parts: ['headrest', 'recline'],
  });
});
