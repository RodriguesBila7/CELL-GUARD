import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  getStoredTokens,
  saveStoredTokens,
} from '../services/api-client';
import {
  AuthSession,
  mobiguardApi,
  UserProfile,
} from '../services/mobiguard.api';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  setSession: (session: AuthSession) => void;
  refreshProfile: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    const tokens = getStoredTokens();
    if (!tokens) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const profile = await mobiguardApi.getMe();
      setUser(profile);
    } catch {
      saveStoredTokens(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  const setSession = useCallback((session: AuthSession) => {
    saveStoredTokens({
      accessToken: session.tokens.accessToken,
      refreshToken: session.tokens.refreshToken,
    });
    setUser(session.user);
    setLoading(false);
  }, []);

  const logout = useCallback(async () => {
    const tokens = getStoredTokens();
    if (tokens?.refreshToken) {
      try {
        await mobiguardApi.logout(tokens.refreshToken);
      } catch {
        // Clear local state regardless of remote network failure
      }
    }
    saveStoredTokens(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, setSession, refreshProfile, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
