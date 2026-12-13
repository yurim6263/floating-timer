import { describe, expect, it } from 'vitest';
import { Action, State, display, fitGoal, initialState, reduce, restore, stepMin, tick, todayLog } from '../src/core';

const T0 = new Date(2026, 11, 14, 10, 0, 0).getTime();
const run = (s: State, a: Action, at = T0) => reduce(s, a, at);
/** 1초씩 흘려보낸다 */
function pass(s: State, from: number, seconds: number): State {
  for (let i = 1; i <= seconds; i++) s = tick(s, from + i * 1000);
  return s;
}

describe('타이머', () => {
  it('목표 없이 시작하면 정한 시간에서 줄어든다', () => {
    let s = run(initialState(T0), { type: 'setFreeMin', min: 10 });
    s = run(s, { type: 'startFree' });
    expect(display(s.timer).text).toBe('10:00');
    s = pass(s, T0, 61);
    expect(display(s.timer).text).toBe('08:59');
    expect(s.timer.goalId).toBeNull();
  });

  it('시간이 끝나면 깜빡이고 초과 시간을 센다. 클릭하면 깜빡임만 멈춘다', () => {
    let s = run(run(initialState(T0), { type: 'setFreeMin', min: 1 }), { type: 'startFree' });
    s = pass(s, T0, 60);
    expect(display(s.timer)).toEqual({ text: '00:00', over: true, blink: true });
    s = pass(s, T0 + 60_000, 1);
    expect(display(s.timer).text).toBe('+00:01');
    s = run(s, { type: 'ack' }, T0 + 61_000);
    expect(display(s.timer).blink).toBe(false);
    expect(s.timer.running).toBe(true);
  });

  it('일시정지한 시간은 세지 않는다', () => {
    let s = run(initialState(T0), { type: 'startFree' });
    s = pass(s, T0, 10);
    s = run(s, { type: 'toggle' }, T0 + 10_000);
    s = tick(s, T0 + 50_000);
    expect(s.timer.elapsedMs).toBe(10_000);
  });

  it('PC가 잠들었다 깨면 일시정지한다', () => {
    let s = run(initialState(T0), { type: 'startFree' });
    s = tick(s, T0 + 3_600_000);
    expect(s.timer.running).toBe(false);
    expect(s.timer.elapsedMs).toBe(0);
  });

  it('스톱워치는 0부터 늘어난다', () => {
    let s = run(initialState(T0), { type: 'switchMode' });
    s = run(s, { type: 'toggle' });
    s = pass(s, T0, 75);
    expect(display(s.timer).text).toBe('01:15');
  });

  it('− + 는 5분 단위이고 1~99를 벗어나지 않는다', () => {
    expect(stepMin(25, 1)).toBe(30);
    expect(stepMin(1, 1)).toBe(5);
    expect(stepMin(5, -1)).toBe(1);
    expect(stepMin(97, 1)).toBe(99);
  });
});

describe('목표', () => {
  const withGoal = () => run(initialState(T0), { type: 'addGoal', name: '이력서 초안 작성' });

  it('한글 11자, 영문 약 20자까지만 받는다', () => {
    expect(fitGoal('가나다라마바사아자차카타파')).toBe('가나다라마바사아자차카');
    expect(fitGoal('abcdefghijklmnopqrstuvwxyz')).toHaveLength(20);
  });

  it('목표로 시작하고 완료하면 체크되고 타이머가 처음 상태가 된다', () => {
    let s = run(withGoal(), { type: 'startGoal', id: 1 });
    expect(s.timer.goalId).toBe(1);
    s = pass(s, T0, 120);
    s = run(s, { type: 'completeGoal' }, T0 + 120_000);
    expect(s.goals[0].done).toBe(true);
    expect(s.timer).toMatchObject({ goalId: null, running: false, elapsedMs: 0 });
    expect(todayLog(s).rows).toEqual([{ name: '이력서 초안 작성', ms: 120_000 }]);
  });

  it('1분 미만은 기록하지 않는다', () => {
    let s = run(withGoal(), { type: 'startGoal', id: 1 });
    s = pass(s, T0, 59);
    s = run(s, { type: 'reset' }, T0 + 59_000);
    expect(todayLog(s).totalMs).toBe(0);
  });

  it('지운 목표의 기록에도 이름이 남는다', () => {
    let s = run(withGoal(), { type: 'startGoal', id: 1 });
    s = pass(s, T0, 90);
    s = run(s, { type: 'removeGoal', id: 1 }, T0 + 90_000);
    expect(s.goals).toHaveLength(0);
    expect(todayLog(s).rows[0].name).toBe('이력서 초안 작성');
  });

  it('완료한 목표를 지우면 그 시간이 오늘 합계에서 빠진다', () => {
    let s = run(withGoal(), { type: 'startGoal', id: 1 });
    s = pass(s, T0, 90);
    s = run(s, { type: 'completeGoal' }, T0 + 90_000);
    expect(todayLog(s).totalMs).toBe(90_000);
    s = run(s, { type: 'removeGoal', id: 1 }, T0 + 91_000);
    expect(todayLog(s)).toEqual({ rows: [], totalMs: 0 });
  });

  it('이름을 고치면 오늘 기록의 이름도 바뀐다. 빈 이름은 무시한다', () => {
    let s = run(withGoal(), { type: 'startGoal', id: 1 });
    s = pass(s, T0, 90);
    s = run(s, { type: 'reset' }, T0 + 90_000);
    s = run(s, { type: 'renameGoal', id: 1, name: '이력서 최종본' }, T0 + 91_000);
    s = run(s, { type: 'renameGoal', id: 1, name: '   ' }, T0 + 92_000);
    expect(s.goals[0].name).toBe('이력서 최종본');
    expect(todayLog(s).rows[0].name).toBe('이력서 최종본');
  });

  it('끌어서 정한 순서대로 놓는다', () => {
    let s = run(run(withGoal(), { type: 'addGoal', name: '둘' }), { type: 'addGoal', name: '셋' });
    s = run(s, { type: 'reorderGoals', ids: [3, 1, 2] });
    expect(s.goals.map((g) => g.id)).toEqual([3, 1, 2]);
  });

  it('날짜가 바뀌면 기록을 비우고 미완료 목표만 넘긴다', () => {
    let s = run(withGoal(), { type: 'addGoal', name: '메일 답장' });
    s = run(s, { type: 'checkGoal', id: 2 });
    s = tick(s, T0 + 24 * 3_600_000);
    expect(s.goals.map((g) => g.name)).toEqual(['이력서 초안 작성']);
    expect(s.log).toEqual({});
  });
});

describe('저장', () => {
  it('설정과 목표는 유지하고 타이머는 멈춘 상태로 시작한다. 진행 중이던 시간은 기록한다', () => {
    let s = run(initialState(T0), { type: 'addGoal', name: '자기소개서 수정' });
    s = run(s, { type: 'settings', patch: { color: '#112233', alpha: 10 } });
    s = pass(run(s, { type: 'startGoal', id: 1 }), T0, 180);
    const r = restore(JSON.stringify(s), T0 + 200_000, 'ko');
    expect(r.settings).toMatchObject({ color: '#112233', alpha: 40 });
    expect(r.timer).toMatchObject({ running: false, elapsedMs: 0, goalId: null });
    expect(todayLog(r).totalMs).toBe(180_000);
  });

  it('깨진 파일은 처음 상태로 연다', () => {
    expect(restore('{oops', T0, 'en').settings.lang).toBe('en');
  });
});
