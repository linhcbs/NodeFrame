import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { User } from '@supabase/supabase-js';
import { logOut, supabase } from '../lib/supabase.ts';
import { syncCreatorProfile, updateCreatorProfileName } from '../lib/api.ts';
import type { UserProfile } from '../types.ts';
import { useToast } from './ToastContext.tsx';
import { AuthModal, type AuthModalMode } from '../components/AuthModal.tsx';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  signIn: (mode?: AuthModalMode) => void;
  openAuthModal: (mode?: AuthModalMode) => void;
  signOut: () => Promise<void>;
  updateDisplayName: (displayName: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<AuthModalMode>('signin');
  const syncedUidRef = useRef<string | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthError = params.get('error_description') || params.get('error');
    if (oauthError) {
      showToast(oauthError, 'error');
      params.delete('error');
      params.delete('error_code');
      params.delete('error_description');
      const nextSearch = params.toString();
      const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', cleanUrl);
    }
  }, [showToast]);

  useEffect(() => {
    if (!supabase) {
      setUser(null);
      setProfile(null);
      setLoading(false);
      return;
    }

    let active = true;

    const handleSessionUser = async (event: string, nextUser: User | null) => {
      if (!active) return;
      setUser(nextUser);

      if (event === 'PASSWORD_RECOVERY') {
        setModalMode('recovery');
        setModalOpen(true);
      }

      if (!nextUser) {
        syncedUidRef.current = null;
        setProfile(null);
        setLoading(false);
        return;
      }

      if (syncedUidRef.current !== nextUser.id) {
        try {
          const synced = await syncCreatorProfile();
          if (!active) return;
          syncedUidRef.current = nextUser.id;
          setProfile(synced);
        } catch (err) {
          console.error('Failed to sync creator profile:', err);
        } finally {
          if (active) setLoading(false);
        }
      } else {
        setLoading(false);
      }
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      void handleSessionUser(event, session?.user ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [showToast]);

  const openAuthModal = useCallback((mode: AuthModalMode = 'signin') => {
    setModalMode(mode);
    setModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setModalOpen(false);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await logOut();
      syncedUidRef.current = null;
      setUser(null);
      setProfile(null);
      showToast('Signed out.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to sign out.';
      showToast(msg, 'error');
    }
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
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        signIn: openAuthModal,
        openAuthModal,
        signOut,
        updateDisplayName,
      }}
    >
      {children}
      <AuthModal
        isOpen={modalOpen}
        mode={modalMode}
        onModeChange={setModalMode}
        onClose={closeAuthModal}
      />
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
