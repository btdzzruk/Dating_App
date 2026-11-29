import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { IconButton } from '@/components/ui';
import { api } from '@/lib/api';
import { NOTIFICATION_EVENTS } from '@/lib/events';
import { getSocket } from '@/lib/socket';

/** Nút chuông trên header: chấm đỏ khi có thông báo chưa đọc, chạm để mở màn Thông báo. */
export function NotificationBell() {
  const [unread, setUnread] = useState(false);

  const refresh = useCallback(() => {
    api<{ count: number }>('/notifications/unread')
      .then((r) => setUnread(r.count > 0))
      .catch(() => {});
  }, []);
  useFocusEffect(refresh);

  useEffect(() => {
    const s = getSocket();
    NOTIFICATION_EVENTS.forEach((e) => s?.on(e, refresh));
    return () => NOTIFICATION_EVENTS.forEach((e) => s?.off(e, refresh));
  }, [refresh]);

  return <IconButton name="bell" dot={unread} onPress={() => router.push('/notifications')} />;
}
