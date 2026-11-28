import AsyncStorage from '@react-native-async-storage/async-storage';
import type { QuickChat } from '@bao/engine';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { playSound } from '@/game/sound';
import { ChatEntry, errorText, sendChat, watchChat } from './api';

/** How long an incoming message shows in a bubble by the opponent. */
const BUBBLE_MS = 4500;
const MUTE_KEY = 'bao.chatMuted';

// Muting chat is a preference across games.
let muted = false;
const listeners = new Set<() => void>();
AsyncStorage.getItem(MUTE_KEY)
  .then((v) => {
    muted = v === '1';
    listeners.forEach((l) => l());
  })
  .catch(() => {});
function setMuted(on: boolean) {
  muted = on;
  AsyncStorage.setItem(MUTE_KEY, on ? '1' : '0').catch(() => {});
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export interface Chat {
  uid: string;
  messages: ChatEntry[];
  /** Messages from the opponent not yet seen in the chat panel. */
  unread: number;
  /** The newest message from the opponent, while its bubble shows. */
  bubble: ChatEntry | null;
  open: boolean;
  setOpen: (open: boolean) => void;
  muted: boolean;
  toggleMute: () => void;
  send: (m: { text: string } | { quick: QuickChat }) => Promise<boolean>;
  sending: boolean;
  error: string | null;
}

/** Chat for an online game: games/{gameId}/chat, sent through the server. */
export function useChat(gameId: string, uid: string | null): Chat | null {
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [seenAt, setSeenAt] = useState(Infinity);
  const [open, setOpenState] = useState(false);
  const [bubble, setBubble] = useState<ChatEntry | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isMuted = useSyncExternalStore(subscribe, () => muted);
  const latest = useRef<number | null>(null);
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    if (!uid) return;
    setMessages([]);
    latest.current = null;
    return watchChat(
      gameId,
      (list) => {
        const last = list.at(-1)?.at ?? 0;
        if (latest.current === null) {
          // What was said before this screen opened counts as seen.
          setSeenAt(last);
        } else {
          const fresh = list.filter((m) => m.at > latest.current! && m.uid !== uid);
          const newest = fresh.at(-1);
          if (newest && !openRef.current && !muted) {
            setBubble(newest);
            playSound('pick');
          }
        }
        latest.current = Math.max(latest.current ?? 0, last);
        setMessages(list);
        if (openRef.current) setSeenAt(last);
      },
      (e) => setError(errorText(e)),
    );
  }, [gameId, uid]);

  useEffect(() => {
    if (!bubble) return;
    const t = setTimeout(() => setBubble(null), BUBBLE_MS);
    return () => clearTimeout(t);
  }, [bubble]);

  const setOpen = useCallback(
    (o: boolean) => {
      setOpenState(o);
      if (o) {
        setBubble(null);
        setSeenAt(messages.at(-1)?.at ?? 0);
      }
    },
    [messages],
  );

  const send = useCallback(
    async (m: { text: string } | { quick: QuickChat }) => {
      setSending(true);
      setError(null);
      try {
        await sendChat({ gameId, ...m });
        return true;
      } catch (e) {
        setError(errorText(e));
        return false;
      } finally {
        setSending(false);
      }
    },
    [gameId],
  );

  if (!uid) return null;
  return {
    uid,
    messages,
    unread: isMuted ? 0 : messages.filter((m) => m.uid !== uid && m.at > seenAt).length,
    bubble: isMuted ? null : bubble,
    open,
    setOpen,
    muted: isMuted,
    toggleMute: () => setMuted(!isMuted),
    send,
    sending,
    error,
  };
}
