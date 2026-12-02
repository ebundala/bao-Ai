import { describe, expect, it } from 'vitest';
import { checkAnnouncement, isAppLink, isLive, parseAnnouncement } from '@bao/engine';

describe('announcements', () => {
  const ok = { title: 'Weekend sale', body: 'Coin bags 50% off until Sunday!', link: '/shop', linkLabel: 'Open the shop', pinned: true };

  it('accepts an announcement with an app screen or https link, and cleans it', () => {
    const { problems, value } = checkAnnouncement({ ...ok, title: '  Weekend sale  ' });
    expect(problems).toEqual([]);
    expect(value).toMatchObject({ title: 'Weekend sale', link: '/shop', pinned: true, active: true, startsAt: 0, endsAt: null });
    expect(checkAnnouncement({ ...ok, link: 'https://bao-mancala.web.app/news' }).problems).toEqual([]);
    expect(checkAnnouncement({ ...ok, link: '' }).value?.link).toBeNull();
  });

  it('names each problem: missing text, unknown links, bad dates', () => {
    expect(checkAnnouncement({ ...ok, title: '', link: 'javascript:alert(1)' }).problems).toEqual([
      'Title is required',
      'Link must be one of the app screens or an https:// address',
    ]);
    expect(checkAnnouncement({ ...ok, link: '/admin' }).problems).toHaveLength(1);
    expect(checkAnnouncement({ ...ok, startsAt: 2000, endsAt: 1000 }).problems).toEqual(['End must be after the start']);
    expect(isAppLink('/shop?tab=boards')).toBe(true);
    expect(isAppLink('/online/abc')).toBe(false);
  });

  it('is live only while active and inside its dates', () => {
    const a = parseAnnouncement('A1', { ...ok, startsAt: 1000, endsAt: 2000, createdAt: 5 })!;
    expect([isLive(a, 999), isLive(a, 1000), isLive(a, 1999), isLive(a, 2000)]).toEqual([false, true, true, false]);
    expect(isLive({ ...a, active: false }, 1500)).toBe(false);
    expect(parseAnnouncement('B', { title: '' })).toBeNull();
  });
});
