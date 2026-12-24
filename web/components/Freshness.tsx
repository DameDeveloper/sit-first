'use client';

import { useCallback, useEffect, useState } from 'react';
import { daysSince, formatDay } from '@/lib/day';
import type { RefreshStatus } from '@/lib/types';

const SLOW_AFTER = 1500;
const GIVE_UP_AFTER = 8000;
/** 새 측정 주는 일요일에 나오고 월요일 아침에 반영한다. 이보다 늦으면 갱신이 멈춘 것으로 본다. */
const STALE_DAYS = 9;

type Phase = 'checking' | 'slow' | 'error' | RefreshStatus;

function isStatus(value: unknown): value is RefreshStatus {
  if (typeof value !== 'object' || value === null) return false;
  const { checkedAt, result, weekStart, nextWeek } = value as Record<string, unknown>;
  return (
    typeof checkedAt === 'string' &&
    (result === 'current' || result === 'held' || result === 'failed') &&
    typeof weekStart === 'string' &&
    (nextWeek === null || typeof nextWeek === 'string')
  );
}

/** 화면에 담긴 답변이 언제 것인지, 더 새로운 답변이 있는지 알린다. 확인이 늦거나 실패해도 테스트는 그대로 쓸 수 있다. */
export function Freshness({ weekTo }: { weekTo: string }) {
  const [phase, setPhase] = useState<Phase>('checking');

  const check = useCallback(async () => {
    setPhase('checking');
    const slow = setTimeout(() => setPhase('slow'), SLOW_AFTER);
    try {
      const response = await fetch('/refresh.json', { cache: 'no-store', signal: AbortSignal.timeout(GIVE_UP_AFTER) });
      const status: unknown = response.ok ? await response.json() : null;
      setPhase(isStatus(status) ? status : 'error');
    } catch {
      setPhase('error');
    } finally {
      clearTimeout(slow);
    }
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  const saved = `${formatDay(weekTo)} 주까지의 답변`;
  let message = `${saved}을 담았어요.`;
  let button: { label: string; onClick: () => void } | null = null;
  if (phase === 'slow') {
    message = `새 답변이 나왔는지 확인하고 있어요. 기다리지 않고 ${saved}으로 해 봐도 돼요.`;
  } else if (phase === 'error') {
    message = `새 답변이 나왔는지 확인하지 못했어요. 인터넷이 끊겨도 ${saved}으로 끝까지 해 볼 수 있어요.`;
    button = { label: '다시 확인하기', onClick: () => void check() };
  } else if (phase !== 'checking') {
    if (phase.weekStart > weekTo) {
      message = `${formatDay(phase.weekStart)} 주 답변이 새로 나왔어요.`;
      button = { label: '새 답변으로 바꾸기', onClick: () => location.reload() };
    } else if (phase.result === 'held' && phase.nextWeek) {
      message = `${formatDay(phase.nextWeek)} 주 답변은 평소와 달라서 사람이 확인하고 있어요. 그동안 ${saved}을 보여 줘요.`;
    } else if (phase.result === 'failed') {
      message = `${formatDay(phase.checkedAt.slice(0, 10))}에 GenRank.com에서 새 답변을 받지 못했어요. 다시 받을 때까지 ${saved}을 보여 줘요.`;
    } else if (daysSince(weekTo, Date.now()) > STALE_DAYS) {
      message = `새 답변이 늦어지고 있어요. 지금은 ${saved}을 보여 줘요.`;
    } else {
      message = `${saved}을 담았어요. 매주 월요일에 새 답변을 더해요.`;
    }
  }

  return (
    <div className="fresh">
      <p role="status">{message}</p>
      {button && (
        <button type="button" className="link" onClick={button.onClick}>
          {button.label}
        </button>
      )}
    </div>
  );
}
