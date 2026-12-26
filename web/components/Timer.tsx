'use client';

import { AlarmClock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface TimerProps {
  minutes: number;
  startedAt: number | null;
  onChange: (startedAt: number | null) => void;
}

function beep(context: AudioContext) {
  const tone = context.createOscillator();
  const volume = context.createGain();
  tone.frequency.value = 660;
  volume.gain.setValueAtTime(0.2, context.currentTime);
  volume.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.9);
  tone.connect(volume).connect(context.destination);
  tone.start();
  tone.stop(context.currentTime + 0.9);
}

export function Timer({ minutes, startedAt, onChange }: TimerProps) {
  const [now, setNow] = useState(0);
  const audio = useRef<AudioContext | null>(null);
  const left = startedAt === null ? null : Math.max(0, Math.ceil((startedAt + minutes * 60_000 - now) / 1000));
  const running = left !== null && left > 0;

  useEffect(() => {
    if (startedAt === null) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 500);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [startedAt]);

  useEffect(() => {
    if (!running) return;
    let lock: WakeLockSentinel | null = null;
    let active = true;
    const keepAwake = async () => {
      if (document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (active) lock = next;
        else await next.release();
      } catch {
        // 배터리 절약 모드 등에서 거절될 수 있다. 남은 시간은 시작 시각으로 계산하므로 그대로 이어 간다.
      }
    };
    void keepAwake();
    document.addEventListener('visibilitychange', keepAwake);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', keepAwake);
      void lock?.release();
    };
  }, [running]);

  // 새로고침하면 소리 장치가 없어지므로, 다음에 화면을 누를 때 다시 만든다.
  useEffect(() => {
    if (!running || audio.current || !('AudioContext' in window)) return;
    const arm = () => (audio.current ??= new AudioContext());
    document.addEventListener('click', arm, { once: true });
    return () => document.removeEventListener('click', arm);
  }, [running]);

  const counting = useRef(false);
  useEffect(() => {
    // 시각을 읽기 전(now 0)에는 이미 끝난 타이머도 도는 것처럼 보인다.
    if (now === 0) return;
    if (running) counting.current = true;
    if (left !== 0 || !counting.current) return;
    counting.current = false;
    navigator.vibrate?.([300, 150, 300]);
    if (audio.current) beep(audio.current);
    audio.current = null;
  }, [left, running, now]);

  return (
    <div className="timer">
      {left === null ? (
        <button
          type="button"
          className="button quiet"
          onClick={() => {
            if ('AudioContext' in window) audio.current = new AudioContext();
            setNow(Date.now());
            onChange(Date.now());
          }}
        >
          <AlarmClock size={18} aria-hidden="true" />
          {minutes}분 재기
        </button>
      ) : (
        <p role="timer" className="timer-left">
          {left > 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : `${minutes}분 지났어요`}
        </p>
      )}
      {running && (
        <button type="button" className="link" onClick={() => onChange(null)}>
          그만 재기
        </button>
      )}
      {/* 낭독기가 읽도록 시간이 끝나기 전부터 있어야 한다. */}
      <p role="status">{left === 0 ? '이제 답해 주세요.' : ''}</p>
    </div>
  );
}
