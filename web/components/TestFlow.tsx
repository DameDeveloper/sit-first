'use client';

import { useEffect, useReducer, useRef, useState, type FormEvent } from 'react';
import { compare, fromHash, headline, improved, needs, shareMine, shareSentence, toHash } from '@/lib/compare';
import { PROMPTS, WORDS } from '@/lib/prompts';
import { EMPTY, FIRST_RUN, load, save, type Run, type Saved } from '@/lib/storage';
import type { Answer, Answers, TestItem } from '@/lib/types';
import { Mark } from './Figure';
import { Stage } from './Stage';
import { Timer } from './Timer';

type Action =
  | { type: 'load'; saved: Saved }
  | { type: 'start'; name: string | null }
  | { type: 'answer'; id: string; answer: Answer; isLast: boolean; canFix: boolean }
  | { type: 'fixed'; id: string }
  | { type: 'skip'; isLast: boolean }
  | { type: 'time'; startedAt: number | null }
  | { type: 'back' }
  | { type: 'quit' }
  | { type: 'import'; answers: Answers };

const CHOICES: Answer[] = [2, 1, 0];

/** 다음 단계로 넘기거나, 마지막 단계였으면 결과로 남긴다. */
function advance(state: Saved, run: Run, answers: Answers, isLast: boolean): Saved {
  if (!isLast) {
    return { ...state, run: { ...run, index: run.index + 1, answers, startedAt: null, fixing: false } };
  }
  const { name, before } = run;
  if (name === null) return { ...state, mine: answers, before, run: null };
  return { ...state, trials: [{ name, answers, before }, ...state.trials], run: null };
}

function reduce(state: Saved, action: Action): Saved {
  const { run } = state;
  switch (action.type) {
    case 'load':
      return action.saved;
    case 'start':
      return { ...state, run: { ...FIRST_RUN, name: action.name } };
    case 'import':
      return { ...state, mine: action.answers, before: undefined, run: null };
    case 'quit':
      return state.mine ? { ...state, run: null } : state;
    case 'time':
      return run ? { ...state, run: { ...run, startedAt: action.startedAt } } : state;
    case 'back':
      if (!run) return state;
      // 고치는 법에서 돌아가면 같은 단계의 질문으로 간다.
      if (run.fixing) return { ...state, run: { ...run, fixing: false } };
      return { ...state, run: { ...run, index: Math.max(0, run.index - 1), startedAt: null } };
    case 'answer': {
      if (!run) return state;
      const answers = { ...run.answers, [action.id]: action.answer };
      // 고치는 법은 단계마다 한 번만 권한다. 고친 뒤에도 불편하면 그대로 넘어간다.
      if (action.canFix && action.answer < 2 && run.before?.[action.id] === undefined) {
        return { ...state, run: { ...run, answers, fixing: true } };
      }
      return advance(state, run, answers, action.isLast);
    }
    case 'fixed': {
      const first = run?.answers[action.id];
      if (!run || first === undefined) return state;
      const answers = { ...run.answers };
      delete answers[action.id];
      return { ...state, run: { ...run, answers, before: { ...run.before, [action.id]: first }, fixing: false } };
    }
    case 'skip':
      return run ? advance(state, run, run.answers, action.isLast) : state;
  }
}

