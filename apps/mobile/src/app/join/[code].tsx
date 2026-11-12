import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { errorText, joinInvite } from '@/online/api';
import { ensureSignedIn } from '@/online/firebase';
import { registerForPush } from '@/online/push';
import { useTheme } from '@/theme';

/** Opened from an invite link (bao://join/CODE or https://…/join/CODE) or the code box. */
export default function JoinScreen() {
  const t = useTheme();
  const { code } = useLocalSearchParams<{ code: string }>();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current || !code) return;
    started.current = true;
    ensureSignedIn()
      .then(() => joinInvite({ code }))
      .then(({ gameId }) => {
        registerForPush();
        router.replace({ pathname: '/online/[gameId]', params: { gameId } });
      })
      .catch((e) => setError(errorText(e)));
  }, [code]);

  return (
    <View style={[styles.page, { backgroundColor: t.bg }]}>
      <Stack.Screen options={{ title: 'Joining game' }} />
      {error ? (
        <>
          <Text style={[styles.error, { color: t.text }]}>{error}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace('/friends')}
            style={[styles.button, { backgroundColor: t.accent }]}
          >
            <Text style={styles.buttonText}>Try another code</Text>
          </Pressable>
        </>
      ) : (
        <>
          <ActivityIndicator color={t.accent} />
          <Text style={{ color: t.muted }}>Joining game {code}…</Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  error: { fontSize: 17, fontWeight: '700', textAlign: 'center' },
  button: { borderRadius: 999, paddingVertical: 14, paddingHorizontal: 24, minHeight: 48 },
  buttonText: { color: '#fff', fontWeight: '800', fontSize: 16 },
});
