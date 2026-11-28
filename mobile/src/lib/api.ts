import Constants from 'expo-constants';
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
let onUnauthorized: (() => void) | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}
export function setUnauthorizedHandler(fn: () => void) {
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

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method: init.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  if (res.status === 401) onUnauthorized?.();
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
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
  matchId?: string;
  user?: Profile;
}

export const INTENT_LABEL: Record<string, string> = {
  serious: 'Nghiêm túc',
  casual: 'Hẹn hò vui vẻ',
  friends: 'Kết bạn',
  unsure: 'Chưa rõ',
};
