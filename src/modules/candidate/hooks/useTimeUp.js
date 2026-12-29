import { useState, useEffect, useRef, useCallback } from 'react';
import { useExam } from '../context/ExamContext';
import { examSyncService } from '../services/examSyncService';
import { storage } from '../utils/storage';

export function useTimeUp({ attemptId, answers, active, onAutoSubmit }) {
  const {
    beginnerTimeRemaining,
    intermediateTimeRemaining,
    advancedTimeRemaining,
    loading,
    offline,
    questions,
    submittedSections
  } = useExam();

  const [submitting, setSubmitting] = useState(false);
  const [isTimeUp, setIsTimeUp] = useState(false);
  const autoSubmittedRef = useRef(false);

  // Identify which difficulty sections actually exist in this exam
  const hasEasy = questions && questions.some(q => {
    const d = q.difficulty ? q.difficulty.trim().toUpperCase() : 'EASY';
    return d !== 'MEDIUM' && d !== 'HARD';
  });
  const hasMedium = questions && questions.some(q => q.difficulty?.trim().toUpperCase() === 'MEDIUM');
  const hasHard = questions && questions.some(q => q.difficulty?.trim().toUpperCase() === 'HARD');

  const bRem = typeof beginnerTimeRemaining === 'number' ? beginnerTimeRemaining : null;
  const iRem = typeof intermediateTimeRemaining === 'number' ? intermediateTimeRemaining : null;
  const aRem = typeof advancedTimeRemaining === 'number' ? advancedTimeRemaining : null;

  // Timers are initialized once all existing sections have received a numeric remaining time
  const isInitialized = !loading && (
    (!hasEasy || bRem !== null) &&
    (!hasMedium || iRem !== null) &&
    (!hasHard || aRem !== null)
  );

  const totalRemaining = isInitialized
    ? ((hasEasy ? (bRem || 0) : 0) + (hasMedium ? (iRem || 0) : 0) + (hasHard ? (aRem || 0) : 0))
    : null;

  // Check if all existing sections are locked / submitted / expired
  const allSectionsCompleted = isInitialized && (
    (!hasEasy || bRem === 0 || (submittedSections && submittedSections.has('EASY'))) &&
    (!hasMedium || iRem === 0 || (submittedSections && submittedSections.has('MEDIUM'))) &&
    (!hasHard || aRem === 0 || (submittedSections && submittedSections.has('HARD')))
  );

  const handleTimeUp = useCallback(async () => {
    if (autoSubmittedRef.current) return;
    autoSubmittedRef.current = true;

    setIsTimeUp(true);
    setSubmitting(true);

    try {
      // Flush last state & unsaved answers
      const localAnswers = storage.get(`answers_${attemptId}`, {}) || {};
      const allAnswers = { ...(answers || {}), ...localAnswers };
      if (attemptId && Object.keys(allAnswers).length > 0) {
        await examSyncService.syncAnswers(
          attemptId,
          allAnswers,
          0,
          0,
          0,
          0
        ).catch(() => {});
      }
    } catch (err) {
      console.error('Error flushing answers on time-up:', err);
    }

    // Trigger submission callback
    if (onAutoSubmit) {
      await onAutoSubmit();
    }
  }, [attemptId, answers, onAutoSubmit]);

  useEffect(() => {
    if (!active) {
      setIsTimeUp(false);
      setSubmitting(false);
      return;
    }
    if (submitting || isTimeUp || !isInitialized) return;

    if (totalRemaining !== null && totalRemaining <= 0) {
      handleTimeUp();
    } else if (allSectionsCompleted) {
      handleTimeUp();
    }
  }, [active, submitting, isTimeUp, isInitialized, totalRemaining, allSectionsCompleted, handleTimeUp]);

  return {
    remainingSeconds: totalRemaining || 0,
    submitting,
    isTimeUp
  };
}
