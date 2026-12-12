import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, logOut, signInWithGoogle } from '../lib/firebase.ts';
import { syncCreatorProfile, updateCreatorProfileName } from '../lib/api.ts';
import type { UserProfile } from '../types.ts';
import { useToast } from './ToastContext.tsx';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  updateDisplayName: (displayName: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setLoading(false);
        return;
      }
      try {
        const synced = await syncCreatorProfile();
        setProfile(synced);
      } catch (err) {
        console.error('Failed to sync creator profile:', err);
      } finally {
        setLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  const signIn = useCallback(async () => {
    try {
      await signInWithGoogle();
      showToast('Signed in to your creator account.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in was cancelled or failed.';
      if (!msg.includes('popup-closed-by-user')) {
        showToast(msg, 'error');
      }
    }
  }, [showToast]);

  const signOut = useCallback(async () => {
    await logOut();
    setProfile(null);
    showToast('Signed out.');
  }, [showToast]);

  const updateDisplayName = useCallback(
    async (displayName: string) => {
      const updated = await updateCreatorProfileName(displayName);
      setProfile(updated);
      showToast('Display name updated.');
    },
    [showToast],
  );

  return (
    <AuthContext.Provider value={{ user, profile, loading, signIn, signOut, updateDisplayName }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
