'use client';

import { AlarmClock } from 'lucide-react';
import { useEffect, useState, type RefObject } from 'react';
import { BRAND } from '@/lib/meta';

interface TimerProps {
  minutes: number;
  startedAt: number | null;
  audio: RefObject<AudioContext | null>;
  onChange: (startedAt: number | null) => void;
}

/** 두 음을 1초 간격으로 세 번 울린다. 작은 스피커에서도 들리게 높고 배음이 있는 소리를 쓴다. */
function chime(context: AudioContext) {
  for (const round of [0, 1, 2]) {
    for (const [pitch, delay, length] of [[988, 0, 0.22], [1319, 0.22, 0.6]] as const) {
      const tone = context.createOscillator();
      const volume = context.createGain();
      const at = context.currentTime + round + delay;
      tone.type = 'triangle';
      tone.frequency.value = pitch;
      volume.gain.setValueAtTime(0.9, at);
      volume.gain.setValueAtTime(0.9, at + length / 2);
      volume.gain.exponentialRampToValueAtTime(0.001, at + length);
      tone.connect(volume).connect(context.destination);
      tone.start(at);
      tone.stop(at + length);
    }
  }
}

interface AlarmProps {
  endsAt: number;
  minutes: number;
  audio: RefObject<AudioContext | null>;
  /** 테스트 화면을 여는 주소. 이미 열려 있으면 null */
  href: string | null;
}

/** 재는 동안 화면을 켜 두고, 시간이 되면 소리와 진동, 탭 제목으로 알린다. 이미 지난 시각이면 울리지 않는다. */
export function Alarm({ endsAt, minutes, audio, href }: AlarmProps) {
  const [rang, setRang] = useState(false);

  // 다른 탭을 보고 있어도 어느 탭에서 난 소리인지 찾을 수 있게 한다.
  useEffect(() => {
    if (!rang) return;
    const before = document.title;
    const now = `${minutes}분 지났어요 | ${BRAND}`;
    document.title = now;
    return () => {
      if (document.title === now) document.title = before;
    };
  }, [rang, minutes]);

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
      // 세기는 정할 수 없어 길이로 알린다. 소리와 같이 1초 간격으로 세 번이다.
      navigator.vibrate?.([800, 200, 800, 200, 800]);
      if (audio.current) chime(audio.current);
      audio.current = null;
      setRang(true);
    };
    const id = setInterval(tick, 500);
    document.addEventListener('visibilitychange', tick);
    document.addEventListener('visibilitychange', keepAwake);
    document.addEventListener('click', arm);
    void keepAwake();
    return stop;
  }, [endsAt, audio]);

  if (!rang || href === null) return null;
  return (
    <div className="rang" role="alert">
      <p>{minutes}분 지났어요. 이제 답해 주세요.</p>
      <a href={href} className="button">
        답하기
      </a>
    </div>
  );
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
      <p role="status">{running ? '화면을 켜 두면 소리로 알려 드려요.' : left === 0 ? '이제 답해 주세요.' : ''}</p>
    </div>
  );
}
