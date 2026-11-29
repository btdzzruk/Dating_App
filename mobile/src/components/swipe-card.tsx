import { useImperativeHandle, type ReactNode, type Ref } from 'react';
import { StyleSheet, Text, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { C, R, S } from '@/constants/theme';

export type SwipeType = 'like' | 'pass' | 'super';

export interface SwipeCardHandle {
  /** Cho thẻ bay ra như khi vuốt tay (dùng cho các nút bên dưới). */
  flyOut: (type: SwipeType) => void;
}

const FLING_VELOCITY = 800;

/**
 * Thẻ vuốt được: phải = thích, trái = bỏ qua. `canSwipe` được hỏi trước mỗi lượt (nút lẫn vuốt tay),
 * trả về false thì thẻ bật về chỗ cũ. `onSwiped` chạy một lần, sau khi thẻ đã bay ra.
 */
export function SwipeCard({
  ref,
  enabled,
  canSwipe,
  onSwiped,
  children,
}: {
  ref?: Ref<SwipeCardHandle>;
  enabled: boolean;
  canSwipe: (type: SwipeType) => boolean;
  onSwiped: (type: SwipeType) => void;
  children: ReactNode;
}) {
  const { width, height } = useWindowDimensions();
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const leaving = useSharedValue(false);
  const threshold = width * 0.3;

  const leave = (type: SwipeType) => {
    'worklet';
    if (leaving.get()) return;
    leaving.set(true);
    const done = (finished?: boolean) => {
      'worklet';
      if (finished) scheduleOnRN(onSwiped, type);
    };
    if (type === 'super') y.set(withTiming(-height, { duration: 260 }, done));
    else x.set(withTiming((type === 'like' ? 1 : -1) * width * 1.5, { duration: 260 }, done));
  };

  const springBack = () => {
    'worklet';
    if (leaving.get()) return;
    x.set(withSpring(0));
    y.set(withSpring(0));
  };

  // Bộ đếm tốc độ nằm ở luồng JS nên cả nút lẫn vuốt tay đều đi qua đây
  const attempt = (type: SwipeType) => {
    if (canSwipe(type)) leave(type);
    else springBack();
  };

  useImperativeHandle(ref, () => ({ flyOut: attempt }));

  const pan = usePanGesture({
    enabled,
    // Chạm nhẹ vẫn là đổi ảnh; chỉ kéo ngang mới bắt đầu vuốt
    activeOffsetX: [-12, 12],
    failOffsetY: [-24, 24],
    onUpdate: (e) => {
      'worklet';
      if (leaving.get()) return;
      x.set(e.translationX);
      y.set(e.translationY * 0.4);
    },
    onDeactivate: (e) => {
      'worklet';
      if (leaving.get()) return;
      const dx = e.translationX;
      // Vuốt nhanh chỉ tính khi cùng chiều với hướng kéo
      const flung = Math.abs(e.velocityX) > FLING_VELOCITY && e.velocityX * dx > 0;
      if (!e.canceled && (Math.abs(dx) > threshold || flung)) {
        scheduleOnRN(attempt, dx > 0 ? 'like' : 'pass');
      } else {
        springBack();
      }
    },
  });

  const cardStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.get() },
      { translateY: y.get() },
      { rotate: `${interpolate(x.get(), [-width, width], [-14, 14])}deg` },
    ],
  }));
  const likeStyle = useAnimatedStyle(() => ({ opacity: interpolate(x.get(), [20, threshold], [0, 1], 'clamp') }));
  const passStyle = useAnimatedStyle(() => ({ opacity: interpolate(x.get(), [-threshold, -20], [1, 0], 'clamp') }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[StyleSheet.absoluteFill, cardStyle]} pointerEvents={enabled ? 'auto' : 'none'}>
        {children}
        <Animated.View pointerEvents="none" style={[styles.stamp, styles.like, likeStyle]}>
          <Text style={[styles.stampText, { color: C.primary }]}>THÍCH</Text>
        </Animated.View>
        <Animated.View pointerEvents="none" style={[styles.stamp, styles.pass, passStyle]}>
          <Text style={[styles.stampText, { color: C.textMuted }]}>BỎ QUA</Text>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  stamp: {
    position: 'absolute',
    top: 72,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: R.sm,
    borderWidth: 3,
    paddingHorizontal: S.md,
    paddingVertical: S.xs,
  },
  like: { left: S.xl, borderColor: C.primary, transform: [{ rotate: '-12deg' }] },
  pass: { right: S.xl, borderColor: C.textMuted, transform: [{ rotate: '12deg' }] },
  stampText: { fontSize: 24, fontWeight: '800' },
});
