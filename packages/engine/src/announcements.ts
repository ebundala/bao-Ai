import type { VariantId } from './types';

/** Things a reward campaign can ask for, counted by the server as they happen. */
export type TaskKind = 'play' | 'win' | 'ad' | 'daily' | 'friend';
export const TASK_KINDS: { kind: TaskKind; label: string }[] = [
  { kind: 'play', label: 'Finish online games' },
  { kind: 'win', label: 'Win online games' },
  { kind: 'friend', label: 'Play friends (from an invite or challenge)' },
  { kind: 'ad', label: 'Watch rewarded ads' },
  { kind: 'daily', label: 'Claim the daily bonus' },
];
const VARIANT_IDS: VariantId[] = ['kalah', 'oware', 'bao-kujifunza', 'bao-kiswahili'];

export interface CampaignTask {
  kind: TaskKind;
  /** How many times. */
  target: number;
  /** Only games of this variant count (play, win, friend); any when null. */
  variant: VariantId | null;
}

/** A campaign's reward: coins, once the tasks are done (straight away when there are none). */
export interface CampaignReward {
  coins: number;
  tasks: CampaignTask[];
}

/** One player's progress on a campaign, at users/{uid}/campaigns/{announcementId}. */
export interface CampaignProgress {
  /** Count per task, by index. */
  counts: Record<string, number>;
  claimedAt: number | null;
}

/** Something that happened that campaigns may count. */
export interface CampaignEvent {
  kind: TaskKind;
  variant?: VariantId;
}

/** The tasks (by index) an event counts toward. */
export function matchingTasks(reward: CampaignReward, e: CampaignEvent): number[] {
  return reward.tasks.flatMap((t, i) => (t.kind === e.kind && (!t.variant || t.variant === e.variant) ? [i] : []));
}

/** Every task done (a campaign without tasks is done from the start). */
export function campaignComplete(reward: CampaignReward, progress: Pick<CampaignProgress, 'counts'> | null | undefined): boolean {
  return reward.tasks.every((t, i) => (progress?.counts?.[String(i)] ?? 0) >= t.target);
}

/**
 * Announcements from the admin portal: news for every player (a discount, an event), shown in
 * the app's notifications and optionally pushed. A link opens a screen in the app or a web page.
 * Pinned ones stay at the top for the length of a campaign.
 */
export interface Announcement {
  id: string;
  title: string;
  body: string;
  /** Where the button goes: an app screen (APP_LINKS) or an https page; null for none. */
  link: string | null;
  /** The button's label (e.g. "Open the shop"); a generic one when empty. */
  linkLabel: string | null;
  /** Stays at the top of the notifications and can't be dismissed while active. */
  pinned: boolean;
  /** Shown only while active and inside [startsAt, endsAt]. */
  active: boolean;
  startsAt: number;
  endsAt: number | null;
  createdAt: number;
  updatedAt: number;
  updatedBy: string | null;
  /** When it was last pushed to every player (null if never). */
  pushedAt: number | null;
  /** A reward campaign: coins for completing its tasks (null: just news). */
  reward: CampaignReward | null;
}

export const ANNOUNCEMENTS = 'announcements';

/** App screens an announcement (or its push) can open. */
export const APP_LINKS: { path: string; label: string }[] = [
  { path: '/shop', label: 'Shop: coin bags' },
  { path: '/shop?tab=boards', label: 'Shop: boards' },
  { path: '/online', label: 'Play online' },
  { path: '/friends', label: 'Play with a friend' },
  { path: '/leagues', label: 'Leagues' },
  { path: '/leaderboard', label: 'Leaderboard' },
  { path: '/profile', label: 'Profile (daily bonus)' },
  { path: '/guide', label: 'How to play' },
];

export const isAppLink = (link: unknown): link is string => typeof link === 'string' && APP_LINKS.some((l) => l.path === link);
const isWebLink = (link: unknown): link is string => typeof link === 'string' && /^https:\/\/[^\s]{3,2000}$/.test(link);

