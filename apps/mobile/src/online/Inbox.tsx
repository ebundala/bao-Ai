import { type Announcement, type CampaignProgress, campaignComplete, dailyReward, isAppLink, isLive, isProActive, type Invite, type OnlineGame } from '@bao/engine';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { playSound } from '@/game/sound';
import { variantInfo } from '@/game/variants';
import { useT } from '@/i18n';
import { track } from '@/monitoring/analytics';
import { fonts } from '@/theme';
import { Btn, drop, Icon } from '@/ui';
import { useAccount } from './account';
import { claimCampaignReward, claimDailyBonus, declineInvite, errorText, requestRematch, watchActiveGames, watchAnnouncements, watchCampaignProgress, watchChallenges, watchMyInvites, watchRecentFinished } from './api';
import { addNews, dismissAnnouncement, noticePrivacyOnce, markAnnouncementsSeen, markNewsRead, type News, removeNews, useAnnouncementMarks, useNews } from './news';
import { googleAvailable } from './link';
import { registerForPush } from './push';

type Game = OnlineGame & { id: string };

/** A rematch request stays in the list this long; after that it's old news. */
const REMATCH_FRESH_MS = 30 * 60_000;
/** "They accepted" shows this long; "they can't play" a day. */
const ACCEPTED_FRESH_MS = 30 * 60_000;
const DECLINED_FRESH_MS = 24 * 3_600_000;
const day = (ms: number) => Math.floor(ms / 86_400_000); // the server's UTC day
/** Items the player waved away, for as long as the app runs. */
const dismissed = new Set<string>();
/** Items already announced with the chime, so each new one chimes once. */
const announced = new Set<string>();

export type InboxItem =
  /** An online game still being played, e.g. a friend joined the invite after the host left it. */
  | { key: string; kind: 'game'; game: Game; yourTurn: boolean }
  /** A friend (or a league opponent) challenged the player. */
  | { key: string; kind: 'challenge'; invite: Invite }
  /** The friend joined the player's challenge (or invite): the game is on. */
  | { key: string; kind: 'accepted'; invite: Invite }
  /** The friend turned the player's challenge down. */
  | { key: string; kind: 'declined'; invite: Invite }
  /** The opponent of a recent game wants a rematch. */
  | { key: string; kind: 'rematch'; game: Game }
  /** Account setup still to do: link a Google account (keeps progress), or pick a name. Stays until done. */
  | { key: string; kind: 'setup'; task: 'link' | 'name' }
  /** Today's daily bonus hasn't been claimed yet. */
  | { key: string; kind: 'daily'; reward: number; streak: number }
  /** News from the admin portal (a discount, an event); pinned ones lead the list. */
  | { key: string; kind: 'announcement'; announcement: Announcement; seen: boolean; progress: CampaignProgress | null }
  /** Good news already done: coins from an ad, the daily bonus, a coin bag, Pro. */
  | { key: string; kind: 'news'; news: News };

/**
 * Bumps whenever the app comes back to the foreground, so the lookups restart: one that failed
 * (offline, or a moment before the server allowed it) would otherwise stay empty until a restart.
 */
function useWake(): number {
  const [wake, setWake] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setWake((n) => n + 1);
    });
    return () => sub.remove();
  }, []);
  return wake;
}

/**
 * Everything that needs the player, in one list: games in progress (their move first),
 * challenges, rematch requests and the daily bonus.
 */
