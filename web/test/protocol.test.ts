import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fromHash, toHash } from '../lib/compare.ts';
import { findAsk, plan } from '../lib/protocol.ts';
import { stepsFor } from '../lib/shapes.ts';
import { load } from '../lib/storage.ts';
import type { AskedQuestion, StepsFile, TestItem } from '../lib/types.ts';

const data = JSON.parse(readFileSync(new URL('../data/steps.json', import.meta.url), 'utf8')) as StepsFile;
const ids = (steps: { id: string }[]) => steps.map(({ id }) => id);

test('말한 순서로 앞에 두고, 시간 재기는 앞부분 끝에, 나머지는 뒤에 더한다', () => {
  const step = (id: string, kind = 'check') => ({ id, kind });
  const item = { key: 'mattress', parts: [], steps: [step('a'), step('b'), step('c'), step('t', 'duration')] } as unknown as TestItem;
  const asked = (...said: [string, number][]) =>
    ({ slug: 'q', steps: said.map(([id, answerCount]) => ({ id, answerCount })) }) as unknown as AskedQuestion;
  assert.deepEqual(ids(plan(item, [], asked(['t', 9], ['b', 2], ['c', 5]))), ['c', 'b', 't', 'a']);
  assert.deepEqual(ids(plan(item, [], asked(['a', 2]))), ['a', 'b', 'c', 't']);
  // 말한 확인이 없는 질문과 모르는 질문은 기본 순서다.
  assert.deepEqual(ids(plan(item, [], asked())), ['a', 'b', 'c', 't']);
  assert.deepEqual(ids(plan(item, [], findAsk([], 'gone'))), ['a', 'b', 'c', 't']);
});

test('실제 자료의 모든 질문이 확인할 곳을 빠뜨리거나 되풀이하지 않는다', () => {
  for (const item of data.items) {
    for (const question of data.questions.filter((one) => one.item === item.key)) {
      for (const parts of [[], ['adjust'], ['fold'], ['headrest', 'recline', 'legrest']]) {
        const steps = plan(item, parts, question);
        const base = ids(stepsFor(item, parts));
        assert.deepEqual(ids(steps).sort(), [...base].sort(), question.text);
        const said = steps.filter((one) => one.said);
        assert.equal(said.length, question.steps.filter(({ id }) => base.includes(id)).length);
        assert.ok(said.every(({ said: found }) => found!.answerCount <= question.total));
        if (said.length === 0) assert.deepEqual(ids(steps), base);
      }
    }
  }
});

test('단계마다 AI별 편수를 더하면 말한 답변 수와 같고, 문장마다 AI가 적혀 있다', () => {
  const sum = (models: { count: number }[]) => models.reduce((all, { count }) => all + count, 0);
  for (const step of data.items.flatMap((item) => [...item.steps, ...item.parts])) {
    assert.equal(sum(step.models), step.answerCount, step.id);
    assert.ok(step.sources.every(({ model, cites }) => model && Array.isArray(cites)));
  }
  for (const question of data.questions) {
    assert.equal(sum(question.models), question.tried, question.text);
    for (const step of question.steps) {
      assert.equal(sum(step.models), step.answerCount);
      assert.ok(step.models.some(({ name }) => name === step.source.model));
      assert.equal(step.source.questionSlug, question.slug);
    }
  }
});

test('고른 질문은 저장과 링크를 거쳐도 남고, 없던 때의 기록도 읽는다', () => {
  const stored = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => stored.get(key) ?? null } });
  const mattress = data.items.find(({ key }) => key === 'mattress')!;
  const answers = { 'mattress.posture.usual': 1 } as const;
  const shape = { type: 'plain', parts: [], ask: 'home-mattresses-best-latex' };
  stored.set('sit-first.v1.mattress', JSON.stringify({ mine: answers, shape, trials: [{ name: 'A', answers, shape }], run: null }));
  assert.deepEqual(load('mattress')?.shape, shape);
  assert.deepEqual(load('mattress')?.trials[0]?.shape, shape);
  stored.set('sit-first.v1.mattress', JSON.stringify({ mine: answers, shape: { type: 'plain', parts: [] }, trials: [], run: null }));
  assert.deepEqual(load('mattress')?.shape, { type: 'plain', parts: [] });
  assert.deepEqual(fromHash(toHash(answers, {}, shape), mattress)?.shape, shape);
  assert.equal(fromHash('#mine=mattress.posture.usual:1,type:plain,ask:<b>', mattress)?.shape.ask, undefined);
});
