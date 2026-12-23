import type { DailyBar } from "./yahoo";

export type LinePoint = { time: string; value: number };

export function sma(bars: DailyBar[], period: number, visibleFrom?: string): LinePoint[] {
  const points: LinePoint[] = [];
  let sum = 0;
  for (let i = 0; i < bars.length; i += 1) {
    sum += bars[i].close;
    if (i >= period) sum -= bars[i - period].close;
    if (i >= period - 1) {
      if (!visibleFrom || bars[i].time >= visibleFrom) {
        points.push({ time: bars[i].time, value: sum / period });
      }
    }
  }
  return points;
}

export function firstSharedDate(series: DailyBar[][]): string | null {
  if (series.length === 0) return null;
  const sets = series.map((bars) => new Set(bars.map((bar) => bar.time)));
  for (const bar of series[0]) {
    if (sets.every((set) => set.has(bar.time))) return bar.time;
  }
  return series[0][0]?.time ?? null;
}

export function indexCloses(bars: DailyBar[], startDate: string): LinePoint[] {
  const start = bars.find((bar) => bar.time >= startDate);
  if (!start || start.close === 0) return [];
  return bars
    .filter((bar) => bar.time >= start.time)
    .map((bar) => ({ time: bar.time, value: (bar.close / start.close) * 100 }));
}
