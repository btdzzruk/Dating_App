import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { JobSelect } from '@/components/job-select';
import { Pill, PrimaryButton, ScreenHeader } from '@/components/ui';
import { C, R, S } from '@/constants/theme';
import { api, INTENT_LABEL, INTERESTS, photoUrl, uploadPhoto, type Me } from '@/lib/api';
import { pickPhoto } from '@/lib/photos';

const MAX_PHOTOS = 6;

export default function EditProfileScreen() {
  const [me, setMe] = useState<Me | null>(null);
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [job, setJob] = useState('');
  const [city, setCity] = useState('');
  const [intent, setIntent] = useState('unsure');
  const [interests, setInterests] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<Me>('/users/me')
      .then((m) => {
        setMe(m);
        setName(m.name ?? '');
        setBio(m.bio ?? '');
        setJob(m.job ?? '');
        setCity(m.city ?? '');
        setIntent(m.intent ?? 'unsure');
        setInterests(m.interests);
      })
      .catch((e) => Alert.alert('Không tải được hồ sơ', (e as Error).message));
  }, []);

  async function addPhoto() {
    const picked = await pickPhoto();
    if (!picked) return;
    setUploading(true);
    try {
      setMe(await uploadPhoto(picked.uri));
    } catch (e) {
      Alert.alert('Tải ảnh thất bại', (e as Error).message);
    } finally {
      setUploading(false);
    }
  }

  function photoActions(photo: { id: string }, index: number) {
    const remove = () =>
      api<Me>(`/users/me/photos/${photo.id}`, { method: 'DELETE' })
        .then(setMe)
        .catch((e) => Alert.alert('Lỗi', (e as Error).message));
    const primary = () =>
      api<Me>(`/users/me/photos/${photo.id}/primary`, { method: 'POST' })
        .then(setMe)
        .catch((e) => Alert.alert('Lỗi', (e as Error).message));
    Alert.alert('Ảnh', undefined, [
      ...(index > 0 ? [{ text: 'Đặt làm ảnh đại diện', onPress: primary }] : []),
      { text: 'Xoá ảnh', style: 'destructive' as const, onPress: remove },
      { text: 'Huỷ', style: 'cancel' as const },
    ]);
  }

  async function save() {
    if (!name.trim()) return Alert.alert('Thiếu tên', 'Vui lòng nhập tên của bạn.');
    setSaving(true);
    try {
      await api('/users/me', {
        method: 'PATCH',
        body: { name: name.trim(), bio: bio.trim(), job: job.trim(), city: city.trim(), intent, interests },
      });
      router.back();
    } catch (e) {
      Alert.alert('Không lưu được', (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const toggle = (i: string) => setInterests((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]));
  const photos = me?.photo_items ?? [];

  if (!me) {
    return (
      <SafeAreaView style={styles.container}>
        <ScreenHeader title="Chỉnh sửa hồ sơ" />
        <ActivityIndicator style={{ marginTop: S.xxl }} color={C.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScreenHeader title="Chỉnh sửa hồ sơ" />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={styles.section}>Ảnh của tôi</Text>
        <Text style={styles.hint}>Ảnh đầu tiên là ảnh đại diện. Chạm vào ảnh để đổi ảnh đại diện hoặc xoá.</Text>
        <View style={styles.grid}>
          {Array.from({ length: MAX_PHOTOS }, (_, i) => {
            const p = photos[i];
            if (p) {
              return (
                <Pressable key={p.id} style={styles.slot} onPress={() => photoActions(p, i)}>
                  <Image source={photoUrl(p.url)} style={StyleSheet.absoluteFill} contentFit="cover" />
                  {i === 0 && (
                    <View style={styles.primaryBadge}>
                      <Text style={styles.primaryText}>Đại diện</Text>
                    </View>
                  )}
                </Pressable>
              );
            }
            const isNext = i === photos.length;
            return (
              <Pressable
                key={`empty-${i}`}
                style={[styles.slot, styles.emptySlot]}
                onPress={isNext && !uploading ? addPhoto : undefined}>
                {isNext && uploading ? (
                  <ActivityIndicator color={C.primary} />
                ) : (
                  <Feather name="plus" size={22} color={isNext ? C.primary : C.border} />
                )}
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.section}>Thông tin</Text>
        <Field label="Tên" value={name} onChangeText={setName} maxLength={50} />
        <Field label="Giới thiệu" value={bio} onChangeText={setBio} maxLength={500} multiline placeholder="Một chút về bạn..." />
        <Text style={styles.counter}>{bio.length}/500</Text>
        <View style={{ gap: 6 }}>
          <Text style={styles.label}>Nghề nghiệp</Text>
          <JobSelect value={job} onChange={setJob} />
        </View>
        <Field label="Thành phố" value={city} onChangeText={setCity} maxLength={100} placeholder="Hồ Chí Minh" />

        <Text style={styles.label}>Bạn đang tìm kiếm</Text>
        <View style={styles.row}>
          {Object.entries(INTENT_LABEL).map(([value, label]) => (
            <Pill key={value} label={label} active={intent === value} onPress={() => setIntent(value)} />
          ))}
        </View>

        <Text style={styles.label}>Sở thích</Text>
        <View style={styles.row}>
          {INTERESTS.map((i) => (
            <Pill key={i} label={i} active={interests.includes(i)} onPress={() => toggle(i)} />
          ))}
        </View>

        <View style={{ height: S.md }} />
        <PrimaryButton title={saving ? 'Đang lưu...' : 'Lưu thay đổi'} onPress={save} disabled={saving} />
      </ScrollView>
    </SafeAreaView>
  );
}

function Field({ label, multiline, ...props }: { label: string } & React.ComponentProps<typeof TextInput>) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, multiline && { minHeight: 90, textAlignVertical: 'top' }]}
        placeholderTextColor={C.textMuted}
        multiline={multiline}
        {...props}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  body: { padding: S.lg, gap: S.md, paddingBottom: S.xxl * 2 },
  section: { fontSize: 17, fontWeight: '700', color: C.text, marginTop: S.sm },
  hint: { fontSize: 12, color: C.textMuted, marginTop: -S.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
  slot: { width: '31.5%', aspectRatio: 3 / 4, borderRadius: R.md, overflow: 'hidden', backgroundColor: C.primarySoft },
  emptySlot: {
    backgroundColor: C.card,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBadge: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    backgroundColor: C.primary,
    borderRadius: R.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  primaryText: { color: C.white, fontSize: 10, fontWeight: '600' },
  label: { fontSize: 13, color: C.textMuted },
  counter: { fontSize: 11, color: C.textMuted, textAlign: 'right', marginTop: -S.sm },
  input: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.md,
    padding: S.md,
    fontSize: 16,
    color: C.text,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
});
