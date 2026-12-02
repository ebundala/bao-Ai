import { describe, expect, it } from 'vitest';
import { campaignComplete, checkAnnouncement, isAppLink, isLive, matchingTasks, parseAnnouncement } from '@bao/engine';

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

  it('carries a reward campaign: coins and up to five tasks, checked', () => {
    const reward = { coins: 200, tasks: [{ kind: 'win', target: 3, variant: 'kalah' }, { kind: 'ad', target: 2 }] };
    const { problems, value } = checkAnnouncement({ ...ok, reward });
    expect(problems).toEqual([]);
    expect(value?.reward).toEqual({ coins: 200, tasks: [{ kind: 'win', target: 3, variant: 'kalah' }, { kind: 'ad', target: 2, variant: null }] });
    expect(checkAnnouncement({ ...ok, reward: { coins: 0, tasks: [] } }).problems).toEqual(['Reward coins must be a whole number from 1–100000']);
    expect(checkAnnouncement({ ...ok, reward: { coins: 50, tasks: [{ kind: 'ad', target: 1, variant: 'oware' }] } }).problems).toEqual([
      'Task 1: only game tasks can name a game',
    ]);
    expect(checkAnnouncement({ ...ok, reward: { coins: 50, tasks: [{ kind: 'fly', target: 0 }] } }).problems).toHaveLength(2);
  });

  it('counts events toward matching tasks, and is complete when every task is done', () => {
    const reward = { coins: 100, tasks: [{ kind: 'win' as const, target: 2, variant: 'kalah' as const }, { kind: 'play' as const, target: 1, variant: null }] };
    expect(matchingTasks(reward, { kind: 'win', variant: 'kalah' })).toEqual([0]);
    expect(matchingTasks(reward, { kind: 'win', variant: 'oware' })).toEqual([]); // another game
    expect(matchingTasks(reward, { kind: 'play', variant: 'oware' })).toEqual([1]); // any game
    expect(campaignComplete(reward, { counts: { '0': 1, '1': 1 } })).toBe(false);
    expect(campaignComplete(reward, { counts: { '0': 2, '1': 3 } })).toBe(true);
    expect(campaignComplete({ coins: 50, tasks: [] }, null)).toBe(true); // a gift: no tasks
  });
});
