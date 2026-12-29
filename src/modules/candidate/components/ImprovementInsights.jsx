import React, { useState, useEffect, useCallback } from 'react';
import {
  TrendingUp,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Target,
  Layers,
  Info,
  ShieldCheck,
  BookOpenCheck,
  RotateCcw
} from 'lucide-react';
import { candidateService } from '../services/api';

const STATUS_CONFIG = {
  STRONG: { label: 'Strong', color: '#0E9F6E', bg: '#E7F7F0' },
  DEVELOPING: { label: 'Developing', color: '#B7791F', bg: '#FEF6E0' },
  NEEDS_PRACTICE: { label: 'Needs practice', color: '#D9622B', bg: '#FDEEE4' },
  PRIORITY: { label: 'Needs improvement', color: '#D93C3C', bg: '#FDECEC' }
};

const PRIORITY_CONFIG = {
  HIGH: { label: 'High priority', color: '#D93C3C', bg: '#FDECEC' },
  MEDIUM: { label: 'Medium priority', color: '#D9622B', bg: '#FDEEE4' },
  LOW: { label: 'Low priority', color: '#B7791F', bg: '#FEF6E0' }
};

const CARD_STYLE = {
  backgroundColor: '#ffffff',
  border: '1px solid #E4EAF2',
  borderRadius: '16px',
  padding: '24px'
};

const SECTION_HEADER_STYLE = {
  fontSize: '11px',
  fontFamily: 'monospace',
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.8px',
  color: '#5C6B82'
};

const DIFF_LABELS = {
  EASY: 'Easy',
  MEDIUM: 'Medium',
  HARD: 'Hard'
};

function Pill({ color, bg, children }) {
  return (
    <span
      style={{
        background: bg,
        color: color,
        fontSize: '11.5px',
        fontWeight: 700,
        padding: '4px 10px',
        borderRadius: '999px',
        whiteSpace: 'nowrap'
      }}
    >
      {children}
    </span>
  );
}

function SectionHeading({ icon: Icon, children, color = '#2F6BFF' }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
      <Icon style={{ width: 18, height: 18, color }} />
      <span style={SECTION_HEADER_STYLE}>{children}</span>
    </div>
  );
}

function ProgressBar({ value, color, label }) {
  return (
    <div
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      style={{
        height: '8px',
        background: '#EEF2F7',
        borderRadius: '999px',
        overflow: 'hidden'
      }}
    >
      <div
        style={{
          width: `${Math.max(value, 2)}%`,
          height: '100%',
          background: color,
          borderRadius: '999px',
          transition: 'width 0.6s ease'
        }}
      />
    </div>
  );
}

function formatDifficulty(diffList) {
  if (!diffList || diffList.length === 0) return '';
  return diffList
    .map((d) => `${DIFF_LABELS[d.level] || d.level} ${d.correct}/${d.total}`)
    .join(' · ');
}

function EvidenceBadge({ confidence }) {
  if (confidence === 'INSUFFICIENT') {
    return <Pill color="#5C6B82" bg="#F1F4F9">Limited data</Pill>;
  }
  if (confidence === 'PRELIMINARY') {
    return <Pill color="#5C6B82" bg="#F1F4F9">Limited evidence</Pill>;
  }
  return null;
}

function formatAccuracySubtext(t) {
  const acc = Number.isInteger(t.accuracyPercent)
    ? t.accuracyPercent
    : t.accuracyPercent?.toFixed(1);
  return `${t.correct} of ${t.totalQuestions} correct · ${acc}% accuracy${
    t.unanswered > 0 ? ` · ${t.unanswered} unanswered` : ''
  }`;
}

function FocusConceptChips({ items }) {
  if (!items || items.length === 0) return null;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '10px' }}>
      {items.map((c) => (
        <span
          key={c}
          style={{
            background: '#EEF3FF',
            color: '#2F6BFF',
            fontSize: '12px',
            fontWeight: 600,
            padding: '4px 10px',
            borderRadius: '8px'
          }}
        >
          {c}
        </span>
      ))}
    </div>
  );
}

