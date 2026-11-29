import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NotificationBell } from '@/components/notification-bell';
import { AppHeader, Banner, CountBadge, Pill } from '@/components/ui';
import { C, R, S } from '@/constants/theme';
import { api, ApiError, photoUrl, type LikeItem, type SwipeResult } from '@/lib/api';
import { swipeEvents } from '@/lib/events';
import { distanceLabel } from '@/lib/format';
import { allowSwipe, showSwipeError } from '@/lib/swipe-limit';

export default function LikesScreen() {
  const [likes, setLikes] = useState<LikeItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'new'>('all');
  const [sort, setSort] = useState<'nearby' | 'recent'>('nearby');

  useFocusEffect(
    useCallback(() => {
      api<LikeItem[]>(`/likes?sort=${sort}`)
        .then(setLikes)
        .catch(() => {});
      // Rời màn hình → đánh dấu đã xem, lần sau không còn nhãn "Mới"
      return () => void api('/likes/seen', { method: 'POST' }).catch(() => {});
    }, [sort]),
  );

  useEffect(() => swipeEvents.on((e) => setLikes((cur) => cur.filter((l) => l.id !== e.userId))), []);

  const shown = useMemo(() => (filter === 'new' ? likes.filter((l) => l.is_new) : likes), [likes, filter]);

  async function likeBack(item: LikeItem) {
    if (!allowSwipe()) return;
    setLikes((cur) => cur.filter((l) => l.id !== item.id));
    try {
      const res = await api<SwipeResult>('/swipes', { method: 'POST', body: { targetId: item.id, type: 'like' } });
      if (res.matched && res.matchId) {
        router.push({ pathname: '/chat/[id]', params: { id: res.matchId, userId: item.id, name: item.name, photo: item.photos[0] ?? '' } });
      }
    } catch (e) {
      // Chưa gửi được → trả lại vào danh sách (trừ khi người kia đã xoá tài khoản)
      if (e instanceof ApiError && e.status === 404) return;
      setLikes((cur) => [item, ...cur.filter((l) => l.id !== item.id)]);
      showSwipeError(e);
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <AppHeader right={<NotificationBell />} />

      <View style={styles.titleRow}>
        <Text style={styles.title}>Ai đang để ý bạn?</Text>
        <CountBadge label={String(likes.length)} />
      </View>
      <Text style={styles.subtitle}>Có {likes.length} người muốn làm quen với bạn.</Text>

      <View style={styles.filters}>
        <Pill label={`Tất cả  ${likes.length}`} active={filter === 'all'} onPress={() => setFilter('all')} />
        <Pill label="Mới nhất" active={filter === 'new'} onPress={() => setFilter('new')} />
        <Pressable style={styles.sort} onPress={() => setSort((s) => (s === 'nearby' ? 'recent' : 'nearby'))}>
          <Text style={styles.sortText}>{sort === 'nearby' ? 'Gần bạn' : 'Gần đây'}</Text>
          <Feather name="chevron-down" size={14} color={C.textMuted} />
        </Pressable>
      </View>

      <FlatList
        data={shown}
        keyExtractor={(i) => i.id}
        numColumns={2}
        columnWrapperStyle={{ gap: S.md }}
        contentContainerStyle={{ paddingHorizontal: S.lg, gap: S.md }}
        ListEmptyComponent={<Text style={styles.empty}>Chưa có lượt thích nào. Hãy hoàn thiện hồ sơ nhé!</Text>}
        renderItem={({ item }) => (
          <Pressable style={styles.card} onPress={() => router.push({ pathname: '/user/[id]', params: { id: item.id } })}>
            <Image source={photoUrl(item.photos[0])} style={StyleSheet.absoluteFill} contentFit="cover" />
            {item.is_new && (
              <View style={styles.newTag}>
                <Text style={styles.newTagText}>Mới</Text>
              </View>
            )}
            {item.like_type === 'super' && (
              <View style={[styles.newTag, { left: undefined, right: S.sm }]}>
                <Feather name="star" size={11} color={C.primary} />
              </View>
            )}
            <View style={styles.cardInfo}>
              <View style={{ flex: 1 }}>
                <View style={styles.nameRow}>
                  <Text style={[styles.cardName, { flexShrink: 1 }]} numberOfLines={1}>
                    {item.name}, {item.age}
                  </Text>
                  {item.online && <View style={styles.onlineDot} />}
                </View>
                {item.distance_km != null && (
                  <View style={styles.distRow}>
                    <Feather name="map-pin" size={10} color={C.white} />
                    <Text style={styles.cardDist}>{distanceLabel(item.distance_km)}</Text>
                  </View>
                )}
              </View>
              <Pressable style={styles.heart} onPress={() => likeBack(item)} hitSlop={8}>
                <Feather name="heart" size={16} color={C.primary} />
              </Pressable>
            </View>
          </Pressable>
        )}
        ListFooterComponent={<Banner icon="shield" text="Chân thành kết nối. An tâm gặp gỡ." />}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: S.lg, marginTop: S.lg },
  title: { fontSize: 24, fontWeight: '700', color: C.text },
  subtitle: { fontSize: 13, color: C.textMuted, paddingHorizontal: S.lg, marginTop: 4 },
  filters: { flexDirection: 'row', alignItems: 'center', gap: S.sm, padding: S.lg },
  sort: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 'auto' },
  sortText: { color: C.textMuted, fontSize: 12 },
  card: { flex: 1, aspectRatio: 0.78, borderRadius: R.md, overflow: 'hidden', backgroundColor: C.primarySoft },
  newTag: {
    position: 'absolute',
    top: S.sm,
    left: S.sm,
    backgroundColor: C.white,
    borderRadius: R.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  newTagText: { fontSize: 10, color: C.primary, fontWeight: '600' },
  cardInfo: { marginTop: 'auto', flexDirection: 'row', alignItems: 'flex-end', padding: S.sm, backgroundColor: C.overlay },
  cardName: { color: C.white, fontSize: 16, fontWeight: '700' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  onlineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: C.online,
    borderWidth: 1.5,
    borderColor: C.white,
  },
  distRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  cardDist: { color: C.white, fontSize: 10 },
  heart: { backgroundColor: C.white, borderRadius: 16, width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', color: C.textMuted, marginTop: S.xxl },
});