export const isLive = (a: Pick<Announcement, 'active' | 'startsAt' | 'endsAt'>, now: number) =>
  a.active && a.startsAt <= now && (a.endsAt === null || now < a.endsAt);

/** Checks an announcement from the admin portal; returns the problems and the cleaned fields. */
export function checkAnnouncement(raw: unknown): {
  problems: string[];
  value: Pick<Announcement, 'title' | 'body' | 'link' | 'linkLabel' | 'pinned' | 'active' | 'startsAt' | 'endsAt' | 'reward'> | null;
} {
  const r = (raw ?? {}) as Record<string, unknown>;
  const problems: string[] = [];
  const text = (v: unknown, max: number, name: string, required: boolean) => {
    const s = typeof v === 'string' ? v.trim() : '';
    if (required && !s) problems.push(`${name} is required`);
    if (s.length > max) problems.push(`${name} must be at most ${max} characters`);
    return s;
  };
  const title = text(r.title, 80, 'Title', true);
  const body = text(r.body, 400, 'Message', true);
  const linkLabel = text(r.linkLabel, 30, 'Button label', false) || null;
  const link = r.link === null || r.link === undefined || r.link === '' ? null : r.link;
  if (link !== null && !isAppLink(link) && !isWebLink(link)) problems.push('Link must be one of the app screens or an https:// address');
  const time = (v: unknown, name: string) => {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
      problems.push(`${name} must be a date`);
      return null;
    }
    return Math.round(v);
  };
  const startsAt = time(r.startsAt, 'Start') ?? 0;
  const endsAt = time(r.endsAt, 'End');
  if (endsAt !== null && endsAt <= startsAt) problems.push('End must be after the start');
  let reward: CampaignReward | null = null;
  if (r.reward !== null && r.reward !== undefined) {
    const rw = r.reward as Record<string, unknown>;
    const coins = rw.coins;
    if (!Number.isInteger(coins) || (coins as number) < 1 || (coins as number) > 100_000) problems.push('Reward coins must be a whole number from 1–100000');
    const rawTasks = Array.isArray(rw.tasks) ? rw.tasks : rw.tasks === undefined ? [] : null;
    if (!rawTasks) problems.push('Tasks must be a list');
    else if (rawTasks.length > 5) problems.push('At most 5 tasks');
    const tasks: CampaignTask[] = (rawTasks ?? []).map((raw, i) => {
      const t = (raw ?? {}) as Record<string, unknown>;
      const kind = TASK_KINDS.some((k) => k.kind === t.kind) ? (t.kind as TaskKind) : null;
      if (!kind) problems.push(`Task ${i + 1}: pick what to do`);
      const target = t.target;
      if (!Number.isInteger(target) || (target as number) < 1 || (target as number) > 100) problems.push(`Task ${i + 1}: how many must be 1–100`);
      const variant = t.variant === null || t.variant === undefined || t.variant === '' ? null : t.variant;
      if (variant !== null && !VARIANT_IDS.includes(variant as VariantId)) problems.push(`Task ${i + 1}: unknown game`);
      if (variant !== null && (kind === 'ad' || kind === 'daily')) problems.push(`Task ${i + 1}: only game tasks can name a game`);
      return { kind: kind ?? 'play', target: target as number, variant: variant as VariantId | null };
    });
    reward = { coins: coins as number, tasks };
  }
  const value = {
    reward,
    title,
    body,
    link: link as string | null,
    linkLabel,
    pinned: r.pinned === true,
    active: r.active !== false,
    startsAt,
    endsAt,
  };
  return { problems, value: problems.length ? null : value };
}

/** Reads an announcement document leniently (skips broken ones). */
export function parseAnnouncement(id: string, raw: unknown): Announcement | null {
  const { value } = checkAnnouncement(raw);
  if (!value) return null;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  return {
    id,
    ...value,
    createdAt: num(r.createdAt),
    updatedAt: num(r.updatedAt),
    updatedBy: typeof r.updatedBy === 'string' ? r.updatedBy : null,
    pushedAt: typeof r.pushedAt === 'number' ? r.pushedAt : null,
  };
}
