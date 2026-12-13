import '@fontsource/jua';
import './styles.css';
import { Action, Goal, Settings, State, fitGoal, goalUnits, stepMin, todayLog, GOAL_UNITS } from './core';
import { duration, strings, Strings } from './i18n';
import { PanelView, platform } from './platform';
import { PRESETS, inkFor, luminance } from './theme';
import { h, icon } from './ui';

const root = document.getElementById('app')!;
let state: State | null = null;
let view: PanelView = 'goals';
let built = '';
/** 화면 종류별로 상태를 반영하는 함수 */
let update: (s: State) => void = () => {};

const act = (action: Action) => void platform.send('ft:action', action);
const hide = () => void platform.hidePanel();

/** 목록이 바뀌었을 때만 다시 만든다. */
function keyed(container: HTMLElement) {
  let last = '';
  return (signature: string, build: () => Node[]) => {
    if (signature === last) return;
    last = signature;
    container.replaceChildren(...build());
  };
}

/** 글자 수를 제한한다. 한글 조합 중에는 자르지 않는다. */
function limited(input: HTMLInputElement, after: () => void = () => {}) {
  const limit = () => {
    input.value = fitGoal(input.value);
    after();
  };
  input.addEventListener('input', (e) => !(e as InputEvent).isComposing && limit());
  input.addEventListener('compositionend', limit);
}

interface Row { el: HTMLDivElement; update(goal: Goal, s: State): void }

/** 목표 한 줄. 입력 중에 다시 만들지 않고 값만 바꾼다. */
function goalRow(id: number, t: Strings): Row {
  let saved = '';
  const check = h('input', { type: 'checkbox', class: 'box', 'aria-label': t.done, onchange: () => act({ type: 'checkGoal', id }) });
  const name = h('input', { type: 'text', class: 'name', title: t.rename, 'aria-label': t.rename, autocomplete: 'off', spellcheck: false });
  limited(name);
  name.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) name.blur();
    if (e.key === 'Escape') {
      e.stopPropagation(); // 창은 닫지 않고 고치던 것만 되돌린다.
      name.value = saved;
      name.blur();
    }
  });
  name.addEventListener('change', () => {
    if (name.value.trim()) act({ type: 'renameGoal', id, name: name.value });
    else name.value = saved;
  });
  const badge = h('span', { class: 'badge' });
  const min = h('input', {
    type: 'number', min: '1', max: '99', class: 'field min', 'aria-label': t.minutesLabel,
    onchange: () => act({ type: 'setGoalMin', id, min: Number(min.value) }),
  });
  const el = h(
    'div',
    { class: 'row goal-row' },
    h('span', { class: 'grip', title: t.reorder, 'aria-hidden': 'true' }, '⠿'),
    check,
    name,
    badge,
    min,
    h('span', { class: 'unit' }, t.minutes),
    h('button', {
      type: 'button', class: 'go', title: t.startGoal, 'aria-label': t.startGoal,
      innerHTML: icon('play', 12),
      onclick: () => { act({ type: 'startGoal', id }); hide(); },
    }),
    h('button', { type: 'button', class: 'del', title: t.remove, 'aria-label': t.remove, onclick: () => act({ type: 'removeGoal', id }) }, '×'),
  );
  el.dataset.id = String(id);

  return {
    el,
    update(goal, s) {
      const active = goal.id === s.timer.goalId;
      el.classList.toggle('done', goal.done);
      el.classList.toggle('active', active);
      check.checked = goal.done;
      saved = goal.name;
      if (document.activeElement !== name) name.value = goal.name;
      if (document.activeElement !== min) min.value = String(goal.min);
      badge.hidden = !active;
      badge.textContent = s.timer.running ? t.running : t.paused;
    },
  };
}

/** 줄을 잡고 위아래로 끌어 순서를 바꾼다. 움직이지 않고 떼면 이름 수정이다. */
function sortable(list: HTMLElement) {
  let press: { row: HTMLElement; target: Element; y: number } | null = null;
  let dragging = false;
  const move = (e: MouseEvent) => {
    if (!press) return;
    if (!dragging && Math.abs(e.clientY - press.y) < 5) return;
    dragging = true;
    press.row.classList.add('dragging');
    const others = [...list.querySelectorAll<HTMLElement>('.goal-row:not(.done)')].filter((r) => r !== press!.row);
    const before = others.find((r) => {
      const box = r.getBoundingClientRect();
      return e.clientY < box.top + box.height / 2;
    });
    const after = others[others.length - 1];
    const next = before ?? (after ? after.nextElementSibling : null);
    if (others.length && next !== press.row && press.row.nextElementSibling !== next) list.insertBefore(press.row, next);
  };
  const up = () => {
    window.removeEventListener('mousemove', move);
    window.removeEventListener('mouseup', up);
    if (!press) return;
    const { row, target } = press;
    press = null;
    row.classList.remove('dragging');
    if (dragging) {
      dragging = false;
      const ids = [...list.querySelectorAll<HTMLElement>('.goal-row:not(.done)')].map((r) => Number(r.dataset.id));
      act({ type: 'reorderGoals', ids });
    } else if (target instanceof HTMLInputElement) {
      target.focus();
      target.setSelectionRange(target.value.length, target.value.length);
    }
  };
  list.addEventListener('mousedown', (e) => {
    const target = e.target as Element;
    const row = target.closest<HTMLElement>('.goal-row:not(.done)');
    // 버튼·체크박스·분 입력, 그리고 이미 고치고 있는 이름 칸은 원래대로 동작한다.
    if (!row || e.button !== 0 || target.closest('button, .box, .min') || target === document.activeElement) return;
    e.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur();
    press = { row, target, y: e.clientY };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  });
  return () => dragging;
}

