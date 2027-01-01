import React, { useState, useEffect } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { Award, Clock, Eye, Calendar, ShieldAlert, FileText, CheckCircle2, TrendingUp } from 'lucide-react';
import { candidateService } from '../services/api';

/**
 * Parse a backend LocalDateTime string as UTC.
 * The backend stores/returns UTC times but may omit the 'Z' suffix.
 * Without the 'Z', JavaScript interprets the string as *local* time,
 * causing an offset equal to the user's UTC offset (e.g. +5:30 in IST).
 */
function parseUTCDate(dateStr) {
  if (!dateStr) return null;
  const str = String(dateStr);
  // If already has timezone indicator (Z, +, -) treat as-is
  if (/[Z+\-]\d*$/.test(str.trim()) || str.endsWith('Z')) {
    return new Date(str);
  }
  // Append Z to force UTC interpretation
  return new Date(str + 'Z');
}

export default function CandidateResults() {
  const navigate = useNavigate();
  const { searchQuery = '' } = useOutletContext() || {};
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const attemptsRes = await candidateService.getMyAttempts();
        setAttempts(Array.isArray(attemptsRes?.data) ? attemptsRes.data : []);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const getTierColor = (lvl) => {
    const colors = {
      L1: '#0E9F6E', L2: '#57B85A', L3: '#E0A500', L4: '#EA7A3B', L5: '#E04F4F'
    };
    return colors[lvl] || '#6b7a92';
  };

  const getLevelTitle = (lvl) => {
    const titles = { L1: 'Expert', L2: 'Advanced', L3: 'Intermediate', L4: 'Beginner', L5: 'Needs Training' };
    return titles[lvl] || 'Intermediate';
  };

  const getUniqueBadges = (list) => {
    const seen = new Set();
    return list.filter(a => {
      if (a.resultStatus === 'PASSED' && a.resultPublishStatus === 'PUBLISHED' && a.assignedLevel) {
        const key = `${a.stack?.toLowerCase()}-${a.assignedLevel?.toLowerCase()}`;
        if (!seen.has(key)) { seen.add(key); return true; }
      }
      return false;
    });
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '128px 0', gap: '12px', color: '#5c6b82' }}>
        <div style={{ width: '32px', height: '32px', borderRadius: '50%', border: '3px solid #e4eaf2', borderTopColor: '#2F6BFF', animation: 'spin 0.75s linear infinite' }} />
        <span style={{ fontSize: '12px', fontFamily: 'monospace', fontWeight: '600' }}>Loading results history...</span>
      </div>
    );
  }

  const passedCount = getUniqueBadges(attempts).length;
  const underReviewCount = attempts.filter(a => a.resultPublishStatus !== 'PUBLISHED').length;

  // Sort attempts descending by date (most recent first)
  const sorted = [...attempts].sort((a, b) => {
    const tA = (parseUTCDate(a.submittedAt || a.createdAt || a.startTime || a.date) || new Date(0)).getTime();
    const tB = (parseUTCDate(b.submittedAt || b.createdAt || b.startTime || b.date) || new Date(0)).getTime();
    return tB - tA;
  });

  const filtered = sorted.filter(a =>
    !searchQuery ||
    a.examTitle?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    a.stack?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getStatusChip = (attempt) => {
    const isPublished = attempt.resultPublishStatus === 'PUBLISHED';
    const isInProgress = attempt.resultStatus === 'IN_PROGRESS' || !attempt.submittedAt;

    if (attempt.resultStatus === 'TERMINATED') {
      return (
        <span className="results-status-chip" style={{ color: '#bb2e2e', backgroundColor: '#fde8e8', borderColor: '#f8b4b4' }}>
          <ShieldAlert className="results-chip-icon" />
          <span>Terminated</span>
        </span>
      );
    }
    if (isInProgress) {
      return (
        <span className="results-status-chip" style={{ color: '#2F6BFF', backgroundColor: 'rgba(47,107,255,0.08)', borderColor: 'rgba(47,107,255,0.2)' }}>
          <span>Active</span>
        </span>
      );
    }
    if (!isPublished) {
      return (
        <span className="results-status-chip" style={{ color: '#9c7400', backgroundColor: '#fdf3da', borderColor: '#f5e2b3' }}>
          <Clock className="results-chip-icon" />
          <span>Pending</span>
        </span>
      );
    }
    const color = attempt.resultStatus === 'PASSED' ? { text: '#0a7a52', bg: '#e7f7f0', border: '#c3ebd7' } :
      { text: '#bb2e2e', bg: '#fde8e8', border: '#f8b4b4' };
    return (
      <span className="results-status-chip" style={{ color: color.text, backgroundColor: color.bg, borderColor: color.border }}>
        {attempt.resultStatus === 'PASSED' && <CheckCircle2 className="results-chip-icon" />}
        <span>{attempt.resultStatus?.replace('_', ' ')}</span>
      </span>
    );
  };

  const getLevelBadge = (attempt) => {
    const isPublished = attempt.resultPublishStatus === 'PUBLISHED';
    const isInProgress = attempt.resultStatus === 'IN_PROGRESS' || !attempt.submittedAt;

    if (
      isInProgress ||
      attempt.resultStatus === 'TERMINATED'
    ) {
      return <span className="results-dash">—</span>;
    }
    if (!isPublished) return (
      <span className="results-under-review">Under Review</span>
    );
    if (!attempt.assignedLevel || !['L1', 'L2', 'L3', 'L4', 'L5'].includes(attempt.assignedLevel)) {
      return <span className="results-dash">—</span>;
    }
    const color = getTierColor(attempt.assignedLevel);
    return (
      <span className="results-level-pill" style={{ backgroundColor: color + '18', borderColor: color + '40', color }}>
        <span className="results-level-code">{attempt.assignedLevel}</span>
        <span className="results-level-title">{attempt.assignedLevelTitle || getLevelTitle(attempt.assignedLevel)}</span>
      </span>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '28px', maxWidth: '1200px', margin: '0 auto' }}>

      {/* ── Page Header ── */}
      <div>
        <span style={{
          display: 'inline-block',
          fontFamily: 'monospace', fontSize: '10px', fontWeight: '700',
          textTransform: 'uppercase', letterSpacing: '1.5px',
          color: '#2F6BFF', backgroundColor: 'rgba(47,107,255,0.08)',
          padding: '4px 12px', borderRadius: '999px',
          border: '1px solid rgba(47,107,255,0.18)',
          marginBottom: '12px'
        }}>
          Credentials &amp; History
        </span>
        <h1 style={{ fontSize: '28px', fontWeight: '800', color: '#0E1B2E', margin: '0 0 6px', letterSpacing: '-0.5px' }}>
          My Results
        </h1>
        <p style={{ fontSize: '13.5px', color: '#5C6B82', margin: 0, lineHeight: '1.6' }}>
          Review your earned certification levels and exam attempt history.
        </p>
      </div>

      {/* ── Stats Cards ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
        {[
          {
            icon: <FileText style={{ width: '18px', height: '18px' }} />,
            value: attempts.length, label: 'Total Attempts',
            accent: '#2F6BFF', bg: 'rgba(47,107,255,0.06)', border: 'rgba(47,107,255,0.12)'
          },
          {
            icon: <Award style={{ width: '18px', height: '18px' }} />,
            value: passedCount, label: 'Badges Earned',
            accent: '#0E9F6E', bg: 'rgba(14,159,110,0.06)', border: 'rgba(14,159,110,0.12)'
          },
          {
            icon: <TrendingUp style={{ width: '18px', height: '18px' }} />,
            value: attempts.filter(a => ['L1', 'L2', 'L3', 'L4', 'L5'].includes(a.assignedLevel)).length, label: 'Levels Assigned',
            accent: '#57B85A', bg: 'rgba(87,184,90,0.06)', border: 'rgba(87,184,90,0.12)'
          },
          {
            icon: <Clock style={{ width: '18px', height: '18px' }} />,
            value: underReviewCount, label: 'Pending Review',
            accent: '#E0A500', bg: 'rgba(224,165,0,0.06)', border: 'rgba(224,165,0,0.12)'
          },
        ].map(({ icon, value, label, accent, bg, border }) => (
          <div key={label} style={{
            display: 'flex', alignItems: 'center', gap: '16px',
            padding: '20px 22px',
            backgroundColor: '#ffffff', border: '1px solid #E4EAF2',
            borderRadius: '16px', boxShadow: '0 1px 4px rgba(11,31,56,0.05)',
            position: 'relative', overflow: 'hidden'
          }}>
            {/* accent bar */}
            <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '4px', backgroundColor: accent, borderRadius: '16px 0 0 16px' }} />
            <div style={{
              width: '40px', height: '40px', borderRadius: '12px', flexShrink: 0,
              backgroundColor: bg, border: `1px solid ${border}`,
              color: accent, display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              {icon}
            </div>
            <div>
              <div style={{ fontSize: '26px', fontWeight: '800', color: '#0E1B2E', lineHeight: 1.1, fontFamily: 'monospace' }}>
                {value}
              </div>
              <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#5C6B82', textTransform: 'uppercase', letterSpacing: '0.5px', marginTop: '3px' }}>
                {label}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* ── Results Table ── */}
      <div className="results-table-card">
        <table className="results-table">
          <colgroup>
            <col className="results-col-cert" />
            <col className="results-col-date" />
            <col className="results-col-level" />
            <col className="results-col-status" />
            <col className="results-col-action" />
          </colgroup>
          <thead>
            <tr>
              <th className="results-head-cell">Certification</th>
              <th className="results-head-cell">Date</th>
              <th className="results-head-cell">Level</th>
              <th className="results-head-cell">Status</th>
              <th className="results-head-cell">Action</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length > 0 ? filtered.map((attempt, idx) => {
              const isInProgress = attempt.resultStatus === 'IN_PROGRESS' || !attempt.submittedAt;
              return (
                <tr
                  key={attempt.attemptId}
                  className={`results-table-row${idx < filtered.length - 1 ? ' has-border' : ''}`}
                >
                  {/* Certification */}
                  <td className="results-cell results-cell-cert">
                    <div className="results-cell-cert-inner">
                      <div className="results-cert-title">
                        {attempt.examTitle}
                      </div>
                      <span className="results-stack-badge">
                        {attempt.stack} Stack
                      </span>
                    </div>
                  </td>

                  {/* Date */}
                  <td className="results-cell results-cell-date">
                    {isInProgress ? (
                      <span className="results-in-progress">In Progress</span>
                    ) : (
                      <div className="results-cell-date-inner">
                        <Calendar className="results-date-icon" />
                        <span>{parseUTCDate(attempt.submittedAt)?.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) ?? '—'}</span>
                      </div>
                    )}
                  </td>

                  {/* Level */}
                  <td className="results-cell results-cell-level">
                    {getLevelBadge(attempt)}
                  </td>

                  {/* Status */}
                  <td className="results-cell results-cell-status">
                    {getStatusChip(attempt)}
                  </td>

                  {/* Action */}
                  <td className="results-cell results-cell-action">
                    <button
                      type="button"
                      className="results-view-btn"
                      onClick={() => navigate(`/candidate/result-view/${attempt.attemptId}`)}
                    >
                      <Eye className="results-view-icon" />
                      <span>View</span>
                    </button>
                  </td>
                </tr>
              );
            }) : (
              <tr>
                <td colSpan={5} className="results-empty-cell">
                  No certification attempts found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
