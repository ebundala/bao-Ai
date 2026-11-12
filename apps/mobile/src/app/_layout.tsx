import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { I18nProvider } from '@/i18n';
import { MonetizeProvider } from '@/monetize/context';
import { trackScreen } from '@/monitoring/analytics';
import { Sentry } from '@/monitoring/sentry';
import { AccountProvider } from '@/online/account';
import { useNotificationRouting } from '@/online/notifications';
import { useTheme } from '@/theme';

function RootLayout() {
  const t = useTheme();
  const pathname = usePathname();
  useNotificationRouting();
  useEffect(() => trackScreen(pathname), [pathname]);

  return (
    <I18nProvider>
      <AccountProvider>
        <MonetizeProvider>
          <StatusBar style="auto" />
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: t.bg },
              headerTintColor: t.text,
              headerShadowVisible: false,
              contentStyle: { backgroundColor: t.bg },
            }}
          >
            <Stack.Screen name="index" options={{ headerShown: false }} />
            <Stack.Screen name="game/[variant]" options={{ title: '' }} />
          </Stack>
        </MonetizeProvider>
      </AccountProvider>
    </I18nProvider>
  );
}

// Sentry's wrapper catches render errors; it does nothing until a DSN is configured.
export default Sentry.wrap(RootLayout);
