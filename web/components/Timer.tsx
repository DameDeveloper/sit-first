'use client';

import { AlarmClock } from 'lucide-react';
import { useEffect, useState, type RefObject } from 'react';

interface TimerProps {
  minutes: number;
  startedAt: number | null;
  audio: RefObject<AudioContext | null>;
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

/** 재는 동안 화면을 켜 두고, 시간이 되면 소리와 진동으로 알린다. 이미 지난 시각이면 울리지 않는다. */
export function Alarm({ endsAt, audio }: { endsAt: number; audio: RefObject<AudioContext | null> }) {
  useEffect(() => {
    if (Date.now() >= endsAt) return;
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
    // 새로고침하면 소리 장치가 없어지므로, 다음에 화면을 누를 때 다시 만든다.
    const arm = () => {
      if ('AudioContext' in window) audio.current ??= new AudioContext();
    };
    const stop = () => {
      active = false;
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
      document.removeEventListener('visibilitychange', keepAwake);
      document.removeEventListener('click', arm);
      void lock?.release();
    };
    const tick = () => {
      if (Date.now() < endsAt) return;
      stop();
      navigator.vibrate?.([300, 150, 300]);
      if (audio.current) beep(audio.current);
      audio.current = null;
    };
    const id = setInterval(tick, 500);
    document.addEventListener('visibilitychange', tick);
    document.addEventListener('visibilitychange', keepAwake);
    document.addEventListener('click', arm);
    void keepAwake();
    return stop;
  }, [endsAt, audio]);
  return null;
}

export function Timer({ minutes, startedAt, audio, onChange }: TimerProps) {
  const [now, setNow] = useState(0);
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
