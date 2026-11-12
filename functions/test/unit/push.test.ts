import { describe, expect, it } from 'vitest';
import { addToken, isExpoPushToken, MAX_TOKENS, yourTurnMessage } from '../../src/push';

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
});
