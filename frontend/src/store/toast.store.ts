import { create } from 'zustand';

export type ToastType = 'ok' | 'err' | 'warn' | 'info';

export interface ToastOptions {
  title?: string;
  duration?: number;
}

export interface ToastItem {
  id: string;
  type: ToastType;
  title?: string;
  text: string;
  duration: number;
  createdAt: number;
}

interface ToastState {
  toasts: ToastItem[];
  pushToast: (type: ToastType, text: string, options?: ToastOptions) => string;
  dismissToast: (id: string) => void;
  clearToasts: () => void;
}

const MAX_TOASTS = 5;

function defaultDurationFor(type: ToastType): number {
  if (type === 'err') return 6000;
  if (type === 'warn') return 5500;
  return 4500;
}

let toastSeq = 0;

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  pushToast: (type, text, options) => {
    const cleanText = text.trim();
    const id = `toast-${Date.now()}-${++toastSeq}`;
    const duration = options?.duration ?? defaultDurationFor(type);
    const nextItem: ToastItem = {
      id,
      type,
      title: options?.title,
      text: cleanText,
      duration,
      createdAt: Date.now(),
    };

    set((state) => {
      // Avoid duplicate rapid-fire identical messages within 1.2s
      const now = nextItem.createdAt;
      const filtered = state.toasts.filter(
        (item) => !(item.type === type && item.text === cleanText && now - item.createdAt < 1200),
      );
      const merged = [...filtered, nextItem];
      return {
        toasts: merged.length > MAX_TOASTS ? merged.slice(merged.length - MAX_TOASTS) : merged,
      };
    });

    return id;
  },
  dismissToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((item) => item.id !== id),
    })),
  clearToasts: () => set({ toasts: [] }),
}));

export const toast = {
  notify: (type: ToastType, text: string, options?: ToastOptions) =>
    useToastStore.getState().pushToast(type, text, options),
  ok: (text: string, options?: ToastOptions) =>
    useToastStore.getState().pushToast('ok', text, options),
  err: (text: string, options?: ToastOptions) =>
    useToastStore.getState().pushToast('err', text, options),
  warn: (text: string, options?: ToastOptions) =>
    useToastStore.getState().pushToast('warn', text, options),
  info: (text: string, options?: ToastOptions) =>
    useToastStore.getState().pushToast('info', text, options),
  dismiss: (id: string) => useToastStore.getState().dismissToast(id),
  clear: () => useToastStore.getState().clearToasts(),
};
