import '@fontsource/jua';
import '@fontsource/fredoka/600.css';
import './styles.css';
import { Action, State, display, reduce, restore, tick } from './core';
import { strings, systemLang } from './i18n';
import { Edge, PanelView, inBrowser, platform } from './platform';
import { SIZES, inkFor, rgba } from './theme';
import { IconName, h, icon, lcd } from './ui';

const root = document.getElementById('app')!;
let state: State;
let edge: Edge = 'top';
let hover = false;
let editing = false;
let dragging = false;
let lastSaved = 0;
let lastShared = '';
let trayLang = '';
let rang = false;
let lastSize = '';
let painted: Record<string, string> = {};

function button(name: IconName, onclick: () => void) {
  return h('button', { type: 'button', class: 'icon', onclick, 'data-icon': name });
}

const toggleBtn = button('play', () => dispatch({ type: 'toggle' }));
const resetBtn = button('reset', () => dispatch({ type: 'reset' }));
const modeBtn = button('stopwatch', () => dispatch({ type: 'switchMode' }));
const completeBtn = button('check', () => {
  dispatch({ type: 'completeGoal' });
  void openPanel('goals');
});
const listBtn = button('list', () => void openPanel('goals'));
const gearBtn = button('gear', () => void openPanel('settings'));
const closeBtn = button('close', () => void hideTimer());

const goalTop = h('button', { type: 'button', class: 'goal', onclick: () => void openPanel('goals') });
const goalBottom = h('button', { type: 'button', class: 'goal', onclick: () => void openPanel('goals') });
const time = h('button', { type: 'button', class: 'time', onclick: onTimeClick });
const minuteInput = h('input', { type: 'text', inputMode: 'numeric', maxLength: 2, class: 'minute-input' });
const minuteUnit = h('span', {});
const editor = h('form', { class: 'editor', onsubmit: (e: Event) => { e.preventDefault(); finishEdit(true); } }, minuteInput, minuteUnit);
const left = h('div', { class: 'btns' }, toggleBtn, resetBtn, modeBtn, completeBtn);
const right = h('div', { class: 'btns' }, listBtn, gearBtn, closeBtn);
const mid = h('div', { class: 'mid' }, goalTop, time, editor, goalBottom);
const widget = h('div', { class: 'ft' }, left, mid, right);
root.append(widget);

minuteInput.addEventListener('keydown', (e) => e.key === 'Escape' && finishEdit(false));
minuteInput.addEventListener('blur', () => finishEdit(true));

function setIcon(el: HTMLElement, name: IconName, label: string, size: number) {
  const key = `${name}:${size}:${label}`;
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  el.innerHTML = icon(name, size - 9);
  el.title = label;
  el.setAttribute('aria-label', label);
}

/** 값이 바뀐 곳만 다시 그린다. */
function paint(el: HTMLElement, key: string, value: string) {
  if (painted[key] === value) return;
  painted[key] = value;
  el.innerHTML = value;
}

function render() {
  const { settings, timer, goals } = state;
  const t = strings(settings.lang);
  const size = SIZES[settings.size];
  const view = display(timer);
  const goal = goals.find((g) => g.id === timer.goalId);
  const showGoal = settings.goalShow && !!goal;

  document.documentElement.lang = settings.lang;
  widget.className = `ft edge-${edge}${hover ? ' hover' : ''}`;
  widget.style.setProperty('--bg', rgba(settings.color, settings.alpha));
  widget.style.setProperty('--edge', rgba('#FFFFFF', settings.alpha));
  widget.style.setProperty('--ink', inkFor(settings.color));
  widget.style.setProperty('--btn', `${size.btn}px`);
  widget.style.width = hover ? 'max-content' : `${size.width}px`;
  widget.style.height = `${showGoal ? size.h2 : size.h1}px`;
  mid.style.width = `${size.width - 6}px`;

  goalTop.hidden = !(showGoal && settings.goalPos === 'top');
  goalBottom.hidden = !(showGoal && settings.goalPos === 'bottom');
  for (const el of [goalTop, goalBottom]) {
    el.textContent = goal?.name ?? '';
    el.style.fontSize = `${size.goal}px`;
    el.title = t.openGoals;
  }

  time.hidden = editing;
  editor.hidden = !editing;
  time.classList.toggle('blink', view.blink);
  time.classList.toggle('bubble', settings.font === 'bubble');
  time.title = view.blink || timer.running ? '' : t.editTime;
  time.setAttribute('aria-label', view.text);
  if (settings.font === 'lcd') {
    paint(time, 'time', lcd(view.text, size.digit));
  } else {
    time.style.fontSize = `${size.bubble}px`;
    paint(time, 'time', view.text);
  }
  time.style.lineHeight = `${size.digit}px`;
  minuteInput.style.fontSize = `${size.bubble - 4}px`;
  minuteUnit.textContent = t.minutes;

  const untouched = !timer.running && timer.elapsedMs === 0;
  setIcon(toggleBtn, timer.running ? 'pause' : 'play', timer.running ? t.pause : t.start, size.btn);
  setIcon(resetBtn, 'reset', t.reset, size.btn);
  setIcon(modeBtn, timer.mode === 'down' ? 'stopwatch' : 'countdown', timer.mode === 'down' ? t.toStopwatch : t.toCountdown, size.btn);
  setIcon(completeBtn, 'check', t.complete, size.btn);
  setIcon(listBtn, 'list', t.goals, size.btn);
  setIcon(gearBtn, 'gear', t.settings, size.btn);
  setIcon(closeBtn, 'close', t.hide, size.btn);
  resetBtn.disabled = untouched;
  completeBtn.hidden = !goal;

  if (trayLang !== settings.lang) {
    trayLang = settings.lang;
    void platform.setTray({ show: t.showTimer, goals: t.goals, settings: t.settings, quit: t.quit });
  }

  // 숨겨 둔 동안 시간이 다 되면 깜빡임이 보이도록 다시 띄운다.
  if (view.blink && !rang) void platform.showTimer();
  rang = view.blink;

  void fit();
}

