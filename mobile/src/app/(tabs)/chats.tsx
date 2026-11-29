import Feather from '@expo/vector-icons/Feather';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NotificationBell } from '@/components/notification-bell';
import { AppHeader, Avatar, Banner, CountBadge } from '@/components/ui';
import { C, R, S } from '@/constants/theme';
import { api, type MatchItem, type Presence } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { timeAgo } from '@/lib/format';
import { getSocket } from '@/lib/socket';

function openChat(m: MatchItem) {
  router.push({ pathname: '/chat/[id]', params: { id: m.match_id, userId: m.user.id, name: m.user.name, photo: m.user.photos[0] ?? '' } });
}

export default function ChatsScreen() {
  const { session } = useAuth();
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [query, setQuery] = useState('');

  const load = useCallback(() => {
    api<MatchItem[]>('/matches')
      .then(setMatches)
      .catch(() => {});
  }, []);

  useFocusEffect(load);

  // Cập nhật realtime khi có tin nhắn / match mới
  useEffect(() => {
    const s = getSocket();
    s?.on('message:new', load);
    s?.on('match:new', load);
    s?.on('match:removed', load);
    s?.on('connect', load); // có thể đã lỡ sự kiện lúc mất kết nối
    const onPresence = (p: Presence) =>
      setMatches((cur) => cur.map((m) => (m.user.id === p.userId ? { ...m, user: { ...m.user, online: p.online } } : m)));
    s?.on('presence', onPresence);
    return () => {
      s?.off('message:new', load);
      s?.off('match:new', load);
      s?.off('match:removed', load);
      s?.off('connect', load);
      s?.off('presence', onPresence);
    };
  }, [load]);

  const recent = useMemo(
    () => [...matches].sort((a, b) => +new Date(b.matched_at) - +new Date(a.matched_at)).slice(0, 8),
    [matches],
  );
  const conversations = useMemo(() => {
    const q = query.trim().toLowerCase();
    return matches.filter(
      (m) =>
        m.last_message &&
        (!q || m.user.name.toLowerCase().includes(q) || m.last_message.content.toLowerCase().includes(q)),
    );
  }, [matches, query]);
  const newCount = matches.filter((m) => m.unread > 0).length;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <AppHeader right={<NotificationBell />} />

      <View style={styles.titleRow}>
        <Text style={styles.title}>Những lời chào</Text>
        {newCount > 0 && <CountBadge label={`${newCount} mới`} />}
      </View>
      <Text style={styles.subtitle}>Bắt đầu một câu chuyện thật dễ thương.</Text>

      <FlatList
        data={conversations}
        keyExtractor={(m) => m.match_id}
        ListHeaderComponent={
          <>
            <View style={styles.sectionRow}>
              <Text style={styles.section}>TƯƠNG HỢP GẦN ĐÂY</Text>
              <Text style={styles.seeAll}>Xem tất cả</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recent}>
              {recent.map((m) => (
                <Pressable key={m.match_id} style={styles.recentItem} onPress={() => openChat(m)}>
                  <Avatar uri={m.user.photos[0]} size={60} online={m.user.online} ring={!m.last_message} />
                  <Text style={styles.recentName}>{m.user.name}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={styles.search}>
              <Feather name="search" size={16} color={C.textMuted} />
              <TextInput
                style={styles.searchInput}
                placeholder="Tìm một người, một câu chuyện..."
                placeholderTextColor={C.textMuted}
                value={query}
                onChangeText={setQuery}
              />
            </View>
          </>
        }
        renderItem={({ item }) => {
          const mine = item.last_message?.sender_id === session?.userId;
          return (
            <Pressable style={[styles.row, item.unread > 0 && styles.rowUnread]} onPress={() => openChat(item)}>
              <Avatar uri={item.user.photos[0]} size={48} online={item.user.online} />
              <View style={{ flex: 1 }}>
                <Text style={styles.rowName}>{item.user.name}</Text>
                <Text style={[styles.rowMsg, item.unread > 0 && { color: C.text }]} numberOfLines={1}>
                  {mine ? 'Bạn: ' : ''}
                  {item.last_message?.content}
                </Text>
              </View>
              <View style={styles.rowMeta}>
                <Text style={[styles.rowTime, item.unread > 0 && { color: C.primary }]}>
                  {item.last_message && timeAgo(item.last_message.created_at)}
                </Text>
                {item.unread > 0 && (
                  <View style={styles.unread}>
                    <Text style={styles.unreadText}>{item.unread}</Text>
                  </View>
                )}
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={<Text style={styles.empty}>Chưa có cuộc trò chuyện nào.</Text>}
        ListFooterComponent={<Banner icon="heart" text="Một lời chào nhỏ, mở một khởi đầu mới." />}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: S.lg, marginTop: S.lg },
  title: { fontSize: 24, fontWeight: '700', color: C.text },
  subtitle: { fontSize: 13, color: C.textMuted, paddingHorizontal: S.lg, marginTop: 4 },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: S.lg, marginTop: S.lg },
  section: { fontSize: 10, color: C.textMuted, letterSpacing: 0.5 },
  seeAll: { fontSize: 11, color: C.primary },
  recent: { paddingHorizontal: S.lg, paddingVertical: S.md, gap: S.lg },
  recentItem: { alignItems: 'center', gap: 4 },
  recentName: { fontSize: 12, color: C.text },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.sm,
    marginHorizontal: S.lg,
    marginBottom: S.md,
    paddingHorizontal: S.md,
    backgroundColor: '#F1ECE9',
    borderRadius: R.md,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 13, color: C.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, paddingVertical: S.md },
  rowUnread: { backgroundColor: '#FBEFEE' },
  rowName: { fontSize: 15, fontWeight: '600', color: C.text },
  rowMsg: { fontSize: 13, color: C.textMuted, marginTop: 2 },
  rowMeta: { alignItems: 'flex-end', gap: 6 },
  rowTime: { fontSize: 11, color: C.textMuted },
  unread: { backgroundColor: C.primary, borderRadius: 9, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center' },
  unreadText: { color: C.white, fontSize: 10, fontWeight: '700' },
  empty: { textAlign: 'center', color: C.textMuted, marginTop: S.xl },
});
