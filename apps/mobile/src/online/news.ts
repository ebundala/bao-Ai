import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/**
 * Good news for the notifications list: coins from an ad, the daily bonus, a coin bag,
 * Pro. Kept on the device (the last few), unread until the player opens the list.
 */
export interface News {
  id: string;
  text: string;
  /** What kind of good news, for its icon. */
  kind: 'coins' | 'daily' | 'pro';
  at: number;
  read: boolean;
}

const KEY = 'bao.news';
const MAX = 20;
let items: News[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const save = () => AsyncStorage.setItem(KEY, JSON.stringify(items)).catch(() => {});

AsyncStorage.getItem(KEY)
  .then((raw) => {
    const saved = raw ? (JSON.parse(raw) as News[]) : [];
    if (Array.isArray(saved)) {
      // Anything added before the saved list loaded comes first.
      items = [...items, ...saved.filter((s) => !items.some((i) => i.id === s.id))].slice(0, MAX);
      emit();
    }
  })
  .catch(() => {});

/** Adds good news to the top of the list (unread). */
export function addNews(kind: News['kind'], text: string): void {
  const at = Date.now();
  items = [{ id: `${at}-${Math.random().toString(36).slice(2, 7)}`, text, kind, at, read: false }, ...items].slice(0, MAX);
  save();
  emit();
}

/** The player opened the list: everything in it has been seen. */
export function markNewsRead(): void {
  if (!items.some((i) => !i.read)) return;
  items = items.map((i) => ({ ...i, read: true }));
  save();
  emit();
}

export function removeNews(id: string): void {
  items = items.filter((i) => i.id !== id);
  save();
  emit();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export function useNews(): News[] {
  return useSyncExternalStore(subscribe, () => items, () => items);
}
