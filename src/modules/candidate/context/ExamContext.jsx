import React, { createContext, useContext, useState, useRef, useCallback } from 'react';

const ExamContext = createContext(null);

export function ExamProvider({ children, initialAttemptId }) {
  const getInitialAttemptId = () => {
    if (initialAttemptId) return initialAttemptId;
    try {
      const match = window.location.pathname.match(/\/candidate\/exam-runner\/([a-zA-Z0-9_-]+)/);
      return match ? match[1] : null;
    } catch (_) {
      return null;
    }
  };

  const initId = getInitialAttemptId();
  const [attemptId, setAttemptIdState] = useState(initId);
  const attemptIdRef = useRef(initId);
  attemptIdRef.current = attemptId || initId;

  const getInitialAnswers = () => {
    if (initId) {
      try {
        const raw = localStorage.getItem(`answers_${initId}`);
        return raw ? JSON.parse(raw) : {};
      } catch (_) { return {}; }
    }
    return {};
  };

  const getInitialIdx = () => {
    if (initId) {
      try {
        const raw = localStorage.getItem(`current_q_${initId}`);
        const parsed = raw !== null ? JSON.parse(raw) : 0;
        return typeof parsed === 'number' ? parsed : 0;
      } catch (_) { return 0; }
    }
    return 0;
  };

  const getInitialSubmittedSections = () => {
    if (initId) {
      try {
        const raw = localStorage.getItem(`submitted_sections_${initId}`);
        const parsed = raw ? JSON.parse(raw) : [];
        return new Set(Array.isArray(parsed) ? parsed : []);
      } catch (_) { return new Set(); }
    }
    return new Set();
  };

  const getInitialVisited = () => {
    if (initId) {
      try {
        const raw = localStorage.getItem(`visited_${initId}`);
        const parsed = raw ? JSON.parse(raw) : [];
        return new Set(Array.isArray(parsed) ? parsed : []);
      } catch (_) { return new Set(); }
    }
    return new Set();
  };

  const getInitialMarked = () => {
    if (initId) {
      try {
        const raw = localStorage.getItem(`marked_${initId}`);
        const parsed = raw ? JSON.parse(raw) : [];
        return new Set(Array.isArray(parsed) ? parsed : []);
      } catch (_) { return new Set(); }
    }
    return new Set();
  };

  const [loading, setLoading] = useState(true);
  const [questions, setQuestions] = useState([]);
  const [currentIdx, setCurrentIdxState] = useState(getInitialIdx);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  
  const [beginnerTimeRemaining, setBeginnerTimeRemaining] = useState(null);
  const [intermediateTimeRemaining, setIntermediateTimeRemaining] = useState(null);
  const [advancedTimeRemaining, setAdvancedTimeRemaining] = useState(null);
  const timeRemaining = (beginnerTimeRemaining || 0) + (intermediateTimeRemaining || 0) + (advancedTimeRemaining || 0);

  const [strikes, setStrikes] = useState(0);
  const [offline, setOffline] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [raiseCount, setRaiseCount] = useState(0);
  
  const [sections, setSections] = useState([]);
  const [answers, setAnswersState] = useState(getInitialAnswers);
  const [visitedQuestions, setVisitedQuestionsState] = useState(getInitialVisited);
  const [markedQuestions, setMarkedQuestionsState] = useState(getInitialMarked);
  const [saving, setSaving] = useState('Saved');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [examEnded, setExamEnded] = useState(false);
  const [submittedSections, setSubmittedSectionsState] = useState(getInitialSubmittedSections);
  const [examDuration, setExamDuration] = useState(45 * 60);
  
  // Modals & Warnings
  const [warningToast, setWarningToast] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [toastShow, setToastShow] = useState(false);
  const [showConfirmSubmit, setShowConfirmSubmit] = useState(false);
  const [showTimeUp, setShowTimeUp] = useState(false);
  const [showThanks, setShowThanks] = useState(false);
  
  // Media streams & element references
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const runnerRef = useRef(null);

  // Helper to persist currentIdx whenever it changes
  const setCurrentIdx = useCallback((idx) => {
    setCurrentIdxState(idx);
    const targetId = attemptIdRef.current;
    if (targetId) {
      try {
        localStorage.setItem(`current_q_${targetId}`, JSON.stringify(idx));
      } catch (_) {}
    }
  }, []);

  // Helper to persist answers whenever state updates
  const setAnswers = useCallback((updater) => {
    setAnswersState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (next === prev) return prev;
      const targetId = attemptIdRef.current;
      if (targetId && next) {
        try {
          localStorage.setItem(`answers_${targetId}`, JSON.stringify(next));
        } catch (_) {}
      }
      return next;
    });
  }, []);

  // Helper to persist submittedSections
  const setSubmittedSections = useCallback((updater) => {
    setSubmittedSectionsState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (next === prev) return prev;
      const setVal = next instanceof Set ? next : new Set(next);
      const targetId = attemptIdRef.current;
      if (targetId) {
        try {
          localStorage.setItem(`submitted_sections_${targetId}`, JSON.stringify(Array.from(setVal)));
        } catch (_) {}
      }
      return setVal;
    });
  }, []);

  // Helper to persist visitedQuestions
  const setVisitedQuestions = useCallback((updater) => {
    setVisitedQuestionsState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (next === prev) return prev;
      const setVal = next instanceof Set ? next : new Set(next);
      const targetId = attemptIdRef.current;
      if (targetId) {
        try {
          localStorage.setItem(`visited_${targetId}`, JSON.stringify(Array.from(setVal)));
        } catch (_) {}
      }
      return setVal;
    });
  }, []);

  // Helper to persist markedQuestions
  const setMarkedQuestions = useCallback((updater) => {
    setMarkedQuestionsState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (next === prev) return prev;
      const setVal = next instanceof Set ? next : new Set(next);
      const targetId = attemptIdRef.current;
      if (targetId) {
        try {
          localStorage.setItem(`marked_${targetId}`, JSON.stringify(Array.from(setVal)));
        } catch (_) {}
      }
      return setVal;
    });
  }, []);

  // Set attemptId and restore any locally saved values immediately
  const setAttemptId = useCallback((id) => {
    attemptIdRef.current = id || attemptIdRef.current;
    setAttemptIdState(id);
    if (id) {
      try {
        const cachedAnswers = localStorage.getItem(`answers_${id}`);
        if (cachedAnswers) {
          const parsed = JSON.parse(cachedAnswers);
          if (parsed && typeof parsed === 'object') {
            setAnswersState(prev => ({ ...parsed, ...prev }));
          }
        }
        const cachedIdx = localStorage.getItem(`current_q_${id}`);
        if (cachedIdx !== null) {
          const parsedIdx = JSON.parse(cachedIdx);
          if (typeof parsedIdx === 'number') {
            setCurrentIdxState(parsedIdx);
          }
        }
        const cachedSubmitted = localStorage.getItem(`submitted_sections_${id}`);
        if (cachedSubmitted) {
          const parsedSub = JSON.parse(cachedSubmitted);
          if (Array.isArray(parsedSub)) {
            setSubmittedSectionsState(prev => new Set([...prev, ...parsedSub]));
          }
        }
        const cachedVisited = localStorage.getItem(`visited_${id}`);
        if (cachedVisited) {
          const parsedVis = JSON.parse(cachedVisited);
          if (Array.isArray(parsedVis)) {
            setVisitedQuestionsState(prev => new Set([...prev, ...parsedVis]));
          }
        }
        const cachedMarked = localStorage.getItem(`marked_${id}`);
        if (cachedMarked) {
          const parsedMkd = JSON.parse(cachedMarked);
          if (Array.isArray(parsedMkd)) {
            setMarkedQuestionsState(prev => new Set([...prev, ...parsedMkd]));
          }
        }
      } catch (e) {
        console.warn('Failed to restore local exam cache:', e);
      }
    }
  }, []);

  const value = {
    loading, setLoading,
    questions, setQuestions,
    currentIdx, setCurrentIdx,
    selectedAnswers, setSelectedAnswers,
    timeRemaining, setTimeRemaining: () => {},
    beginnerTimeRemaining, setBeginnerTimeRemaining,
    intermediateTimeRemaining, setIntermediateTimeRemaining,
    advancedTimeRemaining, setAdvancedTimeRemaining,
    strikes, setStrikes,
    offline, setOffline,
    handRaised, setHandRaised,
    raiseCount, setRaiseCount,
    sections, setSections,
    answers, setAnswers,
    visitedQuestions, setVisitedQuestions,
    markedQuestions, setMarkedQuestions,
    attemptId, setAttemptId,
    saving, setSaving,
    isSubmitting, setIsSubmitting,
    examEnded, setExamEnded,
    submittedSections, setSubmittedSections,
    examDuration, setExamDuration,
    warningToast, setWarningToast,
    toastMsg, setToastMsg,
    toastShow, setToastShow,
    showConfirmSubmit, setShowConfirmSubmit,
    showTimeUp, setShowTimeUp,
    showThanks, setShowThanks,
    videoRef, streamRef, runnerRef
  };

  return (
    <ExamContext.Provider value={value}>
      {children}
    </ExamContext.Provider>
  );
}

export function useExam() {
  const context = useContext(ExamContext);
  if (!context) {
    throw new Error('useExam must be used within an ExamProvider');
  }
  return context;
}