export function TestFlow({ item }: { item: TestItem }) {
  const [saved, dispatch] = useReducer(reduce, EMPTY);
  const [ready, setReady] = useState(false);
  const [incoming, setIncoming] = useState<Answers | null>(null);
  const [picked, setPicked] = useState(0);
  const [notice, setNotice] = useState('');
  const title = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const words = WORDS[item.key];
  const { mine, trials, run } = saved;

  useEffect(() => {
    const stored = load(item.key);
    const linked = fromHash(location.hash, item.steps);
    if (linked) history.replaceState(null, '', location.pathname);
    if (linked && !stored?.mine) {
      dispatch({ type: 'import', answers: linked });
      setNotice('링크에 담긴 기준을 불러왔어요.');
    } else {
      if (stored) dispatch({ type: 'load', saved: stored });
      if (linked) setIncoming(linked);
    }
    setReady(true);
  }, [item]);

  useEffect(() => {
    if (ready && !save(item.key, saved)) {
      setNotice('이 브라우저에는 저장할 수 없어요. 창을 닫으면 결과가 사라집니다.');
    }
  }, [ready, item.key, saved]);

  // 단계가 바뀌면 맨 위로 올리고 새 제목으로 초점을 옮겨, 화면 낭독기가 이어서 읽게 한다.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
  }, [saved]);

  const act = (action: Action) => {
    moved.current = true;
    dispatch(action);
    setNotice('');
  };

  const share = async (data: ShareData, copied: string) => {
    const plain = [data.text, data.url].filter(Boolean).join('\n');
    try {
      if (navigator.share) {
        await navigator.share(data);
        return;
      }
      await navigator.clipboard.writeText(plain);
      setNotice(copied);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setNotice(`보내지 못했어요. 아래 글을 직접 복사해 주세요.\n${plain}`);
    }
  };

  const submitName = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get('name') ?? '').trim();
    setPicked(0);
    act({ type: 'start', name: name || `${words.store} ${trials.length + 1}` });
  };

  const noticeLine = (
    <p className="notice" role="status">
      {notice}
    </p>
  );

  if (run) {
    const index = Math.min(run.index, item.steps.length - 1);
    const step = item.steps[index];
    const prompt = step && PROMPTS[step.id];
    if (!step || !prompt) {
      return <p className="panel">지금은 AI 답변에서 찾은 단계가 없어요. 다음 측정 주에 다시 확인해 주세요.</p>;
    }
    const isLast = index === item.steps.length - 1;
    const fix = run.fixing && step.fix ? prompt.fix : undefined;
    const first = run.before?.[step.id];
    const retrying = first !== undefined && run.answers[step.id] === undefined;
    return (
      <div className="stage">
        <Stage item={item.key} activeId={step.id} answers={run.answers} fixing={fix !== undefined} />
        <section className="panel" aria-label={`${run.name ?? words.mine} 테스트`}>
          <p className="target">
            <span>{run.name ?? words.mine}</span>
            <span>
              {item.steps.length}단계 중 {index + 1}
            </span>
          </p>
          <h2 ref={title} tabIndex={-1} className="question">
            {fix ? fix.action : prompt.question.replace('{min}', String(step.minMinutes ?? ''))}
          </h2>
          {fix ? (
            <>
              <p className="how">{fix.fit}</p>
              <div className="fixes">
                <button type="button" className="button" onClick={() => act({ type: 'fixed', id: step.id })}>
                  고쳤어요
                </button>
                <button type="button" className="button quiet" onClick={() => act({ type: 'skip', isLast })}>
                  못 고쳐요
                </button>
              </div>
              {run.name === null && <p className="how">못 고치면 매장에서 찾을 것으로 적어 둘게요.</p>}
              <p className="basis">
                <a href={step.fix?.sources[0]?.url}>
                  GenRank.com AI 답변 {step.answerTotal}편 중 {step.fix?.answerCount}편
                </a>
                이 말한 기준
              </p>
            </>
          ) : (
            <>
              <p className="how">
                {retrying
                  ? `고친 대로 다시 ${words.act} 답해 주세요. 아까는 ‘${prompt.labels[CHOICES.indexOf(first)]}’였어요.`
                  : prompt.how}
              </p>
              {step.minMinutes !== null && (
                <Timer
                  minutes={step.minMinutes}
                  startedAt={run.startedAt}
                  onChange={(startedAt) => dispatch({ type: 'time', startedAt })}
                />
              )}
              <div className="answers">
                {CHOICES.map((answer, position) => (
                  <button
                    key={answer}
                    type="button"
                    className="answer"
                    aria-pressed={run.answers[step.id] === answer}
                    onClick={() => act({ type: 'answer', id: step.id, answer, isLast, canFix: step.fix !== null })}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <Mark answer={answer} />
                    </svg>
                    {prompt.labels[position]}
                  </button>
                ))}
              </div>
              <p className="basis">
                <a href={step.sources[0]?.url}>GenRank.com AI 답변 {step.answerTotal}편 중 {step.answerCount}편</a>이
                말한 단계
              </p>
            </>
          )}
          <div className="moves">
            {(fix || index > 0) && (
              <button type="button" className="link" onClick={() => act({ type: 'back' })}>
                {fix ? '다시 답하기' : '이전 단계'}
              </button>
            )}
            {mine && (
              <button type="button" className="link" onClick={() => act({ type: 'quit' })}>
                테스트 그만하기
              </button>
            )}
          </div>
          {noticeLine}
        </section>
      </div>
    );
  }

  if (!mine) return null;
  const trial = trials[picked] ?? trials[0];
  const result = trial ? compare(item.steps, mine, trial.answers) : null;
  const fixed = trial ? improved(item.steps, trial.answers, trial.before) : improved(item.steps, mine, saved.before);
  const wanted = needs(item.steps, mine);
  const label = (id: string, answers: Answers) => {
    const answer = answers[id];
    return answer === undefined ? '답 없음' : PROMPTS[id]?.labels[CHOICES.indexOf(answer)];
  };
  const cell = (id: string, answers: Answers, before: Answers = {}) => (
    <>
      {label(id, answers)}
      {before[id] !== undefined && before[id] !== answers[id] && <small>고치기 전: {label(id, before)}</small>}
    </>
  );
  const mineTitle = fixed.length > 0 ? `고쳐 앉으니 ${fixed.length}곳이 나아졌어요` : '내 기준이 생겼어요';

  return (
    <div className="stage done">
      <Stage item={item.key} activeId={null} answers={trial?.answers ?? mine} />
      <section className="panel" aria-label="결과">
        {incoming && (
          <div className="incoming">
            <p>링크에 다른 기준이 담겨 있어요. 지금 저장된 기준과 바꿀까요?</p>
            <button
              type="button"
              className="link"
              onClick={() => {
                act({ type: 'import', answers: incoming });
                setIncoming(null);
              }}
            >
              링크의 기준으로 바꾸기
            </button>
            <button type="button" className="link" onClick={() => setIncoming(null)}>
              그대로 두기
            </button>
          </div>
        )}
        <p className="target">
          <span>{trial?.name ?? words.mine}</span>
        </p>
        <h2 ref={title} tabIndex={-1} className="question">
          {result ? headline(item.key, result) : mineTitle}
        </h2>
        <table className="results">
          <thead>
            <tr>
              <th scope="col">확인한 곳</th>
              <th scope="col">{words.mine}</th>
              {trial && <th scope="col">{trial.name}</th>}
            </tr>
          </thead>
          <tbody>
            {item.steps.map(({ id }) => (
              <tr key={id}>
                <th scope="row">{PROMPTS[id]?.short}</th>
                <td>{cell(id, mine, saved.before)}</td>
                {trial && (
                  <td className={(trial.answers[id] ?? 0) !== (mine[id] ?? 0) ? 'changed' : undefined}>
                    {cell(id, trial.answers, trial.before)}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>

        {trial && result && (
          <button
            type="button"
            className="button"
            onClick={() =>
              share(
                { text: shareSentence(item.key, trial, result, fixed), url: location.origin + location.pathname },
                '결과 문장을 복사했어요.',
              )
            }
          >
            결과 문장 보내기
          </button>
        )}

        {wanted.length > 0 && (
          <div className="wanted">
            <h3>매장에서 찾을 것</h3>
            <ul>
              {wanted.map((need) => (
                <li key={need}>{need}</li>
              ))}
            </ul>
          </div>
        )}

        {!trial && fixed.length + wanted.length > 0 && (
          <button
            type="button"
            className="button quiet"
            onClick={() =>
              share(
                { text: shareMine(item.key, fixed, wanted), url: location.origin + location.pathname },
                '결과 문장을 복사했어요.',
              )
            }
          >
            결과 문장 보내기
          </button>
        )}

        <form className="next" onSubmit={submitName}>
          <label htmlFor="name">
            {trial ? `다음 ${words.store}도 견줘 보세요` : `${words.store} 앞에서 같은 순서로 ${words.act} 보세요`}
          </label>
          <div>
            <input id="name" name="name" maxLength={30} autoComplete="off" placeholder={words.placeholder} />
            <button type="submit" className={trial ? 'button quiet' : 'button'}>
              {words.act} 보기
            </button>
          </div>
        </form>

        {trials.length > 1 && (
          <div className="others">
            <h3>지금까지 {words.act} 본 것</h3>
            <ul>
              {trials.map((other, position) => (
                <li key={`${other.name}-${trials.length - position}`}>
                  <button
                    type="button"
                    className="link"
                    aria-pressed={other === trial}
                    onClick={() => setPicked(position)}
                  >
                    {other.name}
                  </button>
                  <span>{headline(item.key, compare(item.steps, mine, other.answers))}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="moves">
          <button
            type="button"
            className="link"
            onClick={() =>
              share(
                { title: '내 기준 옮기기', url: location.origin + location.pathname + toHash(mine) },
                '내 기준이 담긴 링크를 복사했어요. 휴대폰에서 열면 이어집니다.',
              )
            }
          >
            내 기준을 휴대폰으로 보내기
          </button>
          <button type="button" className="link" onClick={() => act({ type: 'start', name: null })}>
            {words.mine} 다시 재기
          </button>
        </div>
        {noticeLine}
      </section>
    </div>
  );
}
