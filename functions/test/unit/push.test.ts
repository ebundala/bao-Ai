import { describe, expect, it } from 'vitest';
import { addToken, challengeDeclinedMessage, isExpoPushToken, MAX_TOKENS, rematchAskedMessage, yourTurnMessage } from '../../src/push';

describe('push', () => {
  it('accepts only Expo push tokens', () => {
    expect(isExpoPushToken('ExponentPushToken[abc123]')).toBe(true);
    expect(isExpoPushToken('ExpoPushToken[abc123]')).toBe(true);
    expect(isExpoPushToken('https://evil.example')).toBe(false);
    expect(isExpoPushToken('ExponentPushToken[]')).toBe(false);
    expect(isExpoPushToken(42)).toBe(false);
  });

  it('keeps the newest tokens without duplicates', () => {
    let tokens: string[] = [];
    for (let i = 0; i < 8; i++) tokens = addToken(tokens, `ExpoPushToken[${i}]`);
    tokens = addToken(tokens, 'ExpoPushToken[5]');
    expect(tokens[0]).toBe('ExpoPushToken[5]');
    expect(tokens).toHaveLength(MAX_TOKENS);
    expect(new Set(tokens).size).toBe(tokens.length);
  });

  it('links notifications to the game', () => {
    const m = yourTurnMessage(['ExpoPushToken[a]'], 'g1', 'bao-kiswahili');
    expect(m.title).toBe('Bao la Kiswahili');
    expect(m.data.url).toBe('/online/g1');
  });

  it('tells the opponent who wants a rematch, and opens the finished game', () => {
    const m = rematchAskedMessage(['ExpoPushToken[a]'], 'g1', 'kalah', 'Amina');
    expect(m.body).toBe('Amina wants a rematch!');
    expect(m.data.url).toBe('/online/g1');
    expect(rematchAskedMessage([], 'g1', 'kalah', ' ').body).toBe('Your opponent wants a rematch!');
  });

  it('tells the challenger when the friend can’t play', () => {
    expect(challengeDeclinedMessage(['ExpoPushToken[a]'], 'Amina', 'kalah').body).toBe('Amina can’t play right now.');
    expect(challengeDeclinedMessage([], undefined, 'kalah').body).toBe('Your friend can’t play right now.');
  });
});
