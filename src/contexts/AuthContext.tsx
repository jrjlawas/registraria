import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '@/services/firebase/config';
import {
  AuthAccessError,
  completeEmailMagicLinkSignIn,
  getStatusError,
  resolveGoogleRedirectResult,
  sendEmailMagicLink,
  signInWithGoogle,
  signInWithUsernamePassword,
  signOutUser,
  verifyAndResolveUserProfile,
} from '@/services/auth/authService';
import { COLLECTIONS } from '@/config/constants';
import type { UserProfile } from '@/types';
import { getReadableErrorMessage } from '@/utils';

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  userProfile: UserProfile | null;
  loading: boolean;
  authError: string | null;
  signIn: () => Promise<void>;
  signInWithPassword: (email: string, password: string) => Promise<void>;
  sendMagicLink: (email: string) => Promise<void>;
  completeMagicLink: (emailOverride?: string) => Promise<void>;
  signOut: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  firebaseUser: null,
  userProfile: null,
  loading: true,
  authError: null,
  signIn: async () => {},
  signInWithPassword: async () => {},
  sendMagicLink: async () => {},
  completeMagicLink: async () => {},
  signOut: async () => {},
  clearAuthError: () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);
  const [authError, setAuthError] = useState<string | null>(null);

  const handleRejectedAuth = useCallback(async (message: string) => {
    setAuthError(message);
    setUserProfile(null);
    setFirebaseUser(null);
    try {
      if (isFirebaseConfigured) await signOutUser();
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return;
    }
    let profileUnsubscribe: (() => void) | undefined;

    resolveGoogleRedirectResult().catch((err) => {
      setAuthError(getReadableErrorMessage(err));
    });

    const authUnsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (profileUnsubscribe) {
        profileUnsubscribe();
        profileUnsubscribe = undefined;
      }
      if (!fbUser) {
        setFirebaseUser(null);
        setUserProfile(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const resolved = await verifyAndResolveUserProfile(fbUser);
        setFirebaseUser(fbUser);
        setUserProfile(resolved);
        setAuthError(null);
        if (db) {
          profileUnsubscribe = onSnapshot(
            doc(db, COLLECTIONS.users, fbUser.uid),
            (snap) => {
              if (!snap.exists()) {
                handleRejectedAuth('Your Registraria user profile is no longer available.');
                return;
              }
              const liveProfile: UserProfile = { uid: snap.id, ...(snap.data() as Omit<UserProfile, 'uid'>) };
              const statusErr = getStatusError(liveProfile.status);
              if (statusErr) {
                handleRejectedAuth(statusErr.message);
                return;
              }
              setUserProfile(liveProfile);
            },
            () => {
              handleRejectedAuth('Your access to Registraria could not be verified.');
            }
          );
        }
      } catch (err) {
        const msg =
          err instanceof AuthAccessError
            ? err.message
            : getReadableErrorMessage(err, 'Unable to verify your Registraria account.');
        await handleRejectedAuth(msg);
      } finally {
        setLoading(false);
      }
    });

    return () => {
      authUnsubscribe();
      if (profileUnsubscribe) profileUnsubscribe();
    };
  }, [handleRejectedAuth]);

  const signIn = useCallback(async () => {
    setAuthError(null);
    setLoading(true);
    try {
      const fbUser = await signInWithGoogle();
      if (!fbUser) return;
    } catch (err) {
      setAuthError(getReadableErrorMessage(err));
      setLoading(false);
    }
  }, []);

  const signInWithPassword = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    setLoading(true);
    try {
      await signInWithUsernamePassword(email, password);
    } catch (err) {
      setAuthError(getReadableErrorMessage(err));
      setLoading(false);
    }
  }, []);

  const sendMagicLink = useCallback(async (email: string) => {
    setAuthError(null);
    await sendEmailMagicLink(email);
  }, []);

  const completeMagicLink = useCallback(async (emailOverride?: string) => {
    setAuthError(null);
    setLoading(true);
    try {
      await completeEmailMagicLinkSignIn(emailOverride);
    } catch (err) {
      setAuthError(getReadableErrorMessage(err));
      setLoading(false);
      throw err;
    }
  }, []);

  const signOut = useCallback(async () => {
    setLoading(true);
    try {
      await signOutUser();
      setFirebaseUser(null);
      setUserProfile(null);
      setAuthError(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      firebaseUser,
      userProfile,
      loading,
      authError,
      signIn,
      signInWithPassword,
      sendMagicLink,
      completeMagicLink,
      signOut,
      clearAuthError,
    }),
    [
      firebaseUser,
      userProfile,
      loading,
      authError,
      signIn,
      signInWithPassword,
      sendMagicLink,
      completeMagicLink,
      signOut,
      clearAuthError,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
