import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Loader, Check } from 'lucide-react';

import { ExamProvider, useExam } from '../context/ExamContext';
import { IntegrityProvider, useIntegrity } from '../context/IntegrityContext';
import { useKeyboardBlock } from '../hooks/useKeyboardBlock';
import { useRightClick } from '../hooks/useRightClick';
import WatermarkOverlay from '../components/WatermarkOverlay';
import FullscreenDialog from '../components/FullscreenDialog';
import Header from '../components/ExamHeader';
import Question from '../components/Question';
import LeftSidebar from '../components/LeftSidebar';
import Sidebar from '../components/ExamSidebar';
import Footer from '../components/ExamFooter';
import WarningModal from '../components/WarningModal';
import TerminateModal from '../components/TerminateModal';
import OfflineOverlay from '../components/OfflineOverlay';
import ReconnectLoader from '../components/ReconnectLoader';
import TimeUpModal from '../components/TimeUpModal';
import SessionExpiredModal from '../components/SessionExpiredModal';
import RecordingIndicator from '../components/RecordingIndicator';
import ViolationSummaryModal from '../components/ViolationSummaryModal';
import ThankYouPage from '../components/ThankYouPage';
import ExitExamModal from '../components/ExitExamModal';

import Reconnect from '../components/Reconnect';
import SubmitConfirmation from '../components/SubmitConfirmation';
import SectionStepper from '../components/SectionStepper';
import { storage } from '../utils/storage';

import { useRecording } from '../hooks/useRecording';
import { useFullscreen } from '../hooks/useFullscreen';
import { useStrikeEngine } from '../hooks/useStrikeEngine';
import { useReconnect } from '../hooks/useReconnect';
import { useTimeUp } from '../hooks/useTimeUp';
import { useUnload } from '../hooks/useUnload';
import { useRecording as useModularRecording } from '../hooks/useRecording';
import { useAIFlags } from '../hooks/useAIFlags';
import { useCameraMonitor } from '../hooks/useCameraMonitor';

import { examService } from '../services/examService';
import { proctorService } from '../services/proctorService';
import { examSyncService } from '../services/examSyncService';
import { useExamTimer } from '../hooks/useExamTimer';