export function useInbox(): { items: InboxItem[]; dismiss: (key: string) => void } {
  const { uid, online, wallet, walletLoaded, settings, auth, profile, profileLoaded } = useAccount();
  const [active, setActive] = useState<Game[]>([]);
  const [asked, setAsked] = useState<Game[]>([]);
  const [challenges, setChallenges] = useState<Invite[]>([]);
  const [mine, setMine] = useState<Invite[]>([]);
  // Bumped on a dismissal, which lives in a module-level set so it outlasts the screen.
  const [, setDismissals] = useState(0);
  // Read once per screen: close enough for daily and expiry checks (the server has the final say).
  const [now] = useState(() => Date.now());

  const wake = useWake();

  useEffect(() => {
    if (!uid || !online) return;
    const stops = [
      watchActiveGames(uid, setActive),
      watchChallenges(uid, setChallenges),
      watchMyInvites(uid, setMine),
      watchRecentFinished(uid, (games) => {
        const at = Date.now();
        setAsked(
          games.filter(
            (g) =>
              !g.league &&
              !g.rematchGameId &&
              at - g.updatedAt < REMATCH_FRESH_MS &&
              !(g.rematchBy ?? []).includes(uid) &&
              (g.rematchBy ?? []).some((u) => u !== uid),
          ),
        );
      }),
    ];
    return () => stops.forEach((stop) => stop());
  }, [uid, online, wake]);

  const dismiss = (key: string) => {
    dismissed.add(key);
    setDismissals((n) => n + 1);
  };
  if (!uid || !online) return { items: [], dismiss };

  const items: InboxItem[] = [];
  // The player's own challenges: joined (shown instead of that game's row while fresh) or turned down.
  const accepted = mine.filter(
    (i) => i.gameId && i.joinedAt && now - i.joinedAt < ACCEPTED_FRESH_MS && !dismissed.has(`accepted-${i.code}`),
  );
  const acceptedGames = new Set(accepted.map((i) => i.gameId));
  accepted.forEach((invite) => items.push({ key: `accepted-${invite.code}`, kind: 'accepted', invite }));
  active
    .filter((game) => !acceptedGames.has(game.id))
    .map((game) => ({ key: `game-${game.id}`, kind: 'game' as const, game, yourTurn: game.players[game.state.toMove] === uid }))
    .sort((a, b) => Number(b.yourTurn) - Number(a.yourTurn))
    .forEach((i) => items.push(i));
  challenges
    .filter((invite) => invite.expiresAt > now && invite.host !== uid)
    .sort((a, b) => b.createdAt - a.createdAt)
    .forEach((invite) => items.push({ key: `challenge-${invite.code}`, kind: 'challenge', invite }));
  asked.forEach((game) => items.push({ key: `rematch-${game.id}`, kind: 'rematch', game }));
  mine
    .filter((i) => i.declinedAt && now - i.declinedAt < DECLINED_FRESH_MS)
    .forEach((invite) => items.push({ key: `declined-${invite.code}`, kind: 'declined', invite }));
  // Setup reminders, gone once done: a guest account (progress lives on this phone only), and the
  // name the game made up ("Player ABCD", the server's default for a new player).
  if (auth?.anonymous && googleAvailable) items.push({ key: 'setup-link', kind: 'setup', task: 'link' });
  const madeUpName = `Player ${uid.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase()}`;
  if (profileLoaded && (!profile || profile.name === madeUpName)) items.push({ key: 'setup-name', kind: 'setup', task: 'name' });
  // The daily bonus, worked out the way the server does (a new player has no wallet yet: day one).
  if (walletLoaded) {
    const last = day(wallet?.lastDaily ?? 0);
    if (last !== day(now)) {
      const streak = wallet && wallet.lastDaily > 0 && last === day(now) - 1 ? (wallet.streak ?? 0) + 1 : 1;
      items.push({ key: `daily-${day(now)}`, kind: 'daily', streak, reward: dailyReward(streak, isProActive(wallet, now), settings) });
    }
  }
  return { items: items.filter((i) => !dismissed.has(i.key)), dismiss };
}

