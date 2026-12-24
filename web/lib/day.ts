/** 2026-12-20 → 12월 20일 */
export function formatDay(day: string): string {
  const [, month, date] = day.split('-');
  return `${Number(month)}월 ${Number(date)}일`;
}

/** 측정 주가 시작한 지 며칠 지났는지. 측정 주는 한국 시간 일요일에 시작한다. */
export function daysSince(day: string, now: number): number {
  return (now - Date.parse(`${day}T00:00:00+09:00`)) / 86_400_000;
}
