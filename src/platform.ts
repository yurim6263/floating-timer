// Tauri 기능을 한곳에 모은다. 브라우저에서 열면(개발·확인용) 같은 동작을 흉내 낸다.
import { invoke, isTauri } from '@tauri-apps/api/core';
import { emit, listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';

export type Edge = 'top' | 'bottom' | 'left' | 'right';
export type PanelView = 'goals' | 'log' | 'settings';
export interface TrayLabels { show: string; goals: string; settings: string; quit: string }

export interface Platform {
  load(): Promise<string | null>;
  save(data: string): Promise<void>;
  send(event: string, payload?: unknown): Promise<void>;
  on<T>(event: string, handler: (payload: T) => void): Promise<void>;
  fitWidget(width: number, height: number): Promise<Edge>;
  dragWidget(): Promise<Edge>;
  showPanel(): Promise<void>;
  hidePanel(): Promise<void>;
  fitPanel(height: number): Promise<void>;
  onCloseRequested(handler: () => void): Promise<void>;
  /** 타이머를 숨긴다. 앱은 트레이에 남는다. */
  hideTimer(): Promise<void>;
  /** 포커스를 빼앗지 않고 타이머를 다시 보인다. */
  showTimer(): Promise<void>;
  quit(): Promise<void>;
  /** 트레이 메뉴 글자를 현재 언어로 맞춘다. */
  setTray(labels: TrayLabels): Promise<void>;
}

const tauri: Platform = {
  load: () => invoke<string | null>('load_data'),
  save: (data) => invoke('save_data', { data }),
  send: (event, payload) => emit(event, payload),
  on: async <T>(event: string, handler: (payload: T) => void) => {
    await listen<T>(event, (e) => handler(e.payload));
  },
  fitWidget: (width, height) => invoke<Edge>('fit_widget', { width, height }),
  dragWidget: () => invoke<Edge>('drag_widget'),
  showPanel: () => invoke('show_panel'),
  hidePanel: () => invoke('hide_panel'),
  fitPanel: (height) => invoke('fit_panel', { height }),
  onCloseRequested: async (handler) => {
    await getCurrentWindow().onCloseRequested((e) => {
      e.preventDefault();
      handler();
    });
  },
  hideTimer: () => invoke('hide_timer'),
  showTimer: () => invoke('reveal_timer'),
  quit: () => invoke('quit'),
  setTray: (labels) => invoke('set_tray', { labels }),
};

function browser(): Platform {
  const channel = new BroadcastChannel('floating-timer');
  const handlers = new Map<string, ((p: any) => void)[]>();
  const deliver = (event: string, payload: unknown) => handlers.get(event)?.forEach((h) => h(payload));
  channel.onmessage = (e) => deliver(e.data.event, e.data.payload);
  const frame = () => (window.top as Window).document.getElementById('panel-frame') as HTMLIFrameElement | null;
  return {
    load: async () => localStorage.getItem('floating-timer'),
    save: async (data) => localStorage.setItem('floating-timer', data),
    send: async (event, payload) => {
      channel.postMessage({ event, payload });
      deliver(event, payload);
    },
    on: async (event, handler) => {
      handlers.set(event, [...(handlers.get(event) ?? []), handler]);
    },
    fitWidget: async () => 'top',
    dragWidget: async () => 'top',
    showPanel: async () => {
      const f = frame();
      if (f) f.hidden = false;
    },
    hidePanel: async () => {
      const f = frame();
      if (f) f.hidden = true;
    },
    fitPanel: async (height) => {
      const f = frame();
      if (f) f.style.height = `${height}px`;
    },
    onCloseRequested: async () => {},
    hideTimer: async () => {
      document.getElementById('app')!.hidden = true;
      const f = frame();
      if (f) f.hidden = true;
    },
    showTimer: async () => {
      document.getElementById('app')!.hidden = false;
    },
    quit: async () => {
      document.body.hidden = true;
    },
    setTray: async () => {},
  };
}

export const platform: Platform = isTauri() ? tauri : browser();
export const inBrowser = !isTauri();