function ImprovementAreaCard({ t }) {
  const prio = PRIORITY_CONFIG[t.priority] || PRIORITY_CONFIG.LOW;
  const diffStr = formatDifficulty(t.difficulty);

  return (
    <div
      style={{
        padding: '16px',
        border: '1px solid #E4EAF2',
        borderLeft: `4px solid ${prio.color}`,
        borderRadius: '12px'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <b style={{ color: '#0E1B2E', fontSize: '15px' }}>{t.topic}</b>
          <Pill color={prio.color} bg={prio.bg}>
            {prio.label}
          </Pill>
          <EvidenceBadge confidence={t.confidence} />
        </div>
        <span
          title="Marks-weighted score"
          style={{ fontFamily: 'monospace', fontWeight: 700, color: prio.color }}
        >
          {t.scorePercent}%
        </span>
      </div>

      <p style={{ margin: '8px 0 0', fontSize: '13.5px', color: '#33425A', lineHeight: 1.55 }}>
        {t.aiReason || t.message}
      </p>

      <div style={{ fontSize: '12px', color: '#5C6B82', marginTop: '6px' }}>
        {formatAccuracySubtext(t)}
        {diffStr ? ` · ${diffStr}` : ''}
      </div>

      <FocusConceptChips items={t.focusConcepts} />

      {t.nextStep && (
        <p style={{ margin: '10px 0 0', fontSize: '13px', color: '#0E1B2E' }}>
          <b>Next step:</b> {t.nextStep}
        </p>
      )}
    </div>
  );
}

function TopicPerformanceRow({ t }) {
  const status = STATUS_CONFIG[t.status] || STATUS_CONFIG.DEVELOPING;

  return (
    <div style={{ padding: '14px 0', borderTop: '1px solid #EEF2F7' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <b style={{ color: '#0E1B2E', fontSize: '14.5px' }}>{t.topic}</b>
          <Pill color={status.color} bg={status.bg}>
            {status.label}
          </Pill>
          <EvidenceBadge confidence={t.confidence} />
        </div>
        <span
          title="Marks-weighted score"
          style={{ fontFamily: 'monospace', fontWeight: 700, color: status.color, fontSize: '15px' }}
        >
          {t.scorePercent}%
        </span>
      </div>

      <div style={{ margin: '10px 0 6px' }}>
        <ProgressBar value={t.scorePercent} color={status.color} label={`${t.topic} accuracy`} />
      </div>

      <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', fontSize: '12.5px', color: '#5C6B82' }}>
        <span>{formatAccuracySubtext(t)}</span>
        <span>· {t.totalQuestions} question{t.totalQuestions === 1 ? '' : 's'} tested</span>
      </div>
    </div>
  );
}

export default function ImprovementInsights({ attemptId }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const loadData = useCallback(async () => {
    if (!attemptId) return;
    setLoading(true);
    setError(false);
    try {
      const res = await candidateService.getImprovementInsights(attemptId);
      const resData = res?.data?.data || res?.data || res;
      setData(resData);
    } catch (err) {
      console.error('Improvement insights unavailable:', err);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [attemptId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading) {
    return (
      <div style={{ ...CARD_STYLE, minHeight: '160px' }} aria-busy="true" aria-live="polite">
        <div style={{ width: '220px', height: '14px', background: '#EEF2F7', borderRadius: '6px' }} />
        <div style={{ width: '100%', height: '10px', background: '#F4F7FB', borderRadius: '6px', marginTop: '24px' }} />
        <div style={{ width: '80%', height: '10px', background: '#F4F7FB', borderRadius: '6px', marginTop: '14px' }} />
        <div style={{ fontSize: '12px', color: '#5C6B82', marginTop: '18px' }}>
          Preparing your personalised feedback…
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        style={{
          ...CARD_STYLE,
          display: 'flex',
          gap: '12px',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap'
        }}
      >
        <div>
          <b style={{ color: '#0E1B2E', fontSize: '14.5px' }}>Your improvement report could not be loaded</b>
          <p style={{ margin: '4px 0 0', color: '#5C6B82', fontSize: '13px' }}>
            Your official result above is not affected.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          style={{
            background: '#2F6BFF',
            color: '#fff',
            border: 0,
            borderRadius: '10px',
            padding: '10px 18px',
            fontWeight: 700,
            fontSize: '13px',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          <RotateCcw style={{ width: 14, height: 14 }} />
          Try again
        </button>
      </div>
    );
  }

  if (!data || !data.available) {
    return null;
  }

  const topics = data.topics || [];
  const recommendations = data.recommendations || [];
  const sections = data.sections || [];

  const strongTopics = topics.filter(
    (t) => t.status === 'STRONG' && t.priority === 'NONE' && t.confidence !== 'INSUFFICIENT'
  );
  const improvementTopics = topics.filter((t) => t.priority !== 'NONE');

  const overallScore = data.overallScorePercent || 0;
  const overallColor =
    overallScore >= 80 ? '#0E9F6E' : overallScore >= 60 ? '#B7791F' : '#D9622B';

  const hasMultipleSections = sections.length > 1;

  return (
    <section
      aria-labelledby="improvement-heading"
      style={{ display: 'flex', flexDirection: 'column', gap: '24px', width: '100%', maxWidth: '920px', margin: '0 auto' }}
    >
      {/* Block Header */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <span style={SECTION_HEADER_STYLE}>Personalised for you</span>
          {data.aiGenerated ? (
            <Pill color="#6B46C1" bg="#F1EBFD">
              <Sparkles style={{ width: 11, height: 11, display: 'inline', marginRight: 4, verticalAlign: '-1px' }} />
              AI-assisted feedback
            </Pill>
          ) : (
            <Pill color="#5C6B82" bg="#F1F4F9">
              Automatic analysis
            </Pill>
          )}
        </div>
        <h2 id="improvement-heading" style={{ margin: '6px 0 4px', fontSize: '24px', fontWeight: 800, color: '#0E1B2E' }}>
          Your Improvement Areas
        </h2>
        <p style={{ margin: 0, color: '#5C6B82', fontSize: '14px' }}>
          Based on the questions you answered incorrectly. This feedback is advisory and does not change your official level.
        </p>
      </div>

      {/* 1. Overall Performance Card */}
      <div style={{ ...CARD_STYLE, display: 'flex', gap: '24px', alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ textAlign: 'center', minWidth: '120px' }}>
          <div style={{ fontSize: '40px', fontWeight: 800, color: overallColor, lineHeight: 1 }}>
            {data.overallScorePercent}%
          </div>
          <div style={{ ...SECTION_HEADER_STYLE, marginTop: '6px' }}>Overall performance</div>
        </div>
        <div style={{ flex: 1, minWidth: '240px' }}>
          <p style={{ margin: 0, color: '#0E1B2E', fontSize: '14.5px', lineHeight: 1.6 }}>
            {data.overallSummary}
          </p>
          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginTop: '12px', fontSize: '12.5px', color: '#5C6B82' }}>
            <span>
              <b style={{ color: '#0E1B2E' }}>{data.totalCorrect}</b> of {data.totalQuestions} correct
            </span>
            <span>
              <b style={{ color: '#0E9F6E' }}>{strongTopics.length}</b> strong topic{strongTopics.length === 1 ? '' : 's'}
            </span>
            <span>
              <b style={{ color: improvementTopics.length ? '#D9622B' : '#0E9F6E' }}>{improvementTopics.length}</b> to improve
            </span>
          </div>
        </div>
      </div>

      {/* 2. Strength Areas */}
      <div style={CARD_STYLE}>
        <SectionHeading icon={ShieldCheck} color="#0E9F6E">Strength areas</SectionHeading>
        {strongTopics.length === 0 ? (
          <p style={{ margin: 0, color: '#5C6B82', fontSize: '13.5px' }}>
            No topic reached the strong level in this exam yet. Follow the plan below to build your first strengths.
          </p>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {strongTopics.map((t) => (
              <span
                key={t.topic}
                style={{
                  background: '#E7F7F0',
                  color: '#0B7A56',
                  fontWeight: 700,
                  fontSize: '13px',
                  padding: '7px 12px',
                  borderRadius: '10px'
                }}
              >
                {t.topic} · {t.scorePercent}%
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 3. Areas Requiring Improvement */}
      <div style={CARD_STYLE}>
        <SectionHeading icon={AlertTriangle} color="#D9622B">Areas requiring improvement</SectionHeading>
        {improvementTopics.length === 0 ? (
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center', background: '#E7F7F0', borderRadius: '12px', padding: '14px' }}>
            <Sparkles style={{ color: '#0E9F6E', flexShrink: 0 }} />
            <span style={{ color: '#0E1B2E', fontSize: '14px', fontWeight: 600 }}>
              No weak topics found. You did well in every topic, keep practising to stay sharp.
            </span>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {improvementTopics.map((t) => (
              <ImprovementAreaCard key={t.topic} t={t} />
            ))}
          </div>
        )}
      </div>

      {/* 4. Topic-wise Performance */}
      <div style={CARD_STYLE}>
        <SectionHeading icon={TrendingUp} color="#2F6BFF">Topic-wise performance</SectionHeading>
        {topics.map((t) => (
          <TopicPerformanceRow key={t.topic} t={t} />
        ))}
        {topics.some((t) => t.confidence !== 'SUFFICIENT') && (
          <p style={{ margin: '14px 0 0', fontSize: '12px', color: '#5C6B82', lineHeight: 1.5 }}>
            Topics tested with fewer than 4 questions are marked “Limited evidence” or “Limited data”. They give an early signal, not a confirmed weakness.
          </p>
        )}
      </div>

      {/* 5. Recommended Areas to Focus On */}
      {recommendations.length > 0 && (
        <div style={CARD_STYLE}>
          <SectionHeading icon={Target} color="#2F6BFF">Recommended areas to focus on</SectionHeading>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {recommendations.map((rec) => {
              const prio = PRIORITY_CONFIG[rec.priority] || PRIORITY_CONFIG.LOW;
              return (
                <div
                  key={rec.rank + rec.topic}
                  style={{
                    display: 'flex',
                    gap: '14px',
                    padding: '14px',
                    border: '1px solid #E4EAF2',
                    borderLeft: `4px solid ${prio.color}`,
                    borderRadius: '12px'
                  }}
                >
                  <div
                    style={{
                      width: '30px',
                      height: '30px',
                      borderRadius: '50%',
                      background: prio.color,
                      color: '#fff',
                      fontWeight: 800,
                      fontSize: '13px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                  >
                    {rec.rank}
                  </div>
                  <div style={{ flex: 1 }}>
                    <b style={{ color: '#0E1B2E', fontSize: '14.5px' }}>{rec.title}</b>
                    <p style={{ margin: '4px 0 8px', color: '#5C6B82', fontSize: '13px', lineHeight: 1.55 }}>
                      {rec.action}
                    </p>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontSize: '12px',
                        color: '#2F6BFF',
                        fontWeight: 700
                      }}
                    >
                      <BookOpenCheck style={{ width: 14, height: 14 }} />
                      Suggested practice: {rec.practiceQuestions} questions
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 6. Section-wise Performance (Only when > 1 section) */}
      {hasMultipleSections && (
        <div style={CARD_STYLE}>
          <SectionHeading icon={Layers} color="#2F6BFF">Section-wise performance</SectionHeading>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {sections.map((s) => {
              const sColor = s.scorePercent >= 80 ? '#0E9F6E' : s.scorePercent >= 60 ? '#B7791F' : '#D9622B';
              return (
                <div key={s.name}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '13.5px' }}>
                    <b style={{ color: '#0E1B2E' }}>{s.name}</b>
                    <span style={{ fontFamily: 'monospace', fontWeight: 700, color: sColor }}>
                      {s.scorePercent}% · {s.correct}/{s.totalQuestions}
                    </span>
                  </div>
                  <ProgressBar value={s.scorePercent} color={sColor} label={`${s.name} score`} />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Uncategorized Questions Note */}
      {data.uncategorizedQuestions > 0 && (
        <div style={{ display: 'flex', gap: '8px', color: '#5C6B82', fontSize: '12.5px' }}>
          <Info style={{ width: 15, height: 15, flexShrink: 0, marginTop: 2 }} />
          <span>
            {data.uncategorizedQuestions} question(s) in this exam have no topic tag and are grouped under “Uncategorized”.
          </span>
        </div>
      )}
    </section>
  );
}
