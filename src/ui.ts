// 작은 DOM 도우미와 아이콘
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> = {},
  ...children: (Node | string | null | false)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value as EventListener);
    else if (key === 'class') el.className = value as string;
    else if (key in el && key !== 'list') (el as any)[key] = value;
    else el.setAttribute(key, String(value));
  }
  el.append(...children.filter((c): c is Node | string => !!c));
  return el;
}

const PATHS = {
  play: '<path d="M7 5l12 7-12 7z"/>',
  pause: '<path d="M7 5h3v14H7zM14 5h3v14h-3z"/>',
  reset: '<path d="M4 12a8 8 0 1 0 3-6.2M7 2v4h4"/>',
  stopwatch: '<circle cx="12" cy="13" r="8"/><path d="M12 13V9M10 2h4"/>',
  countdown: '<path d="M6 3h12M6 21h12M7 3c0 6 10 6 10 9s-10 3-10 9M17 3c0 6-10 6-10 9s10 3 10 9"/>',
  check: '<path d="M5 13l4 4L19 7"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
};
export type IconName = keyof typeof PATHS;

export function icon(name: IconName, size = 15): string {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`;
}

const SEGMENTS: Record<string, string> = {
  '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abfgcd',
};
const POLYGONS: Record<string, string> = {
  a: '8,3 48,3 40,11 16,11', g: '14,50 18,46 38,46 42,50 38,54 18,54', d: '16,89 40,89 48,97 8,97',
  f: '5,6 13,14 13,43 9,47 5,43', b: '51,6 51,43 47,47 43,43 43,14', e: '5,57 9,53 13,57 13,86 5,94', c: '51,57 51,94 43,86 43,57 47,53',
};

/** 전자시계(7세그먼트) 숫자를 SVG로 그린다. */
export function lcd(text: string, height: number): string {
  let x = 0;
  let body = '';
  for (const ch of text) {
    if (ch === ':') {
      body += `<circle cx="${x + 9}" cy="32" r="6"/><circle cx="${x + 9}" cy="70" r="6"/>`;
      x += 26;
    } else if (ch === '+') {
      body += `<path d="M${x + 15} 30h10v15h15v10h-15v15h-10v-15h-15v-10h15z"/>`;
      x += 48;
    } else {
      const on = SEGMENTS[ch] ?? '';
      body += `<g transform="translate(${x} 0)">${Object.entries(POLYGONS)
        .map(([key, points]) => `<polygon points="${points}" opacity="${on.includes(key) ? 1 : 0.1}"/>`)
        .join('')}</g>`;
      x += 62;
    }
  }
  const width = x - 6;
  return `<svg aria-hidden="true" width="${((width * height) / 100).toFixed(1)}" height="${height}" viewBox="0 0 ${width} 100" fill="currentColor">${body}</svg>`;
}
