import { LilitaOne_400Regular } from '@expo-google-fonts/lilita-one/400Regular';
import { Nunito_700Bold } from '@expo-google-fonts/nunito/700Bold';
import { Nunito_800ExtraBold } from '@expo-google-fonts/nunito/800ExtraBold';
import { Nunito_900Black } from '@expo-google-fonts/nunito/900Black';
import * as Device from 'expo-device';
import { useFonts } from 'expo-font';
import { Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useWindowDimensions } from 'react-native';
import { I18nProvider } from '@/i18n';
import { MonetizeProvider } from '@/monetize/context';
import { trackScreen } from '@/monitoring/analytics';
import { Sentry } from '@/monitoring/sentry';
import { AccountProvider } from '@/online/account';
import { useInstallReferrer } from '@/online/installReferrer';
import { watchStaleBuild } from '@/online/staleBuild';
import { useNotificationRouting } from '@/online/notifications';
import { isTurned } from '@/game/useBoardSizing';
import { VARIANTS, variantInfo } from '@/game/variants';

import { fonts, useTheme } from '@/theme';

// Web: reload once if a deploy replaced the scripts this tab started with.
watchStaleBuild();

/**
 * Phones are held upright everywhere except the game, which turns itself to landscape
 * (GameView). Tablets fit every screen either way, so they follow the device.
 */
const ORIENTATION = Device.deviceType === Device.DeviceType.TABLET ? 'default' : 'portrait';

/**
 * A game played sideways opens already full screen and in landscape, with a fade instead of
 * the sideways slide. Waiting for the game to ask (GameView) would show the board stuck,
 * turned inside the upright screen, until the phone caught up.
 */
function gameOptions(variant: unknown, width: number, height: number) {
  if (ORIENTATION !== 'portrait' || !VARIANTS.some((v) => v.id === variant)) return {};
  if (!isTurned(variantInfo(variant as never), width, height)) return {};
  return { orientation: 'landscape', headerShown: false, statusBarHidden: true, animation: 'fade' } as const;
}

// Keep the splash up until the game's fonts are in, so the first frame already looks right.
SplashScreen.preventAutoHideAsync().catch(() => {});

/** Opens the game a tapped notification points to; mounted with the navigator. */
function NotificationRouting() {
  useNotificationRouting();
  useInstallReferrer();
  return null;
}

function RootLayout() {
  const t = useTheme();
  const pathname = usePathname();
  const { width, height } = useWindowDimensions();
  const [loaded, error] = useFonts({ LilitaOne_400Regular, Nunito_700Bold, Nunito_800ExtraBold, Nunito_900Black });
  const ready = loaded || !!error;
  useEffect(() => trackScreen(pathname), [pathname]);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) return null;

  return (
    <I18nProvider>
      <AccountProvider>
        <MonetizeProvider>
          <StatusBar style="light" />
          <NotificationRouting />
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: t.bg },
              headerTintColor: t.accent,
              headerTitleStyle: { fontFamily: fonts.display, fontSize: 22, color: t.text },
              headerShadowVisible: false,
              contentStyle: { backgroundColor: t.bgDeep },
              orientation: ORIENTATION,
            }}
          >
            <Stack.Screen name="index" options={{ headerShown: false }} />
            <Stack.Screen
              name="game/[variant]"
              options={({ route }) => ({ title: '', ...gameOptions((route.params as { variant?: string })?.variant, width, height) })}
            />
            <Stack.Screen
              name="online/[gameId]"
              options={({ route }) => gameOptions((route.params as { variant?: string })?.variant, width, height)}
            />
          </Stack>
        </MonetizeProvider>
      </AccountProvider>
    </I18nProvider>
  );
}

// Sentry's wrapper catches render errors; it does nothing until a DSN is configured.
export default Sentry.wrap(RootLayout);
