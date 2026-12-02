import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/**
 * Good news for the notifications list: coins from an ad, the daily bonus, a coin bag,
 * Pro. Kept on the device (the last few), unread until the player opens the list.
 */
export interface News {
  id: string;
  text: string;
  /** What kind of news, for its icon ('info': something to know, like a new setting). */
  kind: 'coins' | 'daily' | 'pro' | 'info';
  /** An app screen to open from it (e.g. '/profile'). */
  link?: string;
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
export function addNews(kind: News['kind'], text: string, link?: string): void {
  const at = Date.now();
  items = [{ id: `${at}-${Math.random().toString(36).slice(2, 7)}`, text, kind, at, read: false, ...(link ? { link } : {}) }, ...items].slice(0, MAX);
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

// ——— Announcements: which ones this device has seen or dismissed ———

const MARKS_KEY = 'bao.announcementMarks';
interface Marks {
  seen: string[];
  dismissed: string[];
}
let marks: Marks = { seen: [], dismissed: [] };
const markListeners = new Set<() => void>();
const emitMarks = () => markListeners.forEach((l) => l());
const saveMarks = () => AsyncStorage.setItem(MARKS_KEY, JSON.stringify(marks)).catch(() => {});

AsyncStorage.getItem(MARKS_KEY)
  .then((raw) => {
    const saved = raw ? (JSON.parse(raw) as Partial<Marks>) : null;
    if (saved) {
      marks = {
        seen: [...new Set([...marks.seen, ...(saved.seen ?? [])])].slice(-200),
        dismissed: [...new Set([...marks.dismissed, ...(saved.dismissed ?? [])])].slice(-200),
      };
      emitMarks();
    }
  })
  .catch(() => {});

/** The list was opened with these announcements in it. */
export function markAnnouncementsSeen(ids: string[]): void {
  const fresh = ids.filter((id) => !marks.seen.includes(id));
  if (!fresh.length) return;
  marks = { ...marks, seen: [...marks.seen, ...fresh].slice(-200) };
  saveMarks();
  emitMarks();
}

export function dismissAnnouncement(id: string): void {
  if (marks.dismissed.includes(id)) return;
  marks = { ...marks, dismissed: [...marks.dismissed, id].slice(-200) };
  saveMarks();
  emitMarks();
}

const subscribeMarks = (l: () => void) => {
  markListeners.add(l);
  return () => {
    markListeners.delete(l);
  };
};

export function useAnnouncementMarks(): Marks {
  return useSyncExternalStore(subscribeMarks, () => marks, () => marks);
}

const PRIVACY_NOTICE_KEY = 'bao.privacyNotice';

/** Once per device: tell the player they can be found and challenged, and where to choose who can. */
export async function noticePrivacyOnce(text: string): Promise<void> {
  if (await AsyncStorage.getItem(PRIVACY_NOTICE_KEY)) return;
  await AsyncStorage.setItem(PRIVACY_NOTICE_KEY, '1');
  addNews('info', text, '/profile');
}
