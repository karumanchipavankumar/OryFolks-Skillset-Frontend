import { useEffect, useRef } from 'react';
import { useExam } from '../context/ExamContext';
import { storage } from '../utils/storage';
import { examService } from '../services/examService';

export function useAutoSave() {
  const {
    answers,
    setAnswers,
    attemptId,
    saving,
    setSaving,
    examEnded,
    beginnerTimeRemaining,
    intermediateTimeRemaining,
    advancedTimeRemaining
  } = useExam();
  const retryTimeoutRef = useRef(null);
  const examEndedRef = useRef(examEnded);

  useEffect(() => {
    examEndedRef.current = examEnded;
    if (examEnded && retryTimeoutRef.current) {
      clearTimeout(retryTimeoutRef.current);
      retryTimeoutRef.current = null;
    }
  }, [examEnded]);

  const getOptionId = (option) => {
    const map = { 'A': 1, 'B': 2, 'C': 3, 'D': 4 };
    return map[option] || null;
  };

  // Sync any pending items in the queue
  const processQueue = async () => {
    if (!attemptId || examEndedRef.current) return;

    const queue = storage.get(`queue_${attemptId}`, {});
    const pendingQuestions = Object.keys(queue);
    
    if (pendingQuestions.length === 0) {
      setSaving('Saved');
      return;
    }

    setSaving('Saving...');

    let hasAuthError = false;
    let hasNetworkError = false;

    for (const qId of pendingQuestions) {
      if (examEndedRef.current) return;
      const option = queue[qId];
      const optId = getOptionId(option);

      try {
        await examService.saveAnswer(
          attemptId,
          qId,
          option,
          optId,
          beginnerTimeRemaining,
          intermediateTimeRemaining,
          advancedTimeRemaining
        );
        // Only remove from retry queue upon successful server save
        const currentQueue = storage.get(`queue_${attemptId}`, {}) || {};
        delete currentQueue[qId];
        storage.set(`queue_${attemptId}`, currentQueue);
      } catch (err) {
        if (examEndedRef.current) return;
        console.warn(`Server saveAnswer notice for question ${qId}:`, err);
        if (err?.response?.status === 401) {
          hasAuthError = true;
          setSaving('Session Expired');
          window.dispatchEvent(new CustomEvent('candidate-session-expired', {
            detail: {
              attemptId,
              message: 'Your session token has expired. Your recent answer was saved locally and preserved. Please log in again.'
            }
          }));
          break; // Stop further requests on expired token
        } else if (err?.response?.status === 400) {
          storage.markAttemptTerminated(attemptId);
          storage.clearAttemptCache(attemptId);
          window.location.replace('/candidate/terminated');
          return;
        } else {
          hasNetworkError = true;
          setSaving('Retrying...');
          if (retryTimeoutRef.current) clearTimeout(retryTimeoutRef.current);
          retryTimeoutRef.current = setTimeout(() => {
            processQueue();
          }, 3000);
          return;
        }
      }
    }

    if (hasAuthError) {
      setSaving('Session Expired');
    } else if (hasNetworkError) {
      setSaving('Failed to save (preserved locally)');
    } else {
      const remainingQueue = storage.get(`queue_${attemptId}`, {});
      if (Object.keys(remainingQueue).length === 0) {
        setSaving('Saved');
      }
    }
  };

  const saveAnswer = async (questionId, option) => {
    // 1. Update local state and persist immediately to localStorage
    setAnswers((prev) => {
      const updated = { ...prev, [questionId]: option };
      if (attemptId) {
        storage.set(`answers_${attemptId}`, updated);
      }
      return updated;
    });

    // 2. Add to localStorage retry queue
    if (attemptId) {
      const queue = storage.get(`queue_${attemptId}`, {}) || {};
      queue[questionId] = option;
      storage.set(`queue_${attemptId}`, queue);
    }

    // 3. Trigger processing
    await processQueue();
  };

  // On mount and network reconnect, try processing the queue
  useEffect(() => {
    if (attemptId) {
      processQueue();

      const handleOnline = () => {
        processQueue();
      };

      window.addEventListener('online', handleOnline);
      return () => {
        window.removeEventListener('online', handleOnline);
        if (retryTimeoutRef.current) clearTimeout(retryTimeoutRef.current);
      };
    }
  }, [attemptId]);

  return {
    answers,
    saving,
    saveAnswer
  };
}