function ExamRunnerContent() {
  useKeyboardBlock();
  useRightClick();

  useEffect(() => {
    const handleDragStart = (e) => {
      e.preventDefault();
    };
    window.addEventListener('dragstart', handleDragStart, true);
    return () => {
      window.removeEventListener('dragstart', handleDragStart, true);
    };
  }, []);
  const { attemptId } = useParams();
  const navigate = useNavigate();

  const {
    loading,
    setLoading,
    setQuestions,
    currentIdx,
    setCurrentIdx,
    selectedAnswers,
    timeRemaining,
    setTimeRemaining,
    beginnerTimeRemaining,
    setBeginnerTimeRemaining,
    intermediateTimeRemaining,
    setIntermediateTimeRemaining,
    advancedTimeRemaining,
    setAdvancedTimeRemaining,
    strikes,
    setStrikes,
    setWarningToast,
    showTimeUp,
    showThanks,
    setShowTimeUp,
    setShowThanks,
    setExamEnded,
    runnerRef,
    streamRef,
    setAttemptId,
    setSections,
    setAnswers,
    answers,
    offline,
    setOffline,
    setShowConfirmSubmit,
    videoRef,
    examDuration,
    setExamDuration,
    submittedSections,
    setSubmittedSections,
    setVisitedQuestions,
    setMarkedQuestions
  } = useExam();

  // Reconnect hook
  const { online, syncing, reconnecting } = useReconnect({
    attemptId,
    answers,
    timeRemaining,
    setTimeRemaining,
    beginnerTimeRemaining,
    setBeginnerTimeRemaining,
    intermediateTimeRemaining,
    setIntermediateTimeRemaining,
    advancedTimeRemaining,
    setAdvancedTimeRemaining,
    onResumed: () => setOffline(false)
  });

  const [examTitle, setExamTitle] = useState('Certification Exam');
  const [initialStrikeCount, setInitialStrikeCount] = useState(0);
  const [showViolationSummary, setShowViolationSummary] = useState(false);
  const [summaryData, setSummaryData] = useState(null);
  const [showThankYouPage, setShowThankYouPage] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [terminatedState, setTerminatedState] = useState(false);
  const [submittingState, setSubmittingState] = useState(false);
  const [submitStatusText, setSubmitStatusText] = useState('Submitting Exam...');
  const [loadError, setLoadError] = useState('');
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const examEndedRef = useRef(false);
  const { fullscreen } = useIntegrity();
  const [sessionExpired, setSessionExpired] = useState(false);
  const [sessionExpiredMsg, setSessionExpiredMsg] = useState('');
  const isProctoringActive = !loading && fullscreen && online && !offline && !terminatedState && !showThanks && !showThankYouPage;

  useEffect(() => {
    const onSessionExpired = (e) => {
      setSessionExpiredMsg(e?.detail?.message || 'Your session has expired. Your recent inputs have been preserved.');
      setSessionExpired(true);
    };
    window.addEventListener('candidate-session-expired', onSessionExpired);
    return () => window.removeEventListener('candidate-session-expired', onSessionExpired);
  }, []);

  // Modular recording & AI flags hooks declared at the top so they are in scope for all helper functions
  const { recording, stopAndUploadRecording } = useModularRecording({
    attemptId,
    active: isProctoringActive,
    streamRef,
    videoRef
  });

  const { fetchSummary, recordSilentFlag } = useAIFlags({
    attemptId,
    active: isProctoringActive
  });


  // Ensure the live webcam stream is bound to the sidebar PIP element once it mounts
  useEffect(() => {
    if (streamRef?.current && videoRef?.current) {
      if (streamRef.current instanceof MediaStream && videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
        videoRef.current.play().catch(err => console.warn("Exam runner PIP play failed:", err));
      }
    }
  });

  // Initialize and load attempt data
  useEffect(() => {
    async function loadAttempt() {
      try {
        setAttemptId(attemptId);

        if (storage.isAttemptTerminated(attemptId)) {
          examEndedRef.current = true;
          storage.clearAttemptCache(attemptId);
          proctorService.terminateExam(attemptId, 'TAB_CLOSED').catch(() => {});
          window.location.replace('/candidate/terminated');
          return;
        }

        // Fetch detailed runner data (sections, questions, previously saved answers)
        const runnerRes = await examService.getRunnerData(attemptId);
        const data = runnerRes.data;

        if (data.resultStatus === 'TERMINATED') {
          examEndedRef.current = true;
          storage.markAttemptTerminated(attemptId);
          storage.clearAttemptCache(attemptId);
          window.location.replace('/candidate/terminated');
          return;
        }
        if (data.resultStatus === 'SUBMITTED' || data.resultStatus === 'PASSED' || data.resultStatus === 'FAILED' || data.resultStatus === 'NOT_PASSED') {
          examEndedRef.current = true;
          storage.clearAttemptCache(attemptId);
          navigate('/candidate');
          return;
        }

        setExamTitle(data.examTitle || 'Certification Exam');
        setExamDuration((data.durationMin || 45) * 60);
        setInitialStrikeCount(data.strikeCount || 0);
        setStrikes(data.strikeCount || 0);

        // Assemble flat questions list from sections
        const allQuestions = [];
        const loadedSections = data.sections || [];
        loadedSections.forEach((sec) => {
          if (sec.questions) {
            sec.questions.forEach((q) => {
              q.sectionName = sec.name;
              allQuestions.push(q);
            });
          }
        });

        if (allQuestions.length === 0) {
          throw new Error("This exam does not contain any questions. Please check the question bank or section settings.");
        }

        let bCount = 0, iCount = 0, aCount = 0;
        allQuestions.forEach(q => {
          const diff = q.difficulty ? q.difficulty.trim().toUpperCase() : 'EASY';
          if (diff === 'HARD') aCount++;
          else if (diff === 'MEDIUM') iCount++;
          else bCount++;
        });

        // Section time calculated as: Beginner (2m/q), Intermediate (5m/q), Advanced (10m/q)
        const bFallback = bCount * 120;
        const iFallback = iCount * 300;
        const aFallback = aCount * 600;

        const bTime = bCount > 0 ? (typeof data.beginnerTimeRemaining === 'number' && data.beginnerTimeRemaining >= 0 && data.beginnerTimeRemaining <= bFallback ? data.beginnerTimeRemaining : bFallback) : null;
        const iTime = iCount > 0 ? (typeof data.intermediateTimeRemaining === 'number' && data.intermediateTimeRemaining >= 0 && data.intermediateTimeRemaining <= iFallback ? data.intermediateTimeRemaining : iFallback) : null;
        const aTime = aCount > 0 ? (typeof data.advancedTimeRemaining === 'number' && data.advancedTimeRemaining >= 0 && data.advancedTimeRemaining <= aFallback ? data.advancedTimeRemaining : aFallback) : null;

        setBeginnerTimeRemaining(bTime);
        setIntermediateTimeRemaining(iTime);
        setAdvancedTimeRemaining(aTime);

        setSections(loadedSections);
        setQuestions(allQuestions);
        // Merge server answers and locally cached answers (ensures no option is lost on refresh / network drop)
        const cachedAnswers = storage.get(`answers_${attemptId}`, {}) || {};
        const serverAnswers = data.answers || {};
        const mergedAnswers = { ...serverAnswers, ...cachedAnswers };
        setAnswers(mergedAnswers);
        storage.set(`answers_${attemptId}`, mergedAnswers);

        // Queue any local answers that haven't been confirmed by server yet
        const currentQueue = storage.get(`queue_${attemptId}`, {}) || {};
        let queueChanged = false;
        Object.entries(mergedAnswers).forEach(([qId, opt]) => {
          if (!serverAnswers[qId] || serverAnswers[qId] !== opt) {
            currentQueue[qId] = opt;
            queueChanged = true;
          }
        });
        if (queueChanged) {
          storage.set(`queue_${attemptId}`, currentQueue);
        }

        // Restore submitted / expired sections
        const cachedSubmitted = storage.get(`submitted_sections_${attemptId}`, []) || [];
        const subSet = new Set(cachedSubmitted);
        if (bCount > 0 && bTime === 0) subSet.add('EASY');
        if (iCount > 0 && iTime === 0) subSet.add('MEDIUM');
        if (aCount > 0 && aTime === 0) subSet.add('HARD');
        if (setSubmittedSections) {
          setSubmittedSections(subSet);
        }

        // Restore visited and marked questions
        const cachedVisited = storage.get(`visited_${attemptId}`, []) || [];
        if (cachedVisited.length > 0 && setVisitedQuestions) {
          setVisitedQuestions(new Set(cachedVisited));
        }
        const cachedMarked = storage.get(`marked_${attemptId}`, []) || [];
        if (cachedMarked.length > 0 && setMarkedQuestions) {
          setMarkedQuestions(new Set(cachedMarked));
        }

        // Restore current question index to resume where candidate was before refresh
        const savedIdx = storage.get(`current_q_${attemptId}`);
        if (typeof savedIdx === 'number' && savedIdx >= 0 && savedIdx < allQuestions.length) {
          const savedQ = allQuestions[savedIdx];
          const savedDiff = savedQ?.difficulty ? savedQ.difficulty.trim().toUpperCase() : 'EASY';
          const savedSec = savedDiff === 'HARD' ? 'HARD' : (savedDiff === 'MEDIUM' ? 'MEDIUM' : 'EASY');
          const isSavedSecLocked = subSet.has(savedSec) ||
            (savedSec === 'HARD' ? aTime === 0 : (savedSec === 'MEDIUM' ? iTime === 0 : bTime === 0));

          if (!isSavedSecLocked) {
            setCurrentIdx(savedIdx);
          } else {
            // Find first question of an un-locked section
            const firstValidIdx = allQuestions.findIndex(q => {
              const d = q.difficulty ? q.difficulty.trim().toUpperCase() : 'EASY';
              const sec = d === 'HARD' ? 'HARD' : (d === 'MEDIUM' ? 'MEDIUM' : 'EASY');
              const locked = subSet.has(sec) || (sec === 'HARD' ? aTime === 0 : (sec === 'MEDIUM' ? iTime === 0 : bTime === 0));
              return !locked;
            });
            if (firstValidIdx !== -1) {
              setCurrentIdx(firstValidIdx);
            }
          }
        }
      } catch (err) {
        console.error('Failed to load runner data:', err);
        setLoadError(err?.response?.data?.message || err?.message || 'Failed to load exam data. Please try again.');
      } finally {
        setLoading(false);
      }
    }
    loadAttempt();
  }, [attemptId]);

  // Maintain refs for handlers to access latest values without stale closures
  const answersRef = useRef(answers);
  const timeRemainingRef = useRef(timeRemaining);
  const beginnerTimeRemainingRef = useRef(beginnerTimeRemaining);
  const intermediateTimeRemainingRef = useRef(intermediateTimeRemaining);
  const advancedTimeRemainingRef = useRef(advancedTimeRemaining);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    answersRef.current = answers;
    timeRemainingRef.current = timeRemaining;
    beginnerTimeRemainingRef.current = beginnerTimeRemaining;
    intermediateTimeRemainingRef.current = intermediateTimeRemaining;
    advancedTimeRemainingRef.current = advancedTimeRemaining;
  }, [answers, timeRemaining, beginnerTimeRemaining, intermediateTimeRemaining, advancedTimeRemaining]);

  const handleGradingSubmit = useCallback(async (forceSubmit = false) => {
    if (terminatedState || isSubmittingRef.current) {
      console.log("Skipping grading submit because attempt has been terminated or is already submitting.");
      return;
    }
    isSubmittingRef.current = true;

    setSubmittingState(true);
    setSubmitStatusText('Saving proctoring video recording...');

    // Await stopping and uploading recording with safety timeout (short 2.5s on auto-submit to ensure prompt submission)
    const uploadTimeout = forceSubmit ? 2500 : 5000;
    try {
      console.log('[ExamRunner] Awaiting stopAndUploadRecording inside handleGradingSubmit...');
      await Promise.race([
        stopAndUploadRecording(attemptId),
        new Promise((resolve) => setTimeout(resolve, uploadTimeout))
      ]);
      console.log('[ExamRunner] Recording upload step completed.');
    } catch (recErr) {
      console.warn('[ExamRunner] Error or timeout during stopAndUploadRecording:', recErr);
    }

    setSubmitStatusText('Submitting responses and finalizing attempt...');

    // Merge answers from state, answersRef, and localStorage
    const localAnswers = storage.get(`answers_${attemptId}`, {}) || {};
    const mergedAnswers = { ...(answersRef.current || {}), ...(answers || {}), ...localAnswers };

    const request = {
      attemptId,
      forceSubmit: forceSubmit || false,
      answers: Object.entries(mergedAnswers)
        .filter(([questionId, selectedOption]) => questionId && questionId !== 'undefined' && questionId !== 'null' && selectedOption)
        .map(([questionId, selectedOption]) => ({
          questionId,
          selectedOption
        }))
    };
    console.log("Submit Request:", JSON.stringify(request, null, 2));
    try {
      const res = await examService.submitAttemptNew(request);
      if (res && res.success) {
        examEndedRef.current = true;
        setExamEnded(true);
        // Clear cached exam progress from localStorage on successful completion
        storage.clearAttemptCache(attemptId);

        if (streamRef.current) {
          streamRef.current.getTracks().forEach(track => track.stop());
          streamRef.current = null;
        }
        if (document.fullscreenElement) {
          try {
            await document.exitFullscreen();
          } catch (e) {
            console.warn("Unable to exit fullscreen", e);
          }
        }
        setShowTimeUp(false);
        setSubmittingState(false);
        setShowThankYouPage(true);
      } else {
        throw new Error(res?.message || 'Submission was not accepted by server.');
      }
    } catch (err) {
      isSubmittingRef.current = false;
      setSubmittingState(false);
      console.error("Submit Error:", err);
      const errMsg = err.response?.data?.message || err.message || 'Submission failed. Please check your network and try again.';
      setSubmitError(errMsg);
    }
  }, [attemptId, answers, terminatedState, stopAndUploadRecording, streamRef]);

  const handleTimeUpSubmit = React.useCallback(() => {
    handleGradingSubmit(true);
  }, [handleGradingSubmit]);

  const { renderTimerModals } = useExamTimer((terminatedState || showThankYouPage) ? null : handleTimeUpSubmit);

  const handleAutoSubmit = useCallback(() => handleGradingSubmit(true), [handleGradingSubmit]);

  // Time-up hook
  const { submitting, isTimeUp } = useTimeUp({
    attemptId,
    answers,
    active: !loading && online && !offline && !terminatedState && !showThankYouPage,
    onAutoSubmit: handleAutoSubmit
  });

  const finalizeAndTerminate = useCallback(async ({ reason = null, callBackendTerminate = false } = {}) => {
    if (examEndedRef.current) return;
    examEndedRef.current = true;
    setExamEnded(true);
    setShowExitConfirm(false);
    setTerminatedState(true);
    setSubmittingState(true);
    setSubmitStatusText(
      callBackendTerminate
        ? 'Terminating exam session...'
        : 'Session terminated. Saving proctoring recording...'
    );

    storage.markAttemptTerminated(attemptId);
    storage.clearAttemptCache(attemptId);

    if (callBackendTerminate && attemptId) {
      try {
        await proctorService.terminateExam(attemptId, reason || 'CANDIDATE_EXIT');
      } catch (_) {
        examSyncService.sendTerminateBeacon(
          attemptId,
          answersRef.current || {},
          timeRemainingRef.current || 0,
          beginnerTimeRemainingRef.current || 0,
          intermediateTimeRemainingRef.current || 0,
          advancedTimeRemainingRef.current || 0,
          reason || 'CANDIDATE_EXIT'
        );
      }
    }

    try {
      console.log('[ExamRunner] Terminating attempt: awaiting stopAndUploadRecording...');
      await Promise.race([
        stopAndUploadRecording(attemptId),
        new Promise((resolve) => setTimeout(resolve, 2500))
      ]);
      console.log('[ExamRunner] Background recording upload finished on termination.');
    } catch (recErr) {
      console.warn('[ExamRunner] Background recording upload failed on termination:', recErr);
    }

    if (streamRef.current) {
      try {
        streamRef.current.getTracks().forEach(t => t.stop());
      } catch (_) {}
      streamRef.current = null;
    }
    if (document.fullscreenElement) {
      try { await document.exitFullscreen(); } catch (_) { }
    }

    setSubmittingState(false);
    window.location.replace('/candidate/terminated');
  }, [attemptId, stopAndUploadRecording, streamRef]);

  const handleFrontendTerminate = useCallback(() => {
    return finalizeAndTerminate({ callBackendTerminate: false });
  }, [finalizeAndTerminate]);

  const handleExitExamConfirm = useCallback(() => {
    return finalizeAndTerminate({ reason: 'CANDIDATE_EXIT', callBackendTerminate: true });
  }, [finalizeAndTerminate]);

  const handleBackTerminate = useCallback(() => {
    return finalizeAndTerminate({ reason: 'BACK_NAVIGATION', callBackendTerminate: true });
  }, [finalizeAndTerminate]);

  // Prevent opening the same attempt in a second browser tab while this session is active
  useEffect(() => {
    if (loading || !attemptId || terminatedState || showThankYouPage || typeof BroadcastChannel === 'undefined') {
      return;
    }
    let tabId = sessionStorage.getItem('exam_tab_id');
    if (!tabId) {
      tabId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      sessionStorage.setItem('exam_tab_id', tabId);
    }

    const channel = new BroadcastChannel(`certify_exam_${attemptId}`);
    channel.onmessage = (event) => {
      const msg = event?.data;
      if (!msg || msg.tabId === tabId) return;
      if (msg.type === 'TAB_OPENED') {
        channel.postMessage({ type: 'TAB_ACTIVE', tabId });
      } else if (msg.type === 'TAB_ACTIVE') {
        finalizeAndTerminate({ reason: 'TAB_CLOSED', callBackendTerminate: true });
      }
    };
    channel.postMessage({ type: 'TAB_OPENED', tabId });

    return () => {
      channel.close();
    };
  }, [loading, attemptId, terminatedState, showThankYouPage, finalizeAndTerminate]);

  // Unload / sendBeacon hook
  useUnload({
    attemptId,
    answersRef,
    timeRemainingRef,
    beginnerTimeRemainingRef,
    intermediateTimeRemainingRef,
    advancedTimeRemainingRef,
    examEndedRef,
    onBackTerminate: handleBackTerminate,
    active: !loading && !terminatedState && !showThanks && !showThankYouPage
  });


  const handleInitialSubmitTrigger = async () => {
    setShowConfirmSubmit(false);
    try {
      const summary = await fetchSummary(attemptId);
      setSummaryData(summary || { warnings: strikes, aiFlags: [] });
      setShowViolationSummary(true);
    } catch (e) {
      setSummaryData({ warnings: strikes, aiFlags: [] });
      setShowViolationSummary(true);
    }
  };

  const handleFinalSubmitAnyway = async () => {
    setShowViolationSummary(false);
    await handleGradingSubmit(true);
  };

  const {
    strikeCount,
    violations,
    warningVisible,
    terminated,
    dismissWarning,
    handleViolation
  } = useStrikeEngine({
    attemptId,
    initialStrikeCount,
    active: isProctoringActive,
    onTerminate: handleFrontendTerminate,
    videoRef
  });

  // Sync strike count back to global ExamContext so headers/indicators render it correctly
  useEffect(() => {
    setStrikes(strikeCount);
  }, [strikeCount, setStrikes]);

  const { enterFullscreenMode } = useFullscreen();

  // Continuous camera monitoring (real face detection during exam)
  const { 
    multipleFacesActive, 
    multipleFacesTimeLeft,
    activeViolationOverlay,
    violationTimeLeft
  } = useCameraMonitor({
    videoRef,
    active: isProctoringActive,
    handleViolation,
    recordSilentFlag,
    attemptId
  });

  // Expose simulated violation handler globally for dev testing (kept for debugging)
  useEffect(() => {
    window.simulateProctorViolation = (type) => {
      console.log(`[Simulated Proctor Violation] ${type}`);
      handleViolation(type);
    };
    return () => {
      delete window.simulateProctorViolation;
    };
  }, [handleViolation]);

  // Request Fullscreen on launch
  useEffect(() => {
    if (!loading) {
      enterFullscreenMode();
    }
  }, [loading]);

  // Ensure proctoring camera and microphone streams are completely stopped and released on unmount or completion
  useEffect(() => {
    return () => {
      if (streamRef && streamRef.current) {
        console.log("Stopping and releasing proctoring stream tracks on runner unmount");
        streamRef.current.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch (e) {
            console.error("Error stopping track:", e);
          }
        });
        streamRef.current = null;
      }
    };
  }, [streamRef]);

  if (loadError) {
    return (
      <div style={{
        backgroundColor: '#081627',
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#e8eefb',
        padding: '24px',
        textAlign: 'center'
      }}>
        <div style={{ fontSize: '48px', marginBottom: '16px' }}>⚠️</div>
        <h2 style={{ fontSize: '20px', fontWeight: '700', marginBottom: '8px' }}>Failed to Load Exam</h2>
        <p style={{ color: '#8A99AE', fontSize: '14px', maxWidth: '400px', marginBottom: '24px', lineHeight: '1.6' }}>
          {loadError}
        </p>
        <button
          onClick={() => navigate('/candidate')}
          style={{
            backgroundColor: '#2F6BFF',
            color: '#ffffff',
            padding: '10px 20px',
            borderRadius: '10px',
            fontWeight: '600',
            border: 'none',
            cursor: 'pointer'
          }}
        >
          Return to Dashboard
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="text-center py-20 font-mono text-sm text-white bg-[#081627] min-h-screen flex items-center justify-center gap-2">
        <Loader className="w-5 h-5 animate-spin" />
        <span>Loading proctored exam runner...</span>
      </div>
    );
  }

  return (
    <div ref={runnerRef} className="runner fixed inset-0 z-50 bg-white flex items-center justify-center p-5 sm:p-6 overflow-hidden select-none" style={{ backgroundColor: '#ffffff' }}>
      <div className="w-full h-full max-w-[1600px] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden relative text-slate-800" style={{ backgroundColor: '#ffffff' }}>
        {/* Proctoring Active Violation Overlay */}
        {!showThankYouPage && activeViolationOverlay && (
          <div className="run-overlay absolute inset-0 z-[9999] bg-[#061222]/95 backdrop-blur-md flex items-center justify-center select-none">
            <div className="ov-card bg-[#0e2745] border border-red-500/30 rounded-2xl p-[40px_38px] text-center max-w-[480px] shadow-2xl animate-pulse">
              <div className="w-16 h-16 rounded-full bg-red-500/10 border border-red-500/40 flex items-center justify-center mx-auto mb-5 text-[28px] font-bold text-red-500 shadow-[0_0_15px_rgba(239,68,68,0.2)]">
                ⚠️
              </div>
              <h3 className="font-display text-white text-[22px] font-bold mb-3">
                {activeViolationOverlay === 'MULTIPLE_FACES' && "Multiple Faces Detected!"}
                {activeViolationOverlay === 'FACE_NOT_DETECTED' && "No Face Detected!"}
                {activeViolationOverlay === 'MOBILE_PHONE' && "Mobile Phone Detected!"}
              </h3>
              <p className="text-[#b9c9e2] text-[14.5px] leading-relaxed mb-6">
                {activeViolationOverlay === 'MULTIPLE_FACES' && <>Please ensure that only <span className="text-[#3b82f6] font-bold">one candidate</span> is visible in front of the camera.</>}
                {activeViolationOverlay === 'FACE_NOT_DETECTED' && <>Please ensure you are <span className="text-[#3b82f6] font-bold">fully visible</span> and facing the camera.</>}
                {activeViolationOverlay === 'MOBILE_PHONE' && <>Please <span className="text-[#3b82f6] font-bold">remove all mobile phones</span> or secondary devices from your area.</>}
              </p>
              <div className="text-sm font-semibold text-red-400 bg-red-950/40 border border-red-900/50 py-3 px-4 rounded-xl inline-flex items-center gap-2 font-mono">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" />
                <span>Exam will terminate in: {violationTimeLeft}s</span>
              </div>
            </div>
          </div>
        )}

        {/* Integrity Dialog and Watermark Overlay */}
        {!showThankYouPage && <FullscreenDialog />}
        <WatermarkOverlay />

        {/* Warnings & Modals */}
        {!showThankYouPage && (
          <>
            <WarningModal isOpen={warningVisible} strikeCount={strikeCount} lastViolation={violations[violations.length - 1]} onClose={dismissWarning} />
            <TerminateModal isOpen={terminated} />
            <OfflineOverlay isOpen={!online || offline} />
            <ReconnectLoader isOpen={syncing || reconnecting} />
            <TimeUpModal isOpen={isTimeUp} />
            {renderTimerModals && renderTimerModals()}
            <SessionExpiredModal isOpen={sessionExpired} message={sessionExpiredMsg} />
            <ViolationSummaryModal
              isOpen={showViolationSummary}
              summary={summaryData}
              onConfirmSubmit={handleFinalSubmitAnyway}
              onClose={() => setShowViolationSummary(false)}
            />
          </>
        )}
        <ThankYouPage isOpen={showThankYouPage} attemptId={attemptId} />
        
        {/* Instant full-screen submission overlay (prevents 1-2s flash of questions) */}
        {submittingState && !showThankYouPage && (
          <div className="fixed inset-0 z-[999999] bg-[#040a16]/98 backdrop-blur-xl flex flex-col items-center justify-center text-center p-6 select-none animate-in fade-in duration-200">
            <div className="relative mb-6">
              <div className="w-20 h-20 border-4 border-sky-500/20 border-t-sky-400 rounded-full animate-spin shadow-[0_0_30px_rgba(56,189,248,0.3)]"></div>
            </div>
            <h3 className="text-2xl font-bold text-white mb-2 font-display tracking-tight">Finalizing Exam Submission</h3>
            <p className="text-sky-200/70 text-sm max-w-[380px] leading-relaxed">
              {submitStatusText || "Please wait while your responses and proctoring integrity record are securely processed..."}
            </p>
          </div>
        )}

        <Reconnect />
        <SubmitConfirmation onConfirm={handleInitialSubmitTrigger} />
        <ExitExamModal
          isOpen={showExitConfirm}
          onConfirm={handleExitExamConfirm}
          onCancel={() => setShowExitConfirm(false)}
        />
        <SubmitErrorModal isOpen={!!submitError} message={submitError} onClose={() => setSubmitError('')} />

        {/* Time's Up Blockout */}
        {showTimeUp && (
          <div className="run-overlay absolute inset-0 z-50 bg-[#061222]/90 backdrop-blur-md flex items-center justify-center">
            <div className="ov-card bg-[#0e2745] border border-white/10 rounded-2xl p-[34px_38px] text-center max-w-[430px] shadow-2xl">
              <h3 className="font-display text-white text-[21px] font-semibold mb-2">Time's up</h3>
              <p className="text-[#b9c9e2] text-[13.5px]">Submitting the answers you've completed. Please wait…</p>
            </div>
          </div>
        )}



        {/* Top Header */}
        <Header
          examTitle={examTitle}
          attemptId={attemptId}
          onExitClick={() => setShowExitConfirm(true)}
        />

        {/* Main Runner Screen Layout */}
        <div className="run-body">
          {/* Left Sidebar: Collapsible Sections */}
          <LeftSidebar />

          <div className="run-main">
            <Question />
            <Footer />
          </div>

          <Sidebar durationSeconds={examDuration} />
        </div>
      </div>
    </div>
  );
}

