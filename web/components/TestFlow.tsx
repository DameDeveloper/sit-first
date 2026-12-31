'use client';

import { animate, AnimatePresence, motion, MotionConfig, useIsPresent } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, Pencil, Printer, RotateCcw, Share2, Smartphone, Trash2, X } from 'lucide-react';
import { useEffect, useReducer, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { compare, counted, fromHash, headline, improved, needs, shareMine, shareSentence, toHash, watch } from '@/lib/compare';
import { PROMPTS, WORDS } from '@/lib/prompts';
import { findAsk, plan } from '@/lib/protocol';
import { allSteps, plainShape, stepsFor, TYPES } from '@/lib/shapes';
import { EMPTY, FIRST_RUN, keyOf, load, save, type Run, type Saved } from '@/lib/storage';
import { mark, nextStep, status, type Status } from '@/lib/status';
import type { Answer, Answers, AskedQuestion, Shape, Skip, Skips, TestItem, Trial } from '@/lib/types';
import { Mark } from './Figure';
import { Go } from './Go';
import { Segments } from './Segments';
import { Stage } from './Stage';
import { Alarm, Timer } from './Timer';

type Action =
  | { type: 'load'; saved: Saved }
  | { type: 'sync'; saved: Saved; testing: boolean }
  | { type: 'start'; item: TestItem; name: string | null }
  | { type: 'first'; item: TestItem; asks: AskedQuestion[]; answer: Answer }
  | { type: 'ask'; item: TestItem; asks: AskedQuestion[]; ask: string }
  | { type: 'finish'; ids: string[] }
  | { type: 'answer'; id: string; answer: Answer; ids: string[]; canFix: boolean }
  | { type: 'fixed'; id: string }
  | { type: 'skip'; ids: string[] }
  | { type: 'pass'; id: string; reason: Skip; ids: string[] }
  | { type: 'revise'; trial: number | null; id: string; value: Answer | Skip | undefined }
  | { type: 'remove'; trial: number }
  | { type: 'time'; startedAt: number | null }
  | { type: 'back' }
  | { type: 'go'; index: number }
  | { type: 'quit' }
  | { type: 'import'; answers: Answers; skipped: Skips; shape: Shape }
  | { type: 'shape'; shape: Shape; ids: string[] };

const CHOICES: Answer[] = [2, 1, 0];
const VERDICTS: Partial<Record<Status, string>> = { better: '더 편함', same: '비슷함', worse: '더 불편', unknown: '미확인' };

/** 테스트 화면을 여는 주소. 주소로 여닫아 휴대폰의 뒤로 가기로도 닫힌다. */
const OPEN = '#test';
/** 첫 화면에서 첫 질문에 바로 답한 주소(First) */
const ANSWERED = /^#test=([012])$/;
/** AI에게 물어볼 말을 고르고 들어온 주소(Protocol, 질문 페이지) */
const ASKED = /^#ask=([\w-]+)$/;

/** 버리면 아까운 것이 있는지 */
const started = (run: Run) =>
  Object.keys(run.answers).length > 0 || Object.keys(run.skipped ?? {}).length > 0 || run.before !== undefined || run.startedAt !== null;

/** 답하지 않은 다음 단계로 넘기거나, 다 답했으면 결과로 남긴다. ids는 지금 구성의 단계다. */
function advance(state: Saved, run: Run, answers: Answers, ids: string[]): Saved {
  const next = nextStep(ids, run.index, answers, run.skipped);
  if (next !== -1) {
    return { ...state, run: { ...run, index: next, answers, startedAt: null, fixing: false } };
  }
  const { name, before, shape, skipped } = run;
  if (name === null) return { ...state, mine: answers, before, shape, skipped, run: null };
  return { ...state, trials: [{ name, shape, answers, before, skipped }, ...state.trials], run: null };
}

function reduce(state: Saved, action: Action): Saved {
  const { run } = state;
  switch (action.type) {
    case 'load':
      return action.saved;
    case 'sync': {
      // 여기서 답하던 것은 두고 기록만 받는다. 같으면 그대로 두어, 두 탭이 번갈아 저장하지 않게 한다.
      const next = action.testing ? { ...action.saved, run } : action.saved;
      return JSON.stringify(next) === JSON.stringify(state) ? state : next;
    }
    case 'start': {
      // 방금 고른 종류나 지난번에 잰 종류로 시작한다. 첫 단계에서 바꿀 수 있다.
      const last = run?.shape ?? state.shape ?? state.trials[0]?.shape;
      const shape = state.ask ? { ...(last ?? plainShape(action.item.key)), ask: state.ask } : last;
      return { ...state, run: { ...FIRST_RUN, name: action.name, shape } };
    }
    case 'shape': {
      if (!run) return state;
      // 빠진 부분에 남긴 답은 버린다.
      const keep = (answers: Answers) =>
        Object.fromEntries(Object.entries(answers).filter(([id]) => action.ids.includes(id)));
      const before = run.before && keep(run.before);
      const skipped = Object.fromEntries(Object.entries(run.skipped ?? {}).filter(([id]) => action.ids.includes(id)));
      return { ...state, run: { ...run, shape: action.shape, answers: keep(run.answers), before, skipped } };
    }
    case 'import':
      // 매장에서 재던 것은 끊지 않는다.
      return { ...state, mine: action.answers, shape: action.shape, ask: undefined, before: undefined, skipped: action.skipped, run: run?.name ? run : null };
    case 'quit':
      return { ...state, run: state.mine || state.trials.length > 0 ? null : FIRST_RUN };
    case 'time':
      return run ? { ...state, run: { ...run, startedAt: action.startedAt } } : state;
    case 'back':
      if (!run) return state;
      // 고치는 법에서 돌아가면 같은 단계의 질문으로 간다.
      if (run.fixing) return { ...state, run: { ...run, fixing: false } };
      return { ...state, run: { ...run, index: Math.max(0, run.index - 1), startedAt: null } };
    case 'go':
      return run ? { ...state, run: { ...run, index: action.index, startedAt: null, fixing: false } } : state;
    case 'first': {
      // 하던 것이 있거나 결과만 남았으면, 첫 화면에서 누른 답으로 덮지 않는다.
      if (!run || run.name !== null || started(run)) return state;
      const shape = run.shape ?? plainShape(action.item.key);
      const ids = plan(action.item, shape.parts, findAsk(action.asks, shape.ask)).map(({ id }) => id);
      // 첫 화면은 늘 기본 순서의 첫 단계를 묻는다. 고른 질문이 있으면 그 단계가 맨 앞이 아닐 수 있다.
      const first = stepsFor(action.item, shape.parts)[0];
      if (!first) return state;
      const placed = { ...state, run: { ...run, index: ids.indexOf(first.id) } };
      return reduce(placed, { type: 'answer', id: first.id, answer: action.answer, ids, canFix: first.fix !== null });
    }
    case 'ask': {
      const { ask } = action;
      // 재는 중이 아니면 다음 테스트부터 이 순서로 묻는다. 끝낸 기록은 그대로다.
      if (!run) return { ...state, ask };
      const shape = { ...(run.shape ?? plainShape(action.item.key)), ask };
      const idsFor = (slug?: string) => plan(action.item, shape.parts, findAsk(action.asks, slug)).map(({ id }) => id);
      const ids = idsFor(ask);
      // 시간을 재던 중이면 재던 단계에 머물고, 아니면 아직 답하지 않은 첫 단계로 간다.
      const index =
        run.startedAt === null
          ? Math.max(0, nextStep(ids, -1, run.answers, run.skipped))
          : ids.indexOf(idsFor(run.shape?.ask)[run.index] ?? '');
      return { ...state, ask, run: { ...run, shape, index: Math.max(0, index), fixing: false } };
    }
    case 'finish': {
      if (!run) return state;
      const rest = action.ids.filter((id) => run.answers[id] === undefined && run.skipped?.[id] === undefined);
      const skipped = { ...run.skipped, ...Object.fromEntries(rest.map((id) => [id, 'untested' as const])) };
      return advance(state, { ...run, skipped }, run.answers, action.ids);
    }
    case 'answer': {
      if (!run) return state;
      const { answers, skipped } = mark(run.answers, run.skipped, action.id, action.answer);
      // 고치는 법은 단계마다 한 번만 권한다. 고친 뒤에도 불편하면 그대로 넘어간다.
      if (action.canFix && action.answer < 2 && run.before?.[action.id] === undefined) {
        return { ...state, run: { ...run, answers, skipped, fixing: true } };
      }
      return advance(state, { ...run, skipped }, answers, action.ids);
    }
    case 'fixed': {
      const first = run?.answers[action.id];
      if (!run || first === undefined) return state;
      const answers = { ...run.answers };
      delete answers[action.id];
      return { ...state, run: { ...run, answers, before: { ...run.before, [action.id]: first }, fixing: false } };
    }
    case 'skip':
      return run ? advance(state, run, run.answers, action.ids) : state;
    case 'pass': {
      if (!run) return state;
      const before = mark(run.before ?? {}, undefined, action.id, undefined).answers;
      const { answers, skipped } = mark(run.answers, run.skipped, action.id, action.reason);
      return advance(state, { ...run, before, skipped }, answers, action.ids);
    }
    case 'revise': {
      const { trial, id, value } = action;
      // 답을 지우면 '고치기 전' 기록도 같이 지운다.
      const kept = (before: Answers | undefined) =>
        typeof value !== 'number' && before ? mark(before, undefined, id, undefined).answers : before;
      if (trial === null) {
        if (!state.mine) return state;
        const { answers, skipped } = mark(state.mine, state.skipped, id, value);
        return { ...state, mine: answers, skipped, before: kept(state.before) };
      }
      const trials = state.trials.map((t, i) =>
        i === trial ? { ...t, ...mark(t.answers, t.skipped, id, value), before: kept(t.before) } : t,
      );
      return { ...state, trials };
    }
    case 'remove': {
      const trials = state.trials.filter((_, i) => i !== action.trial);
      // 닫아 둔 테스트가 있으면 함께 버리지 않는다.
      return { ...state, trials, run: run ?? (state.mine || trials.length > 0 ? null : FIRST_RUN) };
    }
  }
}

const SLIDE = {
  enter: (way: number) => ({ x: way * 72, opacity: 0 }),
  rest: { x: 0, opacity: 1, transition: { type: 'spring', stiffness: 260, damping: 30 } },
  leave: (way: number) => ({ x: way * -72, opacity: 0, transition: { duration: 0.18, delay: 0.16 } }),
} as const;

/** 질문 하나. 나가는 동안에는 눌리지 않게 해, 두 번 눌러 단계를 건너뛰는 일을 막는다. */
function Pane({ way, onShown, children }: { way: number; onShown: () => void; children: ReactNode }) {
  const present = useIsPresent();
  // 새 질문은 앞 질문이 나간 뒤에 생기므로, 초점은 생겼을 때 한 번만 옮긴다.
  useEffect(onShown, []);
  return (
    <motion.div className="step" custom={way} variants={SLIDE} initial="enter" animate="rest" exit="leave" inert={!present}>
      {children}
    </motion.div>
  );
}

export function TestFlow({ item, asks, period }: { item: TestItem; asks: AskedQuestion[]; period: string }) {
  const [saved, dispatch] = useReducer(reduce, EMPTY);
  const [ready, setReady] = useState(false);
  const [incoming, setIncoming] = useState<ReturnType<typeof fromHash>>(null);
  const [picked, setPicked] = useState(0);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState('');
  const [asked, setAsked] = useState(false);
  /** 첫 화면에서 답하고 들어왔는지. 첫 단계의 종류 고르기를 못 봤으므로 다음 단계에서 보여 준다. */
  const [jumped, setJumped] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const audio = useRef<AudioContext | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const outcome = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const refocus = useRef(false);
  const [way, setWay] = useState(1);
  const words = WORDS[item.key];
  const { mine, trials, run } = saved;
  const every = allSteps(item);
  const open = ready && asked && run !== null;
  const timed = item.steps.find(({ minMinutes }) => minMinutes !== null)?.minMinutes;

  const toResult = () => {
    document.getElementById('result')?.scrollIntoView({ behavior: 'instant' });
    outcome.current?.focus({ preventScroll: true });
  };
  /** 답하던 것은 저장된 채로 두고 화면만 닫는다. */
  const close = () => {
    setAsked(false);
    if (location.hash === OPEN) history.replaceState(null, '', location.pathname + location.search);
  };

  /** 주소에 맞춰 테스트 화면을 여닫는다. */
  const enter = (now: Saved) => {
    const picked = ANSWERED.exec(location.hash);
    if (picked) {
      // 새로고침해도 다시 답하지 않게 답은 주소에서 뺀다.
      history.replaceState(null, '', OPEN);
      setJumped(true);
      dispatch({ type: 'first', item, asks, answer: Number(picked[1]) as Answer });
    }
    const ask = ASKED.exec(location.hash)?.[1];
    if (ask) {
      history.replaceState(null, '', OPEN);
      if (findAsk(asks, ask)) {
        dispatch({ type: 'ask', item, asks, ask });
        // 재는 중이 아니면 테스트가 열리지 않고 결과로 가므로, 무엇이 바뀌었는지 말해 준다.
        if (!now.run) setNotice('다음 테스트부터 고른 질문의 순서로 물어요. 지금까지 남긴 답은 그대로예요.');
      }
    }
    setAsked(location.hash === OPEN);
  };

  /** 주소에 내 기준이 담겨 있으면 불러온다. */
  const receive = (now: Saved | null) => {
    const linked = fromHash(location.hash, item);
    if (!linked) return;
    history.replaceState(null, '', location.pathname);
    // 테스트 화면이 열려 있으면 뒤의 본문으로 초점을 옮길 수 없다.
    dialog.current?.close();
    toResult();
    // 저장된 기준이 있거나 답하던 것이 있으면 바꾸기 전에 묻는다.
    if (now?.mine || (now?.run && (now.run.name !== null || started(now.run)))) {
      setIncoming(linked);
    } else {
      dispatch({ type: 'import', ...linked });
      setIncoming(null);
      setNotice('링크에 담긴 기준을 불러왔어요.');
    }
  };

  useEffect(() => {
    const stored = load(item.key);
    if (stored) dispatch({ type: 'load', saved: stored });
    enter(stored ?? EMPTY);
    receive(stored);
    setReady(true);
  }, [item]);

  // 열어 둔 탭에서 주소의 # 뒤만 바뀌면 페이지가 새로 열리지 않는다.
  useEffect(() => {
    const follow = () => {
      enter(saved);
      receive(saved);
    };
    addEventListener('hashchange', follow);
    return () => removeEventListener('hashchange', follow);
  }, [item, saved]);

  // 다른 탭에서 남긴 기록을 받아, 이 탭의 옛 상태로 덮어쓰지 않게 한다.
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      const stored = event.key === keyOf(item.key) ? load(item.key) : null;
      if (stored) dispatch({ type: 'sync', saved: stored, testing: open });
    };
    addEventListener('storage', sync);
    return () => removeEventListener('storage', sync);
  }, [item.key, open]);

  // 새 기록은 맨 앞에 들어가 번호가 밀리므로, 수가 바뀌면 가장 최근 것을 보여 준다.
  useEffect(() => setPicked(0), [trials.length]);

  useEffect(() => {
    if (ready && !save(item.key, saved)) {
      setNotice('이 브라우저에는 저장할 수 없어요. 창을 닫으면 결과가 사라집니다.');
    }
  }, [ready, item.key, saved]);

  useEffect(() => {
    if (open && !dialog.current?.open) {
      dialog.current?.showModal();
      title.current?.focus({ preventScroll: true });
    } else if (!open && dialog.current?.open) {
      dialog.current.close();
    }
  }, [open]);

  // 숫자 키로 답한다. 나가는 중인 질문(inert)은 빼서, 빨리 눌러도 한 단계만 넘어간다.
  useEffect(() => {
    if (!open) return;
    const press = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || !/^[1-9]$/.test(event.key)) return;
      dialog.current?.querySelectorAll<HTMLElement>('.step:not([inert]) .answer')[Number(event.key) - 1]?.click();
    };
    document.addEventListener('keydown', press);
    return () => document.removeEventListener('keydown', press);
  }, [open]);

  // 테스트가 끝났거나, 할 것 없이 결과만 있으면 결과로 간다.
  useEffect(() => {
    if (!ready || !asked || run) return;
    close();
    toResult();
  }, [ready, asked, run]);

  // 단추의 말(Go)을 지금 상태에 맞춘다.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.test = !run ? 'result' : run.name !== null || started(run) ? 'resume' : 'start';
    return () => {
      delete root.dataset.test;
    };
  }, [run]);

  // 단계가 바뀌면 맨 위로 올리고 새 제목으로 초점을 옮겨, 화면 낭독기가 이어서 읽게 한다.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    if (open) {
      dialog.current?.scrollTo({ top: 0, behavior: 'instant' });
      title.current?.focus({ preventScroll: true });
    } else if (!asked) {
      toResult();
    }
  }, [saved]);

  const act = (action: Action) => {
    moved.current = refocus.current = true;
    setWay(action.type === 'back' || (action.type === 'go' && run && action.index < run.index) ? -1 : 1);
    dispatch(action);
    if (action.type === 'start') {
      setAsked(true);
      location.hash = OPEN;
    }
    setNotice('');
    setEditing(false);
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

  /** 비교 기록만 인쇄 화면으로 보낸다. 거기서 PDF로 저장할 수 있다. */
  const print = () => {
    if (typeof window.print !== 'function') {
      setNotice('이 앱에서는 PDF로 저장할 수 없어요. 크롬이나 사파리에서 열어 주세요.');
      return;
    }
    const root = document.documentElement;
    root.dataset.print = '';
    addEventListener('afterprint', () => delete root.dataset.print, { once: true });
    window.print();
  };

  const submitName = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get('name') ?? '').trim();
    setPicked(0);
    act({ type: 'start', item, name: name || `${words.store} ${trials.length + 1}` });
  };

  const incomingPrompt = incoming && (
    <div className="incoming">
      <p>
        {run?.name === null && started(run)
          ? '링크에 기준이 담겨 있어요. 불러오면 지금 답하던 것은 버려져요.'
          : mine
            ? '링크에 다른 기준이 담겨 있어요. 지금 저장된 기준과 바꿀까요?'
            : '링크에 기준이 담겨 있어요. 불러올까요?'}
      </p>
      <button
        type="button"
        className="link"
        onClick={() => {
          act({ type: 'import', ...incoming });
          setIncoming(null);
        }}
      >
        {mine ? '링크의 기준으로 바꾸기' : '불러오기'}
      </button>
      <button type="button" className="link" onClick={() => setIncoming(null)}>
        {mine ? '그대로 두기' : '안 불러오기'}
      </button>
    </div>
  );

  const nameForm = (mineOnly: boolean, again: boolean) => (
    <form className="next" onSubmit={submitName}>
      <label htmlFor="name">
        {mineOnly
          ? `${words.store} 앞에서 같은 순서로 ${words.act} 보세요`
          : again
            ? `다른 ${words.store}도 ${words.act} 보세요`
            : `다음 ${words.store}도 비교해 보세요`}
      </label>
      <div>
        <input id="name" name="name" maxLength={30} autoComplete="off" placeholder={words.placeholder} />
        <button type="submit" className={mineOnly ? 'button' : 'button quiet'}>
          {words.act} 보기
        </button>
      </div>
    </form>
  );

  const noticeLine = (
    <p className="notice" role="status">
      {notice}
    </p>
  );

  const test = (run: Run) => {
    const shape = run.shape ?? plainShape(item.key);
    const question = findAsk(asks, shape.ask);
    const steps = plan(item, shape.parts, question);
    const core = steps.filter(({ said }) => said).length;
    const index = Math.min(run.index, steps.length - 1);
    const step = steps[index];
    const prompt = step && PROMPTS[step.id];
    if (!step || !prompt) {
      return <p className="panel">지금은 AI 답변에서 찾은 단계가 없어요. 다음 측정 주에 다시 확인해 주세요.</p>;
    }
    const ids = steps.map(({ id }) => id);
    const left = (id: string) => run.answers[id] === undefined && run.skipped?.[id] === undefined;
    const missed = ids.slice(0, index).filter(left).length;
    const fix = run.fixing && step.fix ? prompt.fix : undefined;
    const first = run.before?.[step.id];
    const retrying = first !== undefined && run.answers[step.id] === undefined;
    // 아무것도 남기지 않은 처음에만, 어느 쪽부터 잴지 바꿀 수 있다.
    const fresh = index === 0 && !started(run) && mine === null && trials.length === 0;
    // 종류는 첫 단계에서만 바꾼다. 중간에 바꾸면 지나온 단계가 달라진다. 첫 단계는 어느 종류나 같다.
    const passed = Object.keys(run.answers).length + Object.keys(run.skipped ?? {}).length;
    const choosing = !fix && (index === 0 || (jumped && passed === 1));
    const reshape = (next: Shape) => {
      dispatch({ type: 'shape', shape: next, ids: plan(item, next.parts, question).map(({ id }) => id) });
    };
    const minutes = steps.find(({ minMinutes }) => minMinutes !== null)?.minMinutes;
    const timing = () =>
      step.minMinutes !== null && run.startedAt !== null && Date.now() < run.startedAt + step.minMinutes * 60_000;
    const mayLeave = () => fix !== undefined || !timing() || window.confirm('시간 재기를 멈추고 다른 단계로 갈까요?');
    return (
      <MotionConfig reducedMotion="user">
        <div className="target">
          {fresh ? (
            <Segments
              label="무엇부터 확인할까요"
              className="whose"
              options={[
                { key: 'mine', name: words.mine },
                { key: 'store', name: words.store },
              ]}
              value={run.name === null ? 'mine' : 'store'}
              onChange={(key) => dispatch({ type: 'start', item, name: key === 'mine' ? null : `${words.store} 1` })}
            />
          ) : (
            <span>{run.name ?? words.mine}</span>
          )}
          <button type="button" className="link close" aria-label="닫기. 답한 것은 남아 있어요" onClick={close}>
            닫기
            <X size={26} aria-hidden="true" />
          </button>
        </div>
        <div className="stage">
          <div className="scene">
            <Stage
              item={item.key}
              activeId={step.id}
              answers={run.answers}
              fixing={fix !== undefined}
              type={shape.type}
              parts={shape.parts}
              onParts={choosing && item.key === 'chair' ? (parts) => reshape({ ...shape, parts }) : undefined}
            />
            {choosing && (
              <Segments
                label={words.type}
                className="types"
                options={TYPES[item.key].map(({ type, name }) => ({ key: type, name }))}
                value={shape.type}
                onChange={(key) => {
                  const next = TYPES[item.key].find(({ type }) => type === key);
                  if (next) reshape({ ...shape, type: next.type, parts: next.parts });
                }}
              />
            )}
          </div>
          <section className="panel" aria-label={`${run.name ?? words.mine} 테스트`}>
            <ol className="stepper" aria-label="테스트 단계">
              {steps.map(({ id }, position) => (
                <li
                  key={id}
                  aria-current={position === index ? 'step' : undefined}
                  data-state={position === index ? 'now' : left(id) ? undefined : 'done'}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if ((position !== index || fix) && mayLeave()) act({ type: 'go', index: position });
                    }}
                  >
                    <b>
                      {String(position + 1).padStart(2, '0')}
                      {!left(id) && <Check size={12} strokeWidth={3} aria-hidden="true" />}
                    </b>
                    <span>{PROMPTS[id]?.short}</span>
                    <small className="sr">
                      {run.answers[id] !== undefined ? '답함' : left(id) ? '아직 답하지 않음' : '건너뜀'}
                    </small>
                  </button>
                  {position === index && <motion.i layoutId="step" />}
                </li>
              ))}
            </ol>
            <AnimatePresence mode="wait" initial={false} custom={way}>
              <Pane
                key={`${step.id}${fix ? '-fix' : ''}`}
                way={way}
                onShown={() => {
                  if (!refocus.current) return;
                  refocus.current = false;
                  title.current?.focus({ preventScroll: true });
                }}
              >
                {choosing && !retrying && (
                  <p className="basis promise">
                    {run.name === null
                      ? `${words.store}와 비교할 기준을 만들어요.`
                      : mine
                        ? `${words.mine}와 같은 질문으로 비교해요.`
                        : `나중에 ${words.mine}와 비교해요.`}{' '}
                    모두 {steps.length}단계{minutes ? `, ${minutes}분 재기는 선택` : ''}
                    {question && (
                      <span>
                        {core > 0
                          ? `“${question.text}”의 답변에 나온 ${core}가지부터 물어요.`
                          : `“${question.text}”의 답변에는 2편 이상이 말한 확인이 없어, 기본 순서로 물어요.`}
                      </span>
                    )}
                  </p>
                )}
                {!fix && core > 0 && index >= core && !steps.slice(0, core).some(({ id }) => left(id)) && (
                  <div className="extra">
                    <p>고른 질문의 답변에 나온 확인은 끝났어요. 여기부터는 더한 확인이에요.</p>
                    <button type="button" className="link" onClick={() => act({ type: 'finish', ids })}>
                      여기까지만 하고 결과 보기
                    </button>
                  </div>
                )}
                <h2 ref={title} tabIndex={-1} className="question">
                  {fix ? fix.action : prompt.question.replace('{min}', String(step.minMinutes ?? ''))}
                </h2>
                {fix ? (
                  <>
                    <p className="how">{fix.fit}</p>
                    <div className="fixes">
                      <button type="button" className="button" onClick={() => act({ type: 'fixed', id: step.id })}>
                        <Check size={18} aria-hidden="true" />
                        조절했어요
                      </button>
                      <button type="button" className="button quiet" onClick={() => act({ type: 'skip', ids })}>
                        조절이 안 돼요
                      </button>
                    </div>
                    {run.name === null && <p className="how">조절이 안 되면 매장에서 찾을 것으로 적어 둘게요.</p>}
                    <p className="basis">
                      조절하는 기준을 말한 답변은{' '}
                      <a href={step.fix?.sources[0]?.url}>
                        GenRank.com AI 답변 {step.answerTotal}편 중 {step.fix?.answerCount}편
                      </a>
                      이에요. 확인하라고 말한 답변은 {step.answerCount}편이에요.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="how">
                      {retrying
                        ? `조절한 대로 다시 ${words.act} 답해 주세요. 아까는 ‘${prompt.labels[CHOICES.indexOf(first)]}’였어요.`
                        : prompt.how}
                    </p>
                    {step.minMinutes !== null && (
                      <Timer
                        minutes={step.minMinutes}
                        startedAt={run.startedAt}
                        audio={audio}
                        onChange={(startedAt) => dispatch({ type: 'time', startedAt })}
                      />
                    )}
                    <div className="answers">
                      {CHOICES.map((answer, position) => (
                        <motion.button
                          key={answer}
                          type="button"
                          className="answer"
                          whileTap={{ scale: 0.985 }}
                          aria-pressed={run.answers[step.id] === answer}
                          aria-keyshortcuts={String(position + 1)}
                          onClick={(event) => {
                          // 나가는 질문은 다시 그려지지 않으므로, 고른 답을 직접 표시해 두고 넘긴다.
                          event.currentTarget.dataset.picked = '';
                          navigator.vibrate?.(10);
                          const tick = event.currentTarget.querySelector('.tick path');
                          if (tick && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
                            animate(tick, { pathLength: [0, 1] }, { duration: 0.2 });
                          }
                          act({ type: 'answer', id: step.id, answer, ids, canFix: step.fix !== null });
                        }}
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <Mark answer={answer} />
                          </svg>
                          {prompt.labels[position]}
                          <kbd aria-hidden="true">{position + 1}</kbd>
                          <Check className="tick" size={24} strokeWidth={2.5} aria-hidden="true" />
                        </motion.button>
                      ))}
                    </div>
                    <div className="passes">
                      {prompt.absent && (
                        <button
                          type="button"
                          className="link"
                          onClick={() => act({ type: 'pass', id: step.id, reason: 'absent', ids })}
                        >
                          {prompt.absent}
                        </button>
                      )}
                      <button
                        type="button"
                        className="link pass"
                        onClick={() => act({ type: 'pass', id: step.id, reason: 'untested', ids })}
                      >
                        못 해 봤거나 모르겠어요
                      </button>
                    </div>
                    <p className="basis">
                      {step.said && question ? (
                        <>
                          <a href={question.url}>
                            이 질문의 답변 {question.total}편 중 {step.said.answerCount}편
                          </a>
                          이 확인하라고 말했어요. 말한 AI: {step.said.models.map(({ name }) => name).join(', ')}
                        </>
                      ) : step.sources[0] ? (
                        <>
                          {core > 0 && '이 질문에서는 2편이 안 돼, 다른 질문까지 모아 더했어요. '}
                          <a href={step.sources[0].url}>
                            GenRank.com AI 답변 {step.answerTotal}편 중 {step.answerCount}편
                          </a>
                          이 확인하라고 말했어요
                        </>
                      ) : (
                        'AI 답변에는 없는 일반 확인이에요'
                      )}
                    </p>
                  </>
                )}
              </Pane>
            </AnimatePresence>
            <div className="moves">
              {missed > 0 && <p className="basis">앞에 답하지 않은 단계가 {missed}개 있어요. 마저 답하면 결과가 나와요.</p>}
              {(fix || index > 0) && (
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    if (mayLeave()) act({ type: 'back' });
                  }}
                >
                  <ArrowLeft size={16} aria-hidden="true" />
                  {fix ? '다시 답하기' : '이전 단계'}
                </button>
              )}
              {(mine || trials.length > 0 || (run.name !== null && !fresh)) && (
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    if (started(run) && !window.confirm('지금 답하던 것을 버리고 그만할까요?')) return;
                    act({ type: 'quit' });
                    close();
                  }}
                >
                  테스트 그만하기
                </button>
              )}
            </div>
            {noticeLine}
          </section>
        </div>
      </MotionConfig>
    );
  };

  const resume = run && (
    <a href={OPEN} className="button">
      {run.name ?? words.mine} 이어서 하기
      <ArrowRight size={18} aria-hidden="true" />
    </a>
  );

  const nothing = (
    <div className="nothing">
      <h2 ref={outcome} tabIndex={-1}>
        {run && started(run) ? '하던 테스트가 있어요' : '아직 내 기준이 없어요'}
      </h2>
      <div>
        <p>테스트를 끝내면 여기에 내 기준과 비교 결과가 남아요.</p>
        {run && (run.name !== null || started(run)) ? resume : <Go start={words.start} arrow />}
        {incomingPrompt}
        {!open && noticeLine}
      </div>
    </div>
  );

  const trial = trials[picked] ?? trials[0];
  const board = () => {
  const fixed = trial
    ? improved(every, trial.answers, trial.before)
    : improved(every, mine ?? {}, saved.before);
  const wanted = mine ? needs(every, mine) : [];
  const watched = mine ? watch(every, mine) : [];
  const mineShape = saved.shape ?? plainShape(item.key);
  const trialShape = trial?.shape ?? plainShape(item.key);
  const mineIds = stepsFor(item, mineShape.parts).map(({ id }) => id);
  const trialIds = stepsFor(item, trialShape.parts).map(({ id }) => id);
  const rows = every.filter(({ id }) => (mine && mineIds.includes(id)) || (trial && trialIds.includes(id)));
  // 이 구성에 없거나, 없다고 답한 기능은 견주지 않는다.
  const idsOf = (one: Trial) => stepsFor(item, (one.shape ?? plainShape(item.key)).parts).map(({ id }) => id);
  const absentIn = (other: Trial) => {
    const ids = idsOf(other);
    return new Set(
      every
        .map(({ id }) => id)
        .filter(
          (id) =>
            !mineIds.includes(id) || !ids.includes(id) || saved.skipped?.[id] === 'absent' || other.skipped?.[id] === 'absent',
        ),
    );
  };
  const result = mine && trial ? compare(every, mine, trial.answers, absentIn(trial)) : null;
  // 묻지 않은 것(조절되는지 등)을 찾았다고 하지 않고, 답한 만큼만 말한다.
  const fit = (id: string) => {
    const answer = trial?.answers[id];
    if (trial?.skipped?.[id] === 'absent') return '없는 부분';
    return answer === undefined ? '확인 안 함' : ['안 맞아요', '애매해요', '잘 맞아요'][answer];
  };
  const shown = trial ? trials.indexOf(trial) : null;
  const label = (id: string, answers: Answers, skipped?: Skips) => {
    const answer = answers[id];
    if (answer !== undefined) return PROMPTS[id]?.labels[CHOICES.indexOf(answer)];
    return skipped?.[id] === 'absent' ? '없는 부분' : skipped?.[id] === 'untested' ? '못 해 봄' : '답 없음';
  };
  const cell = (id: string, answers: Answers, before: Answers, skipped: Skips | undefined, target: number | null) => {
    const prompt = PROMPTS[id];
    if (!(target === null ? mineIds : trialIds).includes(id)) return '없는 부분';
    if (editing && prompt) {
      return (
        <select
          aria-label={`${target === null ? words.mine : trials[target]?.name} ${prompt.short}`}
          value={answers[id] ?? skipped?.[id] ?? ''}
          onChange={(event) => {
            const picked = event.target.value;
            const value =
              picked === '' ? undefined : picked === 'absent' || picked === 'untested' ? picked : (Number(picked) as Answer);
            dispatch({ type: 'revise', trial: target, id, value });
          }}
        >
          {CHOICES.map((answer, position) => (
            <option key={answer} value={answer}>
              {prompt.labels[position]}
            </option>
          ))}
          {prompt.absent && <option value="absent">없는 부분</option>}
          <option value="untested">못 해 봄</option>
          <option value="">답 없음</option>
        </select>
      );
    }
    const answer = answers[id];
    return (
      <>
        {answer !== undefined && (
          <svg viewBox="0 0 24 24" className="mini" aria-hidden="true">
            <Mark answer={answer} />
          </svg>
        )}
        {label(id, answers, skipped)}
        {before[id] !== undefined && before[id] !== answers[id] && <small>조절 전: {label(id, before)}</small>}
      </>
    );
  };
  const absent = trial ? absentIn(trial) : new Set<string>();
  const verdict = (id: string) => (mine && trial ? status(mine[id], trial.answers[id], absent.has(id)) : null);
  const answered = mine !== null && Object.keys(mine).length > 0;
  const toCheck = wanted.length + watched.length;
  const mineTitle = !answered
    ? '아직 답한 곳이 없어요'
    : toCheck > 0
      ? `매장에서 ${toCheck}곳을 확인하세요`
      : fixed.length > 0
        ? `조절하니 ${fixed.length}곳이 나아졌어요`
        : '내 기준이 생겼어요';

  return (
    <div className="stage done">
      <div className="scene">
        <Stage
          item={item.key}
          activeId={null}
          answers={trial?.answers ?? mine ?? {}}
          {...(trial ? trialShape : mineShape)}
          picker
        />
      </div>
      <section className="panel" aria-label="결과">
        {incomingPrompt}
        <p className="target">
          <span>{trial?.name ?? words.mine}</span>
        </p>
        <h2 ref={outcome} tabIndex={-1} className="question">
          {result ? headline(item.key, result) : trial ? `${words.store} 기록을 남겼어요` : mineTitle}
        </h2>
        {result && (
          <p className="parts-list">
            {result.better.length > 0 && <span>더 편한 곳: {result.better.join(', ')}</span>}
            {result.worse.length > 0 && <span>더 불편한 곳: {result.worse.join(', ')}</span>}
            {result.same.length > 0 && <span>비슷한 곳: {result.same.join(', ')}</span>}
            {result.unknown.length > 0 && <span>확인 못 한 곳: {result.unknown.join(', ')}</span>}
            <small>{counted(result)}. 직접 답한 체감 기록이에요.</small>
          </p>
        )}
        {resume}
        {!trial && wanted.length > 0 && (
          <div className="wanted">
            <h3>매장에서 찾을 것</h3>
            <ul>
              {wanted.map(({ id, need }) => (
                <li key={id}>{need}</li>
              ))}
            </ul>
          </div>
        )}

        {!trial && watched.length > 0 && (
          <div className="wanted">
            <h3>매장에서 특히 확인할 곳</h3>
            <ul>
              {watched.map((short) => (
                <li key={short}>{short}</li>
              ))}
            </ul>
          </div>
        )}

        {!trial && fixed.length + wanted.length + watched.length > 0 && (
          <button
            type="button"
            className="button quiet"
            onClick={() =>
              share(
                {
                  text: shareMine(
                    item.key,
                    fixed,
                    wanted.map(({ need }) => need),
                    watched,
                  ),
                  url: location.origin + location.pathname,
                },
                '결과 문장을 복사했어요.',
              )
            }
          >
            <Share2 size={18} aria-hidden="true" />
            결과 문장 보내기
          </button>
        )}

        {!run && !trial && nameForm(true, false)}
        {!run && !mine && (
          <>
            <p className="how">{words.mine}도 같은 순서로 확인하면 어디가 나은지 비교해 드려요.</p>
            <button type="button" className="button" onClick={() => act({ type: 'start', item, name: null })}>
              {words.mine} 확인하고 비교하기
            </button>
          </>
        )}
        <table className="results">
          <thead>
            <tr>
              <th scope="col">확인한 곳</th>
              {mine && <th scope="col">{words.mine}</th>}
              {trial && <th scope="col">{trial.name}</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ id }) => {
              const found = verdict(id);
              return (
                <tr key={id}>
                  <th scope="row">{PROMPTS[id]?.short}</th>
                  {mine && <td>{cell(id, mine, saved.before ?? {}, saved.skipped, null)}</td>}
                  {trial && (
                    <td className={found ?? undefined}>
                      {cell(id, trial.answers, trial.before ?? {}, trial.skipped, shown)}
                      {found && VERDICTS[found] && !editing && <strong>{VERDICTS[found]}</strong>}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="moves">
          <button type="button" className="link" onClick={() => setEditing(!editing)}>
            {editing ? <Check size={16} aria-hidden="true" /> : <Pencil size={16} aria-hidden="true" />}
            {editing ? '고치기 끝' : '답 고치기'}
          </button>
          {trial && shown !== null && (
            <button
              type="button"
              className="link"
              onClick={() => {
                if (!window.confirm(`‘${trial.name}’ 기록을 지울까요? 되돌릴 수 없어요.`)) return;
                setPicked(0);
                act({ type: 'remove', trial: shown });
              }}
            >
              <Trash2 size={16} aria-hidden="true" />
              이 기록 지우기
            </button>
          )}
        </div>

        {trial && result && result.better.length + result.worse.length + result.same.length > 0 && (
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
            <Share2 size={18} aria-hidden="true" />
            결과 문장 보내기
          </button>
        )}

        {trial && wanted.length > 0 && (
          <div className="wanted">
            <h3>매장에서 확인하기로 한 곳</h3>
            <ul>
              {wanted.map(({ id }) => (
                <li key={id}>
                  {PROMPTS[id]?.short} <strong>{fit(id)}</strong>
                </li>
              ))}
            </ul>
          </div>
        )}

        {!run && trial && nameForm(false, !mine)}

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
                    onClick={() => {
                      setPicked(position);
                      toResult();
                    }}
                  >
                    {other.name}
                  </button>
                  {mine && (
                    <span>
                      {headline(item.key, compare(every, mine, other.answers, absentIn(other)))}
                      <small> ({counted(compare(every, mine, other.answers, absentIn(other)))})</small>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* 표가 위와 같은 둘뿐이면 인쇄할 때만 나온다. */}
        {(mine ? 1 : 0) + trials.length > 1 && (
          <div className="record" data-print-only={trials.length < 2 || undefined}>
            <h3>
              {item.name} 비교 기록 <span className="print-only">{new Date().toLocaleDateString('ko-KR')}</span>
            </h3>
            {trials.length > 1 && <p className="basis swipe">옆으로 밀면 나머지 {item.name}도 보여요.</p>}
            <div className="record-scroll" role="region" aria-label={`${item.name} 비교 기록`} tabIndex={0}>
              <table>
                <thead>
                  <tr>
                    <th scope="col">확인한 곳</th>
                    {mine && <th scope="col">{words.mine}</th>}
                    {trials.map((one, position) => (
                      <th key={trials.length - position} scope="col">
                        {one.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[saved, ...trials].some(({ shape }) => findAsk(asks, shape?.ask)) && (
                    <tr>
                      <th scope="row">고른 질문</th>
                      {(mine ? [saved, ...trials] : trials).map(({ shape }, position) => (
                        <td key={position}>{findAsk(asks, shape?.ask)?.text ?? '고르지 않음'}</td>
                      ))}
                    </tr>
                  )}
                  {every
                    .filter(({ id }) => (mine && mineIds.includes(id)) || trials.some((one) => idsOf(one).includes(id)))
                    .map(({ id }) => (
                      <tr key={id}>
                        <th scope="row">{PROMPTS[id]?.short}</th>
                        {mine && <td>{mineIds.includes(id) ? label(id, mine, saved.skipped) : '없는 부분'}</td>}
                        {trials.map((one, position) => {
                          const found = mine && status(mine[id], one.answers[id], absentIn(one).has(id));
                          return (
                            <td key={trials.length - position} className={found || undefined}>
                              {idsOf(one).includes(id) ? label(id, one.answers, one.skipped) : '없는 부분'}
                              {found && VERDICTS[found] && <strong>{VERDICTS[found]}</strong>}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <p className="basis">직접 답한 체감 기록이에요. 제품의 점수나 품질 평가가 아니에요. 확인할 곳의 근거는 GenRank.com {period}의 AI 답변이에요.</p>
          </div>
        )}
        {(mine ? 1 : 0) + trials.length > 1 && (
          <button type="button" className="button quiet" onClick={print}>
            <Printer size={18} aria-hidden="true" />
            비교 기록 PDF로 저장
          </button>
        )}

        {mine && (
        <div className="moves">
          {answered && (
          <button
            type="button"
            className="link"
            onClick={() =>
              share(
                { title: '내 기준 옮기기', url: location.origin + location.pathname + toHash(mine, saved.skipped ?? {}, mineShape) },
                '내 기준이 담긴 링크를 복사했어요. 휴대폰에서 열면 이어집니다.',
              )
            }
          >
            <Smartphone size={16} aria-hidden="true" />
            내 기준을 휴대폰으로 보내기
          </button>
          )}
          {!run && (
            <button type="button" className="link" onClick={() => act({ type: 'start', item, name: null })}>
              <RotateCcw size={16} aria-hidden="true" />
              {words.mine} 다시 확인하기
            </button>
          )}
          {!run && trials.length > 0 && <p className="basis">다시 확인하면 지난 비교도 새 기준으로 다시 계산돼요.</p>}
        </div>
        )}
        {!open && noticeLine}
      </section>
    </div>
  );
  };

  return (
    <>
      {/* 테스트 화면을 닫아도 울리도록 밖에 둔다. */}
      {timed && run?.startedAt ? (
        <Alarm
          key={run.startedAt}
          endsAt={run.startedAt + timed * 60_000}
          minutes={timed}
          audio={audio}
          href={open ? null : OPEN}
        />
      ) : null}
      <section id="result" aria-label="내 결과">
        {mine || trial ? board() : nothing}
      </section>
      <dialog ref={dialog} className="focus" aria-label={`${run?.name ?? words.mine} 테스트`} onClose={close}>
        {open && test(run)}
      </dialog>
    </>
  );
}
