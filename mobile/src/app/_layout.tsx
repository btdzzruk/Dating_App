import { router } from 'expo-router';
import Stack from 'expo-router/stack';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ToastHost } from '@/components/toast';
import { C } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/lib/auth';
import { listenPushTaps } from '@/lib/push';

SplashScreen.preventAutoHideAsync();

function RootStack() {
  const { loading, session, lockedMessage } = useAuth();

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);

  // Chỉ các tab mới tự về màn đăng nhập, nên đang ở màn khác (vd. chat) thì phải tự chuyển
  useEffect(() => {
    if (loading || session || !lockedMessage) return;
    if (router.canDismiss()) router.dismissAll();
    router.replace('/login');
  }, [loading, session, lockedMessage]);

  // Bấm thông báo đẩy → mở tin nhắn / Lượt thích / xác minh. Chỉ khi đã đăng nhập và Stack đã hiện
  const signedIn = !loading && !!session;
  useEffect(() => (signedIn ? listenPushTaps() : undefined), [signedIn]);

  if (loading) return null;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="login" />
      <Stack.Screen name="onboarding" />
      <Stack.Screen name="chat/[id]" />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AuthProvider>
        <StatusBar style="dark" />
        <RootStack />
        <ToastHost />
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
