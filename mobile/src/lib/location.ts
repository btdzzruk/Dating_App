import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { Alert, Linking, Platform } from 'react-native';
import { api } from './api';
import { discoverRefresh } from './events';

/** Lựa chọn của từng tài khoản trên máy này; null = chưa hỏi. */
export type LocationChoice = 'on' | 'off' | null;
/** 'unchanged' = vẫn ở chỗ cũ, không cần tải lại Khám phá. */
export type LocationResult = 'updated' | 'unchanged' | 'denied' | 'off';

const key = (userId: string) => `mo.location.${userId}`;

export async function getLocationChoice(userId: string): Promise<LocationChoice> {
  const raw =
    Platform.OS === 'web'
      ? (globalThis.localStorage?.getItem(key(userId)) ?? null)
      : await SecureStore.getItemAsync(key(userId));
  return raw === 'on' || raw === 'off' ? raw : null;
}

async function setLocationChoice(userId: string, choice: 'on' | 'off') {
  if (Platform.OS === 'web') globalThis.localStorage?.setItem(key(userId), choice);
  else await SecureStore.setItemAsync(key(userId), choice);
}

// ---------- Vị trí hiện tại, dùng chung cho header mọi tab ----------

export interface CurrentPlace {
  userId: string | null;
  status: 'unknown' | 'off' | 'locating' | 'on' | 'error';
  city: string | null;
}

const UNKNOWN: CurrentPlace = { userId: null, status: 'unknown', city: null };
let place = UNKNOWN;
/** Toạ độ (đã làm tròn) gửi lên server gần nhất trong phiên này. */
let lastSent: { userId: string; lat: number; lng: number } | null = null;
/** Tăng mỗi lần đồng bộ / tắt → kết quả của lần cũ về muộn sẽ bị bỏ. */
let version = 0;

const listeners = new Set<() => void>();
function setPlace(next: CurrentPlace) {
  place = next;
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}
const getPlace = () => place;

/** Vị trí hiện tại của tài khoản này (không lẫn với tài khoản đăng nhập trước đó). */
export function useCurrentPlace(userId: string | undefined): CurrentPlace {
  const p = useSyncExternalStore(subscribe, getPlace, getPlace);
  return p.userId === userId ? p : UNKNOWN;
}

/** Tên tỉnh/thành để hiển thị. Ở Việt Nam ưu tiên cấp tỉnh/thành vì `city` đôi khi là quận/phường. */
function cityName(a: Location.LocationGeocodedAddress | undefined): string | null {
  if (!a) return null;
  const raw = a.isoCountryCode === 'VN' ? (a.region ?? a.city) : (a.city ?? a.region);
  return (raw ?? a.subregion)?.replace(/^(Thành phố|Tỉnh)\s+/i, '') || null;
}

// ---------- Đồng bộ ----------

/** Làm tròn ~1 km: server và dịch vụ tra tên thành phố chỉ nhận toạ độ gần đúng. */
const approx = (deg: number) => Math.round(deg * 100) / 100;

const clearOnServer = () => api('/users/me/location', { method: 'DELETE' });

/** Cập nhật vị trí gần đúng + tên thành phố. Không tự hỏi quyền — chỉ chạy khi người dùng đã bật. */
export async function syncLocation(userId: string): Promise<LocationResult> {
  const v = ++version;
  const update = (status: CurrentPlace['status'], city: string | null = null) => {
    if (v === version) setPlace({ userId, status, city });
  };

  if ((await getLocationChoice(userId)) !== 'on') {
    update('off');
    return 'off';
  }
  const { granted } = await Location.getForegroundPermissionsAsync();
  if (!granted) {
    update('off');
    return 'denied';
  }

  const known = place.userId === userId && place.status === 'on' ? place.city : null;
  if (!known) update('locating');
  try {
    const pos =
      (await Location.getLastKnownPositionAsync({ maxAge: 10 * 60_000, requiredAccuracy: 5000 })) ??
      (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }));
    const lat = approx(pos.coords.latitude);
    const lng = approx(pos.coords.longitude);

    // Người dùng có thể vừa tắt trong lúc chờ GPS
    if ((await getLocationChoice(userId)) !== 'on') return 'off';

    const moved = lastSent?.userId !== userId || lastSent.lat !== lat || lastSent.lng !== lng;
    // Tra tên thành phố song song: không phụ thuộc mạng tới server của mình
    if (moved || !known) {
      Location.reverseGeocodeAsync({ latitude: lat, longitude: lng })
        .then((r) => update('on', cityName(r[0])))
        .catch(() => update('on')); // có vị trí nhưng không tra được tên
    }
    if (!moved) return 'unchanged';

    await api('/users/me/location', { method: 'PUT', body: { lat, lng } });
    if ((await getLocationChoice(userId)) !== 'on') {
      await clearOnServer(); // vừa tắt trong lúc đang gửi → xoá lại
      return 'off';
    }
    lastSent = { userId, lat, lng };
    return 'updated';
  } catch (e) {
    if (place.status === 'locating') update('error');
    throw e;
  }
}

/** Người dùng chủ động bật: hỏi quyền (nếu cần) rồi cập nhật vị trí. */
async function enableLocation(userId: string): Promise<LocationResult> {
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) return 'denied';
  await setLocationChoice(userId, 'on');
  return syncLocation(userId);
}

/** Bật vị trí từ giao diện: tự báo lỗi / hướng dẫn mở Cài đặt, rồi báo các màn khác cập nhật. */
export async function turnOnLocation(userId: string) {
  try {
    if ((await enableLocation(userId)) === 'denied') {
      Alert.alert('Chưa có quyền vị trí', 'Hãy cho phép mơ. dùng vị trí trong Cài đặt của điện thoại.', [
        { text: 'Để sau', style: 'cancel' },
        { text: 'Mở Cài đặt', onPress: () => void Linking.openSettings() },
      ]);
      return;
    }
  } catch (e) {
    Alert.alert('Không cập nhật được vị trí', (e as Error).message);
  }
  discoverRefresh.emit();
}

/** Tắt: ngừng cập nhật và xoá vị trí đã lưu trên server. */
export async function turnOffLocation(userId: string) {
  version++;
  try {
    await setLocationChoice(userId, 'off');
    await clearOnServer();
    lastSent = null;
    setPlace({ userId, status: 'off', city: null });
  } catch (e) {
    // Chưa xoá được trên server → giữ trạng thái bật để công tắc phản ánh đúng và thử lại được
    await setLocationChoice(userId, 'on').catch(() => {});
    Alert.alert('Chưa xoá được vị trí', (e as Error).message);
  }
  discoverRefresh.emit();
}
