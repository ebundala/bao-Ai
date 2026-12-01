import { ChatMessage, DEFAULT_SETTINGS, GameSettings, OnlineGame, QUICK_CHATS, QuickChat } from '@bao/engine';
import { GameError } from './logic';

// Limits (gap between messages, messages per game, length) are remote settings.

/** Per-player chat bookkeeping at games/{gameId}/chatMeta/{uid} (server-only). */
export interface ChatMeta {
  last: number;
  count: number;
}

/**
 * Checks and cleans a chat request from `uid` about `game`. Returns the message to store and
 * the sender's updated bookkeeping, or throws a GameError the client can show.
 */
export function prepareChat(
  game: OnlineGame | undefined,
  uid: string,
  raw: { text?: unknown; quick?: unknown },
  meta: ChatMeta | undefined,
  now: number,
  s: GameSettings = DEFAULT_SETTINGS,
): { message: ChatMessage; meta: ChatMeta } {
  if (!game) throw new GameError('not-found', 'No such game');
  if (!game.players.includes(uid)) throw new GameError('permission-denied', 'Only the players can chat in a game');
  // What was sent is checked first: a bad message is refused whatever the rate.
  let message: ChatMessage;
  if (raw.quick !== undefined) {
    if (!QUICK_CHATS.includes(raw.quick as QuickChat)) throw new GameError('invalid-argument', 'Unknown message');
    message = { uid, quick: raw.quick as QuickChat, at: now };
  } else {
    message = { uid, text: cleanChatText(raw.text, s.chatMaxLength), at: now };
  }
  const m = meta ?? { last: 0, count: 0 };
  if (m.count >= s.chatMaxPerGame) throw new GameError('failed-precondition', 'That’s enough chat for one game');
  if (now - m.last < s.chatMinGapSeconds * 1000) throw new GameError('failed-precondition', 'Slow down a little');
  return { message, meta: { last: now, count: m.count + 1 } };
}

/** Trims, drops control characters and squeezes whitespace; 1 to `maxLength` characters. */
export function cleanChatText(raw: unknown, maxLength = DEFAULT_SETTINGS.chatMaxLength): string {
  if (typeof raw !== 'string') throw new GameError('invalid-argument', 'Write a message');
  const text = raw
    .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) throw new GameError('invalid-argument', 'Write a message');
  if ([...text].length > maxLength) throw new GameError('invalid-argument', `Messages are up to ${maxLength} characters`);
  return text;
}
