import Constants from 'expo-constants';
import { File } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Địa chỉ backend:
 * - Ưu tiên EXPO_PUBLIC_API_URL trong mobile/.env
 * - Nếu không có: lấy IP máy đang chạy Metro (để điện thoại thật dùng Expo Go gọi được), cổng 3000
 */
function resolveApiUrl() {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL;
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host && Platform.OS !== 'web') return `http://${host}:3000`;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.hostname) {
    // Bản build: API chung địa chỉ với trang (share/start.mjs chuyển tiếp tới backend)
    if (!__DEV__) return window.location.origin;
    // Dev: backend cùng máy với trang đang mở, để điện thoại mở http://<IP-máy>:8081 cũng gọi đúng
    return `http://${window.location.hostname}:3000`;
  }
  if (Platform.OS === 'android') return 'http://10.0.2.2:3000';
  return 'http://localhost:3000';
}

export const API_URL = resolveApiUrl();

// ---------- Lưu token ----------
const TOKEN_KEY = 'mo.session';

export const tokenStore = {
  async get(): Promise<string | null> {
    if (Platform.OS === 'web') return globalThis.localStorage?.getItem(TOKEN_KEY) ?? null;
    return SecureStore.getItemAsync(TOKEN_KEY);
  },
  async set(value: string) {
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(TOKEN_KEY, value);
    else await SecureStore.setItemAsync(TOKEN_KEY, value);
  },
  async clear() {
    if (Platform.OS === 'web') globalThis.localStorage?.removeItem(TOKEN_KEY);
    else await SecureStore.deleteItemAsync(TOKEN_KEY);
  },
};

// ---------- HTTP ----------
let authToken: string | null = null;
let onUnauthorized: ((lockedMessage?: string) => void) | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}
/** lockedMessage chỉ có khi tài khoản bị khoá, còn hết phiên thì không. */
export function setUnauthorizedHandler(fn: (lockedMessage?: string) => void) {
  onUnauthorized = fn;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Đọc nội dung lỗi. Gặp 401 thì đăng xuất luôn. */
async function readError(res: Response): Promise<{ message?: unknown }> {
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    onUnauthorized?.(data.code === 'ACCOUNT_LOCKED' && typeof data.message === 'string' ? data.message : undefined);
  }
  return data;
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method: init.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  if (!res.ok) {
    const data = await readError(res);
    throw new ApiError(res.status, typeof data.message === 'string' ? data.message : `Lỗi ${res.status}`);
  }
  return res.json() as Promise<T>;
}

// ---------- Kiểu dữ liệu trả về từ backend ----------
export interface Profile {
  id: string;
  name: string;
  age: number | null;
  job: string | null;
  bio: string | null;
  city: string | null;
  intent: 'serious' | 'casual' | 'friends' | 'unsure' | null;
  verified: boolean;
  online: boolean;
  photos: string[];
  interests: string[];
  distance_km?: number | null;
}

export interface DiscoverCard extends Profile {
  compatibility: number;
}

export interface LikeItem extends Profile {
  like_type: 'like' | 'super';
  is_new: boolean;
  liked_at: string;
}

export interface Message {
  id: string;
  match_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  read_at: string | null;
}

export interface MatchItem {
  match_id: string;
  matched_at: string;
  user: Profile;
  last_message: Pick<Message, 'id' | 'sender_id' | 'content' | 'created_at'> | null;
  unread: number;
}

export interface SwipeResult {
  matched: boolean;
  /** Lượt thích còn lại hôm nay, chỉ có khi lượt này tốn một lượt. */
  likesLeft?: number;
  matchId?: string;
  user?: Profile;
}

export interface LikeQuota {
  limit: number;
  remaining: number;
  resetsInSec: number;
}

export interface Presence {
  userId: string;
  online: boolean;
  last_active: string;
}

interface NotificationBase {
  id: string;
  read: boolean;
  created_at: string;
}

