import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppHeader, Avatar, IconButton, PrimaryButton } from '@/components/ui';
import { C, R, S } from '@/constants/theme';
import { api, INTENT_LABEL, photoUrl, type DiscoverCard, type Profile, type SwipeResult } from '@/lib/api';
import { swipeEvents } from '@/lib/events';
import { distanceLabel } from '@/lib/format';

export default function DiscoverScreen() {
  const [cards, setCards] = useState<DiscoverCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [match, setMatch] = useState<{ matchId: string; user: Profile } | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    api<DiscoverCard[]>('/discover')
      .then(setCards)
      .catch(() => setCards([]))
      .finally(() => setLoading(false));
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
        setCards((cur) => cur.filter((c) => c.id !== e.userId));
        setPhotoIdx(0);
      }),
    [],
  );

  const card = cards[0];

  async function swipe(type: 'like' | 'pass' | 'super') {
    if (!card) return;
    setCards((cur) => cur.slice(1));
    setPhotoIdx(0);
    try {
      const res = await api<SwipeResult>('/swipes', { method: 'POST', body: { targetId: card.id, type } });
      if (res.matched && res.matchId && res.user) setMatch({ matchId: res.matchId, user: res.user });
    } catch {
      // TODO: hiển thị lỗi / hoàn tác
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* TODO: màn hình bộ lọc (tuổi, khoảng cách, giới tính) → PUT /users/me/preferences */}
      <AppHeader right={<IconButton name="sliders" />} />
      <Text style={styles.title}>Một chút tình cờ,{'\n'}một người đặc biệt.</Text>

      <View style={styles.cardArea}>
        {loading ? (
          <ActivityIndicator color={C.primary} />
        ) : !card ? (
          <View style={styles.empty}>
            <Feather name="coffee" size={32} color={C.primary} />
            <Text style={styles.emptyText}>Bạn đã xem hết những người quanh đây.{'\n'}Quay lại sau nhé!</Text>
            <Text style={styles.reload} onPress={load}>
              Tải lại
            </Text>
          </View>
        ) : (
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
        )}
      </View>

      <View style={styles.actions}>
        <RoundButton icon="x" size={52} onPress={() => swipe('pass')} />
        <RoundButton icon="heart" size={72} primary onPress={() => swipe('like')} />
        <RoundButton icon="star" size={52} onPress={() => swipe('super')} />
      </View>
      <Text style={styles.caption}>Chạm một nhịp, mở một kết nối.</Text>

      <Modal visible={!!match} transparent animationType="fade" onRequestClose={() => setMatch(null)}>
        <View style={styles.modalBg}>
          <View style={styles.modal}>
            <Avatar uri={match?.user.photos[0]} size={96} ring />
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
