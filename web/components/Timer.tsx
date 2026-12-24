'use client';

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

  useEffect(() => {
    if (left === 0 && audio.current) {
      beep(audio.current);
      audio.current = null;
    }
  }, [left]);

  if (left === null) {
    return (
      <button
        type="button"
        className="button quiet"
        onClick={() => {
          if ('AudioContext' in window) audio.current = new AudioContext();
          setNow(Date.now());
          onChange(Date.now());
        }}
      >
        {minutes}분 재기
      </button>
    );
  }
  return (
    <div className="timer">
      <p role="timer" className="timer-left">
        {left > 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : `${minutes}분 지났어요`}
      </p>
      {left > 0 && (
        <button type="button" className="link" onClick={() => onChange(null)}>
          그만 재기
        </button>
      )}
    </div>
  );
}
