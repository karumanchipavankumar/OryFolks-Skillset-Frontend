import { useEffect, useRef } from 'react';
import { examSyncService } from '../services/examSyncService';
import { storage } from '../utils/storage';

export function useUnload({
  attemptId,
  answersRef,
  timeRemainingRef,
  beginnerTimeRemainingRef,
  intermediateTimeRemainingRef,
  advancedTimeRemainingRef,
  examEndedRef,
  onBackTerminate,
  active
}) {
  const isNavigatingAwayRef = useRef(false);
  const unloadTerminatedRef = useRef(false);

  useEffect(() => {
    unloadTerminatedRef.current = false;
  }, [attemptId]);

  useEffect(() => {
    if (!active || !attemptId) return;

    const sendTerminationBeacon = (reason = 'TAB_CLOSED') => {
      if (examEndedRef?.current || unloadTerminatedRef.current) return;
      unloadTerminatedRef.current = true;
      storage.markAttemptTerminated(attemptId);
      storage.clearAttemptCache(attemptId);

      examSyncService.sendTerminateBeacon(
        attemptId,
        answersRef.current || {},
        timeRemainingRef.current || 0,
        beginnerTimeRemainingRef.current || 0,
        intermediateTimeRemainingRef.current || 0,
        advancedTimeRemainingRef.current || 0,
        reason
      );
    };

    // 1. Warn on refresh / tab close (do not terminate here in case user clicks Cancel to stay)
    const handleBeforeUnload = (e) => {
      if (examEndedRef?.current || unloadTerminatedRef.current) return;
      e.preventDefault();
      e.returnValue = 'Closing or leaving the exam tab will terminate your exam attempt immediately. Are you sure you want to leave?';
      return e.returnValue;
    };

    // 2. Terminate immediately when the tab/page actually closes or unloads
    const handlePageHide = () => {
      sendTerminationBeacon('TAB_CLOSED');
    };

    const handleUnload = () => {
      sendTerminationBeacon('TAB_CLOSED');
    };

    // 3. Intercept back button via popstate
    const handlePopState = () => {
      if (examEndedRef?.current || unloadTerminatedRef.current) return;

      const confirmLeave = window.confirm(
        'Warning: Leaving the exam tab using the back button is not allowed and will terminate your exam attempt immediately. Are you sure you want to exit?'
      );

      if (!confirmLeave) {
        window.history.pushState(null, '', window.location.href);
      } else {
        isNavigatingAwayRef.current = true;
        if (onBackTerminate) {
          onBackTerminate('BACK_NAVIGATION');
        } else {
          sendTerminationBeacon('BACK_NAVIGATION');
        }
      }
    };

    // Push initial history state to capture back button
    window.history.pushState(null, '', window.location.href);

    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('unload', handleUnload);
    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('unload', handleUnload);
      window.removeEventListener('popstate', handlePopState);
    };
  }, [
    attemptId,
    active,
    answersRef,
    timeRemainingRef,
    beginnerTimeRemainingRef,
    intermediateTimeRemainingRef,
    advancedTimeRemainingRef,
    examEndedRef,
    onBackTerminate
  ]);

  return {
    isNavigatingAway: isNavigatingAwayRef.current
  };
}
