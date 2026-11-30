import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Extends app.json. Plugins that need accounts are only added when configured,
 * so builds work before those accounts exist:
 * - Sentry source-map upload: SENTRY_ORG + SENTRY_PROJECT (+ SENTRY_AUTH_TOKEN as an EAS secret).
 * - EAS project id: app.json's extra.eas.projectId, or EAS_PROJECT_ID to override it.
 *   It enables EAS Update (OTA): `pnpm update:preview` / `pnpm update:production`.
 * - EAS_UPDATE_CHANNEL: the update channel baked into a build made without EAS
 *   (`expo run:android`). `eas build` and `eas build --local` set it from eas.json instead.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const plugins = [...(config.plugins ?? [])];
  const SENTRY_ORG = process.env.SENTRY_ORG;
  const SENTRY_PROJECT = process.env.SENTRY_PROJECT;
  const SENTRY_URL = process.env.SENTRY_URL;
  const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID;
  const EAS_UPDATE_CHANNEL = process.env.EAS_UPDATE_CHANNEL;
  if (SENTRY_ORG && SENTRY_PROJECT) {
    plugins.push([
      '@sentry/react-native/expo',
      { url: SENTRY_URL || 'https://sentry.io/', organization: SENTRY_ORG, project: SENTRY_PROJECT },
    ]);
  }
  const projectId: string | undefined = EAS_PROJECT_ID || config.extra?.eas?.projectId;
  return {
    ...config,
    name: config.name ?? 'Bao',
    slug: config.slug ?? 'bao',
    plugins,
    ...(projectId
      ? {
          extra: { ...config.extra, eas: { ...config.extra?.eas, projectId } },
          updates: {
            ...config.updates,
            url: `https://u.expo.dev/${projectId}`,
            ...(EAS_UPDATE_CHANNEL ? { requestHeaders: { 'expo-channel-name': EAS_UPDATE_CHANNEL } } : {}),
          },
        }
      : {}),
  };
};
