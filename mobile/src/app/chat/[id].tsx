import Feather from '@expo/vector-icons/Feather';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/components/ui';
import { C, R, S } from '@/constants/theme';
import { api, type Message } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { getSocket } from '@/lib/socket';

export default function ChatScreen() {
  const { id: matchId, name, photo } = useLocalSearchParams<{ id: string; name?: string; photo?: string }>();
  const { session } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const listRef = useRef<FlatList<Message>>(null);

  useEffect(() => {
    api<Message[]>(`/matches/${matchId}/messages`)
      .then(setMessages)
      .catch(() => {});
    const s = getSocket();
    s?.emit('message:read', { matchId });

    const onNew = ({ message }: { message: Message }) => {
      if (message.match_id !== matchId) return;
      setMessages((cur) => (cur.some((m) => m.id === message.id) ? cur : [...cur, message]));
      if (message.sender_id !== session?.userId) s?.emit('message:read', { matchId });
    };
    const onRead = (e: { matchId: string }) => {
      if (e.matchId !== matchId) return;
      setMessages((cur) => cur.map((m) => (m.read_at ? m : { ...m, read_at: new Date().toISOString() })));
    };
    s?.on('message:new', onNew);
    s?.on('message:read', onRead);
    return () => {
      s?.off('message:new', onNew);
      s?.off('message:read', onRead);
    };
  }, [matchId, session?.userId]);

  function send() {
    const content = text.trim();
    if (!content) return;
    setText('');
    const s = getSocket();
    if (s?.connected) {
      s.emit('message:send', { matchId, content }, (res: { message?: Message }) => {
        if (res.message) setMessages((cur) => [...cur, res.message!]);
      });
    } else {
      // Không có socket → gửi qua REST
      api<Message>(`/matches/${matchId}/messages`, { method: 'POST', body: { content } })
        .then((m) => setMessages((cur) => [...cur, m]))
        .catch(() => setText(content));
    }
  }

  const lastMine = [...messages].reverse().find((m) => m.sender_id === session?.userId);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Feather name="chevron-left" size={26} color={C.text} />
        </Pressable>
        <Avatar uri={photo || undefined} size={40} />
        <Text style={styles.headerName}>{name}</Text>
        {/* TODO: menu Báo cáo / Chặn / Huỷ tương hợp (POST /users/:id/report, /block, DELETE /matches/:id) */}
        <Feather name="more-vertical" size={20} color={C.textMuted} style={{ marginLeft: 'auto' }} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: S.lg, gap: S.sm }}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
          ListEmptyComponent={
            <Text style={styles.empty}>Hai bạn đã tương hợp. Gửi một lời chào thật dễ thương nhé!</Text>
          }
          renderItem={({ item }) => {
            const mine = item.sender_id === session?.userId;
            return (
              <View>
                <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
                  <Text style={{ color: mine ? C.white : C.text }}>{item.content}</Text>
                </View>
                {item.id === lastMine?.id && (
                  <Text style={styles.status}>{item.read_at ? 'Đã xem' : 'Đã gửi'}</Text>
                )}
              </View>
            );
          }}
        />
        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            placeholder="Nhắn một lời chào..."
            placeholderTextColor={C.textMuted}
            value={text}
            onChangeText={setText}
            onSubmitEditing={send}
            returnKeyType="send"
          />
          <Pressable style={styles.sendBtn} onPress={send}>
            <Feather name="send" size={18} color={C.white} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.md,
    paddingHorizontal: S.md,
    paddingVertical: S.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
  },
  headerName: { fontSize: 17, fontWeight: '600', color: C.text },
  bubble: { maxWidth: '78%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18 },
  mine: { alignSelf: 'flex-end', backgroundColor: C.primary, borderBottomRightRadius: 4 },
  theirs: { alignSelf: 'flex-start', backgroundColor: C.card, borderBottomLeftRadius: 4 },
  status: { alignSelf: 'flex-end', fontSize: 10, color: C.textMuted, marginTop: 2 },
  empty: { textAlign: 'center', color: C.textMuted, marginTop: S.xxl, paddingHorizontal: S.xl },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: S.sm, padding: S.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border },
  input: { flex: 1, backgroundColor: C.card, borderRadius: R.pill, paddingHorizontal: S.lg, paddingVertical: 10, fontSize: 15, color: C.text },
  sendBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
});
