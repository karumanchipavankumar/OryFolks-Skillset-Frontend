import React, { useState, useEffect } from 'react';
import { useNavigate, Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import CmdPalette from '../common/CmdPalette';
import CommandPalette from '../../modules/admin/components/CommandPalette';
import { authService } from '../../modules/candidate/services/api';
import AIQuestionGenerator from '../../modules/admin/components/AIQuestionGenerator';

export default function Layout({ title }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState(null);
  const [navOpen, setNavOpen] = useState(false);
  const [cmdPaletteOpen, setCmdPaletteOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [generatorConfig, setGeneratorConfig] = useState(null);

  const hideTopbar = location.pathname.includes('/instructions/') || location.pathname.includes('/check/');

  useEffect(() => {
    const handleOpenGenerator = (e) => {
      setGeneratorConfig(e.detail);
    };
    window.addEventListener('open-ai-generator', handleOpenGenerator);
    return () => window.removeEventListener('open-ai-generator', handleOpenGenerator);
  }, []);
  const hideSearch = 
    location.pathname.includes('/help') || 
    location.pathname.startsWith('/admin') || 
    hideTopbar;

  useEffect(() => {
    const token = localStorage.getItem('token');
    const currentUser = authService.getCurrentUser();
    const lmsUrl = import.meta.env.VITE_LMS_URL || 'http://localhost:5173';
    if (!token) {
      // No token at all — must go back to LMS to re-authenticate
      window.location.href = lmsUrl;
    } else if (!currentUser) {
      // Token exists but user object missing — try to reconstruct from token
      try {
        const parts = token.split('.');
        if (parts.length === 3) {
          const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
          const restoredUser = {
            fullName: payload.sub || 'User',
            role: payload.role || 'ROLE_CANDIDATE',
            username: payload.sub
          };
          localStorage.setItem('user', JSON.stringify(restoredUser));
          setUser(restoredUser);
        } else {
          window.location.href = lmsUrl;
        }
      } catch {
        window.location.href = lmsUrl;
      }
    } else {
      setUser(currentUser);
    }
  }, [navigate]);

  useEffect(() => {
    if (user?.role === 'ROLE_ADMIN') return;
    const handleGlobalKeys = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKeys);
    return () => window.removeEventListener('keydown', handleGlobalKeys);
  }, [user]);

  useEffect(() => {
    setNavOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!navOpen) return;
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        setNavOpen(false);
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [navOpen]);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(min-width: 1024px)');
    const handleViewportChange = (e) => {
      if (e.matches) setNavOpen(false);
    };
    mediaQuery.addEventListener('change', handleViewportChange);
    return () => mediaQuery.removeEventListener('change', handleViewportChange);
  }, []);

  if (!user) return null;

  return (
    <div className={`app min-h-screen transition-all duration-300 ${navOpen ? 'nav-open' : ''}`}>
      {/* Mobile Drawer Backdrop */}
      {navOpen && (
        <div
          className="scrim fixed inset-0 bg-[#0b1f38]/35 lg:hidden"
          onClick={() => setNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Navigation */}
      <Sidebar
        user={user}
        isOpen={navOpen}
        onNavClose={() => setNavOpen(false)}
      />

      {/* Main Content Area */}
      <div className="main flex flex-col min-w-0 bg-[#F4F7FC]">
        {!hideTopbar && (
          <Topbar
            user={user}
            title={title}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            hideSearch={hideSearch}
            navOpen={navOpen}
            onMenuToggle={() => setNavOpen((prev) => !prev)}
            onOpenCmdPalette={() => setCmdPaletteOpen(true)}
          />
        )}
        <main className="content p-[28px_30px_48px] max-w-[1280px] w-full mx-auto">
          <Outlet context={{ user, searchQuery }} />
        </main>
      </div>

      {/* Command Palette */}
      {user?.role === 'ROLE_ADMIN' ? (
        <CommandPalette />
      ) : (
        <CmdPalette
          show={cmdPaletteOpen}
          onClose={() => setCmdPaletteOpen(false)}
          role={user?.role}
        />
      )}

      {/* Global AI Question Generator */}
      {generatorConfig && (
        <AIQuestionGenerator
          examId={generatorConfig.examId}
          exams={generatorConfig.exams}
          allStacks={generatorConfig.allStacks}
          onClose={() => setGeneratorConfig(null)}
          onSaved={(count) => {
            setGeneratorConfig(null);
            window.dispatchEvent(new CustomEvent('ai-generator-saved', { detail: { count } }));
          }}
        />
      )}
    </div>
  );
}
