import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { MonetizeProvider } from '@/monetize/context';
import { AccountProvider } from '@/online/account';
import { useNotificationRouting } from '@/online/notifications';
import { useTheme } from '@/theme';

export default function RootLayout() {
  const t = useTheme();
  useNotificationRouting();
  return (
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
  );
}
