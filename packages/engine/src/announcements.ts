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
  value: Pick<Announcement, 'title' | 'body' | 'link' | 'linkLabel' | 'pinned' | 'active' | 'startsAt' | 'endsAt'> | null;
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
  const value = {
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
