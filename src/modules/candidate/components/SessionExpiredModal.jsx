import React, { useEffect, useState } from 'react';
import { LogOut, AlertTriangle } from 'lucide-react';
import { redirectToLMS } from '../services/api';

export default function SessionExpiredModal({ isOpen, message }) {
  const [countdown, setCountdown] = useState(10);

  useEffect(() => {
    if (!isOpen) return;

    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          redirectToLMS(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 9999999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(6, 18, 34, 0.95)',
        backdropFilter: 'blur(8px)',
        padding: '24px',
        userSelect: 'none'
      }}
    >
      <div
        style={{
          backgroundColor: '#0c1f38',
          border: '2px solid rgba(239, 68, 68, 0.6)',
          borderRadius: '20px',
          padding: '36px 32px',
          maxWidth: '460px',
          width: '100%',
          textAlign: 'center',
          boxShadow: '0 30px 60px -15px rgba(0, 0, 0, 0.9)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center'
        }}
      >
        <div
          style={{
            width: '68px',
            height: '68px',
            borderRadius: '50%',
            backgroundColor: 'rgba(239, 68, 68, 0.15)',
            border: '2px solid #ef4444',
            color: '#ef4444',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '20px',
            boxShadow: '0 0 25px rgba(239, 68, 68, 0.35)'
          }}
        >
          <AlertTriangle className="w-9 h-9 text-red-500" />
        </div>

        <h3
          style={{
            fontFamily: "'Sora', sans-serif",
            fontSize: '22px',
            fontWeight: '700',
            color: '#ffffff',
            margin: '0 0 12px 0',
            letterSpacing: '-0.3px'
          }}
        >
          Session Expired
        </h3>

        <p
          style={{
            fontSize: '14px',
            color: '#cbd5e1',
            lineHeight: '1.6',
            margin: '0 0 16px 0',
            maxWidth: '380px'
          }}
        >
          {message || 'Your login session has expired. Your recent inputs and answers have been safely preserved on this device.'}
        </p>

        <div
          style={{
            backgroundColor: 'rgba(16, 185, 129, 0.1)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            color: '#34d399',
            padding: '10px 16px',
            borderRadius: '10px',
            fontSize: '13px',
            fontWeight: '600',
            marginBottom: '24px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <span>✓</span>
          <span>Your progress is preserved in local storage.</span>
        </div>

        <p
          style={{
            fontSize: '12.5px',
            color: '#94a3b8',
            marginBottom: '20px'
          }}
        >
          Redirecting to login in <span style={{ color: '#f59e0b', fontWeight: 'bold' }}>{countdown}</span> seconds...
        </p>

        <button
          type="button"
          onClick={() => redirectToLMS(true)}
          style={{
            width: '100%',
            padding: '14px 24px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
            border: '1px solid #f87171',
            color: '#ffffff',
            fontWeight: '700',
            fontSize: '14px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            boxShadow: '0 4px 15px rgba(239, 68, 68, 0.35)',
            transition: 'all 0.2s ease'
          }}
        >
          <LogOut className="w-4 h-4" />
          <span>Log In Again</span>
        </button>
      </div>
    </div>
  );
}
