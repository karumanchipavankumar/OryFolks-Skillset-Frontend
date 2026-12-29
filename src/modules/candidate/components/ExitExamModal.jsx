import React from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, LogOut, X } from 'lucide-react';

export default function ExitExamModal({ isOpen, onConfirm, onCancel }) {
  if (!isOpen) return null;

  return createPortal(
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 99999999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(6, 18, 34, 0.88)',
        backdropFilter: 'blur(8px)',
        padding: '20px',
        userSelect: 'none'
      }}
    >
      <div
        style={{
          backgroundColor: '#0c1f3a',
          border: '1.5px solid rgba(224, 79, 79, 0.55)',
          borderRadius: '20px',
          padding: '0',
          maxWidth: '460px',
          width: '100%',
          boxShadow: '0 30px 60px -15px rgba(0, 0, 0, 0.65)',
          color: '#e8eefb',
          overflow: 'hidden',
          position: 'relative'
        }}
      >
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close exit dialog"
          style={{
            position: 'absolute',
            top: '16px',
            right: '16px',
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: '50%',
            color: '#8A99AE',
            cursor: 'pointer',
            width: '32px',
            height: '32px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <X style={{ width: '14px', height: '14px' }} />
        </button>

        <div style={{ padding: '32px 32px 24px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <div
            style={{
              width: '52px',
              height: '52px',
              borderRadius: '14px',
              backgroundColor: 'rgba(224, 79, 79, 0.14)',
              border: '1px solid rgba(224, 79, 79, 0.35)',
              color: '#ff7b7b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '18px'
            }}
          >
            <AlertTriangle style={{ width: '24px', height: '24px' }} />
          </div>

          <h3
            style={{
              fontFamily: "'Sora', sans-serif",
              fontSize: '21px',
              fontWeight: '700',
              color: '#ffffff',
              margin: '0 0 8px 0',
              letterSpacing: '-0.3px'
            }}
          >
            Exit Exam Midway?
          </h3>
          <p
            style={{
              fontSize: '13.5px',
              color: '#b9c9e2',
              lineHeight: '1.6',
              margin: 0
            }}
          >
            Exiting the exam now will <strong style={{ color: '#ff9b9b' }}>terminate your exam immediately</strong>.
            Your session will be locked, and you will not be able to reopen or resume this saved attempt.
          </p>
        </div>

        <div style={{ padding: '20px 32px 28px', display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
          <button
            type="button"
            onClick={onCancel}
            style={{
              flex: 1,
              padding: '12px 18px',
              borderRadius: '12px',
              border: '1px solid rgba(255,255,255,0.15)',
              backgroundColor: 'transparent',
              color: '#dbe6f7',
              fontWeight: '600',
              fontSize: '13.5px',
              cursor: 'pointer'
            }}
          >
            Continue Exam
          </button>
          <button
            type="button"
            onClick={onConfirm}
            style={{
              flex: 1.3,
              padding: '12px 20px',
              borderRadius: '9999px',
              border: '1px solid #f87171',
              background: '#E04F4F',
              color: '#ffffff',
              fontWeight: '800',
              fontSize: '13.5px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              boxShadow: '0 4px 16px rgba(224, 79, 79, 0.35)'
            }}
          >
            <LogOut style={{ width: '15px', height: '15px' }} />
            <span>Exit &amp; Terminate</span>
          </button>
        </div>
      </div>
    </div>,
    document.fullscreenElement || document.body
  );
}

