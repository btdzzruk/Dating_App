import Feather from '@expo/vector-icons/Feather';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar, ScreenHeader, type IconName } from '@/components/ui';
import { C, S } from '@/constants/theme';
import { api, type NotificationItem } from '@/lib/api';
import { NOTIFICATION_EVENTS } from '@/lib/events';
import { timeAgo } from '@/lib/format';
import { getSocket } from '@/lib/socket';

function describe(n: NotificationItem): { icon: IconName; text: string; hint?: string } {
  switch (n.type) {
    case 'match':
      return { icon: 'message-circle', text: `Bạn và ${n.name} đã tương hợp!`, hint: 'Gửi một lời chào nhé.' };
    case 'like':
      return { icon: 'heart', text: `${n.name} đã thích bạn.`, hint: 'Chạm để xem hồ sơ.' };
    case 'verification':
      return n.verification_status === 'approved'
        ? { icon: 'check-circle', text: 'Hồ sơ của bạn đã được xác minh.' }
        : {
            icon: 'alert-circle',
            text: 'Ảnh xác minh của bạn chưa được duyệt.',
            hint: n.reject_reason ?? 'Chạm để thử lại.',
          };
  }
}

function open(n: NotificationItem) {
  if (n.type === 'match') {
    router.push({
      pathname: '/chat/[id]',
      params: { id: n.match_id, userId: n.user_id, name: n.name, photo: n.photo ?? '' },
    });
  } else if (n.type === 'like') {
    router.push({ pathname: '/user/[id]', params: { id: n.user_id } });
  } else {
    router.push('/verify');
  }
}

/** Lượt thích, tương hợp và kết quả xác minh. Mở từ nút chuông. */
export default function NotificationsScreen() {
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  // Server đánh dấu đã đọc ngay khi mở; giữ lại ở đây để các dòng mới vẫn nổi bật đến khi rời hẳn màn hình
  const fresh = useRef(new Set<string>());
  const loadSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current; // chỉ nhận kết quả của lần tải mới nhất
    const list = await api<NotificationItem[]>('/notifications').catch(() => null);
    if (seq !== loadSeq.current) return;
    setFailed(!list);
    if (!list) return; // tải lỗi → giữ danh sách đang có

    list.forEach((n) => !n.read && fresh.current.add(n.id));
    setItems(list.map((n) => ({ ...n, read: !fresh.current.has(n.id) })));
    if (list.some((n) => !n.read)) api('/notifications/read', { method: 'POST' }).catch(() => {});
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useEffect(() => {
    const s = getSocket();
    NOTIFICATION_EVENTS.forEach((e) => s?.on(e, load));
    return () => NOTIFICATION_EVENTS.forEach((e) => s?.off(e, load));
  }, [load]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScreenHeader title="Thông báo" />
      <FlatList
        data={items ?? []}
        keyExtractor={(n) => n.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const { icon, text, hint } = describe(item);
          return (
            <Pressable style={[styles.row, !item.read && styles.rowUnread]} onPress={() => open(item)}>
              {item.type === 'verification' ? (
                <View style={styles.iconCircle}>
                  <Feather name={icon} size={22} color={C.primary} />
                </View>
              ) : (
                <View>
                  <Avatar uri={item.photo ?? undefined} size={48} online={item.online} />
                  <View style={styles.badge}>
                    <Feather name={icon} size={11} color={C.white} />
                  </View>
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.text}>{text}</Text>
                {!!hint && <Text style={styles.hint}>{hint}</Text>}
              </View>
              <Text style={[styles.time, !item.read && { color: C.primary }]}>{timeAgo(item.created_at)}</Text>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          failed ? (
            <View style={styles.empty}>
              <Feather name="wifi-off" size={32} color={C.primary} />
              <Text style={styles.emptyText}>Không tải được thông báo.</Text>
              <Text style={styles.retry} onPress={load}>
                Thử lại
              </Text>
            </View>
          ) : !items ? (
            <ActivityIndicator style={styles.empty} color={C.primary} />
          ) : (
            <View style={styles.empty}>
              <Feather name="bell" size={32} color={C.primary} />
              <Text style={styles.emptyText}>
                Chưa có thông báo nào.{'\n'}Lượt thích và tương hợp mới sẽ hiện ở đây.
              </Text>
            </View>
          )
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  list: { paddingBottom: S.xxl },
  row: { flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, paddingVertical: S.md },
  rowUnread: { backgroundColor: '#FBEFEE' },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: C.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    right: -5,
    top: -5,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: C.white,
    backgroundColor: C.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { fontSize: 15, fontWeight: '600', color: C.text },
  hint: { fontSize: 13, color: C.textMuted, marginTop: 2 },
  time: { fontSize: 11, color: C.textMuted },
  empty: { alignItems: 'center', gap: S.md, marginTop: S.xxl * 2 },
  emptyText: { textAlign: 'center', color: C.textMuted, lineHeight: 21 },
  retry: { color: C.primary, fontWeight: '600', padding: S.sm },
});
