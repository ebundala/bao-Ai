import { CHAT_EMOJI, QUICK_CHATS } from '@bao/engine';
import { ComponentRef, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSettings } from '@/online/account';
import type { ChatEntry } from '@/online/api';
import type { Chat } from '@/online/useChat';
import { StringKey, useT } from '@/i18n';
import { fonts, useTheme } from '@/theme';
import { Btn } from '@/ui/Btn';
import { Icon } from '@/ui/Icon';

/** What a message says, in the reader's language for ready-made phrases. */
export function useChatText() {
  const tr = useT();
  return (m: ChatEntry) => (m.quick ? tr(`chat.quick.${m.quick}` as StringKey) : (m.text ?? ''));
}

/** Round chat button with the number of unread messages. */
export function ChatButton({ chat, size = 44 }: { chat: Chat; size?: number }) {
  const t = useTheme();
  const tr = useT();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={chat.unread ? `${tr('chat.title')}, ${chat.unread}` : tr('chat.title')}
      onPress={() => chat.setOpen(true)}
      hitSlop={6}
      style={({ pressed }) => [
        styles.chatButton,
        { width: size, height: size, borderRadius: size * 0.32, backgroundColor: t.cardHi, borderColor: t.border, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <Icon name="chat" size={size * 0.5} color={t.teal} stroke={2.4} />
      {chat.unread > 0 && (
        <View style={[styles.unread, { backgroundColor: t.capture }]}>
          <Text style={styles.unreadText}>{chat.unread > 9 ? '9+' : chat.unread}</Text>
        </View>
      )}
    </Pressable>
  );
}

/** A speech bubble with the opponent's latest message; tap to open the chat. */
export function ChatBubble({ chat, side }: { chat: Chat; side: 'right' | 'below' }) {
  const t = useTheme();
  const text = useChatText();
  if (!chat.bubble) return null;
  return (
    <Pressable
      onPress={() => chat.setOpen(true)}
      accessibilityLiveRegion="polite"
      style={[
        styles.bubble,
        side === 'right' ? styles.bubbleRight : styles.bubbleBelow,
        { backgroundColor: t.text, borderColor: t.north },
      ]}
    >
      <Text numberOfLines={3} style={[styles.bubbleText, { color: '#2A1846' }]}>
        {text(chat.bubble)}
      </Text>
    </Pressable>
  );
}

/** The chat: messages, one-tap phrases and emoji, and a text box. Shown over the game. */
export function ChatPanel({ chat, width, height }: { chat: Chat; width: number; height?: number }) {
  const t = useTheme();
  const tr = useT();
  const text = useChatText();
  const settings = useSettings();
  const [draft, setDraft] = useState('');
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    const id = setTimeout(() => list.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(id);
  }, [chat.messages.length]);

  const sendDraft = async () => {
    const msg = draft.trim();
    if (!msg || chat.sending) return;
    if (await chat.send({ text: msg })) setDraft('');
  };

  return (
    <View style={styles.layer}>
      <Pressable style={styles.cover} onPress={() => chat.setOpen(false)} accessibilityLabel={tr('game.close')} />
      <View style={[styles.panel, { width, height, backgroundColor: t.cardHi, borderColor: t.teal }]}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: t.text }]}>{tr('chat.title')}</Text>
          <Pressable accessibilityRole="button" onPress={chat.toggleMute} hitSlop={8}>
            <Text style={[styles.mute, { color: t.accent }]}>{tr(chat.muted ? 'chat.unmute' : 'chat.mute')}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={tr('game.close')} onPress={() => chat.setOpen(false)} hitSlop={10}>
            <Icon name="close" size={22} color={t.muted} stroke={2.8} />
          </Pressable>
        </View>

        <ScrollView ref={list} style={styles.list} contentContainerStyle={styles.listContent}>
          {chat.messages.length === 0 ? (
            <Text style={[styles.empty, { color: t.muted }]}>{tr('chat.empty')}</Text>
          ) : (
            chat.messages.map((m) => {
              const mine = m.uid === chat.uid;
              return (
                <View
                  key={m.id}
                  style={[
                    styles.msg,
                    mine ? styles.mine : styles.theirs,
                    mine ? { backgroundColor: '#2EC4B6' } : { backgroundColor: '#3A2260' },
                  ]}
                >
                  <Text style={[styles.msgText, { color: mine ? '#06231F' : t.text }]}>{text(m)}</Text>
                </View>
              );
            })
          )}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipRow}>
          {QUICK_CHATS.map((q) => (
            <Pressable
              key={q}
              accessibilityRole="button"
              disabled={chat.sending}
              onPress={() => chat.send({ quick: q })}
              style={({ pressed }) => [styles.chip, { borderColor: '#2EC4B6', opacity: pressed || chat.sending ? 0.6 : 1 }]}
            >
              <Text style={[styles.chipText, { color: t.teal }]}>{tr(`chat.quick.${q}` as StringKey)}</Text>
            </Pressable>
          ))}
          {CHAT_EMOJI.map((e) => (
            <Pressable
              key={e}
              accessibilityRole="button"
              disabled={chat.sending}
              onPress={() => chat.send({ text: e })}
              style={({ pressed }) => [styles.emoji, { opacity: pressed || chat.sending ? 0.6 : 1 }]}
            >
              <Text style={styles.emojiText}>{e}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {chat.error ? <Text style={[styles.error, { color: t.capture }]}>{chat.error}</Text> : null}
        <View style={styles.inputRow}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={sendDraft}
            placeholder={tr('chat.placeholder')}
            placeholderTextColor={t.muted}
            maxLength={settings.chatMaxLength}
            returnKeyType="send"
            style={[styles.input, { color: t.text, borderColor: t.border, backgroundColor: t.bgDeep }]}
          />
          <Btn tone="teal" size="sm" label={tr('chat.send')} disabled={!draft.trim() || chat.sending} onPress={sendDraft} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chatButton: { borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  unread: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadText: { color: '#FFF4E0', fontSize: 11, fontFamily: fonts.black },
  bubble: {
    position: 'absolute',
    zIndex: 20,
    elevation: 8,
    // A set width: as an absolutely placed child of the small avatar it would otherwise shrink.
    width: 200,
    borderWidth: 2,
    borderRadius: 14,
    paddingVertical: 8,
    paddingHorizontal: 12,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  bubbleRight: { left: '100%', top: 0, marginLeft: 8, borderTopLeftRadius: 4 },
  bubbleBelow: { top: '100%', right: 0, marginTop: 6, borderTopRightRadius: 4 },
  bubbleText: { fontSize: 14, fontFamily: fonts.black },
  layer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 30,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  cover: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  panel: { borderWidth: 3, borderRadius: 24, padding: 12, gap: 8, maxHeight: '100%' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  title: { flex: 1, fontSize: 22, fontFamily: fonts.display },
  mute: { fontSize: 13, fontFamily: fonts.black },
  list: { flexGrow: 1, flexShrink: 1, minHeight: 60 },
  listContent: { gap: 6, paddingVertical: 4 },
  empty: { fontSize: 14, fontFamily: fonts.bold, textAlign: 'center', paddingVertical: 12 },
  msg: { maxWidth: '80%', borderRadius: 14, paddingVertical: 7, paddingHorizontal: 11 },
  mine: { alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  theirs: { alignSelf: 'flex-start', borderBottomLeftRadius: 4 },
  msgText: { fontSize: 15, fontFamily: fonts.bold },
  chipRow: { flexGrow: 0 },
  chips: { gap: 8, alignItems: 'center' },
  chip: { borderWidth: 2, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12 },
  chipText: { fontSize: 14, fontFamily: fonts.black },
  emoji: { paddingHorizontal: 2 },
  emojiText: { fontSize: 24 },
  error: { fontSize: 13, fontFamily: fonts.black },
  inputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: { flex: 1, borderWidth: 2, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, fontSize: 15, fontFamily: fonts.bold, minHeight: 48 },
});