/** 창 크기를 위젯 크기에 맞추고 가장자리에 다시 붙인다. */
async function fit() {
  const width = Math.ceil(widget.offsetWidth);
  const height = Math.ceil(widget.offsetHeight);
  const key = `${width}x${height}`;
  if (key === lastSize) return;
  lastSize = key;
  edge = await platform.fitWidget(width, height);
}

/** 목표 창이 알아야 할 값이 바뀌었을 때만 보낸다. */
function share(force = false) {
  const { timer, ...rest } = state;
  const key = JSON.stringify([rest, timer.goalId, timer.running, Math.floor(timer.sessionMs / 60_000)]);
  if (!force && key === lastShared) return;
  lastShared = key;
  void platform.send('ft:state', state);
}

function save() {
  lastSaved = Date.now();
  return platform.save(JSON.stringify(state)).catch((e) => console.error('save failed', e));
}

function dispatch(action: Action) {
  state = reduce(state, action, Date.now());
  render();
  share();
  void save();
  if (action.type === 'startGoal' || action.type === 'startFree') void platform.showTimer();
}

function onTick() {
  const wasRunning = state.timer.running;
  const day = state.day;
  state = tick(state, Date.now());
  render();
  share();
  const changed = state.day !== day || wasRunning !== state.timer.running;
  if (changed || (state.timer.running && Date.now() - lastSaved > 5000)) void save();
}

function onTimeClick() {
  if (display(state.timer).blink) return dispatch({ type: 'ack' });
  if (state.timer.running) return;
  editing = true;
  const goal = state.goals.find((g) => g.id === state.timer.goalId);
  minuteInput.value = String(goal?.min ?? state.freeMin);
  render();
  minuteInput.focus();
  minuteInput.select();
}

function finishEdit(apply: boolean) {
  if (!editing) return;
  editing = false;
  const value = Number(minuteInput.value);
  if (apply && value >= 1) dispatch({ type: 'setTime', min: value });
  else render();
}

async function openPanel(view: PanelView) {
  setHover(false);
  await platform.send('ft:view', view);
  share(true);
  await platform.showPanel();
}

/** × 는 앱을 끄지 않고 숨긴다. 시간은 계속 가고, 끄기는 트레이 메뉴에서 한다. */
async function hideTimer() {
  finishEdit(false);
  setHover(false);
  await platform.hideTimer();
}

async function quit() {
  state = reduce(state, { type: 'reset' }, Date.now());
  await save();
  await platform.quit();
}

// ---- 마우스를 올리면 버튼이 옆으로 펼쳐진다
function setHover(value: boolean) {
  if (hover === value) return;
  hover = value;
  if (!value && !editing) (document.activeElement as HTMLElement | null)?.blur();
  render();
}
widget.addEventListener('pointerenter', () => !dragging && setHover(true));
widget.addEventListener('pointerleave', () => !dragging && setHover(false));
widget.addEventListener('focusin', (e) => (e.target as HTMLElement).matches(':focus-visible') && !editing && setHover(true));

// ---- 끌어서 옮기기: 끄는 동안에도 항상 가장자리에 붙어 있다
let press: { x: number; y: number; id: number } | null = null;
let moving = false;
let swallowClick = false;

widget.addEventListener('pointerdown', (e) => {
  swallowClick = false;
  if (e.button !== 0 || (e.target as Element).closest('.icon, input')) return;
  press = { x: e.screenX, y: e.screenY, id: e.pointerId };
});
window.addEventListener('pointermove', async (e) => {
  if (!press) return;
  if (!dragging) {
    if (Math.hypot(e.screenX - press.x, e.screenY - press.y) < 5) return;
    dragging = true;
    swallowClick = true;
    widget.setPointerCapture(press.id);
    setHover(false);
  }
  if (moving) return;
  moving = true;
  try {
    const next = await platform.dragWidget();
    if (next !== edge) {
      edge = next;
      render();
    }
  } finally {
    moving = false;
  }
});
const release = () => {
  press = null;
  dragging = false;
};
window.addEventListener('pointerup', release);
window.addEventListener('pointercancel', release);
widget.addEventListener('click', (e) => swallowClick && (e.stopPropagation(), e.preventDefault()), true);
window.addEventListener('contextmenu', (e) => e.preventDefault());

async function main() {
  state = restore(await platform.load(), Date.now(), systemLang());
  await platform.on<Action>('ft:action', dispatch);
  await platform.on('ft:hello', () => share(true));
  await platform.on<PanelView | 'quit'>('ft:tray', (item) => void (item === 'quit' ? quit() : openPanel(item)));
  await platform.onCloseRequested(() => void hideTimer());
  // 숨은 창은 setInterval 이 느려질 수 있어 앱이 보내는 신호로도 시간을 센다.
  await platform.on('ft:beat', onTick);
  if (inBrowser) {
    const frame = h('iframe', { id: 'panel-frame', src: '/panel.html', hidden: true, title: 'panel' });
    document.body.append(frame);
  }
  await document.fonts.ready;
  render();
  share(true);
  setInterval(onTick, 200);
}

void main();
