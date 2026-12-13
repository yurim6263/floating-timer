// 타이머·목표·기록의 상태와 규칙. 화면과 Tauri에 의존하지 않아 테스트할 수 있다.
export type Lang = 'ko' | 'en';
export type Size = 's' | 'm' | 'l';
export type Mode = 'down' | 'up';

export interface Settings {
  font: 'lcd' | 'bubble';
  size: Size;
  goalShow: boolean;
  goalPos: 'bottom' | 'top';
  color: string;
  alpha: number;
  lang: Lang;
}

export interface Goal { id: number; name: string; min: number; done: boolean }
export interface LogEntry { name: string | null; ms: number }

export interface Timer {
  mode: Mode;
  totalMs: number;
  elapsedMs: number;
  /** 아직 기록에 넣지 않은, 이번에 실제로 돌아간 시간 */
  sessionMs: number;
  running: boolean;
  goalId: number | null;
  /** 종료 깜빡임을 사용자가 껐는지 */
  acked: boolean;
  lastTick: number;
}

export interface State {
  version: 1;
  settings: Settings;
  goals: Goal[];
  nextId: number;
  day: string;
  log: Record<string, LogEntry>;
  freeMin: number;
  timer: Timer;
}

export type Action =
  | { type: 'toggle' }
  | { type: 'reset' }
  | { type: 'switchMode' }
  | { type: 'ack' }
  | { type: 'setTime'; min: number }
  | { type: 'startFree' }
  | { type: 'setFreeMin'; min: number }
  | { type: 'startGoal'; id: number }
  | { type: 'completeGoal' }
  | { type: 'checkGoal'; id: number }
  | { type: 'addGoal'; name: string }
  | { type: 'removeGoal'; id: number }
  | { type: 'renameGoal'; id: number; name: string }
  | { type: 'reorderGoals'; ids: number[] }
  | { type: 'setGoalMin'; id: number; min: number }
  | { type: 'settings'; patch: Partial<Settings> };

export const DEFAULT_COLOR = '#FFE9A3';
export const GOAL_UNITS = 11;
/** 한 번의 틱 간격이 이보다 길면 PC가 잠들었던 것으로 보고 일시정지한다. */
export const SLEEP_GAP_MS = 60_000;
/** 이보다 짧게 돌아간 시간은 기록하지 않는다. */
export const MIN_LOG_MS = 60_000;

export function dayKey(now: number): string {
  const d = new Date(now);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function clampMin(value: unknown, fallback = 25): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(99, Math.max(1, n));
}

/** − + 버튼: 5분 단위 */
export function stepMin(min: number, dir: 1 | -1): number {
  if (dir > 0) return clampMin(min < 5 ? 5 : min + 5);
  return clampMin(min - 5);
}

function unitsOf(ch: string): number {
  if (/[A-Z]/.test(ch)) return 0.75;
  return ch.charCodeAt(0) < 128 ? 0.55 : 1;
}

export function goalUnits(text: string): number {
  let sum = 0;
  for (const ch of text) sum += unitsOf(ch);
  return Math.ceil(sum - 0.001);
}

/** 타이머 너비에 맞게 목표 문구를 자른다(한글 11자, 영문 약 20자). */
export function fitGoal(text: string): string {
  let sum = 0;
  let out = '';
  for (const ch of text) {
    sum += unitsOf(ch);
    if (sum > GOAL_UNITS + 0.001) break;
    out += ch;
  }
  return out;
}

export function initialState(now: number, lang: Lang = 'ko'): State {
  return {
    version: 1,
    settings: { font: 'lcd', size: 'm', goalShow: true, goalPos: 'bottom', color: DEFAULT_COLOR, alpha: 100, lang },
    goals: [],
    nextId: 1,
    day: dayKey(now),
    log: {},
    freeMin: 25,
    timer: idleTimer('down', 25 * 60_000, null, now),
  };
}

function idleTimer(mode: Mode, totalMs: number, goalId: number | null, now: number): Timer {
  return { mode, totalMs, elapsedMs: 0, sessionMs: 0, running: false, goalId, acked: false, lastTick: now };
}

/** 이번에 돌아간 시간을 오늘 기록에 더한다. */
function commit(s: State): State {
  const { sessionMs, goalId } = s.timer;
  const timer = { ...s.timer, sessionMs: 0 };
  if (sessionMs < MIN_LOG_MS) return { ...s, timer };
  return { ...s, timer, log: addToLog(s, s.log, goalId, sessionMs) };
}

