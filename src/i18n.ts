import type { Lang } from './core';

const ko = {
  start: '시작', pause: '일시정지', reset: '초기화', toStopwatch: '스톱워치로 전환', toCountdown: '카운트다운으로 전환',
  complete: '목표 완료', goals: '오늘 목표', log: '오늘 기록', settings: '설정', close: '닫기', quit: '앱 끄기',
  editTime: '눌러서 시간 바꾸기', minutes: '분', minutesLabel: '시간(분)', openGoals: '목표 화면 열기',
  done: '완료', running: '진행 중', paused: '일시정지', startGoal: '이 목표로 타이머 시작', remove: '목표 삭제',
  rename: '눌러서 고치기 (11자까지)', reorder: '끌어서 순서 바꾸기', showTimer: '타이머 보이기',
  hide: '숨기기 (트레이 아이콘에 남아요)',
  noGoals: '아직 목표가 없어요. 적지 않고 바로 시작해도 됩니다.', newGoal: '새 목표 (11자까지)', add: '추가',
  freeStart: '목표 없이 시작', less: '5분 줄이기', more: '5분 늘리기',
  total: '오늘 합계', noLog: '1분 넘게 집중하면 여기에 기록됩니다.', noGoalName: '목표 없음',
  font: '시간 글꼴', fontLcd: '전자 숫자', fontBubble: '통통 숫자', size: '크기', sizeS: '작게', sizeM: '보통', sizeL: '크게',
  goalLine: '목표 줄', on: '켜기', off: '끄기', goalPos: '목표 위치', bottom: '아랫줄', top: '윗줄',
  color: '색상', custom: '직접 선택', hex: '색상 코드', palette: '색상 팔레트', alpha: '투명도', language: '언어',
  white: '흰색', black: '검정', pink: '분홍', yellow: '노랑', sky: '하늘',
};

const en: typeof ko = {
  start: 'Start', pause: 'Pause', reset: 'Reset', toStopwatch: 'Switch to stopwatch', toCountdown: 'Switch to countdown',
  complete: 'Complete goal', goals: "Today's goals", log: "Today's log", settings: 'Settings', close: 'Close', quit: 'Quit',
  editTime: 'Click to change time', minutes: 'min', minutesLabel: 'Minutes', openGoals: 'Open goals',
  done: 'Done', running: 'Running', paused: 'Paused', startGoal: 'Start timer for this goal', remove: 'Delete goal',
  rename: 'Click to edit', reorder: 'Drag to reorder', showTimer: 'Show timer',
  hide: 'Hide to tray',
  noGoals: 'No goals yet. You can start without one.', newGoal: 'New goal (short)', add: 'Add',
  freeStart: 'Start without goal', less: '5 minutes less', more: '5 minutes more',
  total: 'Total today', noLog: 'Focus for a minute or more to see it here.', noGoalName: 'No goal',
  font: 'Digits', fontLcd: 'LCD', fontBubble: 'Round', size: 'Size', sizeS: 'Small', sizeM: 'Medium', sizeL: 'Large',
  goalLine: 'Goal line', on: 'On', off: 'Off', goalPos: 'Goal position', bottom: 'Below', top: 'Above',
  color: 'Color', custom: 'Custom', hex: 'Color code', palette: 'Color palette', alpha: 'Opacity', language: 'Language',
  white: 'White', black: 'Black', pink: 'Pink', yellow: 'Yellow', sky: 'Sky',
};

export type Strings = typeof ko;
export const strings = (lang: Lang): Strings => (lang === 'en' ? en : ko);
export const systemLang = (): Lang => (navigator.language.toLowerCase().startsWith('ko') ? 'ko' : 'en');

export function duration(ms: number, lang: Lang): string {
  const m = Math.floor(ms / 60_000);
  const h = Math.floor(m / 60);
  if (lang === 'en') return h ? `${h}h ${m % 60}m` : `${m}m`;
  return h ? `${h}시간 ${m % 60}분` : `${m}분`;
}
