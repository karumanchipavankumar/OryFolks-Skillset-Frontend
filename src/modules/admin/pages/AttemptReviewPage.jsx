// Admin Attempt Review Page
// Video playback + integrity timeline with screenshots + decision flow

import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  fetchAttempt, fetchRecordingUrl, fetchFlags, fetchScore,
  confirmResult, rejectResult, escalateForSecondReview,
} from "../services/api";
import { ResultPill } from "./AttemptsPage";
import { getDecisionViewState } from "../utils/attemptStatus";

export default function AttemptReviewPage() {
  const { attemptId } = useParams();
  const navigate = useNavigate();
  const videoRef = useRef(null);

  const [attempt, setAttempt] = useState(null);
  const [recording, setRecording] = useState(null);
  const [flags, setFlags] = useState(null);
  const [score, setScore] = useState(null);
  const [activeFlag, setActiveFlag] = useState(null);
  const [decision, setDecision] = useState({ open: null, note: "", busy: false, done: null });
  const [videoTime, setVideoTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [videoLoading, setVideoLoading] = useState(true);
  const [useFallbackUrl, setUseFallbackUrl] = useState(false);

  useEffect(() => {
    setVideoError(false);
    setVideoLoading(true);
    setUseFallbackUrl(false);
  }, [recording?.url]);

  useEffect(() => {
    fetchAttempt(attemptId).then((data) => {
      setAttempt(data);
      if (data?.actualDurationSeconds && Number(data.actualDurationSeconds) > 0) {
        setVideoDuration((prev) => (prev > 0 ? prev : Number(data.actualDurationSeconds)));
      }
    });
    fetchRecordingUrl(attemptId).then((rec) => {
      setRecording(rec);
      const recDur = rec?.duration || rec?.durationSeconds;
      if (recDur && Number(recDur) > 0) {
        setVideoDuration((prev) => (prev > 0 ? prev : Number(recDur)));
      }
    });
    fetchFlags(attemptId).then(setFlags);
    fetchScore(attemptId).then(setScore);
  }, [attemptId]);

  const handleTimeUpdate = (e) => {
    const cur = e.target.currentTime;
    if (cur < 1e9) {
      setVideoTime(cur);
    }
    const dur = e.target.duration;
    if (isFinite(dur) && dur > 0) {
      setVideoDuration(dur);
    } else if (e.target.seekable && e.target.seekable.length > 0) {
      const sEnd = e.target.seekable.end(e.target.seekable.length - 1);
      if (isFinite(sEnd) && sEnd > 0) {
        setVideoDuration(sEnd);
      }
    }
  };

  const handleLoadedMetadata = (e) => {
    const vid = e.target;
    if (isFinite(vid.duration) && vid.duration > 0) {
      setVideoDuration(vid.duration);
      return;
    }
    // WebM recordings from MediaRecorder often lack duration in EBML header (duration = Infinity)
    if (!isFinite(vid.duration) || vid.duration === Infinity) {
      const onSeeked = () => {
        if (isFinite(vid.duration) && vid.duration > 0) {
          setVideoDuration(vid.duration);
        } else if (vid.seekable && vid.seekable.length > 0) {
          const sEnd = vid.seekable.end(vid.seekable.length - 1);
          if (isFinite(sEnd) && sEnd > 0) {
            setVideoDuration(sEnd);
          }
        }
        if (vid.paused) {
          vid.currentTime = 0;
        }
      };
      vid.addEventListener("seeked", onSeeked, { once: true });
      vid.currentTime = 1e10;
    }
  };

  const seekTo = (tSec, flagId) => {
    if (flagId) setActiveFlag(flagId);
    if (videoRef.current) {
      videoRef.current.currentTime = tSec;
      setVideoTime(tSec);
      videoRef.current.play().catch(() => { });
      setIsPlaying(true);
    }
  };

  const togglePlay = () => {
    if (videoRef.current) {
      if (videoRef.current.paused) {
        videoRef.current.play().then(() => setIsPlaying(true)).catch((err) => {
          console.warn("Failed to play video via click:", err);
        });
      } else {
        videoRef.current.pause();
        setIsPlaying(false);
      }
    }
  };

  const toggleMute = () => {
    if (videoRef.current) {
      videoRef.current.muted = !videoRef.current.muted;
      setIsMuted(videoRef.current.muted);
    }
  };

  const toggleFullscreen = () => {
    if (!videoRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      videoRef.current.requestFullscreen().catch(() => {});
    }
  };

  const submitDecision = async () => {
    if (decision.open === "reject" && !decision.note.trim()) {
      alert("A reason for rejection is required.");
      return;
    }
    setDecision((d) => ({ ...d, busy: true }));
    const payload = { note: decision.note, decidedAt: new Date().toISOString() };
    const fn = decision.open === "confirm" ? confirmResult : rejectResult;
    const res = await fn(attemptId, payload);
    const updatedStatus = decision.open === "confirm" ? "CONFIRMED" : "REJECTED";
    setAttempt((prev) => prev ? {
      ...prev,
      result: updatedStatus,
      adminDecision: updatedStatus,
      rejectionReason: decision.open === "reject" ? decision.note : prev.rejectionReason,
      resultPublishStatus: "PUBLISHED",
      publishedAt: new Date().toISOString(),
      reviewedDate: new Date().toISOString()
    } : prev);
    setDecision({ open: null, note: "", busy: false, done: res.status });
    setTimeout(() => {
      navigate("/admin/review");
    }, 1000);
  };

  const fmtTime = (sec) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const getFullMediaUrl = (url) => {
    if (!url) return "";
    const isPresigned = url.includes("X-Amz-") || url.includes("AWSAccessKeyId=");
    const qIdx = url.indexOf("?");
    const cleanUrl = qIdx !== -1 ? url.substring(0, qIdx) : url;

    // Rewrite MinIO/private/expired-presigned URLs to /api/media proxy while preserving bucket prefixes
    if (cleanUrl.includes(":9000/")) {
      const idx = cleanUrl.indexOf(":9000/");
      const pathAfterPort = cleanUrl.substring(idx + 6);
      url = "/api/media/" + (pathAfterPort.startsWith("/") ? pathAfterPort.substring(1) : pathAfterPort);
    } else if (cleanUrl.includes("/api/media/")) {
      url = cleanUrl.substring(cleanUrl.indexOf("/api/media/"));
    } else if (cleanUrl.startsWith("http://") || cleanUrl.startsWith("https://")) {
      const isAwsPublic = cleanUrl.startsWith("https://") && cleanUrl.includes("amazonaws.com") && !isPresigned;
      if (!isAwsPublic) {
        try {
          const parsed = new URL(cleanUrl);
          if (["/recordings/", "/snapshots/", "/integrity-violations/"].some((f) => parsed.pathname.includes(f))) {
            const p = parsed.pathname.startsWith("/") ? parsed.pathname.substring(1) : parsed.pathname;
            url = "/api/media/" + p;
          }
        } catch {
          for (const folder of ["/recordings/", "/snapshots/", "/integrity-violations/"]) {
            const idx = cleanUrl.indexOf(folder);
            if (idx !== -1) {
              url = "/api/media" + cleanUrl.substring(idx);
              break;
            }
          }
        }
      }
    } else {
      for (const folder of ["/recordings/", "/snapshots/", "/integrity-violations/"]) {
        const idx = cleanUrl.indexOf(folder);
        if (idx !== -1) {
          url = "/api/media" + cleanUrl.substring(idx);
          break;
        }
      }
    }
    if (url.startsWith("http://") || url.startsWith("https://")) {
      return url;
    }
    let apiHost = import.meta.env.VITE_PROCTORING_API_URL || import.meta.env.VITE_API_HOST || "";
    if (!apiHost && import.meta.env.VITE_API_URL && import.meta.env.VITE_API_URL.startsWith("http")) {
      apiHost = import.meta.env.VITE_API_URL.replace(/\/api\/?$/, "");
    }
    const prefix = apiHost.endsWith("/") ? apiHost.slice(0, -1) : apiHost;
    const path = url.startsWith("/") ? url : "/" + url;
    return prefix + path;
  };

  const activeMediaSrc = getFullMediaUrl(
    useFallbackUrl && recording?.fallbackUrl ? recording.fallbackUrl : recording?.url
  );
  const activeVideoMimeType = activeMediaSrc.toLowerCase().includes(".mp4")
    ? "video/mp4"
    : activeMediaSrc.toLowerCase().includes(".webm")
    ? "video/webm"
    : undefined;

  const getSeverityColor = (severity) => {
    if (severity === "HIGH") return { bg: "rgba(224,79,79,0.1)", border: "rgba(224,79,79,0.35)", text: "#E04F4F", dot: "#E04F4F" };
    if (severity === "MEDIUM") return { bg: "rgba(242,169,59,0.1)", border: "rgba(242,169,59,0.3)", text: "#F2A93B", dot: "#F2A93B" };
    return { bg: "rgba(90,109,140,0.1)", border: "rgba(90,109,140,0.3)", text: "#8A99AE", dot: "#8A99AE" };
  };

  if (!attempt) {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "60vh", gap: "16px", color: "#8A99AE" }}>
        <div style={{ width: "36px", height: "36px", borderRadius: "50%", border: "3px solid rgba(255,255,255,0.1)", borderTopColor: "#2F6BFF", animation: "spin 0.75s linear infinite" }} />
        <span style={{ fontSize: "13px", fontFamily: "monospace" }}>Loading attempt review…</span>
      </div>
    );
  }

  const sortedFlags = flags?.items ? [...flags.items].sort((a, b) => (a.tSec || 0) - (b.tSec || 0)) : [];
  const maxFlagSec = sortedFlags.reduce((max, f) => Math.max(max, f.tSec || 0), 0);
  const fallbackDuration = (recording?.duration && Number(recording.duration) > 0)
    ? Number(recording.duration)
    : (recording?.durationSeconds && Number(recording.durationSeconds) > 0)
    ? Number(recording.durationSeconds)
    : (attempt?.actualDurationSeconds && Number(attempt.actualDurationSeconds) > 0)
    ? Number(attempt.actualDurationSeconds)
    : (maxFlagSec > 0 ? maxFlagSec + 10 : (attempt?.durationMin ? attempt.durationMin * 60 : 0));

  const effectiveDuration = (isFinite(videoDuration) && videoDuration > 0)
    ? videoDuration
    : fallbackDuration;

  const decisionView = getDecisionViewState(attempt, score, decision.done);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0", minHeight: "100vh", backgroundColor: "#060F1D" }}>

      {/* ── Page Header ── */}
      <div style={{
        padding: "20px 28px",
        borderBottom: "1px solid rgba(255,255,255,0.06)",
        backgroundColor: "#080F1C",
        display: "flex", alignItems: "center", justifyContent: "space-between"
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <button
            onClick={() => navigate(-1)}
            style={{
              display: "inline-flex", alignItems: "center", gap: "6px",
              padding: "8px 14px", borderRadius: "10px",
              backgroundColor: "rgba(255,255,255,0.05)",
              border: "1px solid rgba(255,255,255,0.08)",
              color: "#8A99AE", fontSize: "12.5px", fontWeight: "600",
              cursor: "pointer", transition: "all 0.18s ease"
            }}
            onMouseEnter={e => { e.currentTarget.style.color = "#fff"; e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.1)"; }}
            onMouseLeave={e => { e.currentTarget.style.color = "#8A99AE"; e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.05)"; }}
          >
            ← Back
          </button>
          <div>
            <div style={{ fontSize: "11px", fontFamily: "monospace", color: "#4a6a9e", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.8px", marginBottom: "3px" }}>
              ATTEMPT REVIEW
            </div>
            <h1 style={{ fontSize: "17px", fontWeight: "700", color: "#ffffff", margin: 0, letterSpacing: "-0.2px" }}>
              {attempt.exam || attempt.examTitle || "Exam Attempt"} / {attempt.candidate || "Candidate"}
            </h1>
          </div>
        </div>
        <span className={`a2-pill ${decisionView.pillClass}`}>
          {decisionView.statusLabel}
        </span>
      </div>

      <style>{`
        @media (max-width: 900px) {
          .review-main-grid {
            grid-template-columns: 1fr !important;
          }
          .review-right-panel {
            border-left: none !important;
            border-top: 1px solid rgba(255,255,255,0.06) !important;
          }
        }
      `}</style>
      {/* ── Main grid ── */}
      <div className="review-main-grid" style={{ display: "grid", gridTemplateColumns: "1fr 360px", flex: 1, minHeight: 0 }}>

        {/* ─ Left: Video + timeline ─ */}
        <div style={{ display: "flex", flexDirection: "column", gap: "20px", padding: "24px 20px 24px 28px", overflow: "auto" }}>

          {/* Video Player */}
          <div style={{ maxWidth: "720px", width: "100%", margin: "0 auto", backgroundColor: "#0a1628", border: "1px solid rgba(255,255,255,0.07)", borderRadius: "16px", overflow: "hidden" }}>
            <div style={{
              padding: "14px 18px",
              borderBottom: "1px solid rgba(255,255,255,0.06)",
              display: "flex", alignItems: "center", gap: "10px"
            }}>
              <div style={{ width: "8px", height: "8px", borderRadius: "50%", backgroundColor: "#E04F4F" }} />
              <span style={{ fontSize: "12px", fontWeight: "700", color: "#4a6a9e", fontFamily: "monospace", textTransform: "uppercase", letterSpacing: "0.8px" }}>
                PROCTORING SESSION RECORDING
              </span>
            </div>

            {recording?.url ? (
              <div style={{ position: "relative", backgroundColor: "#000", minHeight: "240px" }}>
                {videoLoading && !videoError && (
                  <div style={{
                    position: "absolute",
                    inset: 0,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: "rgba(6, 18, 36, 0.7)",
                    gap: "10px",
                    zIndex: 4
                  }}>
                    <div style={{ width: "32px", height: "32px", borderRadius: "50%", border: "3px solid rgba(255,255,255,0.1)", borderTopColor: "#2F6BFF", animation: "spin 0.8s linear infinite" }} />
                    <span style={{ fontSize: "12px", color: "#8A99AE", fontFamily: "monospace" }}>Loading recording stream…</span>
                  </div>
                )}

                {videoError && (
                  <div style={{
                    position: "absolute",
                    inset: 0,
                    backgroundColor: "rgba(10, 22, 40, 0.95)",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: "24px",
                    textAlign: "center",
                    gap: "10px",
                    zIndex: 5
                  }}>
                    <div style={{ fontSize: "32px" }}>📹</div>
                    <div style={{ color: "#fff", fontWeight: "600", fontSize: "14px" }}>
                      Video Stream Unavailable
                    </div>
                    <div style={{ color: "#8A99AE", fontSize: "12px", maxWidth: "420px", lineHeight: "1.5" }}>
                      The proctoring video file could not be fetched from storage. The session may not have completed video upload before termination or network cut off.
                    </div>
                    <button
                      onClick={() => {
                        setVideoError(false);
                        setVideoLoading(true);
                        if (videoRef.current) {
                          videoRef.current.load();
                        }
                      }}
                      style={{
                        marginTop: "8px",
                        padding: "6px 14px",
                        borderRadius: "8px",
                        backgroundColor: "rgba(47, 107, 255, 0.15)",
                        border: "1px solid #2F6BFF",
                        color: "#2F6BFF",
                        fontSize: "12px",
                        fontWeight: "600",
                        cursor: "pointer"
                      }}
                    >
                      Retry Loading Video
                    </button>
                  </div>
                )}

                <video
                  key={activeMediaSrc}
                  ref={videoRef}
                  preload="auto"
                  onClick={togglePlay}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onEnded={() => setIsPlaying(false)}
                  onTimeUpdate={handleTimeUpdate}
                  onLoadedMetadata={handleLoadedMetadata}
                  onLoadedData={() => { setVideoLoading(false); setVideoError(false); }}
                  onCanPlay={(e) => { handleTimeUpdate(e); setVideoLoading(false); setVideoError(false); }}
                  onError={(e) => {
                    console.warn("Video playback error:", e);
                    if (!useFallbackUrl && recording?.fallbackUrl && recording.fallbackUrl !== recording.url) {
                      setUseFallbackUrl(true);
                      return;
                    }
                    setVideoError(true);
                    setVideoLoading(false);
                  }}
                  onDurationChange={handleTimeUpdate}
                  style={{ width: "100%", height: "auto", aspectRatio: "1.3333 / 1", maxHeight: "360px", objectFit: "contain", backgroundColor: "#000", display: "block", cursor: "pointer" }}
                >
                  <source
                    src={activeMediaSrc}
                    {...(activeVideoMimeType ? { type: activeVideoMimeType } : {})}
                    onError={(e) => {
                      console.warn("Video source tag error:", e);
                      if (!useFallbackUrl && recording?.fallbackUrl && recording.fallbackUrl !== recording.url) {
                        setUseFallbackUrl(true);
                        return;
                      }
                      setVideoError(true);
                      setVideoLoading(false);
                    }}
                  />
                  Your browser does not support HTML5 video playback.
                </video>

                {/* Single Unified Player Control Bar with White Line & Flag Markers */}
                <div style={{ padding: "12px 18px 14px", backgroundColor: "#061224", borderTop: "1px solid rgba(255,255,255,0.08)", display: "flex", flexDirection: "column", gap: "10px" }}>
                  {/* The White Line track */}
                  <div
                    onClick={(e) => {
                      if (!effectiveDuration || effectiveDuration <= 0) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                      const targetSec = pct * effectiveDuration;
                      if (videoRef.current) {
                        videoRef.current.currentTime = targetSec;
                        setVideoTime(targetSec);
                      }
                    }}
                    style={{
                      position: "relative",
                      height: "6px",
                      backgroundColor: "rgba(255,255,255,0.2)",
                      borderRadius: "3px",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center"
                    }}
                  >
                    {/* Progress Fill (White Line) */}
                    <div
                      style={{
                        height: "100%",
                        borderRadius: "3px",
                        backgroundColor: "#FFFFFF",
                        width: `${effectiveDuration > 0 ? Math.min(100, (videoTime / effectiveDuration) * 100) : 0}%`,
                        pointerEvents: "none"
                      }}
                    />
                    {/* Scrubber handle */}
                    <div
                      style={{
                        position: "absolute",
                        left: `${effectiveDuration > 0 ? Math.min(100, (videoTime / effectiveDuration) * 100) : 0}%`,
                        width: "12px",
                        height: "12px",
                        borderRadius: "50%",
                        backgroundColor: "#FFFFFF",
                        transform: "translateX(-50%)",
                        boxShadow: "0 0 6px rgba(255,255,255,0.9)",
                        pointerEvents: "none",
                        zIndex: 4
                      }}
                    />
                    {/* Violation Flag Markers directly on the White Line */}
                    {sortedFlags.map((f) => {
                      const posPct = effectiveDuration > 0 ? Math.min(99, Math.max(0, ((f.tSec || 0) / effectiveDuration) * 100)) : 0;
                      return (
                        <div
                          key={f.id}
                          title={`${f.type?.replace(/_/g, " ")} @ ${fmtTime(f.tSec)}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            seekTo(f.tSec, f.id);
                          }}
                          style={{
                            position: "absolute",
                            left: `${posPct}%`,
                            top: "-4px",
                            width: "4px",
                            height: "14px",
                            backgroundColor: "#E04F4F",
                            borderRadius: "2px",
                            cursor: "pointer",
                            transform: "translateX(-50%)",
                            zIndex: 5,
                            boxShadow: "0 0 6px rgba(224, 79, 79, 0.9)"
                          }}
                        />
                      );
                    })}
                  </div>

                  {/* Player Controls Bar */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                      <button
                        onClick={togglePlay}
                        style={{
                          background: "none",
                          border: "none",
                          color: "#FFFFFF",
                          fontSize: "14px",
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          justify: "center",
                          padding: "5px 10px",
                          borderRadius: "6px",
                          backgroundColor: "rgba(255,255,255,0.1)"
                        }}
                      >
                        {isPlaying ? "❚❚" : "▶"}
                      </button>
                      <button
                        onClick={toggleMute}
                        style={{
                          background: "none",
                          border: "none",
                          color: "#8A99AE",
                          fontSize: "14px",
                          cursor: "pointer",
                          padding: "4px 6px"
                        }}
                      >
                        {isMuted ? "🔇" : "🔊"}
                      </button>
                      <span style={{ fontSize: "12px", color: "#FFFFFF", fontFamily: "monospace", fontWeight: "600" }}>
                        {fmtTime(videoTime)} / {effectiveDuration > 0 ? fmtTime(effectiveDuration) : "--:--"}
                      </span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <button
                        onClick={toggleFullscreen}
                        style={{
                          background: "none",
                          border: "none",
                          color: "#8A99AE",
                          fontSize: "14px",
                          cursor: "pointer",
                          padding: "4px 6px"
                        }}
                        title="Fullscreen"
                      >
                        ⛶
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div style={{
                height: "300px", display: "flex", flexDirection: "column",
                alignItems: "center", justifyContent: "center", gap: "12px",
                color: "#3d5470", backgroundColor: "#050d1a"
              }}>
                <div style={{ fontSize: "32px" }}>📹</div>
                <div style={{ fontSize: "13px", fontFamily: "monospace" }}>
                  {recording === null ? "Loading recording…" : "Recording not yet available"}
                </div>
                {recording?.status && (
                  <div style={{ fontSize: "11px", color: "#2d4060", fontFamily: "monospace" }}>Status: {recording.status}</div>
                )}
              </div>
            )}
          </div>

          {/* Integrity Timeline */}
          <div style={{ backgroundColor: "#0a1628", border: "1px solid rgba(255,255,255,0.07)", borderRadius: "16px", overflow: "hidden" }}>
            <div style={{ padding: "16px 20px", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
              <h2 style={{ fontSize: "13.5px", fontWeight: "700", color: "#e8eefb", margin: 0 }}>
                Integrity Timeline
                {flags?.items && (
                  <span style={{ marginLeft: "10px", fontSize: "11px", fontFamily: "monospace", color: "#4a6a9e" }}>
                    {flags.items.length} event{flags.items.length !== 1 ? "s" : ""}
                  </span>
                )}
              </h2>
            </div>

            {/* Taxonomy chips */}
            {flags?.taxonomy && (
              <div style={{ padding: "12px 20px", borderBottom: "1px solid rgba(255,255,255,0.04)", display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {flags.taxonomy.map(t => {
                  const count = flags.items?.filter(f => f.type === t).length || 0;
                  return (
                    <span key={t} style={{
                      padding: "4px 10px", borderRadius: "999px",
                      fontSize: "10px", fontFamily: "monospace", fontWeight: "600",
                      textTransform: "lowercase",
                      backgroundColor: count ? "rgba(224,79,79,0.12)" : "rgba(255,255,255,0.04)",
                      border: `1px solid ${count ? "rgba(224,79,79,0.3)" : "rgba(255,255,255,0.07)"}`,
                      color: count ? "#E04F4F" : "#3d5470"
                    }}>
                      {t.replace(/_/g, " ")} {count ? `· ${count}` : ""}
                    </span>
                  );
                })}
              </div>
            )}

            {/* Flag cards */}
            <div style={{ padding: "16px 20px", display: "flex", flexDirection: "column", gap: "12px" }}>
              {!flags ? (
                <div style={{ color: "#3d5470", fontSize: "13px", textAlign: "center", padding: "32px 0", fontFamily: "monospace" }}>
                  Loading flags…
                </div>
              ) : sortedFlags.length === 0 ? (
                <div style={{
                  textAlign: "center", padding: "32px 0", color: "#34d27b", fontSize: "13px",
                  backgroundColor: "rgba(52,210,123,0.06)", borderRadius: "12px", border: "1px solid rgba(52,210,123,0.15)"
                }}>
                  ✓ No integrity violations flagged for this attempt.
                </div>
              ) : sortedFlags.map(f => {
                const sev = getSeverityColor(f.severity);
                const isActive = activeFlag === f.id;
                return (
                  <div
                    key={f.id}
                    onClick={() => seekTo(f.tSec, f.id)}
                    style={{
                      display: "flex", gap: "14px", alignItems: "flex-start",
                      padding: "14px 16px",
                      borderRadius: "12px",
                      backgroundColor: isActive ? "rgba(47,107,255,0.08)" : "rgba(255,255,255,0.02)",
                      border: `1px solid ${isActive ? "rgba(47,107,255,0.3)" : "rgba(255,255,255,0.06)"}`,
                      cursor: "pointer", transition: "all 0.15s ease"
                    }}
                    onMouseEnter={e => { if (!isActive) e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.04)"; }}
                    onMouseLeave={e => { if (!isActive) e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.02)"; }}
                  >
                    {/* Screenshot thumbnail */}
                    <div style={{
                      width: "100px", height: "75px", borderRadius: "8px", flexShrink: 0,
                      backgroundColor: "#050d1a", border: "1px solid rgba(255,255,255,0.08)",
                      overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center"
                    }}>
                      {f.thumbnail ? (
                        <img
                          src={getFullMediaUrl(f.thumbnail)}
                          alt={`Screenshot at ${fmtTime(f.tSec)}`}
                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        />
                      ) : (
                        <div style={{ fontSize: "20px", color: "#1e3050" }}>📷</div>
                      )}
                    </div>

                    {/* Info */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px", flexWrap: "wrap" }}>
                        <span style={{ fontFamily: "monospace", fontSize: "12px", fontWeight: "700", color: "#2F6BFF" }}>
                          {fmtTime(f.tSec)}
                        </span>
                        <span style={{
                          fontSize: "10px", fontWeight: "700", fontFamily: "monospace",
                          padding: "2px 8px", borderRadius: "6px",
                          backgroundColor: sev.bg, border: `1px solid ${sev.border}`, color: sev.text
                        }}>
                          {f.severity}
                        </span>
                        <span style={{ fontSize: "12.5px", fontWeight: "700", color: "#c5d8ef", textTransform: "capitalize" }}>
                          {f.type?.replace(/_/g, " ")}
                        </span>
                      </div>
                      <div style={{ fontSize: "12px", color: "#5a7a9e", lineHeight: "1.5", marginBottom: "8px" }}>
                        {f.note || f.description || "Integrity event recorded."}
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          seekTo(f.tSec, f.id);
                        }}
                        style={{
                          display: "inline-flex", alignItems: "center", gap: "4px",
                          fontSize: "11px", fontWeight: "600", color: "#4a6a9e",
                          background: "none", border: "none", cursor: "pointer", padding: 0,
                          fontFamily: "monospace"
                        }}
                      >
                        ▸ Jump to {fmtTime(f.tSec)} in video
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* ─ Right: Score + Decision ─ */}
        <div className="review-right-panel" style={{
          borderLeft: "1px solid rgba(255,255,255,0.06)",
          display: "flex", flexDirection: "column", gap: "16px",
          padding: "24px 20px 24px 20px",
          backgroundColor: "#070e1b",
          overflow: "auto"
        }}>
          {/* Score card */}
          <div style={{ backgroundColor: "#0a1628", border: "1px solid rgba(255,255,255,0.07)", borderRadius: "14px", padding: "20px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px" }}>
              <h2 style={{ fontSize: "13px", fontWeight: "700", color: "#e8eefb", margin: 0 }}>Score</h2>
              <span style={{
                fontSize: "10px", fontFamily: "monospace", fontWeight: "700",
                color: "#2F6BFF", backgroundColor: "rgba(47,107,255,0.1)",
                border: "1px solid rgba(47,107,255,0.2)",
                padding: "3px 10px", borderRadius: "6px", textTransform: "uppercase"
              }}>
                Admin only
              </span>
            </div>

            {!score ? (
              <div style={{ color: "#3d5470", fontSize: "12px", fontFamily: "monospace", textAlign: "center", padding: "20px 0" }}>Loading…</div>
            ) : (
              <>
                <div style={{ fontSize: "42px", fontWeight: "800", color: "#ffffff", fontFamily: "monospace", lineHeight: 1.1, marginBottom: "4px" }}>
                  {score.total}
                  <span style={{ fontSize: "18px", color: "#3d5470", fontWeight: "500" }}> / {score.maxTotal}</span>
                </div>
                <div style={{ height: "4px", backgroundColor: "rgba(255,255,255,0.06)", borderRadius: "2px", marginBottom: "16px", overflow: "hidden" }}>
                  <div style={{ height: "100%", borderRadius: "2px", backgroundColor: "#2F6BFF", width: `${Math.round((score.total / score.maxTotal) * 100)}%` }} />
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {score.sections?.map(s => (
                    <div key={s.name} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "12.5px" }}>
                      <span style={{ color: "#6a8ab0" }}>{s.name}</span>
                      <span style={{ fontFamily: "monospace", fontWeight: "700", color: "#c5d8ef" }}>{s.score}/{s.max}</span>
                    </div>
                  ))}
                </div>
                {(() => {
                  const finalLvl = score.level || attempt.level;
                  const showLvl = ["L1", "L2", "L3", "L4", "L5"].includes(finalLvl);
                  return (
                    <>
                      <div style={{
                        marginTop: "16px", paddingTop: "14px", borderTop: "1px solid rgba(255,255,255,0.06)",
                        fontSize: "12px", color: "#4a6a9e", display: "flex", alignItems: "center", justifyContent: "space-between"
                      }}>
                        <span>Assigned Level</span>
                        {showLvl ? (
                          <span className={`a2-pill a2-lvl-${finalLvl}`} style={{ fontFamily: "monospace", fontWeight: "700" }}>
                            {finalLvl}
                          </span>
                        ) : (
                          <span style={{ fontFamily: "monospace", fontWeight: "700", color: "#7a93ba" }}>
                            NA
                          </span>
                        )}
                      </div>
                      <div style={{
                        marginTop: "10px",
                        paddingTop: "0",
                        borderTop: "none",
                        fontSize: "12px", color: "#4a6a9e", display: "flex", alignItems: "center", justifyContent: "space-between"
                      }}>
                        <span>Auto result</span>
                        <ResultPill result={decisionView.autoResultCode} />
                      </div>
                    </>
                  );
                })()}
              </>
            )}
          </div>

          {/* Flags summary */}
          {flags?.items && (
            <div style={{ backgroundColor: "#0a1628", border: "1px solid rgba(255,255,255,0.07)", borderRadius: "14px", padding: "18px" }}>
              <h2 style={{ fontSize: "13px", fontWeight: "700", color: "#e8eefb", margin: "0 0 12px" }}>Violations Summary</h2>
              {[...new Map(flags.items.map(f => [f.type, f])).values()].map(f => {
                const count = flags.items.filter(x => x.type === f.type).length;
                const sev = getSeverityColor(f.severity);
                return (
                  <div key={f.type} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 0", borderBottom: "1px solid rgba(255,255,255,0.04)", fontSize: "12.5px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "7px" }}>
                      <span style={{ width: "6px", height: "6px", borderRadius: "50%", backgroundColor: sev.dot, flexShrink: 0 }} />
                      <span style={{ color: "#8A99AE", textTransform: "capitalize" }}>{f.type?.replace(/_/g, " ")}</span>
                    </div>
                    <span style={{ fontFamily: "monospace", fontWeight: "700", color: sev.text }}>{count}</span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Decision */}
          <div style={{ backgroundColor: "#0a1628", border: "1px solid rgba(255,255,255,0.07)", borderRadius: "14px", padding: "18px" }}>
            <h2 style={{ fontSize: "13px", fontWeight: "700", color: "#e8eefb", margin: "0 0 12px" }}>Decision</h2>
            {decisionView.decisionMode === "TERMINATED" ? (
              <div style={{
                padding: "16px",
                backgroundColor: "rgba(239, 68, 68, 0.12)",
                border: "1px solid rgba(239, 68, 68, 0.3)",
                borderRadius: "10px",
                color: "#f87171",
                display: "flex",
                flexDirection: "column",
                gap: "8px"
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: "700", fontSize: "14px" }}>
                  <span style={{ fontSize: "16px" }}>✕</span>
                  <span>Terminated</span>
                </div>
                <div style={{ fontSize: "12.5px", color: "#fca5a5", lineHeight: "1.5" }}>
                  This exam attempt was terminated due to proctoring violations or early exit.
                </div>
              </div>
            ) : decisionView.decisionMode === "REJECTED" ? (
              <div style={{
                padding: "16px",
                backgroundColor: "rgba(239, 68, 68, 0.12)",
                border: "1px solid rgba(239, 68, 68, 0.3)",
                borderRadius: "10px",
                color: "#f87171",
                display: "flex",
                flexDirection: "column",
                gap: "8px"
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: "700", fontSize: "14px" }}>
                  <span style={{ fontSize: "16px" }}>✕</span>
                  <span>Rejected</span>
                </div>
                <div style={{ fontSize: "12.5px", color: "#fca5a5", lineHeight: "1.5" }}>
                  <strong>Rejection Reason:</strong> {attempt.rejectionReason || "No reason specified"}
                </div>
                {(attempt.publishedAt || attempt.reviewedDate) && (
                  <div style={{ fontSize: "11px", color: "#ef4444", opacity: 0.85, fontFamily: "monospace", marginTop: "4px" }}>
                    Reviewed on: {new Date(attempt.publishedAt || attempt.reviewedDate).toLocaleString()}
                  </div>
                )}
              </div>
            ) : decisionView.decisionMode === "FAILED" ? (
              <div style={{
                padding: "16px",
                backgroundColor: "rgba(239, 68, 68, 0.12)",
                border: "1px solid rgba(239, 68, 68, 0.3)",
                borderRadius: "10px",
                color: "#f87171",
                display: "flex",
                flexDirection: "column",
                gap: "8px"
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: "700", fontSize: "14px" }}>
                  <span style={{ fontSize: "16px" }}>✕</span>
                  <span>Failed</span>
                </div>
                <div style={{ fontSize: "12.5px", color: "#fca5a5", lineHeight: "1.5" }}>
                  This exam attempt did not meet the passing threshold.
                </div>
                {(attempt.publishedAt || attempt.reviewedDate) && (
                  <div style={{ fontSize: "11px", color: "#ef4444", opacity: 0.85, fontFamily: "monospace", marginTop: "4px" }}>
                    Reviewed on: {new Date(attempt.publishedAt || attempt.reviewedDate).toLocaleString()}
                  </div>
                )}
              </div>
            ) : decisionView.decisionMode === "ACCEPTED" ? (
              <div style={{
                padding: "16px",
                backgroundColor: "rgba(22, 163, 74, 0.12)",
                border: "1px solid rgba(22, 163, 74, 0.3)",
                borderRadius: "10px",
                color: "#4ade80",
                display: "flex",
                flexDirection: "column",
                gap: "8px"
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: "700", fontSize: "14px" }}>
                  <span style={{ fontSize: "16px" }}>✓</span>
                  <span>Accepted</span>
                </div>
                {(attempt.publishedAt || attempt.reviewedDate) && (
                  <div style={{ fontSize: "11px", color: "#22c55e", opacity: 0.85, fontFamily: "monospace", marginTop: "4px" }}>
                    Reviewed on: {new Date(attempt.publishedAt || attempt.reviewedDate).toLocaleString()}
                  </div>
                )}
              </div>
            ) : (
              <>
                <p style={{ fontSize: "12px", color: "#4a6a9e", lineHeight: "1.6", margin: "0 0 16px" }}>
                  Accept the auto result, or reject the result if the proctoring integrity was breached.
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  <button
                    disabled={!!decision.done}
                    onClick={() => setDecision(d => ({ ...d, open: "confirm" }))}
                    style={{
                      padding: "11px", borderRadius: "10px",
                      background: decision.done ? "rgba(255,255,255,0.04)" : "linear-gradient(135deg, #2F6BFF, #1D4ED8)",
                      border: "none", color: decision.done ? "#3d5470" : "#ffffff",
                      fontWeight: "700", fontSize: "13px", cursor: decision.done ? "not-allowed" : "pointer",
                      transition: "all 0.18s ease",
                      boxShadow: decision.done ? "none" : "0 4px 14px rgba(47,107,255,0.35)"
                    }}
                  >
                    Accept Result
                  </button>
                  <button
                    disabled={!!decision.done}
                    onClick={() => setDecision(d => ({ ...d, open: "reject" }))}
                    style={{
                      padding: "11px", borderRadius: "10px",
                      background: decision.done ? "rgba(255,255,255,0.04)" : "linear-gradient(135deg, #EF4444, #B91C1C)",
                      border: "none", color: decision.done ? "#3d5470" : "#ffffff",
                      fontWeight: "700", fontSize: "13px", cursor: decision.done ? "not-allowed" : "pointer",
                      transition: "all 0.18s ease",
                      boxShadow: decision.done ? "none" : "0 4px 14px rgba(239,68,68,0.35)"
                    }}
                  >
                    Reject Result
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ── Decision Modal ── */}
      {decision.open && (
        <div
          onClick={() => setDecision(d => ({ ...d, open: null, note: "" }))}
          style={{
            position: "fixed", inset: 0, zIndex: 9999,
            backgroundColor: "rgba(4,10,22,0.88)", backdropFilter: "blur(8px)",
            display: "flex", alignItems: "center", justifyContent: "center", padding: "24px"
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              backgroundColor: "#0c1e38", border: "1px solid rgba(255,255,255,0.1)",
              borderRadius: "18px", padding: "32px", maxWidth: "460px", width: "100%",
              boxShadow: "0 30px 60px -10px rgba(0,0,0,0.6)"
            }}
          >
            <h3 style={{ fontSize: "18px", fontWeight: "700", color: "#ffffff", margin: "0 0 10px", letterSpacing: "-0.2px" }}>
              {decision.open === "confirm" ? "Accept result for this attempt?" : "Reject result for this attempt?"}
            </h3>
            <p style={{ fontSize: "13px", color: "#6a8ab0", lineHeight: "1.6", margin: "0 0 20px" }}>
              {decision.open === "confirm" 
                ? "This accepts and finalises the result and writes it to the audit log." 
                : "This marks the candidate as FAILED. A rejection reason is mandatory."}
            </p>
            {decision.open === "reject" && (
              <textarea
                placeholder="Rejection reason (required)"
                value={decision.note}
                onChange={e => setDecision(d => ({ ...d, note: e.target.value }))}
                rows={3}
                style={{
                  width: "100%", padding: "12px 14px", borderRadius: "10px",
                  backgroundColor: "rgba(255,255,255,0.04)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  color: "#c5d8ef", fontSize: "13px", resize: "vertical",
                  outline: "none", boxSizing: "border-box", fontFamily: "inherit", lineHeight: "1.5",
                  marginBottom: "20px"
                }}
              />
            )}
            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
              <button
                onClick={() => setDecision(d => ({ ...d, open: null, note: "" }))}
                style={{
                  padding: "10px 20px", borderRadius: "10px",
                  backgroundColor: "transparent", border: "1px solid rgba(255,255,255,0.1)",
                  color: "#8A99AE", fontWeight: "600", fontSize: "13px", cursor: "pointer"
                }}
              >
                Cancel
              </button>
              <button
                disabled={decision.busy || (decision.open === "reject" && !decision.note.trim())}
                onClick={submitDecision}
                style={{
                  padding: "10px 24px", borderRadius: "10px", border: "none",
                  background: decision.open === "reject" ? "linear-gradient(135deg, #EF4444, #B91C1C)" : "linear-gradient(135deg, #2F6BFF, #1D4ED8)",
                  color: "#ffffff", fontWeight: "700", fontSize: "13px",
                  cursor: (decision.busy || (decision.open === "reject" && !decision.note.trim())) ? "not-allowed" : "pointer",
                  opacity: (decision.busy || (decision.open === "reject" && !decision.note.trim())) ? 0.6 : 1,
                  boxShadow: decision.open === "reject" ? "0 4px 14px rgba(239,68,68,0.3)" : "0 4px 14px rgba(47,107,255,0.3)"
                }}
              >
                {decision.busy ? "Saving…" : decision.open === "confirm" ? "Accept Result" : "Reject Result"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
