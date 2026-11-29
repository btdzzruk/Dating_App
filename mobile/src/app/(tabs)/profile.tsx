import Feather from '@expo/vector-icons/Feather';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppHeader, Avatar, type IconName } from '@/components/ui';
import { C, R, S } from '@/constants/theme';
import { api, INTENT_LABEL, type Profile } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { confirmSignOut } from '@/lib/sign-out';

export default function ProfileScreen() {
  const { signOut } = useAuth();
  const [me, setMe] = useState<(Profile & { phone: string }) | null>(null);

  useFocusEffect(
    useCallback(() => {
      api<Profile & { phone: string }>('/users/me')
        .then(setMe)
        .catch(() => {});
    }, []),
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <AppHeader />
      <ScrollView contentContainerStyle={{ padding: S.lg, gap: S.lg }}>
        <View style={styles.hero}>
          <Pressable onPress={() => router.push('/edit-profile')}>
            <Avatar uri={me?.photos[0]} size={96} ring />
            <View style={styles.editBadge}>
              <Feather name={me?.photos.length ? 'edit-2' : 'camera'} size={14} color={C.white} />
            </View>
          </Pressable>
          {me && !me.photos.length && <Text style={styles.noPhoto}>Thêm ảnh để được chú ý nhiều hơn</Text>}
          <View style={styles.nameRow}>
            <Text style={styles.name}>
              {me?.name}
              {me?.age ? `, ${me.age}` : ''}
            </Text>
            {me?.verified && <Feather name="check-circle" size={18} color={C.primary} />}
          </View>
          <Text style={styles.job}>{me?.job}</Text>
          {me?.bio ? <Text style={styles.bio}>{me.bio}</Text> : null}
          <View style={styles.tags}>
            {me?.intent && <Tag text={INTENT_LABEL[me.intent]} />}
            {me?.interests.map((i) => <Tag key={i} text={i} />)}
          </View>
        </View>

        <View style={styles.menu}>
          <MenuItem icon="edit-2" label="Chỉnh sửa hồ sơ & ảnh" onPress={() => router.push('/edit-profile')} />
          <MenuItem icon="sliders" label="Cài đặt" onPress={() => router.push('/settings')} />
          <MenuItem icon="shield" label="An toàn & danh sách chặn" onPress={() => router.push('/safety')} />
          <MenuItem
            icon="check-circle"
            label={me?.verified ? 'Đã xác minh ✓' : 'Xác minh tài khoản'}
            onPress={() => router.push('/verify')}
          />
          <MenuItem icon="file-text" label="Điều khoản sử dụng" onPress={() => router.push('/legal/terms')} />
          <MenuItem icon="lock" label="Chính sách quyền riêng tư" onPress={() => router.push('/legal/privacy')} />
          <MenuItem icon="log-out" label="Đăng xuất" onPress={() => confirmSignOut(signOut)} danger />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Tag({ text }: { text: string }) {
  return (
    <View style={styles.tag}>
      <Text style={styles.tagText}>{text}</Text>
    </View>
  );
}

function MenuItem({ icon, label, onPress, danger }: { icon: IconName; label: string; onPress?: () => void; danger?: boolean }) {
  return (
    <Pressable style={styles.menuItem} onPress={onPress}>
      <Feather name={icon} size={18} color={danger ? C.primaryDark : C.text} />
      <Text style={[styles.menuLabel, danger && { color: C.primaryDark }]}>{label}</Text>
      <Feather name="chevron-right" size={18} color={C.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  editBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: C.primary,
    borderWidth: 2,
    borderColor: C.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noPhoto: { fontSize: 12, color: C.primary },
  hero: { alignItems: 'center', gap: S.sm, backgroundColor: C.card, borderRadius: R.lg, padding: S.xl },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: S.sm },
  name: { fontSize: 22, fontWeight: '700', color: C.text },
  job: { color: C.textMuted },
  bio: { color: C.text, textAlign: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: S.sm, marginTop: S.sm },
  tag: { backgroundColor: C.primarySoft, borderRadius: R.pill, paddingHorizontal: 12, paddingVertical: 5 },
  tagText: { color: C.primaryDark, fontSize: 12 },
  menu: { backgroundColor: C.card, borderRadius: R.lg, overflow: 'hidden' },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.md,
    padding: S.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
  },
  menuLabel: { flex: 1, fontSize: 15, color: C.text },
});
