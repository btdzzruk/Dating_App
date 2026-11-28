import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pill, PrimaryButton } from '@/components/ui';
import { C, R, S } from '@/constants/theme';
import { api, INTENT_LABEL } from '@/lib/api';

const INTERESTS = ['Cà phê', 'Du lịch', 'Âm nhạc', 'Đọc sách', 'Nấu ăn', 'Thể thao', 'Phim ảnh', 'Nhiếp ảnh', 'Yoga', 'Thú cưng'];
const GENDERS = [
  { value: 'male', label: 'Nam' },
  { value: 'female', label: 'Nữ' },
  { value: 'other', label: 'Khác' },
] as const;

/** Tạo hồ sơ lần đầu sau khi đăng nhập. */
export default function OnboardingScreen() {
  const [name, setName] = useState('');
  const [birthdate, setBirthdate] = useState('');
  const [gender, setGender] = useState<'male' | 'female' | 'other'>('female');
  const [job, setJob] = useState('');
  const [intent, setIntent] = useState('serious');
  const [interests, setInterests] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const toggle = (i: string) =>
    setInterests((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]));

  const [saving, setSaving] = useState(false);

  // Nhập DD/MM/YYYY, tự chèn dấu "/" khi gõ
  function onBirthdateChange(text: string) {
    const d = text.replace(/\D/g, '').slice(0, 8);
    setBirthdate([d.slice(0, 2), d.slice(2, 4), d.slice(4, 8)].filter(Boolean).join('/'));
  }

  const isoBirthdate = toIsoDate(birthdate);
  const age = isoBirthdate ? ageFrom(isoBirthdate) : null;
  const problem = !name.trim()
    ? 'Nhập tên của bạn'
    : !isoBirthdate
      ? 'Nhập ngày sinh hợp lệ (DD/MM/YYYY)'
      : age! < 18
        ? 'Bạn cần đủ 18 tuổi để sử dụng mơ.'
        : null;

  async function save() {
    if (problem) return;
    setError(null);
    setSaving(true);
    try {
      await api('/users/me', {
        method: 'PATCH',
        // TODO: chọn ảnh bằng expo-image-picker + upload lên S3/R2
        body: { name: name.trim(), birthdate: isoBirthdate, gender, job: job.trim() || undefined, intent, interests, city: 'Hồ Chí Minh' },
      });
      router.replace('/');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Giới thiệu một chút về bạn</Text>

        <Text style={styles.label}>Tên</Text>
        <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Linh" />

        <Text style={styles.label}>Ngày sinh</Text>
        <TextInput
          style={styles.input}
          value={birthdate}
          onChangeText={onBirthdateChange}
          placeholder="DD/MM/YYYY"
          keyboardType="number-pad"
          maxLength={10}
        />
        {age != null && age >= 18 && <Text style={styles.hint}>{age} tuổi</Text>}

        <Text style={styles.label}>Giới tính</Text>
        <View style={styles.row}>
          {GENDERS.map((g) => (
            <Pill key={g.value} label={g.label} active={gender === g.value} onPress={() => setGender(g.value)} />
          ))}
        </View>

        <Text style={styles.label}>Nghề nghiệp</Text>
        <TextInput style={styles.input} value={job} onChangeText={setJob} placeholder="Designer" />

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

        {error && <Text style={styles.error}>{error}</Text>}
        {problem && <Text style={styles.hint}>{problem}</Text>}
        <PrimaryButton title={saving ? 'Đang lưu...' : 'Bắt đầu khám phá'} onPress={save} disabled={!!problem || saving} />
      </ScrollView>
    </SafeAreaView>
  );
}

/** "31/01/2000" → "2000-01-31", trả về null nếu ngày không tồn tại. */
function toIsoDate(ddmmyyyy: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(ddmmyyyy);
  if (!m) return null;
  const [, dd, mm, yyyy] = m;
  const d = new Date(Date.UTC(+yyyy, +mm - 1, +dd));
  if (d.getUTCDate() !== +dd || d.getUTCMonth() !== +mm - 1 || +yyyy < 1900 || d > new Date()) return null;
  return `${yyyy}-${mm}-${dd}`;
}

function ageFrom(iso: string) {
  const b = new Date(iso);
  const now = new Date();
  let age = now.getFullYear() - b.getUTCFullYear();
  if (now.getMonth() < b.getUTCMonth() || (now.getMonth() === b.getUTCMonth() && now.getDate() < b.getUTCDate())) age--;
  return age;
}

const styles = StyleSheet.create({
  container: { padding: S.xl, gap: S.md },
  title: { fontSize: 24, fontWeight: '700', color: C.text, marginBottom: S.md },
  label: { fontSize: 13, color: C.textMuted, marginTop: S.sm },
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
  hint: { fontSize: 13, color: C.textMuted, textAlign: 'center' },
  error: { fontSize: 13, color: C.primaryDark, textAlign: 'center' },
});
