import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS as D } from '@bao/engine';
import { cleanChatText, prepareChat } from '../../src/chat';
import { GameError, newGame } from '../../src/logic';

const T0 = 1_700_000_000_000;
const game = () => newGame('kalah', 'alice', 'bob', T0, () => 0);
const code = (fn: () => unknown) => {
  try {
    fn();
    return 'ok';
  } catch (e) {
    return e instanceof GameError ? e.code : String(e);
  }
};

describe('chat', () => {
  it('stores cleaned text and quick phrases from the players', () => {
    const r = prepareChat(game(), 'alice', { text: '  good\n\tgame ‮ ' }, undefined, T0);
    expect(r.message).toEqual({ uid: 'alice', text: 'good game', at: T0 });
    expect(r.meta).toEqual({ last: T0, count: 1 });
    expect(prepareChat(game(), 'bob', { quick: 'niceMove' }, undefined, T0).message).toEqual({ uid: 'bob', quick: 'niceMove', at: T0 });
  });

  it('keeps out outsiders, junk and floods', () => {
    expect(code(() => prepareChat(undefined, 'alice', { text: 'hi' }, undefined, T0))).toBe('not-found');
    expect(code(() => prepareChat(game(), 'eve', { text: 'hi' }, undefined, T0))).toBe('permission-denied');
    expect(code(() => prepareChat(game(), 'alice', { quick: 'insult' }, undefined, T0))).toBe('invalid-argument');
    expect(code(() => prepareChat(game(), 'alice', { text: '   ' }, undefined, T0))).toBe('invalid-argument');
    expect(code(() => prepareChat(game(), 'alice', { text: 42 }, undefined, T0))).toBe('invalid-argument');
    expect(code(() => cleanChatText('x'.repeat(201)))).toBe('invalid-argument');
    expect(cleanChatText('😄'.repeat(200))).toHaveLength(400); // counted by character, not code unit
    expect(code(() => prepareChat(game(), 'alice', { text: 'hi' }, { last: T0, count: 1 }, T0 + D.chatMinGapSeconds * 1000 - 1))).toBe(
      'failed-precondition',
    );
    expect(code(() => prepareChat(game(), 'alice', { text: 'hi' }, { last: 0, count: D.chatMaxPerGame }, T0))).toBe(
      'failed-precondition',
    );
  });
});
