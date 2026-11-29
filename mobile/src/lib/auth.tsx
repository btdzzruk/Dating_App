import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { setAuthToken, setUnauthorizedHandler, tokenStore } from './api';
import { connectSocket, disconnectSocket, pauseSocket, resumeSocket } from './socket';

interface Session {
  token: string;
  userId: string;
}

interface AuthState {
  session: Session | null;
  loading: boolean;
  signIn: (s: Session) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  const apply = useCallback((s: Session | null) => {
    setAuthToken(s?.token ?? null);
    if (s) connectSocket(s.token);
    else disconnectSocket();
    setSession(s);
  }, []);

  const signOut = useCallback(async () => {
    await tokenStore.clear();
    apply(null);
  }, [apply]);

  const signIn = useCallback(
    async (s: Session) => {
      await tokenStore.set(JSON.stringify(s));
      apply(s);
    },
    [apply],
  );

  useEffect(() => {
    setUnauthorizedHandler(() => void signOut());
    tokenStore
      .get()
      .then((raw) => apply(raw ? (JSON.parse(raw) as Session) : null))
      .catch(() => apply(null))
      .finally(() => setLoading(false));
  }, [apply, signOut]);

  // Rời app → ngắt kết nối để người khác thấy mình offline ngay. Bỏ qua 'inactive' (iOS: kéo Trung tâm
  // thông báo, có cuộc gọi...) vì người dùng chưa thật sự rời app.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') pauseSocket();
      else if (s === 'active') resumeSocket();
    });
    return () => sub.remove();
  }, []);

  const value = useMemo(() => ({ session, loading, signIn, signOut }), [session, loading, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth phải nằm trong AuthProvider');
  return ctx;
}
