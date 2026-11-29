import Feather from '@expo/vector-icons/Feather';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, R, S } from '@/constants/theme';

interface Toast {
  title: string;
  text: string;
}

const DURATION = 2000;
let show: ((t: Toast) => void) | null = null;

/** Hiện ô thông báo ngắn ở đầu màn hình, tự ẩn và không chặn thao tác. */
export function showToast(title: string, text: string) {
  show?.({ title, text });
}

/** Đặt một lần ở layout gốc, sau nội dung app. */
export function ToastHost() {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<Toast | null>(null);

  useEffect(() => {
    show = setToast;
    return () => {
      show = null;
    };
  }, []);

  // Mỗi lần gọi là một object mới → đếm lại thời gian, không chồng nhiều ô
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), DURATION);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!toast) return null;
  return (
    <Animated.View
      entering={FadeInUp.duration(180)}
      exiting={FadeOutUp.duration(180)}
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[styles.wrap, { top: insets.top + S.sm }]}>
      <View style={styles.box}>
        <Feather name="alert-circle" size={22} color={C.primary} />
        <View style={{ flexShrink: 1 }}>
          <Text style={styles.title}>{toast.title}</Text>
          <Text style={styles.text}>{toast.text}</Text>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: S.lg, right: S.lg, alignItems: 'center' },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.md,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.primary,
    borderRadius: R.md,
    paddingHorizontal: S.lg,
    paddingVertical: S.md,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  title: { fontSize: 15, fontWeight: '700', color: C.text },
  text: { fontSize: 13, color: C.textMuted, marginTop: 2 },
});
