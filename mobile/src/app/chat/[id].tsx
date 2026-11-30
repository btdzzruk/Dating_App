import Feather from '@expo/vector-icons/Feather';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/components/ui';
import { C, R, S } from '@/constants/theme';
import { api, ApiError, type Message } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { presenceLabel } from '@/lib/format';
import { addMessage, EMPTY_HISTORY, mergeLatest, prependOlder } from '@/lib/messages';
import { confirmBlock as askBlock, report as askReport } from '@/lib/safety';
import { getSocket } from '@/lib/socket';
import { usePresence } from '@/lib/use-presence';
import { useTyping } from '@/lib/use-typing';

export default function ChatScreen() {
  const {
    id: matchId,
    userId: otherId,
    name,
    photo,
  } = useLocalSearchParams<{ id: string; userId?: string; name?: string; photo?: string }>();
  const { session } = useAuth();
  const { presence, now } = usePresence(matchId);
  const { otherTyping, notifyTyping, resetTyping } = useTyping(matchId, session?.userId);
  const [history, setHistory] = useState(EMPTY_HISTORY);
  const [older, setOlder] = useState<'idle' | 'loading' | 'error'>('idle');
  const { messages, hasMore } = history;
  const newestFirst = useMemo(() => [...messages].reverse(), [messages]);
  const [text, setText] = useState('');
  const listRef = useRef<FlatList<Message>>(null);
  const closed = useRef(false);

  const closeChat = useCallback((reason: string) => {
    if (closed.current) return;
    closed.current = true;
    Alert.alert('Thông báo', reason, [{ text: 'OK', onPress: () => router.back() }]);
  }, []);

  useEffect(() => {
    const s = getSocket();
    const load = () => {
      api<Message[]>(`/matches/${matchId}/messages`)
        .then((list) => setHistory((cur) => mergeLatest(cur, list)))
        .catch((e) => {
          if (e instanceof ApiError && e.status === 403) closeChat('Cuộc trò chuyện này không còn khả dụng.');
        });
      if (s?.connected) s.emit('message:read', { matchId });
    };
    load();
    s?.on('connect', load); // quay lại app / có mạng lại → lấy tin nhắn đã lỡ

    const onNew = ({ message }: { message: Message }) => {
      if (message.match_id !== matchId) return;
      setHistory((cur) => addMessage(cur, message));
      if (message.sender_id !== session?.userId) s?.emit('message:read', { matchId });
    };
    const onRead = (e: { matchId: string }) => {
      if (e.matchId !== matchId) return;
      setHistory((cur) => ({
        ...cur,
        messages: cur.messages.map((m) => (m.read_at ? m : { ...m, read_at: new Date().toISOString() })),
      }));
    };
    const onRemoved = (e: { matchId: string }) => {
      if (e.matchId === matchId) closeChat('Cuộc trò chuyện này đã kết thúc.');
    };
    s?.on('message:new', onNew);
    s?.on('message:read', onRead);
    s?.on('match:removed', onRemoved);
    return () => {
      s?.off('connect', load);
      s?.off('message:new', onNew);
      s?.off('message:read', onRead);
      s?.off('match:removed', onRemoved);
    };
  }, [matchId, session?.userId, closeChat]);

  function loadOlder() {
    const oldest = messages[0];
    if (!oldest || !hasMore || older === 'loading') return;
    setOlder('loading');
    api<Message[]>(`/matches/${matchId}/messages?before=${oldest.id}`)
      .then((page) => {
        setHistory((cur) => prependOlder(cur, oldest.id, page));
        setOlder('idle');
      })
      .catch(() => setOlder('error')); // chờ người dùng bấm thử lại, không tự gọi liên tục
  }

  const append = (m: Message) => {
    setHistory((cur) => addMessage(cur, m));
    listRef.current?.scrollToOffset({ offset: 0, animated: true }); // đang đọc tin cũ thì quay về tin vừa gửi
  };

  function send() {
    const content = text.trim();
    if (!content) return;
    setText('');
    resetTyping();
    const s = getSocket();
    if (s?.connected) {
      s.timeout(10000).emit(
        'message:send',
        { matchId, content },
        (err: Error | null, res?: { message?: Message; error?: string }) => {
          if (res?.message) return append(res.message);
          setText(content);
          Alert.alert(
            'Chưa gửi được',
            err ? 'Mất kết nối, thử lại nhé.' : 'Bạn không thể nhắn trong cuộc trò chuyện này nữa.',
          );
        },
      );
    } else {
      // Không có socket → gửi qua REST
      api<Message>(`/matches/${matchId}/messages`, { method: 'POST', body: { content } })
        .then(append)
        .catch((e) => {
          setText(content);
          Alert.alert('Chưa gửi được', (e as Error).message);
        });
    }
  }

  function changeText(value: string) {
    setText(value);
    if (value.trim()) notifyTyping();
  }

  const leave = () => {
    closed.current = true;
    router.back();
  };

  function unmatch() {
    Alert.alert('Huỷ tương hợp?', 'Cuộc trò chuyện sẽ biến mất với cả hai, và hai bạn không thể tương hợp lại.', [
      { text: 'Không', style: 'cancel' },
      {
        text: 'Huỷ tương hợp',
        style: 'destructive',
        onPress: () => {
          closed.current = true;
          api(`/matches/${matchId}`, { method: 'DELETE' })
            .then(() => router.back())
            .catch((e) => Alert.alert('Lỗi', (e as Error).message));
        },
      },
    ]);
  }

  function openMenu() {
    if (!otherId) return;
    Alert.alert(name ?? 'Tuỳ chọn', undefined, [
      { text: 'Huỷ tương hợp', onPress: unmatch },
      { text: 'Báo cáo', onPress: () => askReport(otherId, name, leave) },
      { text: 'Chặn', style: 'destructive', onPress: () => askBlock(otherId, name, leave) },
      { text: 'Đóng', style: 'cancel' },
    ]);
  }

  const lastMine = [...messages].reverse().find((m) => m.sender_id === session?.userId);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Feather name="chevron-left" size={26} color={C.text} />
        </Pressable>
        <Pressable
          style={styles.headerUser}
          disabled={!otherId}
          onPress={() => otherId && router.push({ pathname: '/user/[id]', params: { id: otherId } })}>
          <Avatar uri={photo || undefined} size={40} online={presence?.online} />
          <View style={{ flexShrink: 1 }}>
            <Text style={styles.headerName} numberOfLines={1}>
              {name}
            </Text>
            {otherTyping ? (
              <Text style={[styles.headerStatus, { color: C.primary }]}>Đang nhập...</Text>
            ) : presence ? (
              <Text style={[styles.headerStatus, presence.online && { color: C.online }]}>
                {presenceLabel(presence, now)}
              </Text>
            ) : null}
          </View>
        </Pressable>
        {otherId ? (
          <Pressable onPress={openMenu} hitSlop={12} style={{ marginLeft: 'auto', padding: 4 }}>
            <Feather name="more-vertical" size={20} color={C.textMuted} />
          </Pressable>
        ) : null}
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FlatList
          ref={listRef}
          data={newestFirst}
          inverted
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: S.lg, gap: S.sm }}
          // Đang đọc tin cũ mà có tin mới thì giữ nguyên chỗ đọc; đang ở cuối thì cuộn theo tin mới
          maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: 80 }}
          onEndReached={() => older === 'idle' && loadOlder()}
          onEndReachedThreshold={0.5}
          ListFooterComponent={
            older === 'loading' ? (
              <ActivityIndicator color={C.primary} style={styles.older} />
            ) : older === 'error' ? (
              <Pressable onPress={loadOlder} hitSlop={8} style={styles.older}>
                <Text style={styles.olderRetry}>Không tải được tin cũ. Bấm để thử lại</Text>
              </Pressable>
            ) : undefined
          }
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
            onChangeText={changeText}
            onSubmitEditing={send}
            returnKeyType="send"
            maxLength={2000}
          />
          <Pressable style={[styles.sendBtn, !text.trim() && { opacity: 0.5 }]} onPress={send} disabled={!text.trim()}>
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
  headerUser: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: S.md },
  headerName: { fontSize: 17, fontWeight: '600', color: C.text },
  headerStatus: { fontSize: 12, color: C.textMuted, marginTop: 1 },
  bubble: { maxWidth: '78%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18 },
  mine: { alignSelf: 'flex-end', backgroundColor: C.primary, borderBottomRightRadius: 4 },
  theirs: { alignSelf: 'flex-start', backgroundColor: C.card, borderBottomLeftRadius: 4 },
  status: { alignSelf: 'flex-end', fontSize: 10, color: C.textMuted, marginTop: 2 },
  older: { paddingVertical: S.md, alignSelf: 'center' },
  olderRetry: { fontSize: 13, color: C.primary },
  empty: { textAlign: 'center', color: C.textMuted, marginTop: S.xxl, paddingHorizontal: S.xl },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: S.sm, padding: S.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border },
  input: { flex: 1, backgroundColor: C.card, borderRadius: R.pill, paddingHorizontal: S.lg, paddingVertical: 10, fontSize: 15, color: C.text },
  sendBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
});
