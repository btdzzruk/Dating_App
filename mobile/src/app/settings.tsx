import Feather from '@expo/vector-icons/Feather';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pill, PrimaryButton, ScreenHeader, type IconName } from '@/components/ui';
import { C, R, S } from '@/constants/theme';
import { api, GENDER_LABEL, type Gender, type Me } from '@/lib/api';
import { useAuth } from '@/lib/auth';

const GENDERS = Object.keys(GENDER_LABEL) as Gender[];

export default function SettingsScreen() {
  const { signOut } = useAuth();
  const [me, setMe] = useState<Me | null>(null);
  const [ageMin, setAgeMin] = useState(18);
  const [ageMax, setAgeMax] = useState(40);
  const [distance, setDistance] = useState(30);
  const [genders, setGenders] = useState<Gender[]>([]); // rỗng = tất cả
  const [hidden, setHidden] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    api<Me>('/users/me')
      .then((m) => {
        setMe(m);
        setHidden(m.hidden);
        if (m.preferences) {
          setAgeMin(m.preferences.age_min);
          setAgeMax(m.preferences.age_max);
          setDistance(m.preferences.max_distance_km);
          setGenders(m.preferences.show_gender ?? []);
        }
      })
      .catch((e) => Alert.alert('Không tải được cài đặt', (e as Error).message));
  }, []);

  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setDirty(true);
    };

  async function savePrefs() {
    setSaving(true);
    try {
      await api('/users/me/preferences', {
        method: 'PUT',
        body: { ageMin, ageMax, maxDistanceKm: distance, showGender: genders.length ? genders : undefined },
      });
      setDirty(false);
      Alert.alert('Đã lưu', 'Mục Khám phá sẽ dùng bộ lọc mới.');
    } catch (e) {
      Alert.alert('Không lưu được', (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleHidden(v: boolean) {
    setHidden(v);
    try {
      await api('/users/me', { method: 'PATCH', body: { hidden: v } });
    } catch (e) {
      setHidden(!v);
      Alert.alert('Lỗi', (e as Error).message);
    }
  }

  function confirmDelete() {
    Alert.alert(
      'Xoá tài khoản?',
      'Toàn bộ hồ sơ, ảnh, tương hợp và tin nhắn sẽ bị xoá vĩnh viễn và không thể khôi phục.',
      [
        { text: 'Huỷ', style: 'cancel' },
        {
          text: 'Xoá vĩnh viễn',
          style: 'destructive',
          onPress: async () => {
            try {
              await api('/users/me', { method: 'DELETE' });
              await signOut();
              router.replace('/login');
            } catch (e) {
              Alert.alert('Không xoá được', (e as Error).message);
            }
          },
        },
      ],
    );
  }

  if (!me) {
    return (
      <SafeAreaView style={styles.container}>
        <ScreenHeader title="Cài đặt" />
        <ActivityIndicator style={{ marginTop: S.xxl }} color={C.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScreenHeader title="Cài đặt" />
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.section}>Cài đặt khám phá</Text>
        <View style={styles.card}>
          <Stepper
            label="Tuổi từ"
            value={ageMin}
            min={18}
            max={ageMax}
            onChange={change(setAgeMin)}
          />
          <Stepper label="Đến" value={ageMax} min={ageMin} max={99} onChange={change(setAgeMax)} />
          <Stepper
            label="Khoảng cách tối đa"
            value={distance}
            min={1}
            max={200}
            step={distance < 10 ? 1 : 5}
            unit="km"
            onChange={change(setDistance)}
          />
          <View style={styles.cardRow}>
            <Text style={styles.rowLabel}>Hiển thị</Text>
            <View style={styles.pills}>
              <Pill label="Tất cả" active={genders.length === 0} onPress={() => change(setGenders)([])} />
              {GENDERS.map((g) => (
                <Pill
                  key={g}
                  label={GENDER_LABEL[g]}
                  active={genders.includes(g)}
                  onPress={() =>
                    change(setGenders)(genders.includes(g) ? genders.filter((x) => x !== g) : [...genders, g])
                  }
                />
              ))}
            </View>
          </View>
          {dirty && (
            <View style={{ padding: S.lg, paddingTop: 0 }}>
              <PrimaryButton title={saving ? 'Đang lưu...' : 'Lưu bộ lọc'} onPress={savePrefs} disabled={saving} />
            </View>
          )}
        </View>

        <Text style={styles.section}>Quyền riêng tư</Text>
        <View style={styles.card}>
          <View style={styles.cardRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowLabel}>Tạm ẩn hồ sơ</Text>
              <Text style={styles.rowHint}>Bạn sẽ không xuất hiện trong Khám phá. Các cuộc trò chuyện vẫn giữ nguyên.</Text>
            </View>
            <Switch value={hidden} onValueChange={toggleHidden} trackColor={{ true: C.primary }} />
          </View>
          <Link icon="shield" label="An toàn & danh sách chặn" onPress={() => router.push('/safety')} />
        </View>

        <Text style={styles.section}>Tài khoản</Text>
        <View style={styles.card}>
          <View style={styles.cardRow}>
            <Text style={styles.rowLabel}>Số điện thoại</Text>
            <Text style={styles.rowValue}>{me.phone}</Text>
          </View>
          <Link icon="file-text" label="Điều khoản sử dụng" onPress={() => router.push('/legal/terms')} />
          <Link icon="lock" label="Chính sách quyền riêng tư" onPress={() => router.push('/legal/privacy')} />
          <Link icon="log-out" label="Đăng xuất" onPress={signOut} />
          <Link icon="trash-2" label="Xoá tài khoản" onPress={confirmDelete} danger last />
        </View>

        <Text style={styles.version}>mơ. phiên bản 1.0.0</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Stepper({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
}) {
  const set = (v: number) => onChange(Math.max(min, Math.min(max, v)));
  return (
    <View style={styles.cardRow}>
      <Text style={[styles.rowLabel, { flex: 1 }]}>{label}</Text>
      <StepBtn icon="minus" disabled={value <= min} onPress={() => set(value - step)} />
      <Text style={styles.stepValue}>
        {value}
        {unit ? ` ${unit}` : ''}
      </Text>
      <StepBtn icon="plus" disabled={value >= max} onPress={() => set(value + step)} />
    </View>
  );
}

function StepBtn({ icon, onPress, disabled }: { icon: IconName; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={({ pressed }) => [styles.stepBtn, (pressed || disabled) && { opacity: 0.4 }]}>
      <Feather name={icon} size={16} color={C.primary} />
    </Pressable>
  );
}

function Link({
  icon,
  label,
  onPress,
  danger,
  last,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  danger?: boolean;
  last?: boolean;
}): ReactNode {
  return (
    <Pressable style={[styles.cardRow, last && { borderBottomWidth: 0 }]} onPress={onPress}>
      <Feather name={icon} size={18} color={danger ? C.primaryDark : C.text} />
      <Text style={[styles.rowLabel, { flex: 1 }, danger && { color: C.primaryDark }]}>{label}</Text>
      <Feather name="chevron-right" size={18} color={C.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  body: { padding: S.lg, gap: S.sm, paddingBottom: S.xxl * 2 },
  section: { fontSize: 13, fontWeight: '600', color: C.textMuted, marginTop: S.md, marginLeft: S.xs, textTransform: 'uppercase' },
  card: { backgroundColor: C.card, borderRadius: R.lg, overflow: 'hidden' },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: S.md,
    padding: S.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
  },
  rowLabel: { fontSize: 15, color: C.text },
  rowHint: { fontSize: 12, color: C.textMuted, marginTop: 2 },
  rowValue: { marginLeft: 'auto', fontSize: 15, color: C.textMuted },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, width: '100%' },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: C.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: { minWidth: 56, textAlign: 'center', fontSize: 15, fontWeight: '600', color: C.text },
  version: { textAlign: 'center', color: C.textMuted, fontSize: 12, marginTop: S.xl },
});