export type NotificationItem = NotificationBase &
  (
    | { type: 'like'; user_id: string; name: string; online: boolean; photo: string | null }
    | { type: 'match'; user_id: string; name: string; online: boolean; photo: string | null; match_id: string }
    | { type: 'verification'; verification_status: 'approved' | 'rejected'; reject_reason: string | null }
  );

export const INTENT_LABEL: Record<string, string> = {
  serious: 'Nghiêm túc',
  casual: 'Hẹn hò vui vẻ',
  friends: 'Kết bạn',
  unsure: 'Chưa rõ',
};

// ---------- Ảnh ----------

/** Ảnh upload lên server có đường dẫn tương đối (/uploads/...), ảnh mẫu là URL đầy đủ. */
export function photoUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  return url.startsWith('/') ? `${API_URL}${url}` : url;
}

/**
 * Ảnh trên máy → phần file của FormData. fetch mặc định của Expo KHÔNG nhận kiểu {uri, name, type}
 * của React Native (báo "Unsupported FormDataPart implementation"), phải dùng File của expo-file-system.
 */
async function filePart(uri: string): Promise<Blob> {
  if (Platform.OS === 'web') return (await fetch(uri)).blob();
  return new File(uri);
}

/** Upload một ảnh (multipart), trả về hồ sơ mới. */
export async function uploadPhoto(uri: string): Promise<Me> {
  const form = new FormData();
  form.append('photo', await filePart(uri));
  const res = await fetch(`${API_URL}/users/me/photos`, {
    method: 'POST',
    headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
    body: form,
  });
  if (!res.ok) {
    const data = await readError(res);
    const msg = res.status === 413 ? 'Ảnh quá lớn (tối đa 8MB)' : typeof data.message === 'string' ? data.message : `Lỗi ${res.status}`;
    throw new ApiError(res.status, msg);
  }
  return res.json() as Promise<Me>;
}

export type Gender = 'male' | 'female' | 'other';

export interface Me extends Profile {
  phone: string;
  birthdate: string | null;
  gender: Gender | null;
  hidden: boolean;
  terms_accepted_at: string | null;
  photo_items: { id: string; url: string }[];
  preferences: { age_min: number; age_max: number; max_distance_km: number; show_gender: Gender[] | null } | null;
}

export interface BlockedUser {
  id: string;
  name: string | null;
  photo: string | null;
  blocked_at: string;
}

export const GENDER_LABEL: Record<Gender, string> = { male: 'Nam', female: 'Nữ', other: 'Khác' };
export const INTERESTS = ['Cà phê', 'Du lịch', 'Âm nhạc', 'Đọc sách', 'Nấu ăn', 'Thể thao', 'Phim ảnh', 'Nhiếp ảnh', 'Yoga', 'Thú cưng'];

export interface PublicProfile extends Profile {
  compatibility: number;
  my_swipe: 'like' | 'pass' | 'super' | null;
  liked_me: boolean;
  match_id: string | null;
}

export interface Pose {
  id: string;
  emoji: string;
  text: string;
}

export interface VerificationState {
  verified: boolean;
  hasPhotos: boolean;
  latest: {
    id: string;
    status: 'pending' | 'approved' | 'rejected';
    rejectReason: string | null;
    createdAt: string;
    pose: Pose | null;
  } | null;
  nextPose: Pose;
}

/** Gửi selfie xác minh (multipart: selfie + pose). */
export async function submitSelfie(uri: string, poseId: string): Promise<VerificationState> {
  const form = new FormData();
  form.append('selfie', await filePart(uri));
  form.append('pose', poseId);
  const res = await fetch(`${API_URL}/verification`, {
    method: 'POST',
    headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
    body: form,
  });
  if (!res.ok) {
    const data = await readError(res);
    throw new ApiError(res.status, typeof data.message === 'string' ? data.message : `Lỗi ${res.status}`);
  }
  return res.json() as Promise<VerificationState>;
}
