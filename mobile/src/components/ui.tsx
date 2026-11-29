import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { C, R, S } from '@/constants/theme';
import { photoUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { turnOnLocation, useCurrentPlace } from '@/lib/location';

export type IconName = ComponentProps<typeof Feather>['name'];

/** Header chung: logo "mơ." + tagline, vị trí hiện tại (chạm để bật nếu chưa có), nút bên phải. */
export function AppHeader({ right }: { right?: ReactNode }) {
  const userId = useAuth().session?.userId;
  const { status, city } = useCurrentPlace(userId);
  const canTurnOn = status === 'off' || status === 'error';
  const label = {
    unknown: '',
    off: 'Bật vị trí',
    locating: 'Đang định vị...',
    on: city ?? 'Vị trí hiện tại',
    error: 'Thử định vị lại',
  }[status];

  return (
    <View style={styles.header}>
      <View>
        <Text style={styles.logo}>mơ.</Text>
        <Text style={styles.tagline}>GẶP GỠ NHỮNG ĐIỀU DỄ THƯƠNG</Text>
      </View>
      <Pressable
        style={styles.location}
        hitSlop={10}
        disabled={!canTurnOn || !userId}
        onPress={() => userId && turnOnLocation(userId)}>
        {!!label && <Feather name="map-pin" size={12} color={C.primary} />}
        <Text style={[styles.locationText, canTurnOn && { color: C.primary }]} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
      <View style={styles.headerRight}>{right}</View>
    </View>
  );
}

export function IconButton({
  name,
  onPress,
  dot,
  size = 18,
}: {
  name: IconName;
  onPress?: () => void;
  dot?: boolean;
  size?: number;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.6 }]}>
      <Feather name={name} size={size} color={C.text} />
      {dot && <View style={styles.dot} />}
    </Pressable>
  );
}

export function Avatar({
  uri,
  size = 52,
  online,
  ring,
}: {
  uri?: string;
  size?: number;
  online?: boolean;
  ring?: boolean;
}) {
  return (
    <View style={{ width: size, height: size }}>
      <Image
        source={photoUrl(uri)}
        style={[
          { width: size, height: size, borderRadius: size / 2, backgroundColor: C.primarySoft },
          ring && { borderWidth: 2, borderColor: C.primary },
        ]}
        contentFit="cover"
      />
      {online && <View style={[styles.onlineDot, { right: size * 0.02, bottom: size * 0.02 }]} />}
    </View>
  );
}

export function Pill({
  label,
  active,
  onPress,
  style,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.pill, active && styles.pillActive, style]}>
      <Text style={[styles.pillText, active && { color: C.white }]}>{label}</Text>
    </Pressable>
  );
}

export function CountBadge({ label }: { label: string }) {
  return (
    <View style={styles.countBadge}>
      <Text style={styles.countBadgeText}>{label}</Text>
    </View>
  );
}

export function Banner({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.banner}>
      <Feather name={icon} size={14} color={C.primary} />
      <Text style={styles.bannerText}>{text}</Text>
    </View>
  );
}

export function PrimaryButton({ title, onPress, disabled }: { title: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.primaryBtn, (pressed || disabled) && { opacity: 0.6 }]}>
      <Text style={styles.primaryBtnText}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: S.lg, paddingTop: S.sm },
  logo: { fontSize: 28, fontWeight: '800', color: C.primary, letterSpacing: -0.5 },
  tagline: { fontSize: 7, color: C.textMuted, letterSpacing: 0.5, marginTop: -2 },
  location: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: S.xl, flex: 1 },
  locationText: { flexShrink: 1, fontSize: 12, color: C.text },
  headerRight: { flexDirection: 'row', gap: S.sm },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: R.md,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { position: 'absolute', top: 9, right: 10, width: 7, height: 7, borderRadius: 4, backgroundColor: C.primary },
  onlineDot: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: C.online,
    borderWidth: 2,
    borderColor: C.white,
  },
  pill: {
    paddingHorizontal: S.lg,
    paddingVertical: S.sm,
    borderRadius: R.pill,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
  },
  pillActive: { backgroundColor: C.primary, borderColor: C.primary },
  pillText: { fontSize: 13, color: C.text, fontWeight: '500' },
  countBadge: { backgroundColor: C.primarySoft, borderRadius: R.sm, paddingHorizontal: 10, paddingVertical: 4 },
  countBadgeText: { color: C.primary, fontWeight: '600', fontSize: 12 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.sm,
    backgroundColor: C.primarySoft,
    borderRadius: R.md,
    padding: S.md,
    marginHorizontal: S.lg,
    marginVertical: S.md,
  },
  bannerText: { fontSize: 12, color: C.text },
  primaryBtn: { backgroundColor: C.primary, borderRadius: R.md, paddingVertical: 14, alignItems: 'center' },
  primaryBtnText: { color: C.white, fontWeight: '700', fontSize: 16 },
});

/** Header cho màn hình con: nút quay lại + tiêu đề. */
export function ScreenHeader({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={x.screenHeader}>
      <Pressable onPress={() => router.back()} hitSlop={10} style={{ width: 60 }}>
        <Feather name="chevron-left" size={26} color={C.text} />
      </Pressable>
      <Text style={x.screenTitle} numberOfLines={1}>
        {title}
      </Text>
      <View style={{ width: 60, alignItems: 'flex-end' }}>{right}</View>
    </View>
  );
}

/** Ô vuông chọn / bỏ chọn có nhãn. */
export function Checkbox({ checked, onPress, children }: { checked: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable onPress={onPress} style={x.checkRow} hitSlop={6}>
      <View style={[x.checkBox, checked && x.checkBoxOn]}>
        {checked && <Feather name="check" size={14} color={C.white} />}
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </Pressable>
  );
}

const x = StyleSheet.create({
  screenHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: S.md,
    paddingVertical: S.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
  },
  screenTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '600', color: C.text },
  checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: S.sm },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: C.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkBoxOn: { backgroundColor: C.primary },
});
