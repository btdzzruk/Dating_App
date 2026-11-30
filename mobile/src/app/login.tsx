import { Link, Redirect, router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PrimaryButton } from '@/components/ui';
import { C, R, S } from '@/constants/theme';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function LoginScreen() {
  const { session, signIn, lockedMessage } = useAuth();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (session) return <Redirect href="/" />;

  async function requestOtp() {
    setError(null);
    setBusy(true);
    try {
      await api('/auth/otp/request', { method: 'POST', body: { phone } });
      setStep('otp');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setError(null);
    setBusy(true);
    try {
      const res = await api<{ accessToken: string; userId: string; needsOnboarding: boolean }>('/auth/otp/verify', {
        method: 'POST',
        body: { phone, code },
      });
      await signIn({ token: res.accessToken, userId: res.userId });
      router.replace(res.needsOnboarding ? '/onboarding' : '/');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.inner}>
        <Text style={styles.logo}>mơ.</Text>
        <Text style={styles.title}>Một chút tình cờ,{'\n'}một người đặc biệt.</Text>

        {lockedMessage && !error && <Text style={styles.error}>{lockedMessage}</Text>}

        {step === 'phone' ? (
          <>
            <Text style={styles.label}>Số điện thoại</Text>
            <TextInput
              style={styles.input}
              placeholder="09xxxxxxxx"
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
              maxLength={10}
            />
            <PrimaryButton title="Nhận mã OTP" onPress={requestOtp} disabled={busy || phone.length !== 10} />
          </>
        ) : (
          <>
            <Text style={styles.label}>Nhập mã 6 số đã gửi tới {phone}</Text>
            <TextInput
              style={styles.input}
              placeholder="123456"
              keyboardType="number-pad"
              value={code}
              onChangeText={setCode}
              maxLength={6}
            />
            <PrimaryButton title="Xác nhận" onPress={verify} disabled={busy || code.length !== 6} />
            <Text style={styles.link} onPress={() => setStep('phone')}>
              Đổi số điện thoại
            </Text>
          </>
        )}
        {error && <Text style={styles.error}>{error}</Text>}
        <Text style={styles.legal}>
          Bằng việc tiếp tục, bạn đồng ý với{' '}
          <Link href="/legal/terms" style={styles.legalLink}>
            Điều khoản sử dụng
          </Link>{' '}
          và{' '}
          <Link href="/legal/privacy" style={styles.legalLink}>
            Chính sách quyền riêng tư
          </Link>
          .
        </Text>
        {__DEV__ && <Text style={styles.hint}>Dev: tài khoản demo 0900000000, OTP luôn là 123456</Text>}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  inner: { flex: 1, padding: S.xl, justifyContent: 'center', gap: S.md },
  logo: { fontSize: 48, fontWeight: '800', color: C.primary },
  title: { fontSize: 24, fontWeight: '700', color: C.text, marginBottom: S.xl },
  label: { fontSize: 14, color: C.textMuted },
  input: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.md,
    padding: S.lg,
    fontSize: 18,
    color: C.text,
  },
  link: { color: C.primary, textAlign: 'center', marginTop: S.sm },
  error: { color: C.primaryDark, textAlign: 'center' },
  legal: { fontSize: 12, color: C.textMuted, textAlign: 'center', lineHeight: 18, marginTop: S.sm },
  legalLink: { color: C.primary, fontWeight: '600' },
  hint: { color: C.textMuted, fontSize: 12, textAlign: 'center', marginTop: S.xl },
});
