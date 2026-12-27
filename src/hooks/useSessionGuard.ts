import { useEffect, useRef, useCallback } from 'react';
import { signOut } from 'firebase/auth';
import { doc, setDoc, onSnapshot, serverTimestamp, type Unsubscribe } from '../lib/mongoClient';
import { auth, db } from '../firebase';

/**
 * Enforces a single active session globally.
 * On login, writes a unique token to Firestore and watches for changes.
 * If another device/browser logs in, this session is terminated immediately.
 */
export function useSessionGuard(isAuthenticated: boolean) {
  const unsubscribeRef = useRef<Unsubscribe | null>(null);
  const myTokenRef = useRef<string | null>(null);
  const isKillingSession = useRef(false);

  const killSession = useCallback(async (reason: string) => {
    if (isKillingSession.current) return;
    isKillingSession.current = true;
    if (unsubscribeRef.current) {
      unsubscribeRef.current();
      unsubscribeRef.current = null;
    }
    sessionStorage.setItem('signout_reason', reason);
    try {
      await signOut(auth);
    } catch (e) {
      console.error('Session guard sign-out error:', e);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      if (unsubscribeRef.current) {
        unsubscribeRef.current();
        unsubscribeRef.current = null;
      }
      myTokenRef.current = null;
      isKillingSession.current = false;
      return;
    }

    const user = auth.currentUser;
    if (!user) return;

    const sessionToken = crypto.randomUUID();
    myTokenRef.current = sessionToken;

    const sessionDocRef = doc(db, 'sessions', user.uid);

    setDoc(sessionDocRef, {
      sessionToken,
      loginAt: serverTimestamp(),
      userAgent: navigator.userAgent,
    }).catch(console.error);

    unsubscribeRef.current = onSnapshot(sessionDocRef, (snapshot) => {
      if (!snapshot.exists()) return;
      const data = snapshot.data();
      if (data.sessionToken && data.sessionToken !== myTokenRef.current) {
        killSession('other_device');
      }
    }, (error) => {
      console.error('Session guard listener error:', error);
    });

    return () => {
      if (unsubscribeRef.current) {
        unsubscribeRef.current();
        unsubscribeRef.current = null;
      }
    };
  }, [isAuthenticated, killSession]);
}
