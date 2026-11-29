import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppHeader, Avatar, IconButton, PrimaryButton } from '@/components/ui';
import { SwipeCard, type SwipeCardHandle, type SwipeType } from '@/components/swipe-card';
import { C, R, S } from '@/constants/theme';
import { api, ApiError, INTENT_LABEL, photoUrl, type DiscoverCard, type Profile, type SwipeResult } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { discoverRefresh, swipeEvents } from '@/lib/events';
import { distanceLabel } from '@/lib/format';
import { getLocationChoice, syncLocation, turnOnLocation } from '@/lib/location';
import { allowSwipe, showOutOfLikes, showSwipeError } from '@/lib/swipe-limit';
import { useLikeQuota } from '@/lib/use-like-quota';

export default function DiscoverScreen() {
  const { session } = useAuth();
  const userId = session?.userId;
  const [cards, setCards] = useState<DiscoverCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [askLocation, setAskLocation] = useState(false);
  const [locating, setLocating] = useState(false);
  const [match, setMatch] = useState<{ matchId: string; user: Profile } | null>(null);

  const { quota, refresh: refreshQuota, update: updateQuota } = useLikeQuota();

  const topCard = useRef<SwipeCardHandle>(null);
  // Người đã bỏ qua được phép quay lại, nên chỉ lọc kết quả tải TRƯỚC khi server ghi nhận lượt vuốt.
  // swipedAt: id → thời điểm (theo clock) server ghi nhận xong; Infinity = đang gửi.
  const clock = useRef(0);
  const swipedAt = useRef(new Map<string, number>());
  const pending = useRef(new Set<Promise<unknown>>());
  const loadSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current; // chỉ nhận kết quả của lần tải mới nhất
    setLoading(true);
    await Promise.allSettled([...pending.current]); // chờ lượt vuốt đang gửi để danh sách không bị cũ
    if (seq !== loadSeq.current) return;
    const startedAt = ++clock.current;
    const list = await api<DiscoverCard[]>('/discover').catch(() => null);
    if (seq !== loadSeq.current) return;
    // Tải lỗi → giữ nguyên thẻ đang có
    if (list) setCards(list.filter((c) => (swipedAt.current.get(c.id) ?? 0) < startedAt));
    setLoadFailed(!list);
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (cards.length === 0) load();
    }, [cards.length, load]),
  );

  // Vuốt trong màn chi tiết hồ sơ → bỏ thẻ đó khỏi danh sách
  useEffect(
    () =>
      swipeEvents.on((e) => {
        swipedAt.current.set(e.userId, ++clock.current);
        setCards((cur) => cur.filter((c) => c.id !== e.userId));
      }),
    [],
  );

  // Đổi bộ lọc / vị trí trong Cài đặt → tải lại và cập nhật lời mời bật vị trí
  useEffect(
    () =>
      discoverRefresh.on(() => {
        load();
        if (!userId) return;
        getLocationChoice(userId)
          .then((c) => setAskLocation((ask) => ask && c === null))
          .catch(() => {});
      }),
    [userId, load],
  );

  // Chưa từng hỏi → hiện lời mời bật vị trí
  useEffect(() => {
    if (!userId) return;
    getLocationChoice(userId)
      .then((choice) => choice === null && setAskLocation(true))
      .catch(() => {});
  }, [userId]);

  // Đã bật vị trí → cập nhật khi mở app và mỗi lần quay lại app; chỉ tải lại thẻ nếu đã di chuyển
  useEffect(() => {
    if (!userId) return;
    let active = true;
    const sync = () =>
      syncLocation(userId)
        .then((r) => {
          if (r === 'updated' && active) void load();
        })
        .catch(() => {}); // không lấy được GPS → dùng vị trí cũ
    void sync();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void sync();
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, [userId, load]);

  async function acceptLocation() {
    if (!userId) return;
    setLocating(true);
    await turnOnLocation(userId); // xong sẽ phát discoverRefresh → tải lại thẻ, ẩn lời mời
    setLocating(false);
  }

  // Hết lượt thích → thẻ bật về chỗ cũ, vẫn bỏ qua được
  function canSwipe(type: SwipeType) {
    if (type !== 'pass' && quota?.remaining === 0) {
      showOutOfLikes();
      return false;
    }
    return allowSwipe();
  }

  async function swipe(card: DiscoverCard, type: SwipeType) {
    if (swipedAt.current.get(card.id) === Infinity) return;
    swipedAt.current.set(card.id, Infinity);
    const request = api<SwipeResult>('/swipes', { method: 'POST', body: { targetId: card.id, type } });
    pending.current.add(request);
    setCards((cur) => cur.filter((c) => c.id !== card.id));
    try {
      const res = await request;
      swipedAt.current.set(card.id, ++clock.current);
      updateQuota(res.likesLeft);
      if (res.matched && res.matchId && res.user) setMatch({ matchId: res.matchId, user: res.user });
    } catch (e) {
      // Hồ sơ đã bị xoá → bỏ luôn; lỗi khác (mất mạng...) → trả thẻ lại để vuốt lại
      if (e instanceof ApiError && e.status === 404) {
        swipedAt.current.set(card.id, ++clock.current);
      } else {
        swipedAt.current.delete(card.id);
        setCards((cur) => [card, ...cur.filter((c) => c.id !== card.id)]);
        showSwipeError(e);
        if (e instanceof ApiError && e.status === 403) refreshQuota();
      }
    }
    pending.current.delete(request);
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <AppHeader right={<IconButton name="sliders" onPress={() => router.push('/settings')} />} />
      <Text style={styles.title}>Một chút tình cờ,{'\n'}một người đặc biệt.</Text>

      {askLocation && (
        <View style={styles.locationAsk}>
          <Feather name="map-pin" size={18} color={C.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.locationText}>Bật vị trí để gặp những người ở gần bạn.</Text>
            <View style={styles.locationActions}>
              <Text style={styles.locationLink} onPress={locating ? undefined : acceptLocation}>
                {locating ? 'Đang lấy vị trí...' : 'Bật vị trí'}
              </Text>
              <Text style={[styles.locationLink, { color: C.textMuted }]} onPress={() => setAskLocation(false)}>
                Để sau
              </Text>
            </View>
          </View>
        </View>
      )}

      <View style={styles.cardArea}>
        {loading && cards.length === 0 ? (
          <ActivityIndicator color={C.primary} />
        ) : cards.length === 0 ? (
          <View style={styles.empty}>
            <Feather name={loadFailed ? 'wifi-off' : 'coffee'} size={32} color={C.primary} />
            <Text style={styles.emptyText}>
              {loadFailed
                ? 'Không tải được danh sách.\nKiểm tra kết nối mạng rồi thử lại nhé.'
                : 'Chưa có ai phù hợp với bộ lọc của bạn.\nThử tăng khoảng cách hoặc độ tuổi nhé!'}
            </Text>
            {!loadFailed && (
              <Text style={styles.reload} onPress={() => router.push('/settings')}>
                Mở rộng bộ lọc
              </Text>
            )}
            <Text style={styles.reload} onPress={load}>
              Tải lại
            </Text>
          </View>
        ) : (
          <View style={styles.stack}>
            {/* Thẻ kế tiếp nằm sẵn bên dưới; key theo id nên khi lên trên không phải tải lại ảnh */}
            {cards
              .slice(0, 2)
              .reverse()
              .map((c) => {
                const isTop = c.id === cards[0].id;
                return (
                  <SwipeCard
                    key={c.id}
                    ref={isTop ? topCard : undefined}
                    enabled={isTop}
                    canSwipe={canSwipe}
                    onSwiped={(type) => swipe(c, type)}>
                    <CardContent card={c} />
                  </SwipeCard>
                );
              })}
          </View>
        )}
      </View>

      <View style={styles.actions}>
        <RoundButton icon="x" size={52} onPress={() => topCard.current?.flyOut('pass')} />
        <RoundButton icon="heart" size={72} primary onPress={() => topCard.current?.flyOut('like')} />
        <RoundButton icon="star" size={52} onPress={() => topCard.current?.flyOut('super')} />
      </View>
      <Text style={styles.caption}>
        {!quota
          ? 'Chạm một nhịp, mở một kết nối.'
          : quota.remaining > 0
            ? `Còn ${quota.remaining}/${quota.limit} lượt thích hôm nay`
            : 'Hết lượt thích hôm nay. Lượt mới sẽ có lúc 00:00.'}
      </Text>

      <Modal visible={!!match} transparent animationType="fade" onRequestClose={() => setMatch(null)}>
        <View style={styles.modalBg}>
          <View style={styles.modal}>
            <Avatar uri={match?.user.photos[0]} size={96} online={match?.user.online} ring />
            <Text style={styles.modalTitle}>Hai bạn đã tương hợp!</Text>
            <Text style={styles.modalText}>Bạn và {match?.user.name} đã thích nhau. Gửi một lời chào nhé.</Text>
            <PrimaryButton
              title="Gửi lời chào"
              onPress={() => {
                const m = match!;
                setMatch(null);
                router.push({ pathname: '/chat/[id]', params: { id: m.matchId, userId: m.user.id, name: m.user.name, photo: m.user.photos[0] ?? '' } });
              }}
            />
            <Text style={styles.reload} onPress={() => setMatch(null)}>
              Tiếp tục khám phá
            </Text>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function CardContent({ card }: { card: DiscoverCard }) {
  const [photoIdx, setPhotoIdx] = useState(0);

  return (
    <Pressable
      style={styles.card}
      onPress={() => setPhotoIdx((i) => (card.photos.length ? (i + 1) % card.photos.length : 0))}>
      <Image source={photoUrl(card.photos[photoIdx])} style={StyleSheet.absoluteFill} contentFit="cover" />

      {/* Thanh tiến trình ảnh */}
      <View style={styles.progressRow}>
        {card.photos.map((_, i) => (
          <View key={i} style={[styles.progress, i === photoIdx && { backgroundColor: C.white }]} />
        ))}
      </View>

      {card.online && (
        <View style={styles.activeChip}>
          <View style={styles.activeDot} />
          <Text style={styles.activeText}>Đang hoạt động</Text>
        </View>
      )}

      <View style={styles.info}>
        <View style={styles.compat}>
          <Feather name="heart" size={11} color={C.white} />
          <Text style={styles.compatText}>{card.compatibility}% đồng điệu</Text>
        </View>
        <View style={styles.nameRow}>
          <Text style={styles.name}>
            {card.name}, {card.age}
          </Text>
          {card.verified && (
            <View style={styles.verified}>
              <Feather name="check" size={12} color={C.white} />
            </View>
          )}
        </View>
        <Text style={styles.meta}>
          {[card.job, distanceLabel(card.distance_km)].filter(Boolean).join(' · ')}
        </Text>
        <Pressable
          style={styles.infoBtn}
          hitSlop={10}
          onPress={() => router.push({ pathname: '/user/[id]', params: { id: card.id } })}>
          <Feather name="chevron-up" size={20} color={C.white} />
        </Pressable>
        <View style={styles.tags}>
          {[...card.interests.slice(0, 2), card.intent ? INTENT_LABEL[card.intent] : null]
            .filter(Boolean)
            .map((t) => (
              <View key={t} style={styles.tag}>
                <Text style={styles.tagText}>{t}</Text>
              </View>
            ))}
        </View>
      </View>
    </Pressable>
  );
}

function RoundButton({
  icon,
  size,
  primary,
  onPress,
}: {
  icon: 'x' | 'heart' | 'star';
  size: number;
  primary?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.round,
        { width: size, height: size, borderRadius: size / 2 },
        primary && { backgroundColor: C.primary, borderColor: C.primary },
        pressed && { transform: [{ scale: 0.94 }] },
      ]}>
      <Feather name={icon} size={size * 0.4} color={primary ? C.white : icon === 'star' ? '#8A7BB8' : C.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  infoBtn: {
    position: 'absolute',
    right: 0,
    top: 0,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationAsk: {
    flexDirection: 'row',
    gap: S.md,
    marginHorizontal: S.lg,
    marginTop: S.md,
    padding: S.md,
    borderRadius: R.md,
    backgroundColor: C.primarySoft,
  },
  locationText: { fontSize: 13, color: C.text },
  locationActions: { flexDirection: 'row', gap: S.xl },
  locationLink: { color: C.primaryDark, fontWeight: '600', paddingTop: S.sm },
  stack: { flex: 1 },
  container: { flex: 1, backgroundColor: C.bg },
  title: { fontSize: 24, fontWeight: '700', color: C.text, paddingHorizontal: S.lg, marginTop: S.lg, lineHeight: 30 },
  cardArea: { flex: 1, padding: S.lg, justifyContent: 'center' },
  card: { flex: 1, borderRadius: R.lg, overflow: 'hidden', backgroundColor: C.primarySoft },
  progressRow: { flexDirection: 'row', gap: 4, padding: S.md },
  progress: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.45)' },
  activeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginLeft: S.md,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: R.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  activeDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.online },
  activeText: { fontSize: 11, color: C.text },
  info: { marginTop: 'auto', padding: S.lg, backgroundColor: C.overlay, gap: 6 },
  compat: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.25)',
    borderRadius: R.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  compatText: { color: C.white, fontSize: 11 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
  name: { color: C.white, fontSize: 28, fontWeight: '700' },
  verified: { backgroundColor: C.primary, borderRadius: 10, width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  meta: { color: C.white, fontSize: 13 },
  tags: { flexDirection: 'row', gap: S.sm, marginTop: 4 },
  tag: { backgroundColor: 'rgba(255,255,255,0.25)', borderRadius: R.pill, paddingHorizontal: 12, paddingVertical: 5 },
  tagText: { color: C.white, fontSize: 12 },
  actions: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: S.xl },
  round: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caption: { textAlign: 'center', color: C.textMuted, fontSize: 12, marginVertical: S.sm },
  empty: { alignItems: 'center', gap: S.md },
  emptyText: { textAlign: 'center', color: C.textMuted },
  reload: { color: C.primary, fontWeight: '600', textAlign: 'center', padding: S.sm },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: S.xl },
  modal: { backgroundColor: C.card, borderRadius: R.lg, padding: S.xl, alignItems: 'center', gap: S.md },
  modalTitle: { fontSize: 22, fontWeight: '700', color: C.primary },
  modalText: { textAlign: 'center', color: C.text },
});