function addToLog(s: State, log: Record<string, LogEntry>, goalId: number | null, ms: number) {
  const key = goalId === null ? 'none' : String(goalId);
  const name = s.goals.find((g) => g.id === goalId)?.name ?? log[key]?.name ?? null;
  return { ...log, [key]: { name, ms: (log[key]?.ms ?? 0) + ms } };
}

/** 시간을 흘려보낸다. 날짜가 바뀌면 기록을 비우고 완료한 목표를 지운다. */
export function tick(s: State, now: number): State {
  let next = s;
  const gap = now - s.timer.lastTick;
  if (s.timer.running) {
    if (gap > SLEEP_GAP_MS) {
      next = { ...s, timer: { ...s.timer, running: false, lastTick: now } };
    } else if (gap > 0) {
      next = {
        ...s,
        timer: { ...s.timer, elapsedMs: s.timer.elapsedMs + gap, sessionMs: s.timer.sessionMs + gap, lastTick: now },
      };
    }
  }
  const today = dayKey(now);
  if (today !== next.day) {
    const goals = next.goals.filter((g) => !g.done);
    const goalId = goals.some((g) => g.id === next.timer.goalId) ? next.timer.goalId : null;
    next = { ...next, day: today, log: {}, goals, timer: { ...next.timer, sessionMs: 0, goalId } };
  }
  return next;
}

function begin(s: State, goalId: number | null, min: number, now: number): State {
  const c = commit(s);
  return { ...c, timer: { ...idleTimer('down', min * 60_000, goalId, now), running: true } };
}

/** 타이머를 처음 상태로 되돌린다. 카운트다운의 정한 시간은 유지한다. */
function rewind(s: State, now: number, patch: Partial<Timer> = {}): State {
  const c = commit(s);
  return { ...c, timer: { ...idleTimer(c.timer.mode, c.timer.totalMs, c.timer.goalId, now), ...patch } };
}

export function reduce(state: State, action: Action, now: number): State {
  const s = tick(state, now);
  const t = s.timer;
  switch (action.type) {
    case 'toggle':
      return { ...s, timer: { ...t, running: !t.running, lastTick: now } };
    case 'reset':
      return rewind(s, now);
    case 'switchMode':
      return rewind(s, now, { mode: t.mode === 'down' ? 'up' : 'down' });
    case 'ack':
      return { ...s, timer: { ...t, acked: true } };
    case 'setTime': {
      const min = clampMin(action.min, s.freeMin);
      const next = rewind(s, now, { mode: 'down', totalMs: min * 60_000 });
      // 목표가 걸려 있으면 그 목표의 시간을, 아니면 기본 시간을 바꾼다.
      return next.timer.goalId === null
        ? { ...next, freeMin: min }
        : { ...next, goals: next.goals.map((g) => (g.id === next.timer.goalId ? { ...g, min } : g)) };
    }
    case 'setFreeMin': {
      const min = clampMin(action.min, s.freeMin);
      const untouched = t.mode === 'down' && !t.running && t.elapsedMs === 0 && t.goalId === null;
      return { ...s, freeMin: min, timer: untouched ? { ...t, totalMs: min * 60_000 } : t };
    }
    case 'startFree':
      return begin(s, null, s.freeMin, now);
    case 'startGoal': {
      const goal = s.goals.find((g) => g.id === action.id && !g.done);
      return goal ? begin(s, goal.id, goal.min, now) : s;
    }
    case 'completeGoal':
      return t.goalId === null ? s : reduce(s, { type: 'checkGoal', id: t.goalId }, now);
    case 'checkGoal': {
      const active = t.goalId === action.id;
      const base = active ? rewind(s, now, { goalId: null, totalMs: s.freeMin * 60_000 }) : s;
      return { ...base, goals: base.goals.map((g) => (g.id === action.id ? { ...g, done: !g.done } : g)) };
    }
    case 'addGoal': {
      const name = fitGoal(action.name.trim()).trim();
      if (!name) return s;
      return { ...s, goals: [...s.goals, { id: s.nextId, name, min: 25, done: false }], nextId: s.nextId + 1 };
    }
    case 'removeGoal': {
      const active = t.goalId === action.id;
      const base = active ? rewind(s, now, { goalId: null, totalMs: s.freeMin * 60_000 }) : s;
      const goals = base.goals.filter((g) => g.id !== action.id);
      // 완료한 목표를 지우면 그 시간도 오늘 기록과 합계에서 뺀다. 미완료 목표의 시간은 남긴다.
      if (!s.goals.find((g) => g.id === action.id)?.done) return { ...base, goals };
      const log = { ...base.log };
      delete log[String(action.id)];
      return { ...base, goals, log };
    }
    case 'renameGoal': {
      const name = fitGoal(action.name.trim()).trim();
      if (!name || !s.goals.some((g) => g.id === action.id)) return s;
      const key = String(action.id);
      const log = s.log[key] ? { ...s.log, [key]: { ...s.log[key], name } } : s.log;
      return { ...s, log, goals: s.goals.map((g) => (g.id === action.id ? { ...g, name } : g)) };
    }
    case 'reorderGoals': {
      // 받은 순서대로 놓고, 목록에 없는 목표(완료 등)는 원래 순서로 뒤에 둔다.
      const rank = (g: Goal) => {
        const i = action.ids.indexOf(g.id);
        return i < 0 ? action.ids.length : i;
      };
      return { ...s, goals: [...s.goals].sort((a, b) => rank(a) - rank(b)) };
    }
    case 'setGoalMin': {
      const goal = s.goals.find((g) => g.id === action.id);
      if (!goal) return s;
      const min = clampMin(action.min, goal.min);
      return { ...s, goals: s.goals.map((g) => (g.id === action.id ? { ...g, min } : g)) };
    }
    case 'settings':
      return { ...s, settings: sanitizeSettings({ ...s.settings, ...action.patch }, s.settings) };
  }
}