function goalsView(t: Strings) {
  const rows = h('div', { class: 'rows' });
  const made = new Map<number, Row>();
  const empty = h('p', { class: 'empty' }, t.noGoals);
  const isDragging = sortable(rows);

  const input = h('input', { type: 'text', class: 'field grow', placeholder: t.newGoal, 'aria-label': t.newGoal, autocomplete: 'off' });
  const count = h('span', { class: 'count' }, `0/${GOAL_UNITS}`);
  const recount = () => (count.textContent = `${goalUnits(input.value)}/${GOAL_UNITS}`);
  limited(input, recount);
  const form = h(
    'form',
    {
      class: 'add',
      onsubmit: (e: Event) => {
        e.preventDefault();
        if (!input.value.trim()) return;
        act({ type: 'addGoal', name: input.value });
        input.value = '';
        recount();
      },
    },
    input,
    count,
    h('button', { type: 'submit', class: 'pill' }, t.add),
  );

  const freeInput = h('input', {
    type: 'number', min: '1', max: '99', class: 'field min', 'aria-label': t.minutesLabel,
    onchange: () => act({ type: 'setFreeMin', min: Number(freeInput.value) }),
  });
  const step = (dir: 1 | -1) => () => state && act({ type: 'setFreeMin', min: stepMin(state.freeMin, dir) });
  const free = h(
    'div',
    { class: 'row free' },
    h('span', { class: 'name' }, t.freeStart),
    h('button', { type: 'button', class: 'step', 'aria-label': t.less, onclick: step(-1) }, '−'),
    freeInput,
    h('span', { class: 'unit' }, t.minutes),
    h('button', { type: 'button', class: 'step', 'aria-label': t.more, onclick: step(1) }, '+'),
    h('button', { type: 'button', class: 'pill primary', onclick: () => { act({ type: 'startFree' }); hide(); } }, t.start),
  );

  update = (s) => {
    if (document.activeElement !== freeInput) freeInput.value = String(s.freeMin);
    if (isDragging()) return;
    const goals = [...s.goals].sort((a, b) => Number(a.done) - Number(b.done));
    for (const [id, row] of made) {
      if (goals.some((g) => g.id === id)) continue;
      row.el.remove();
      made.delete(id);
    }
    if (goals.length === 0) rows.append(empty);
    else empty.remove();
    goals.forEach((goal, i) => {
      let row = made.get(goal.id);
      if (!row) made.set(goal.id, (row = goalRow(goal.id, t)));
      row.update(goal, s);
      // 자리가 다를 때만 옮긴다(입력 중인 칸의 커서가 풀리지 않게).
      if (rows.children[i] !== row.el) rows.insertBefore(row.el, rows.children[i] ?? null);
    });
  };
  return [rows, form, free];
}

function logView(t: Strings) {
  const box = h('div', { class: 'log' });
  const fill = keyed(box);
  update = (s) => {
    const { rows, totalMs } = todayLog(s);
    const lang = s.settings.lang;
    const max = Math.max(1, ...rows.map((r) => r.ms));
    fill(JSON.stringify(rows.map((r) => [r.name, Math.floor(r.ms / 60_000)])), () => [
      h('div', { class: 'total' }, h('span', {}, t.total), h('strong', {}, duration(totalMs, lang))),
      ...(rows.length === 0 ? [h('p', { class: 'empty' }, t.noLog)] : []),
      ...rows.map((r) =>
        h(
          'div',
          { class: 'entry' },
          h('div', {}, h('span', {}, r.name ?? t.noGoalName), h('strong', {}, duration(r.ms, lang))),
          h('div', { class: 'bar' }, h('div', { style: `width: ${Math.round((r.ms / max) * 100)}%` })),
        ),
      ),
    ]);
  };
  return [box];
}