export default function ExamRunner() {
  const { attemptId } = useParams();
  return (
    <ExamProvider initialAttemptId={attemptId}>
      <IntegrityProvider>
        <ExamRunnerContent />
      </IntegrityProvider>
    </ExamProvider>
  );
}

function SubmitErrorModal({ isOpen, message, onClose }) {
  if (!isOpen) return null;
  return (
    <div 
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 10000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(6, 18, 34, 0.9)',
        backdropFilter: 'blur(6px)',
        padding: '24px',
        userSelect: 'none'
      }}
    >
      <div 
        style={{
          backgroundColor: '#0e2745',
          border: '2px solid #E04F4F',
          borderRadius: '16px',
          padding: '32px',
          maxWidth: '430px',
          width: '100%',
          textAlign: 'center',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
          color: '#e8eefb'
        }}
      >
        <div 
          style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            backgroundColor: 'rgba(224, 79, 79, 0.1)',
            border: '2px solid #E04F4F',
            color: '#E04F4F',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px'
          }}
        >
          <svg style={{ width: '32px', height: '32px' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        </div>
        <h3 className="font-display text-white text-[22px] font-bold mb-2">Submission Failed</h3>
        <p className="text-[#b9c9e2] text-[14px] leading-relaxed mb-6">
          {message}
        </p>
        <button
          onClick={onClose}
          className="w-full py-3 px-6 rounded-xl bg-[#E04F4F] hover:bg-[#c93d3d] text-white font-semibold text-sm transition-all cursor-pointer"
        >
          Close
        </button>
      </div>
    </div>
  );
}
