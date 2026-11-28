import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PrimaryButton, ScreenHeader } from '@/components/ui';
import { C, R, S } from '@/constants/theme';
import { api, submitSelfie, type Pose, type VerificationState } from '@/lib/api';
import { getSocket } from '@/lib/socket';

/** Xác minh tài khoản bằng selfie theo tư thế ngẫu nhiên; người duyệt so với ảnh hồ sơ. */
export default function VerifyScreen() {
  const [state, setState] = useState<VerificationState | null>(null);
  const [pose, setPose] = useState<Pose | null>(null);
  const [selfie, setSelfie] = useState<{ uri: string; mimeType: string } | null>(null);
  const [sending, setSending] = useState(false);

  const load = useCallback(() => {
    api<VerificationState>('/verification')
      .then((s) => {
        setState(s);
        setPose((cur) => cur ?? s.nextPose);
      })
      .catch((e) => Alert.alert('Lỗi', (e as Error).message));
  }, []);
  useFocusEffect(load);

  // Kết quả duyệt đẩy về realtime
  useEffect(() => {
    const s = getSocket();
    const onUpdate = () => {
      setSelfie(null);
      setPose(null);
      load();
    };
    s?.on('verification:updated', onUpdate);
    return () => void s?.off('verification:updated', onUpdate);
  }, [load]);

  async function takeSelfie() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Chưa có quyền camera', 'Vào Cài đặt của iPhone để cho phép mơ. dùng camera.', [
        { text: 'Để sau', style: 'cancel' },
        { text: 'Mở Cài đặt', onPress: () => Linking.openSettings() },
      ]);
      return;
    }
    // Chỉ cho chụp trực tiếp (không chọn từ thư viện) để tránh dùng ảnh có sẵn
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      cameraType: ImagePicker.CameraType.front,
      quality: 0.7,
    });
    const a = res.canceled ? null : res.assets[0];
    if (a) setSelfie({ uri: a.uri, mimeType: a.mimeType === 'image/png' ? 'image/png' : 'image/jpeg' });
  }

  async function send() {
    if (!selfie || !pose) return;
    setSending(true);
    try {
      setState(await submitSelfie(selfie.uri, selfie.mimeType, pose.id));
      setSelfie(null);
    } catch (e) {
      Alert.alert('Chưa gửi được', (e as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ScreenHeader title="Xác minh tài khoản" />
      {!state ? (
        <ActivityIndicator style={{ marginTop: S.xxl }} color={C.primary} />
      ) : (
        <ScrollView contentContainerStyle={styles.body}>{renderBody()}</ScrollView>
      )}
    </SafeAreaView>
  );

  function renderBody() {
    if (!state) return null;

    if (state.verified) {
      return (
        <Status icon="check" title="Bạn đã được xác minh" text="Hồ sơ của bạn có tích xanh — mọi người biết bạn là người thật." done />
      );
    }

    if (state.latest?.status === 'pending') {
      return (
        <Status
          icon="clock"
          title="Đang chờ duyệt"
          text={`Chúng tôi đã nhận selfie của bạn lúc ${new Date(state.latest.createdAt).toLocaleString('vi-VN')}. Thường được duyệt trong vòng 24 giờ — bạn sẽ thấy kết quả ở đây.`}
        />
      );
    }

    if (!state.hasPhotos) {
      return (
        <>
          <Status icon="image" title="Thêm ảnh hồ sơ trước" text="Chúng tôi cần so sánh selfie với ảnh hồ sơ của bạn." />
          <PrimaryButton title="Thêm ảnh" onPress={() => router.replace('/edit-profile')} />
        </>
      );
    }

    return (
      <>
        {state.latest?.status === 'rejected' && (
          <View style={styles.rejected}>
            <Feather name="alert-circle" size={16} color={C.primaryDark} />
            <View style={{ flex: 1 }}>
              <Text style={styles.rejectedTitle}>Lần trước chưa được duyệt</Text>
              <Text style={styles.rejectedText}>{state.latest.rejectReason}. Hãy thử lại nhé.</Text>
            </View>
          </View>
        )}

        <Text style={styles.lead}>Chụp một tấm selfie làm theo tư thế dưới đây. Chúng tôi sẽ so sánh với ảnh hồ sơ của bạn.</Text>

        {pose && (
          <View style={styles.poseCard}>
            <Text style={styles.poseEmoji}>{pose.emoji}</Text>
            <Text style={styles.poseText}>{pose.text}</Text>
          </View>
        )}

        {selfie ? (
          <>
            <Image source={selfie.uri} style={styles.preview} contentFit="cover" />
            <PrimaryButton title={sending ? 'Đang gửi...' : 'Gửi xác minh'} onPress={send} disabled={sending} />
            <Text style={styles.link} onPress={takeSelfie}>
              Chụp lại
            </Text>
          </>
        ) : (
          <>
            <View style={styles.tips}>
              {['Đủ ánh sáng, nhìn thẳng camera', 'Không đeo kính râm, khẩu trang', 'Chỉ một mình bạn trong khung hình'].map(
                (t) => (
                  <View key={t} style={styles.tipRow}>
                    <Feather name="check" size={14} color={C.primary} />
                    <Text style={styles.tipText}>{t}</Text>
                  </View>
                ),
              )}
            </View>
            <PrimaryButton title="Chụp selfie" onPress={takeSelfie} />
          </>
        )}

        <Text style={styles.privacy}>
          Selfie chỉ dùng để xác minh, không hiển thị trên hồ sơ và được xoá ngay sau khi duyệt.
        </Text>
      </>
    );
  }
}

function Status({ icon, title, text, done }: { icon: 'check' | 'clock' | 'image'; title: string; text: string; done?: boolean }) {
  return (
    <View style={styles.status}>
      <View style={[styles.statusIcon, done && { backgroundColor: C.primary }]}>
        <Feather name={icon} size={30} color={done ? C.white : C.primary} />
      </View>
      <Text style={styles.statusTitle}>{title}</Text>
      <Text style={styles.statusText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  body: { padding: S.xl, gap: S.lg },
  lead: { fontSize: 15, lineHeight: 22, color: C.text, textAlign: 'center' },
  poseCard: { backgroundColor: C.card, borderRadius: R.lg, padding: S.xl, alignItems: 'center', gap: S.md },
  poseEmoji: { fontSize: 64 },
  poseText: { fontSize: 17, fontWeight: '600', color: C.text, textAlign: 'center' },
  preview: { width: '70%', aspectRatio: 3 / 4, alignSelf: 'center', borderRadius: R.lg, backgroundColor: C.primarySoft },
  tips: { gap: S.sm, alignSelf: 'center' },
  tipRow: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
  tipText: { color: C.text, fontSize: 14 },
  link: { color: C.primary, textAlign: 'center', fontWeight: '600' },
  privacy: { fontSize: 12, color: C.textMuted, textAlign: 'center', lineHeight: 18 },
  rejected: {
    flexDirection: 'row',
    gap: S.sm,
    backgroundColor: C.primarySoft,
    borderRadius: R.md,
    padding: S.md,
  },
  rejectedTitle: { fontWeight: '700', color: C.primaryDark },
  rejectedText: { color: C.text, fontSize: 13, marginTop: 2 },
  status: { alignItems: 'center', gap: S.md, paddingVertical: S.xxl },
  statusIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: C.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusTitle: { fontSize: 20, fontWeight: '700', color: C.text },
  statusText: { fontSize: 15, lineHeight: 22, color: C.textMuted, textAlign: 'center' },
});