function sanitizeSettings(next: Settings, prev: Settings): Settings {
  const alpha = Math.min(100, Math.max(40, Math.round(Number(next.alpha)) || prev.alpha));
  const color = /^#[0-9a-fA-F]{6}$/.test(next.color) ? next.color.toUpperCase() : prev.color;
  return { ...next, alpha, color };
}

export interface Display { text: string; over: boolean; blink: boolean }

export function display(t: Timer): Display {
  const pad = (n: number) => String(n).padStart(2, '0');
  const fmt = (sec: number) => `${pad(Math.floor(sec / 60))}:${pad(sec % 60)}`;
  if (t.mode === 'up') return { text: fmt(Math.floor(t.elapsedMs / 1000)), over: false, blink: false };
  const remain = t.totalMs - t.elapsedMs;
  if (remain > 0) return { text: fmt(Math.ceil(remain / 1000)), over: false, blink: false };
  const extra = Math.floor(-remain / 1000);
  return { text: (extra > 0 ? '+' : '') + fmt(extra), over: true, blink: !t.acked };
}

/** 오늘 기록(진행 중인 시간 포함) */
export function todayLog(s: State): { rows: { name: string | null; ms: number }[]; totalMs: number } {
  const { sessionMs, goalId } = s.timer;
  const log = sessionMs >= MIN_LOG_MS ? addToLog(s, s.log, goalId, sessionMs) : s.log;
  const rows = Object.values(log).sort((a, b) => b.ms - a.ms);
  return { rows, totalMs: rows.reduce((sum, r) => sum + r.ms, 0) };
}

/** 저장 파일을 읽는다. 앱을 다시 켜면 타이머는 멈춘 처음 상태에서 시작한다. */
export function restore(raw: string | null, now: number, lang: Lang): State {
  const fresh = initialState(now, lang);
  if (!raw) return fresh;
  try {
    const saved = JSON.parse(raw) as Partial<State>;
    if (saved.version !== 1) return fresh;
    const goals = Array.isArray(saved.goals)
      ? saved.goals
          .filter((g): g is Goal => !!g && typeof g.id === 'number' && typeof g.name === 'string')
          .map((g) => ({ id: g.id, name: fitGoal(g.name), min: clampMin(g.min), done: !!g.done }))
      : [];
    const freeMin = clampMin(saved.freeMin);
    let s: State = {
      ...fresh,
      settings: sanitizeSettings({ ...fresh.settings, ...saved.settings }, fresh.settings),
      goals,
      nextId: Math.max(Number(saved.nextId) || 1, ...goals.map((g) => g.id + 1)),
      day: typeof saved.day === 'string' ? saved.day : fresh.day,
      log: saved.log ?? {},
      freeMin,
      timer: idleTimer('down', freeMin * 60_000, null, now),
    };
    // 지난번에 저장되지 못한 진행 시간을 마저 기록한다.
    const left = saved.timer;
    if (left && left.sessionMs >= MIN_LOG_MS) s = { ...s, log: addToLog(s, s.log, left.goalId, left.sessionMs) };
    return tick(s, now);
  } catch {
    return fresh;
  }
}
