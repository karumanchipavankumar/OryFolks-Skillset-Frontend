import React from 'react';
import { ShieldAlert, Maximize } from 'lucide-react';
import { useIntegrity } from '../context/IntegrityContext';

export default function FullscreenDialog() {
  const { fullscreen, watermark, enterFullscreen } = useIntegrity();

  // If fullscreen is already active or not required, do not block the UI
  if (fullscreen || !watermark.fullscreenRequired) return null;

  return (
    <div 
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(7, 19, 36, 0.95)',
        backdropFilter: 'blur(6px)',
        padding: '24px'
      }}
    >
      <div 
        style={{
          backgroundColor: '#0b1c31',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          borderRadius: '16px',
          padding: '32px',
          maxWidth: '480px',
          width: '100%',
          textAlign: 'center',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)'
        }}
      >
        <div className="w-16 h-16 rounded-full bg-[#f59e0b]/10 text-[#f59e0b] flex items-center justify-center mx-auto mb-6">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h2 className="font-display font-bold text-2xl text-white mb-3">Fullscreen Required</h2>
        <p className="text-sm text-[#8fa9d0] leading-relaxed mb-8">
          To ensure the integrity of this examination, you are required to remain in fullscreen mode. 
          Leaving fullscreen blocks all actions and logs security alerts.
        </p>
        <button
          onClick={enterFullscreen}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            backgroundColor: '#2F6BFF',
            color: '#ffffff',
            fontWeight: 600,
            fontSize: '14px',
            padding: '14px 24px',
            borderRadius: '12px',
            border: 'none',
            cursor: 'pointer',
            boxShadow: '0 4px 14px rgba(47, 107, 255, 0.4)',
            transition: 'all 0.2s ease'
          }}
        >
          <Maximize style={{ width: '16px', height: '16px', color: '#ffffff' }} />
          <span style={{ color: '#ffffff', fontWeight: 600, fontSize: '14px' }}>Enter Fullscreen Mode</span>
        </button>
      </div>
    </div>
  );
}