/** Live announcements, minus the ones dismissed here (pinned can't be), with whether they've been seen. */
function useAnnouncements(): Extract<InboxItem, { kind: 'announcement' }>[] {
  const { uid, online } = useAccount();
  const marks = useAnnouncementMarks();
  const [list, setList] = useState<Announcement[]>([]);
  const [progress, setProgress] = useState<Record<string, CampaignProgress>>({});
  const wake = useWake();
  useEffect(() => {
    if (!uid || !online) return;
    return watchCampaignProgress(uid, setProgress);
  }, [uid, online, wake]);
  useEffect(() => {
    if (!uid || !online) return;
    return watchAnnouncements((all) => {
      const now = Date.now();
      setList(all.filter((a) => isLive(a, now)).sort((a, b) => b.startsAt - a.startsAt || b.createdAt - a.createdAt));
    });
  }, [uid, online, wake]);
  return list
    .filter((a) => a.pinned || !marks.dismissed.includes(a.id))
    .map((a) => ({ key: `announcement-${a.id}`, kind: 'announcement' as const, announcement: a, seen: marks.seen.includes(a.id), progress: progress[a.id] ?? null }));
}

/** Only things to do (and news or announcements not yet seen) count on the bell. */
const counts = (i: InboxItem) =>
  i.kind === 'news' ? !i.news.read : i.kind === 'announcement' ? !i.seen || rewardReady(i) : true;

/** A campaign whose tasks are done and whose reward is still to claim. */
const rewardReady = (i: Extract<InboxItem, { kind: 'announcement' }>) =>
  !!i.announcement.reward && !i.progress?.claimedAt && campaignComplete(i.announcement.reward, i.progress);

/** The bell beside the coins: a count of what's waiting, the list in a popup, and a chime for anything new. */
export function InboxButton() {
  const tr = useT();
  const { online } = useAccount();
  const { items: todo, dismiss } = useInbox();
  const news = useNews();
  const announcements = useAnnouncements();
  const pinned = announcements.filter((i) => i.announcement.pinned);
  const others = announcements.filter((i) => !i.announcement.pinned);
  const items: InboxItem[] = [...pinned, ...todo, ...others, ...news.map((n) => ({ key: `news-${n.id}`, kind: 'news' as const, news: n }))];
  const [open, setOpen] = useState(false);

  // Chime once for each new game, challenge, rematch or good news (not the daily bonus: it's there every day).
  const keys = items.filter((i) => i.kind !== 'daily' && counts(i)).map((i) => i.key).join(',');
  useEffect(() => {
    const fresh = keys ? keys.split(',').filter((k) => !announced.has(k)) : [];
    fresh.forEach((k) => announced.add(k));
    if (fresh.length > 0) playSound('notify');
  }, [keys]);

  // Once: players can now be found and challenged directly; the notice links to the setting.
  const { uid, online: signedIn } = useAccount();
  useEffect(() => {
    if (uid && signedIn) noticePrivacyOnce(tr('privacy.notice')).catch(() => {});
  }, [uid, signedIn, tr]);

  // Good news counts as seen once the list is open, including news that arrives while it's open.
  useEffect(() => {
    if (!open) return;
    markNewsRead();
    markAnnouncementsSeen(announcements.map((i) => i.announcement.id));
  }, [open, news, announcements]);

  if (!online) return null;
  const count = items.filter(counts).length;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={count ? tr('inbox.labelCount', { n: count }) : tr('inbox.title')}
        onPress={() => {
          setOpen(true);
          registerForPush();
        }}
        style={({ pressed }) => [styles.bell, { opacity: pressed ? 0.7 : 1 }]}
      >
        <Icon name="bell" size={24} color={count ? '#FFC93C' : '#C9B6E8'} stroke={2.4} />
        {count > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{count > 9 ? '9+' : count}</Text>
          </View>
        )}
      </Pressable>
      <InboxPanel open={open} items={items} onDismiss={dismiss} onClose={() => setOpen(false)} />
    </>
  );
}

