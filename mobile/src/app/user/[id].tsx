import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { PrimaryButton, type IconName } from '@/components/ui';
import { C, R, S } from '@/constants/theme';
import { api, ApiError, INTENT_LABEL, photoUrl, type PublicProfile, type SwipeResult } from '@/lib/api';
import { swipeEvents } from '@/lib/events';
import { distanceLabel } from '@/lib/format';
import { confirmBlock, report } from '@/lib/safety';
import { allowSwipe, showSwipeError } from '@/lib/swipe-limit';

/** Hồ sơ chi tiết của người khác. Mở từ Khám phá, Lượt thích hoặc header chat. */
export default function UserProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [p, setP] = useState<PublicProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<PublicProfile>(`/users/${id}`)
      .then(setP)
      .catch((e) => setError(e instanceof ApiError && e.status === 404 ? 'Hồ sơ này không còn khả dụng.' : (e as Error).message));
  }, [id]);

  const photoH = width * 1.2;
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    setPhotoIdx(Math.round(e.nativeEvent.contentOffset.x / width));

  async function swipe(type: 'like' | 'pass' | 'super') {
    if (!p || busy || !allowSwipe()) return;
    setBusy(true);
    try {
      const res = await api<SwipeResult>('/swipes', { method: 'POST', body: { targetId: p.id, type } });
      swipeEvents.emit({ userId: p.id, type, matchId: res.matchId, user: res.user });
      if (res.matched && res.matchId) {
        router.replace({
          pathname: '/chat/[id]',
          params: { id: res.matchId, userId: p.id, name: p.name, photo: p.photos[0] ?? '' },
        });
      } else {
        router.back();
      }
    } catch (e) {
      showSwipeError(e);
      setBusy(false);
    }
  }

  const gone = () => {
    swipeEvents.emit({ userId: id, type: 'pass' });
    router.back();
  };

  function openMenu() {
    if (!p) return;
    Alert.alert(p.name, undefined, [
      { text: 'Báo cáo', onPress: () => report(p.id, p.name, gone) },
      { text: 'Chặn', style: 'destructive', onPress: () => confirmBlock(p.id, p.name, gone) },
      { text: 'Đóng', style: 'cancel' },
    ]);
  }

  if (!p) {
    return (
      <SafeAreaView style={styles.center}>
        {error ? (
          <>
            <Feather name="user-x" size={32} color={C.primary} />
            <Text style={styles.errorText}>{error}</Text>
            <Text style={styles.link} onPress={() => router.back()}>
              Quay lại
            </Text>
          </>
        ) : (
          <ActivityIndicator color={C.primary} />
        )}
      </SafeAreaView>
    );
  }

  const meta = [p.job, distanceLabel(p.distance_km), p.city].filter(Boolean).join(' · ');
  const liked = p.my_swipe === 'like' || p.my_swipe === 'super';

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 + insets.bottom }}>
        {/* Ảnh: vuốt ngang */}
        <View style={{ width, height: photoH, backgroundColor: C.primarySoft }}>
          {p.photos.length ? (
            <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onScroll}>
              {p.photos.map((url) => (
                <Image key={url} source={photoUrl(url)} style={{ width, height: photoH }} contentFit="cover" />
              ))}
            </ScrollView>
          ) : (
            <View style={styles.noPhoto}>
              <Feather name="image" size={40} color={C.primary} />
            </View>
          )}
          {p.photos.length > 1 && (
            <View style={[styles.progressRow, { top: insets.top + 8 }]}>
              {p.photos.map((url, i) => (
                <View key={url} style={[styles.progress, i === photoIdx && { backgroundColor: C.white }]} />
              ))}
            </View>
          )}
          <View style={[styles.topBar, { top: insets.top + 20 }]}>
            <CircleBtn icon="chevron-left" onPress={() => router.back()} />
            <CircleBtn icon="more-horizontal" onPress={openMenu} />
          </View>
        </View>

        <View style={styles.body}>
          <View style={styles.nameRow}>
            <Text style={styles.name}>
              {p.name}
              {p.age ? `, ${p.age}` : ''}
            </Text>
            {p.verified && (
              <View style={styles.verified}>
                <Feather name="check" size={13} color={C.white} />
              </View>
            )}
          </View>
          {meta ? <Text style={styles.meta}>{meta}</Text> : null}

          <View style={styles.chips}>
            <View style={styles.compat}>
              <Feather name="heart" size={12} color={C.white} />
              <Text style={styles.compatText}>{p.compatibility}% đồng điệu</Text>
            </View>
            {p.online && (
              <View style={styles.onlineChip}>
                <View style={styles.onlineDot} />
                <Text style={styles.onlineText}>Đang hoạt động</Text>
              </View>
            )}
            {p.verified && (
              <View style={styles.chip}>
                <Text style={styles.chipText}>Đã xác minh</Text>
              </View>
            )}
          </View>

          {p.liked_me && !p.match_id && (
            <View style={styles.likedMe}>
              <Feather name="star" size={14} color={C.primary} />
              <Text style={styles.likedMeText}>{p.name} đã thích bạn — thích lại để bắt đầu trò chuyện!</Text>
            </View>
          )}

          {p.bio ? (
            <Section title="Giới thiệu">
              <Text style={styles.bio}>{p.bio}</Text>
            </Section>
          ) : null}

          {p.intent && (
            <Section title="Đang tìm kiếm">
              <View style={styles.chips}>
                <View style={styles.chip}>
                  <Text style={styles.chipText}>{INTENT_LABEL[p.intent]}</Text>
                </View>
              </View>
            </Section>
          )}

          {p.interests.length > 0 && (
            <Section title="Sở thích">
              <View style={styles.chips}>
                {p.interests.map((i) => (
                  <View key={i} style={styles.chip}>
                    <Text style={styles.chipText}>{i}</Text>
                  </View>
                ))}
              </View>
            </Section>
          )}

          <Text style={styles.reportLink} onPress={openMenu}>
            Báo cáo hoặc chặn {p.name}
          </Text>
        </View>
      </ScrollView>

      {/* Thanh hành động */}
      <View style={[styles.actionBar, { paddingBottom: insets.bottom + S.md }]}>
        {p.match_id ? (
          <View style={{ flex: 1 }}>
            <PrimaryButton
              title={`Nhắn tin cho ${p.name}`}
              onPress={() =>
                router.push({
                  pathname: '/chat/[id]',
                  params: { id: p.match_id!, userId: p.id, name: p.name, photo: p.photos[0] ?? '' },
                })
              }
            />
          </View>
        ) : liked ? (
          <Text style={styles.likedText}>Bạn đã thích {p.name}. Chờ người ấy thích lại nhé ♡</Text>
        ) : (
          <>
            <RoundBtn icon="x" size={56} onPress={() => swipe('pass')} disabled={busy} />
            <RoundBtn icon="heart" size={72} primary onPress={() => swipe('like')} disabled={busy} />
            <RoundBtn icon="star" size={56} onPress={() => swipe('super')} disabled={busy} />
          </>
        )}
      </View>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function CircleBtn({ icon, onPress }: { icon: IconName; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} style={styles.circleBtn}>
      <Feather name={icon} size={20} color={C.white} />
    </Pressable>
  );
}

