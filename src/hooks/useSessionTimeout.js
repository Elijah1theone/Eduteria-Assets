import { useEffect, useRef, useCallback, useState } from 'react';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase';

const TIMEOUT_MS = 30 * 60 * 1000;
const WARNING_BEFORE_MS = 5 * 60 * 1000;

/**
 * Monitors user activity and signs out after 30 minutes of inactivity.
 * Countdown is time-based (not tick-based) so it is always accurate.
 */
export function useSessionTimeout(isAuthenticated) {
  const [warningVisible, setWarningVisible] = useState(false);
  const [minutesLeft, setMinutesLeft] = useState(5);
  const logoutTimer = useRef(null);
  const warningTimer = useRef(null);
  const countdownInterval = useRef(null);
  const logoutDeadlineRef = useRef(null);

  const clearAllTimers = useCallback(() => {
    clearTimeout(logoutTimer.current);
    clearTimeout(warningTimer.current);
    clearInterval(countdownInterval.current);
  }, []);

  const doSignOut = useCallback(async () => {
    clearAllTimers();
    setWarningVisible(false);
    sessionStorage.setItem('signout_reason', 'timeout');
    try {
      await signOut(auth);
    } catch (e) {
      console.error('Session timeout sign-out error:', e);
    }
  }, [clearAllTimers]);

  const resetTimer = useCallback(() => {
    if (!isAuthenticated) return;
    setWarningVisible(false);
    clearAllTimers();

    const logoutAt = Date.now() + TIMEOUT_MS;
    logoutDeadlineRef.current = logoutAt;

    // Show warning 5 minutes before logout
    warningTimer.current = setTimeout(() => {
      setWarningVisible(true);
      // Set initial precise value
      setMinutesLeft(Math.max(1, Math.ceil((logoutDeadlineRef.current - Date.now()) / 60000)));
      // Update every 10 seconds based on real time remaining
      clearInterval(countdownInterval.current);
      countdownInterval.current = setInterval(() => {
        const remaining = Math.ceil((logoutDeadlineRef.current - Date.now()) / 60000);
        setMinutesLeft(Math.max(0, remaining));
      }, 10000);
    }, TIMEOUT_MS - WARNING_BEFORE_MS);

    logoutTimer.current = setTimeout(() => {
      doSignOut();
    }, TIMEOUT_MS);
  }, [isAuthenticated, clearAllTimers, doSignOut]);

  useEffect(() => {
    if (!isAuthenticated) {
      clearAllTimers();
      setWarningVisible(false);
      return;
    }

    const events = ['mousemove', 'mousedown', 'keypress', 'touchstart', 'scroll', 'click'];
    const handler = () => resetTimer();

    events.forEach(e => window.addEventListener(e, handler, { passive: true }));
    resetTimer();

    return () => {
      events.forEach(e => window.removeEventListener(e, handler));
      clearAllTimers();
    };
  }, [isAuthenticated, resetTimer, clearAllTimers]);

  return { warningVisible, minutesLeft, resetTimer };
}