function InboxPanel({ open, items, onDismiss, onClose }: { open: boolean; items: InboxItem[]; onDismiss: (key: string) => void; onClose: () => void }) {
  const tr = useT();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel={tr('game.close')} />
      <View style={[styles.panel, { top: insets.top + 64 }]}>
        <Text style={styles.heading} accessibilityRole="header">{tr('inbox.title')}</Text>
        {items.length === 0 ? (
          <Text style={styles.empty}>{tr('inbox.empty')}</Text>
        ) : (
          <ScrollView style={styles.list} contentContainerStyle={styles.listInner}>
            {items.map((item) => (
              <Row
                key={item.key}
                item={item}
                onDismiss={() =>
                  item.kind === 'news'
                    ? removeNews(item.news.id)
                    : item.kind === 'announcement'
                      ? dismissAnnouncement(item.announcement.id)
                      : onDismiss(item.key)
                }
                onDone={onClose}
              />
            ))}
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

/** One notification: what it is, and its action (with a dismiss for the ones that can wait). */
function Row({ item, onDismiss, onDone }: { item: InboxItem; onDismiss: () => void; onDone: () => void }) {
  const tr = useT();
  const { uid } = useAccount();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const go = (gameId: string, variant: string) => {
    onDone();
    router.push({ pathname: '/online/[gameId]', params: { gameId, variant } });
  };
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  let icon: 'play' | 'friends' | 'restart' | 'crown' | 'check' | 'close' | 'bell' | 'shop' | 'globe' | 'user';
  let title: string;
  let sub: string;
  let action: { label: string; onPress: () => void } | null;
  let canDismiss = true;
  /** A small line under the text (when an announcement was posted). */
  let meta: string | null = null;
  /** A campaign's tasks with their progress. */
  let tasks: { label: string; count: number; target: number }[] = [];
  let dismiss = onDismiss;
  let dismissLabel = tr('inbox.dismiss');
  let hot = false;

  switch (item.kind) {
    case 'game': {
      const { game } = item;
      const name = game.names?.[game.players[0] === uid ? 1 : 0] || tr('game.opponent');
      icon = 'play';
      hot = item.yourTurn;
      title = tr(item.yourTurn ? 'home.gameOnYourTurn' : 'home.gameOn');
      sub = tr('home.gameVs', { variant: variantInfo(game.variant).title, name });
      action = { label: tr('home.rejoin'), onPress: () => go(game.id, game.variant) };
      canDismiss = false; // the move timer is running: it stays until the game ends
      break;
    }
    case 'challenge': {
      const { invite } = item;
      icon = 'friends';
      title = tr(invite.league ? 'inbox.leagueChallenge' : 'inbox.challenge', { name: invite.hostName || tr('inbox.aFriend') });
      const game = variantInfo(invite.variant).title;
      sub = !invite.stake
        ? game
        : invite.sponsor === 'host'
          ? tr('inbox.sponsorHost', { variant: game })
          : invite.sponsor === 'guest'
            ? tr('inbox.sponsorGuest', { variant: game, cost: 2 * invite.stake })
            : tr('inbox.challengeStake', { variant: game, stake: invite.stake });
      action = {
        label: tr('inbox.accept'),
        onPress: () => {
          onDone();
          // Already seen here (with who pays): join straight away.
          router.push({ pathname: '/join/[code]', params: { code: invite.code, go: '1' } });
        },
      };
      // ✕ turns the challenge down, so the challenger isn't left waiting.
      dismissLabel = tr('inbox.decline');
      dismiss = () => {
        declineInvite({ code: invite.code }).catch(() => {});
        onDismiss();
      };
      break;
    }
    case 'accepted': {
      const { invite } = item;
      icon = 'play';
      hot = true;
      title = tr(invite.guest ? 'inbox.accepted' : 'inbox.joined', { name: invite.guestName || tr('inbox.aFriend') });
      sub = variantInfo(invite.variant).title;
      action = { label: tr('inbox.play'), onPress: () => go(invite.gameId!, invite.variant) };
      break;
    }
    case 'declined': {
      const { invite } = item;
      icon = 'close';
      title = tr('inbox.declined', { name: invite.guestName || tr('inbox.aFriend') });
      sub = variantInfo(invite.variant).title;
      action = null;
      break;
    }
    case 'rematch': {
      const { game } = item;
      const name = game.names?.[game.players[0] === uid ? 1 : 0] || tr('game.opponent');
      icon = 'restart';
      title = tr('home.rematchAsked', { name });
      sub = variantInfo(game.variant).title;
      action = {
        label: tr('inbox.accept'),
        onPress: () =>
          run(async () => {
            const { gameId } = await requestRematch({ gameId: game.id });
            // Both have asked now, so the new game exists; open it (or the old game, should it not).
            go(gameId ?? game.id, game.variant);
          }),
      };
      break;
    }
    case 'setup': {
      icon = item.task === 'link' ? 'globe' : 'user';
      hot = true;
      title = tr(item.task === 'link' ? 'inbox.linkTitle' : 'inbox.nameTitle');
      sub = tr(item.task === 'link' ? 'inbox.linkBody' : 'inbox.nameBody');
      action = {
        label: tr(item.task === 'link' ? 'inbox.linkAction' : 'inbox.nameAction'),
        onPress: () => {
          onDone();
          router.push('/profile');
        },
      };
      canDismiss = false; // disappears once it's done
      break;
    }
    case 'daily': {
      icon = 'crown';
      hot = true;
      title = tr('inbox.daily', { reward: item.reward });
      sub = tr('inbox.dailyStreak', { streak: item.streak });
      action = {
        label: tr('inbox.claim'),
        onPress: () =>
          run(async () => {
            const { coins, reward, streak } = await claimDailyBonus({});
            track('daily bonus', { reward, streak, from: 'inbox' });
            const text = tr('profile.dailyDone', { reward, streak, n: coins });
            addNews('daily', text);
            setDone(text);
          }),
      };
      canDismiss = false;
      break;
    }
    case 'announcement': {
      const a = item.announcement;
      icon = a.link?.startsWith('/shop') ? 'shop' : 'bell';
      hot = a.pinned || !item.seen;
      title = a.title;
      sub = a.body;
      // Posted when it went live (its start), or when it was written if it started at once.
      meta = ago(a.startsAt > a.createdAt ? a.startsAt : a.createdAt, tr);
      const link = a.link;
      action = link
        ? {
            label: a.linkLabel || tr('inbox.open'),
            onPress: () => {
              onDone();
              if (isAppLink(link)) router.push(link as '/shop');
              else Linking.openURL(link).catch(() => {});
            },
          }
        : null;
      canDismiss = !a.pinned; // a campaign stays while it runs
      if (a.reward) {
        const reward = a.reward;
        const claimed = !!item.progress?.claimedAt;
        tasks = reward.tasks.map((t, i) => ({
          label: tr(`task.${t.kind}`, { n: t.target }) + (t.variant ? ` · ${variantInfo(t.variant).title}` : ''),
          count: Math.min(t.target, item.progress?.counts?.[String(i)] ?? 0),
          target: t.target,
        }));
        if (claimed) {
          meta = `${tr('campaign.claimed', { coins: reward.coins })} · ${meta}`;
          action = null;
        } else if (rewardReady(item)) {
          hot = true;
          action = {
            label: tr('campaign.claim', { coins: reward.coins }),
            onPress: () =>
              run(async () => {
                const res = await claimCampaignReward({ id: a.id });
                const text = tr('campaign.claimedNews', { coins: res.reward, title: a.title, n: res.coins });
                addNews('coins', text);
                track('campaign reward', { reward: res.reward });
              }),
          };
          canDismiss = false;
        } else {
          meta = `${tr('campaign.reward', { coins: reward.coins })} · ${meta}`;
          canDismiss = false; // keep it while the player works on it
        }
      }
      break;
    }
    case 'news': {
      icon = item.news.kind === 'pro' ? 'crown' : item.news.kind === 'info' ? 'bell' : 'check';
      hot = !item.news.read;
      title = item.news.text;
      sub = ago(item.news.at, tr);
      const link = item.news.link;
      action =
        link && isAppLink(link)
          ? {
              label: tr('inbox.open'),
              onPress: () => {
                onDone();
                router.push(link as '/profile');
              },
            }
          : null;
      break;
    }
  }

  return (
    <View style={styles.row}>
      <View style={[styles.rowIcon, hot && styles.rowIconHot]}>
        <Icon name={icon} size={20} color={hot ? '#4A2300' : '#FFF4E0'} stroke={2.4} />
      </View>
      <View style={styles.text}>
        <Text style={[styles.title, hot && styles.hot, item.kind === 'news' && styles.newsTitle]} numberOfLines={3}>{done ?? title}</Text>
        {!done && (
          <Text style={[styles.sub, error ? styles.error : null]} numberOfLines={item.kind === 'announcement' ? 4 : 2}>{error ?? sub}</Text>
        )}
        {!done &&
          tasks.map((task, i) => (
            <View key={i} style={styles.task}>
              <Icon name={task.count >= task.target ? 'check' : 'play'} size={12} color={task.count >= task.target ? '#3BD16F' : '#8E7AB5'} stroke={3} />
              <Text style={[styles.taskText, task.count >= task.target && styles.taskDone]} numberOfLines={1}>
                {task.label}
              </Text>
              <Text style={[styles.taskCount, task.count >= task.target && styles.taskDone]}>
                {task.count}/{task.target}
              </Text>
            </View>
          ))}
        {!done && meta && <Text style={styles.meta}>{meta}</Text>}
      </View>
      {!done && canDismiss && <Btn tone="ghost" size="sm" icon="close" a11yLabel={dismissLabel} onPress={dismiss} />}
      {!done && action && <Btn tone="gold" size="sm" label={action.label} disabled={busy} onPress={action.onPress} />}
    </View>
  );
}

/** When good news arrived, roughly. */
function ago(at: number, tr: ReturnType<typeof useT>): string {
  const min = Math.max(0, Math.round((Date.now() - at) / 60_000));
  if (min < 1) return tr('inbox.justNow');
  if (min < 60) return tr('inbox.minutesAgo', { n: min });
  const h = Math.round(min / 60);
  return h < 24 ? tr('inbox.hoursAgo', { n: h }) : tr('inbox.daysAgo', { n: Math.round(h / 24) });
}

const styles = StyleSheet.create({
  // Sized and lipped like the coin pill beside it.
  bell: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2A1846',
    borderWidth: 2,
    borderColor: '#4B2C78',
    // A darker purple lip, not near-black: black read as a shadow band across the button.
    borderBottomWidth: 4,
    borderBottomColor: '#33205C',
    ...drop,
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -6,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    backgroundColor: '#FF5A4E',
    borderWidth: 2,
    borderColor: '#2A1846',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: fonts.black, fontSize: 11, color: '#FFF4E0' },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)' },
  panel: {
    position: 'absolute',
    left: 12,
    right: 12,
    maxWidth: 480,
    alignSelf: 'center',
    maxHeight: '70%',
    padding: 14,
    gap: 10,
    borderRadius: 20,
    backgroundColor: '#1F1336',
    borderWidth: 2,
    borderColor: '#FFC93C',
    ...drop,
  },
  heading: { fontFamily: fonts.display, fontSize: 20, color: '#FFF4E0' },
  empty: { fontFamily: fonts.bold, fontSize: 14, color: '#C9B6E8', paddingVertical: 12, textAlign: 'center' },
  list: { flexGrow: 0 },
  listInner: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: 'rgba(13,8,32,0.6)' },
  rowIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#4B2C78' },
  rowIconHot: { backgroundColor: '#FFC93C' },
  text: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.display, fontSize: 16, color: '#FFF4E0' },
  hot: { color: '#FFC93C' },
  newsTitle: { fontFamily: fonts.black, fontSize: 14 },
  sub: { fontFamily: fonts.bold, fontSize: 13, color: '#C9B6E8' },
  error: { color: '#FF6B6B' },
  meta: { fontFamily: fonts.bold, fontSize: 12, color: '#8E7AB5' },
  task: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  taskText: { flex: 1, fontFamily: fonts.bold, fontSize: 12, color: '#C9B6E8' },
  taskCount: { fontFamily: fonts.black, fontSize: 12, color: '#C9B6E8', fontVariant: ['tabular-nums'] },
  taskDone: { color: '#3BD16F' },
});
