import Feather from '@expo/vector-icons/Feather';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar, ScreenHeader } from '@/components/ui';
import { SAFETY_TIPS } from '@/constants/legal';
import { C, R, S } from '@/constants/theme';
import { api, type BlockedUser } from '@/lib/api';

/** Mẹo an toàn + danh sách người đã chặn. */
export default function SafetyScreen() {
  const [blocked, setBlocked] = useState<BlockedUser[] | null>(null);

  const load = useCallback(() => {
    api<BlockedUser[]>('/users/me/blocks')
      .then(setBlocked)
      .catch(() => setBlocked([]));
  }, []);
  useFocusEffect(load);

  function unblock(u: BlockedUser) {
    Alert.alert(`Bỏ chặn ${u.name ?? 'người này'}?`, 'Hai bạn có thể thấy nhau trong Khám phá trở lại, trừ khi đã từng tương hợp.', [
      { text: 'Huỷ', style: 'cancel' },
      {
        text: 'Bỏ chặn',
        onPress: () =>
          api(`/users/${u.id}/block`, { method: 'DELETE' })
            .then(load)
            .catch((e) => Alert.alert('Lỗi', (e as Error).message)),
      },
    ]);
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScreenHeader title="An toàn" />
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.card}>
          <View style={styles.tipsHeader}>
            <Feather name="heart" size={16} color={C.primary} />
            <Text style={styles.cardTitle}>Hẹn hò an toàn</Text>
          </View>
          {SAFETY_TIPS.map((t) => (
            <View key={t} style={styles.tip}>
              <Text style={styles.bullet}>•</Text>
              <Text style={styles.tipText}>{t}</Text>
            </View>
          ))}
          <Text style={styles.emergency}>Gặp nguy hiểm? Gọi ngay 113.</Text>
        </View>

        <Text style={styles.section}>Đã chặn</Text>
        <View style={styles.card}>
          {blocked?.length === 0 && <Text style={styles.empty}>Bạn chưa chặn ai.</Text>}
          {blocked?.map((u) => (
            <View key={u.id} style={styles.row}>
              <Avatar uri={u.photo ?? undefined} size={40} />
              <Text style={styles.name}>{u.name ?? 'Người dùng'}</Text>
              <Pressable onPress={() => unblock(u)} style={styles.unblockBtn}>
                <Text style={styles.unblockText}>Bỏ chặn</Text>
              </Pressable>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  body: { padding: S.lg, gap: S.sm, paddingBottom: S.xxl * 2 },
  card: { backgroundColor: C.card, borderRadius: R.lg, padding: S.lg, gap: S.sm },
  tipsHeader: { flexDirection: 'row', alignItems: 'center', gap: S.sm, marginBottom: S.xs },
  cardTitle: { fontSize: 16, fontWeight: '700', color: C.text },
  tip: { flexDirection: 'row', gap: S.sm },
  bullet: { color: C.primary, lineHeight: 21 },
  tipText: { flex: 1, color: C.text, fontSize: 14, lineHeight: 21 },
  emergency: { color: C.primaryDark, fontWeight: '600', marginTop: S.xs },
  section: { fontSize: 13, fontWeight: '600', color: C.textMuted, marginTop: S.md, marginLeft: S.xs, textTransform: 'uppercase' },
  empty: { color: C.textMuted, textAlign: 'center', paddingVertical: S.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  name: { flex: 1, fontSize: 15, color: C.text },
  unblockBtn: { borderWidth: 1, borderColor: C.primary, borderRadius: R.pill, paddingHorizontal: 14, paddingVertical: 6 },
  unblockText: { color: C.primary, fontWeight: '600', fontSize: 13 },
});