function settingsView(t: Strings) {
  const patch = (p: Partial<Settings>) => act({ type: 'settings', patch: p });
  const marks: ((s: Settings) => void)[] = [];
  const choice = <K extends keyof Settings>(key: K, value: Settings[K], label: string) => {
    const el = h('button', { type: 'button', class: 'opt', onclick: () => patch({ [key]: value }) }, label);
    marks.push((s) => el.setAttribute('aria-pressed', String(s[key] === value)));
    return el;
  };
  const line = (label: string, ...content: HTMLElement[]) =>
    h('div', { class: 'setting' }, h('div', { class: 'label' }, label), h('div', { class: 'options' }, ...content));

  const swatches = PRESETS.map((p) => {
    const el = h('button', { type: 'button', class: 'swatch', title: t[p.key], 'aria-label': t[p.key], style: `background: ${p.bg}`, onclick: () => patch({ color: p.bg }) });
    marks.push((s) => el.setAttribute('aria-pressed', String(s.color === p.bg)));
    return el;
  });
  const hex = h('input', { type: 'text', class: 'field hex', maxLength: 7, placeholder: '#RRGGBB', 'aria-label': t.hex });
  hex.addEventListener('input', () => {
    const value = hex.value.startsWith('#') ? hex.value : `#${hex.value}`;
    if (/^#[0-9a-fA-F]{6}$/.test(value)) patch({ color: value });
  });
  const picker = h('input', { type: 'color', class: 'picker', 'aria-label': t.palette, oninput: () => patch({ color: picker.value }) });
  const alpha = h('input', { type: 'range', min: '40', max: '100', 'aria-label': t.alpha, oninput: () => patch({ alpha: Number(alpha.value) }) });
  const alphaText = h('span', { class: 'count' });

  const body = h(
    'div',
    { class: 'settings' },
    line(t.font, choice('font', 'lcd', t.fontLcd), choice('font', 'bubble', t.fontBubble)),
    line(t.size, choice('size', 's', t.sizeS), choice('size', 'm', t.sizeM), choice('size', 'l', t.sizeL)),
    line(t.goalLine, choice('goalShow', true, t.on), choice('goalShow', false, t.off)),
    line(t.goalPos, choice('goalPos', 'bottom', t.bottom), choice('goalPos', 'top', t.top)),
    line(t.color, ...swatches),
    line(t.custom, hex, picker),
    line(t.alpha, alpha, alphaText),
    line(t.language, choice('lang', 'ko', '한국어'), choice('lang', 'en', 'English')),
  );

  update = ({ settings }) => {
    marks.forEach((mark) => mark(settings));
    if (document.activeElement !== hex) hex.value = settings.color;
    if (document.activeElement !== picker) picker.value = settings.color.toLowerCase();
    if (document.activeElement !== alpha) alpha.value = String(settings.alpha);
    alphaText.textContent = `${settings.alpha}%`;
  };
  return [body];
}

function render() {
  if (!state) return;
  const lang = state.settings.lang;
  const t = strings(lang);
  const key = `${view}:${lang}`;
  if (key !== built) {
    built = key;
    document.documentElement.lang = lang;
    const tab = (name: PanelView, label: string) =>
      h('button', { type: 'button', class: 'pill', 'aria-pressed': String(view === name), onclick: () => { view = name; render(); } }, label);
    const tabs = view === 'settings' ? [h('h1', {}, t.settings)] : [tab('goals', t.goals), tab('log', t.log)];
    const body = view === 'goals' ? goalsView(t) : view === 'log' ? logView(t) : settingsView(t);
    root.replaceChildren(
      h(
        'div',
        { class: 'card' },
        h('header', { 'data-tauri-drag-region': '' }, ...tabs, h('span', { class: 'spacer', 'data-tauri-drag-region': '' }), h('button', { type: 'button', class: 'del always', 'aria-label': t.close, title: t.close, onclick: hide }, '×')),
        ...body,
      ),
    );
  }
  applyTheme(state.settings.color);
  update(state);
}

/** 창도 타이머와 같은 테마 색을 쓴다. 읽기 쉽도록 투명도는 적용하지 않는다. */
function applyTheme(color: string) {
  const style = document.documentElement.style;
  style.setProperty('--bg', color);
  style.setProperty('--ink', inkFor(color));
  // color-scheme을 문서 전체에 주면 둥근 모서리 뒤가 칠해지므로 CSS에서 창 안에만 적용한다.
  document.documentElement.dataset.scheme = luminance(color) > 0.18 ? 'light' : 'dark';
}

new ResizeObserver(() => {
  const card = root.firstElementChild as HTMLElement | null;
  if (card) void platform.fitPanel(Math.ceil(card.offsetHeight));
}).observe(root);

window.addEventListener('keydown', (e) => e.key === 'Escape' && hide());
window.addEventListener('contextmenu', (e) => !(e.target as Element).closest('input') && e.preventDefault());

async function main() {
  await platform.on<State>('ft:state', (next) => {
    state = next;
    render();
  });
  await platform.on<PanelView>('ft:view', (next) => {
    view = next;
    render();
  });
  await platform.onCloseRequested(hide);
  await platform.send('ft:hello');
}

void main();
