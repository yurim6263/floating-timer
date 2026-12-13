import type { Settings } from './core';

export const PRESETS = [
  { key: 'white', bg: '#FFFFFF', ink: '#1C1E21' },
  { key: 'black', bg: '#15171A', ink: '#F2F4F5' },
  { key: 'pink', bg: '#FFD3E0', ink: '#5A1130' },
  { key: 'yellow', bg: '#FFE9A3', ink: '#3F2E00' },
  { key: 'sky', bg: '#CDE9FF', ink: '#0A2E4D' },
] as const;

/** 배경색 위에서 잘 읽히는 글자색을 고른다. */
export function luminance(color: string): number {
  const n = parseInt(color.slice(1), 16);
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}

export function inkFor(color: string): string {
  const preset = PRESETS.find((p) => p.bg === color.toUpperCase());
  if (preset) return preset.ink;
  return luminance(color) > 0.18 ? '#16181C' : '#FFFFFF';
}

export function rgba(color: string, alpha: number): string {
  const n = parseInt(color.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha / 100})`;
}

export const SIZES: Record<Settings['size'], { width: number; h1: number; h2: number; digit: number; goal: number; bubble: number; btn: number }> = {
  s: { width: 138, h1: 32, h2: 46, digit: 21, goal: 10, bubble: 23, btn: 20 },
  m: { width: 160, h1: 40, h2: 56, digit: 26, goal: 12, bubble: 28, btn: 24 },
  l: { width: 182, h1: 48, h2: 67, digit: 32, goal: 14, bubble: 34, btn: 28 },
};