function RoundBtn({
  icon,
  size,
  primary,
  onPress,
  disabled,
}: {
  icon: IconName;
  size: number;
  primary?: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.round,
        { width: size, height: size, borderRadius: size / 2 },
        primary && { backgroundColor: C.primary, borderColor: C.primary },
        (pressed || disabled) && { opacity: 0.6 },
      ]}>
      <Feather name={icon} size={size * 0.4} color={primary ? C.white : C.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  center: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: S.md, padding: S.xl },
  errorText: { color: C.text, textAlign: 'center' },
  link: { color: C.primary, fontWeight: '600' },
  noPhoto: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  progressRow: { position: 'absolute', left: S.md, right: S.md, flexDirection: 'row', gap: 4 },
  progress: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.45)' },
  topBar: { position: 'absolute', left: S.lg, right: S.lg, flexDirection: 'row', justifyContent: 'space-between' },
  circleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: C.overlay,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { padding: S.xl, gap: S.sm },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
  name: { fontSize: 28, fontWeight: '800', color: C.text },
  verified: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: C.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: { color: C.textMuted, fontSize: 15 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, marginTop: S.xs },
  compat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: C.primary,
    borderRadius: R.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  compatText: { color: C.white, fontWeight: '600', fontSize: 13 },
  onlineChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: C.card,
    borderRadius: R.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  onlineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.online },
  onlineText: { fontSize: 13, color: C.text },
  chip: { backgroundColor: C.primarySoft, borderRadius: R.pill, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { color: C.primaryDark, fontSize: 13 },
  likedMe: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.sm,
    backgroundColor: C.primarySoft,
    borderRadius: R.md,
    padding: S.md,
    marginTop: S.sm,
  },
  likedMeText: { flex: 1, color: C.text, fontSize: 13 },
  section: { marginTop: S.lg, gap: S.sm },
  sectionTitle: { fontSize: 13, fontWeight: '600', color: C.textMuted, textTransform: 'uppercase' },
  bio: { fontSize: 16, lineHeight: 24, color: C.text },
  reportLink: { color: C.textMuted, textAlign: 'center', marginTop: S.xxl, fontSize: 13, textDecorationLine: 'underline' },
  actionBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: S.xl,
    paddingTop: S.md,
    paddingHorizontal: S.xl,
    backgroundColor: C.bg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.border,
  },
  likedText: { color: C.textMuted, textAlign: 'center', paddingVertical: S.md },
  round: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
