import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Extends app.json. Plugins that need accounts are only added when configured,
 * so builds work before those accounts exist:
 * - Sentry source-map upload: SENTRY_ORG + SENTRY_PROJECT (+ SENTRY_AUTH_TOKEN as an EAS secret).
 * - EAS project id (from `eas init`): EAS_PROJECT_ID, enables EAS Update.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const plugins = [...(config.plugins ?? [])];
  const { SENTRY_ORG, SENTRY_PROJECT, SENTRY_URL, EAS_PROJECT_ID } = process.env;
  if (SENTRY_ORG && SENTRY_PROJECT) {
    plugins.push([
      '@sentry/react-native/expo',
      { url: SENTRY_URL || 'https://sentry.io/', organization: SENTRY_ORG, project: SENTRY_PROJECT },
    ]);
  }
  return {
    ...config,
    name: config.name ?? 'Bao',
    slug: config.slug ?? 'bao',
    plugins,
    ...(EAS_PROJECT_ID
      ? {
          extra: { ...config.extra, eas: { projectId: EAS_PROJECT_ID } },
          updates: { url: `https://u.expo.dev/${EAS_PROJECT_ID}` },
        }
      : {}),
  };
};
