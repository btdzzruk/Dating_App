import Feather from '@expo/vector-icons/Feather';
import { Redirect, useFocusEffect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { IconName } from '@/components/ui';
import { C, R } from '@/constants/theme';
import { api, type LikeItem, type MatchItem } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { getSocket } from '@/lib/socket';

function TabIcon({ name, focused }: { name: IconName; focused: boolean }) {
  return (
    <View style={[styles.icon, focused && styles.iconActive]}>
      <Feather name={name} size={20} color={focused ? C.primary : C.textMuted} />
    </View>
  );
}

/** Số trên huy hiệu tab: tin nhắn chưa đọc + lượt thích mới. */
function useBadges(enabled: boolean) {
  const [unread, setUnread] = useState(0);
  const [newLikes, setNewLikes] = useState(0);

  const refresh = useCallback(() => {
    if (!enabled) return;
    api<MatchItem[]>('/matches')
      .then((m) => setUnread(m.reduce((n, x) => n + (x.unread > 0 ? 1 : 0), 0)))
      .catch(() => {});
    api<LikeItem[]>('/likes')
      .then((l) => setNewLikes(l.filter((x) => x.is_new).length))
      .catch(() => {});
  }, [enabled]);

  useFocusEffect(refresh);

  useEffect(() => {
    const s = getSocket();
    if (!s) return;
    const events = ['connect', 'message:new', 'message:read', 'match:new', 'like:new', 'match:removed'];
    events.forEach((e) => s.on(e, refresh));
    return () => events.forEach((e) => s.off(e, refresh));
  }, [refresh]);

  return { unread, newLikes, refresh };
}

export default function TabsLayout() {
  const { session } = useAuth();
  const { unread, newLikes, refresh } = useBadges(!!session);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);

  // Tài khoản chưa có tên (bỏ dở bước tạo hồ sơ) → quay lại onboarding
  useEffect(() => {
    if (!session) return;
    api<{ name: string | null }>('/users/me')
      .then((me) => setNeedsOnboarding(!me.name))
      .catch(() => {});
  }, [session]);

  if (!session) return <Redirect href="/login" />;
  if (needsOnboarding) return <Redirect href="/onboarding" />;

  return (
    <Tabs
      screenListeners={{ tabPress: refresh }}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: C.bg },
        tabBarActiveTintColor: C.primary,
        tabBarInactiveTintColor: C.textMuted,
        tabBarLabelStyle: { fontSize: 11 },
        tabBarStyle: { backgroundColor: C.bg, borderTopColor: C.border, height: 84, paddingTop: 6 },
        tabBarBadgeStyle: { backgroundColor: C.primary, fontSize: 10 },
      }}>
      <Tabs.Screen
        name="index"
        options={{ title: 'Khám phá', tabBarIcon: ({ focused }) => <TabIcon name="compass" focused={focused} /> }}
      />
      <Tabs.Screen
        name="likes"
        options={{
          title: 'Lượt thích',
          tabBarBadge: newLikes || undefined,
          tabBarIcon: ({ focused }) => <TabIcon name="heart" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="chats"
        options={{
          title: 'Trò chuyện',
          tabBarBadge: unread || undefined,
          tabBarIcon: ({ focused }) => <TabIcon name="message-square" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: 'Hồ sơ', tabBarIcon: ({ focused }) => <TabIcon name="user" focused={focused} /> }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  icon: { width: 48, height: 30, borderRadius: R.sm, alignItems: 'center', justifyContent: 'center' },
  iconActive: { backgroundColor: C.primarySoft },
});
