import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { setAuthToken, setUnauthorizedHandler, tokenStore } from './api';
import { registerPush, unregisterPush } from './push';
import { connectSocket, disconnectSocket, pauseSocket, resumeSocket } from './socket';

interface Session {
  token: string;
  userId: string;
}

interface AuthState {
  session: Session | null;
  loading: boolean;
  /** Lý do tài khoản bị khoá, hiện ở màn đăng nhập. */
  lockedMessage: string | null;
  signIn: (s: Session) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [lockedMessage, setLockedMessage] = useState<string | null>(null);

  const signOut = useCallback(async () => {
    // Máy này thôi nhận thông báo của tài khoản. Phải gọi khi còn token
    await unregisterPush();
    await tokenStore.clear();
    setAuthToken(null);
    disconnectSocket();
    setSession(null);
  }, []);

  const lockOut = useCallback(
    (message: string) => {
      setLockedMessage(message);
      void signOut();
    },
    [signOut],
  );

  const apply = useCallback(
    (s: Session) => {
      setLockedMessage(null);
      setAuthToken(s.token);
      // Bị khoá khi đang mở app. Nếu lúc đó không có kết nối thì lần gọi API tiếp theo sẽ báo
      connectSocket(s.token).on('account:locked', (e: { message: string }) => lockOut(e.message));
      setSession(s);
      void registerPush();
    },
    [lockOut],
  );

  const signIn = useCallback(
    async (s: Session) => {
      await tokenStore.set(JSON.stringify(s));
      apply(s);
    },
    [apply],
  );

  useEffect(() => {
    setUnauthorizedHandler((message) => (message ? lockOut(message) : void signOut()));
    tokenStore
      .get()
      .then((raw) => {
        if (raw) apply(JSON.parse(raw) as Session);
      })
      .catch(() => {}) // không đọc được phiên cũ → coi như chưa đăng nhập
      .finally(() => setLoading(false));
  }, [apply, lockOut, signOut]);

  // Rời app → ngắt kết nối để người khác thấy mình offline ngay. Bỏ qua 'inactive' (iOS: kéo Trung tâm
  // thông báo, có cuộc gọi...) vì người dùng chưa thật sự rời app.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') pauseSocket();
      else if (s === 'active') resumeSocket();
    });
    return () => sub.remove();
  }, []);

  const value = useMemo(
    () => ({ session, loading, lockedMessage, signIn, signOut }),
    [session, loading, lockedMessage, signIn, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth phải nằm trong AuthProvider');
  return ctx;
}
