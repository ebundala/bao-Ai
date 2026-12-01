import type { GameSettings } from '@bao/engine';
import type { Lang } from '@/i18n';

/**
 * Numbers from the remote settings, ready to drop into text ({cut}, {tables}…), so guides
 * and hints always say what the game actually does.
 */
export function settingsVars(s: GameSettings, lang: Lang): Record<string, string | number> {
  const or = lang === 'sw' ? 'au' : 'or';
  const list = (xs: number[]) => (xs.length < 2 ? String(xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} ${or} ${xs[xs.length - 1]}`);
  return {
    cut: percent(s.rake),
    tables: list(s.stakeTables),
    turnSeconds: s.turnSeconds,
    botSeconds: s.botOfferSeconds,
    win: s.leaguePointsWin,
    draw: s.leaguePointsDraw,
  };
}

/** 0.1 → "10%", 0.125 → "12.5%". */
export const percent = (share: number) => `${Math.round(share * 1000) / 10}%`;

/** Fills {placeholders} in a text; unknown ones are left as they are. */
export const fillVars = (text: string, vars: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
