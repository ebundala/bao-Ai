import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { en, StringKey } from './en';
import { sw } from './sw';

export type Lang = 'en' | 'sw';
export type LangSetting = Lang | 'auto';
export type { StringKey };

const DICTS: Record<Lang, Record<StringKey, string>> = { en, sw };
const STORAGE_KEY = 'bao.language';

const deviceLang = (): Lang => (getLocales()[0]?.languageCode === 'sw' ? 'sw' : 'en');

/** Current language for code outside components (labels, notices, errors). */
let current: Lang = deviceLang();

/** Translate a key, filling {placeholders}. Falls back to English, then the key. */
export function t(key: StringKey, vars?: Record<string, string | number>): string {
  const template = DICTS[current][key] ?? en[key] ?? key;
  return vars ? template.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : template;
}

interface I18n {
  lang: Lang;
  setting: LangSetting;
  setLanguage: (s: LangSetting) => void;
  t: typeof t;
}

const I18nContext = createContext<I18n>({ lang: current, setting: 'auto', setLanguage: () => {}, t });

export function I18nProvider({ children }: { children: ReactNode }) {
  const [setting, setSetting] = useState<LangSetting>('auto');
  const [lang, setLang] = useState<Lang>(current);

  const apply = useCallback((s: LangSetting) => {
    const next = s === 'auto' ? deviceLang() : s;
    current = next;
    setSetting(s);
    setLang(next);
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (saved === 'en' || saved === 'sw' || saved === 'auto') apply(saved);
      })
      .catch(() => {});
  }, [apply]);

  const setLanguage = useCallback(
    (s: LangSetting) => {
      apply(s);
      AsyncStorage.setItem(STORAGE_KEY, s).catch(() => {});
    },
    [apply],
  );

  return <I18nContext.Provider value={{ lang, setting, setLanguage, t }}>{children}</I18nContext.Provider>;
}

/** Use in components so they re-render when the language changes. */
export const useI18n = () => useContext(I18nContext);
export const useT = () => useI18n().t;
