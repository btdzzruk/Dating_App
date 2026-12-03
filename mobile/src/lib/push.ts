/**
 * Thông báo đẩy (push) khi app đang tắt / chạy nền: tin nhắn mới, tương hợp mới, lượt thích, kết quả xác minh.
 * Server chỉ gửi push khi mình không mở app (đang mở thì đã thấy qua socket).
 *
 * Cần bản development build (`eas build`) và EAS projectId trong app.json:
 * Expo Go trên Android không nhận được push từ SDK 53, còn web thì không hỗ trợ. Những trường hợp đó bỏ qua im lặng.
 */
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';
import { C } from '@/constants/theme';
import { api } from './api';

type PushData =
  | { type: 'message' | 'match'; matchId: string; userId: string; name: string; photo: string | null }
  | { type: 'like' }
  | { type: 'verification' };

const projectId: string | undefined = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;

const expoGoAndroid = Platform.OS === 'android' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

/** Máy này có nhận push được không. */
export const pushSupported = Platform.OS !== 'web' && Device.isDevice && !!projectId && !expoGoAndroid;

if (Platform.OS !== 'web') {
  // Đang mở app thì không hiện thông báo: màn hình đã cập nhật qua socket rồi
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

let registeredToken: string | null = null;

/** Xin quyền và gửi mã push lên server. Gọi mỗi lần đăng nhập / mở app (mã có thể đổi). */
export async function registerPush() {
  if (!pushSupported) return;
  try {
    // Android 13+: phải tạo kênh trước khi lấy mã, nếu không hộp thoại xin quyền không hiện
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Thông báo',
        importance: AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: C.primary,
      });
    }
    let perm = await Notifications.getPermissionsAsync();
    if (!perm.granted && perm.canAskAgain) perm = await Notifications.requestPermissionsAsync();
    const allowed = perm.granted || perm.ios?.status === IosAuthorizationStatus.PROVISIONAL;
    if (!allowed) return;

    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await api('/users/me/push-token', { method: 'PUT', body: { token, platform: Platform.OS } });
    registeredToken = token;
  } catch (e) {
    // Mất mạng, chưa cấu hình FCM/APNs… → lần mở app sau thử lại
    if (__DEV__) console.warn('Không đăng ký được thông báo đẩy:', e);
  }
}

/** Gỡ mã của máy này khỏi tài khoản. Gọi TRƯỚC khi xoá phiên đăng nhập (cần token để gọi API). */
export async function unregisterPush() {
  const token = registeredToken;
  registeredToken = null;
  if (!token) return;
  await api('/users/me/push-token', { method: 'DELETE', body: { token } }).catch(() => {});
}

/** Bấm vào thông báo → mở đúng màn hình. */
function openFromPush(data: PushData) {
  switch (data.type) {
    case 'message':
    case 'match':
      router.push({
        pathname: '/chat/[id]',
        params: { id: data.matchId, userId: data.userId, name: data.name, photo: data.photo ?? '' },
      });
      break;
    case 'like':
      router.navigate('/likes');
      break;
    case 'verification':
      router.push('/verify');
      break;
  }
}

const handled = new Set<string>();

function onResponse(r: Notifications.NotificationResponse) {
  const id = r.notification.request.identifier;
  if (handled.has(id)) return; // lúc mở app từ thông báo, có thể nhận cả từ listener lẫn getLast…
  handled.add(id);
  const data = r.notification.request.content.data as Partial<PushData> | undefined;
  if (data?.type) openFromPush(data as PushData);
}

/** Nghe thao tác bấm thông báo, kể cả thông báo đã mở app từ trạng thái tắt hẳn. Trả về hàm huỷ. */
export function listenPushTaps() {
  if (Platform.OS === 'web') return () => {};
  Notifications.getLastNotificationResponseAsync()
    .then((r) => {
      if (!r) return;
      onResponse(r);
      return Notifications.clearLastNotificationResponseAsync();
    })
    .catch(() => {});
  const sub = Notifications.addNotificationResponseReceivedListener(onResponse);
  return () => sub.remove();
}
