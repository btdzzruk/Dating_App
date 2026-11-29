import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { api, type LikeQuota } from './api';

interface Quota {
  limit: number;
  remaining: number;
  /** Thời điểm reset theo đồng hồ máy, tính từ số giây server trả về nên máy sai giờ vẫn đúng. */
  resetAt: number;
}

/** Lượt thích còn lại hôm nay. null = chưa biết, khi đó cứ cho vuốt và để server quyết định. */
export function useLikeQuota() {
  const [quota, setQuota] = useState<Quota | null>(null);

  const refresh = useCallback(() => {
    api<LikeQuota>('/swipes/quota')
      .then((q) => setQuota({ limit: q.limit, remaining: q.remaining, resetAt: Date.now() + q.resetsInSec * 1000 }))
      .catch(() => {});
  }, []);

  // Quay lại tab (có thể vừa thích ở màn khác) hoặc quay lại app
  useFocusEffect(refresh);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  // Đang mở app lúc 00:00 → bỏ số cũ để không chặn nhầm, rồi lấy số mới
  const resetAt = quota?.resetAt;
  useEffect(() => {
    if (resetAt === undefined) return;
    const timer = setTimeout(
      () => {
        setQuota(null);
        refresh();
      },
      Math.max(0, resetAt - Date.now()) + 1000,
    );
    return () => clearTimeout(timer);
  }, [resetAt, refresh]);

  /** Cập nhật sau một lượt thích. Lấy số nhỏ hơn vì các phản hồi có thể về không đúng thứ tự. */
  const update = useCallback((likesLeft: number | undefined) => {
    if (likesLeft === undefined) return;
    setQuota((q) => q && { ...q, remaining: Math.min(q.remaining, likesLeft) });
  }, []);

  return { quota, refresh, update };
}
