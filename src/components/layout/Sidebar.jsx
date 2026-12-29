import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  BookOpen,
  Award,
  HelpCircle,
  Users,
  Settings,
  ClipboardList,
  AlertTriangle,
  BookMarked,
  LogOut,
  X
} from 'lucide-react';
import { authService } from '../../modules/candidate/services/api';

export default function Sidebar({ user, onNavClose, isOpen = false, className = '' }) {
  const navigate = useNavigate();
  const location = useLocation();
  const role = user?.role || 'ROLE_CANDIDATE';

  const isActive = (path) => {
    return location.pathname === path;
  };

  const handleNav = (path) => {
    navigate(path);
    if (onNavClose) onNavClose();
  };

  const handleSignout = () => {
    const lmsUrl = import.meta.env.VITE_LMS_URL || 'http://localhost:5173';
    let targetDashboard = `${lmsUrl}/employee`;
    if (role === 'ROLE_ADMIN' || role === 'ADMIN') {
      targetDashboard = `${lmsUrl}/admin`;
    } else if (role === 'ROLE_MANAGER' || role === 'MANAGER') {
      targetDashboard = `${lmsUrl}/manager`;
    }
    window.location.href = targetDashboard;
  };

  return (
    <aside
      id="app-sidebar"
      className={`sidebar flex flex-col bg-gradient-to-b from-[#0B1F38] to-[#0a1a30] text-[#cdd9ea] p-5 w-[248px] shrink-0 ${isOpen ? 'is-open' : ''} ${className}`.trim()}
    >
      {/* Brand */}
      <div className="sb-brand flex items-center gap-[11px] pb-[18px] px-2">
        <img
          src="/Oryfolkslogo.png"
          alt="ORY SkillCert"
          className="w-9 h-9 object-contain rounded-lg"
        />
        <div className="min-w-0 flex-1">
          <b className="font-display text-white text-[15.5px] font-bold">SkillCert</b>
          <small className="text-[#7e93b4] text-[10.5px] block font-mono tracking-wider font-semibold">ORY</small>
        </div>
        {onNavClose && (
          <button
            type="button"
            onClick={onNavClose}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 rounded-lg text-[#8fa3c4] hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Navigations */}
      <div className="flex-1 overflow-y-auto mt-4">
        {role === 'ROLE_CANDIDATE' ? (
          <nav className="space-y-1">
            <div className="sb-section text-[#62789b] text-[10.5px] tracking-[1.4px] uppercase font-mono font-semibold mx-2.5 mb-2">Candidate Workspace</div>
            <button
              onClick={() => handleNav('/candidate')}
              className={`nav-item ${isActive('/candidate') ? 'active' : ''}`}
            >
              <LayoutDashboard />
              <span>Dashboard</span>
            </button>
            <button
              onClick={() => handleNav('/candidate/catalog')}
              className={`nav-item ${isActive('/candidate/catalog') ? 'active' : ''}`}
            >
              <BookOpen />
              <span>Exam catalogue</span>
            </button>
            <button
              onClick={() => handleNav('/candidate/results')}
              className={`nav-item ${isActive('/candidate/results') ? 'active' : ''}`}
            >
              <Award />
              <span>My results</span>
            </button>
            <button
              onClick={() => handleNav('/candidate/help')}
              className={`nav-item ${isActive('/candidate/help') ? 'active' : ''}`}
            >
              <HelpCircle />
              <span>Rules &amp; help</span>
            </button>
          </nav>
        ) : (
          <nav className="space-y-1">
            <div className="sb-section text-[#62789b] text-[10.5px] tracking-[1.4px] uppercase font-mono font-semibold mx-2.5 mb-2">Oversight</div>
            <button
              onClick={() => handleNav('/admin/dashboard')}
              className={`nav-item ${isActive('/admin/dashboard') || isActive('/admin') ? 'active' : ''}`}
            >
              <LayoutDashboard />
              <span>Dashboard</span>
            </button>
            <button
              onClick={() => handleNav('/admin/attempts')}
              className={`nav-item ${isActive('/admin/attempts') ? 'active' : ''}`}
            >
              <ClipboardList />
              <span>Attempts</span>
            </button>
            <button
              onClick={() => handleNav('/admin/review')}
              className={`nav-item ${isActive('/admin/review') ? 'active' : ''}`}
            >
              <AlertTriangle />
              <span>Review &amp; flags</span>
            </button>
            <div className="sb-section text-[#62789b] text-[10.5px] tracking-[1.4px] uppercase font-mono font-semibold mx-2.5 mt-5 mb-2">Configure</div>
            <button
              onClick={() => handleNav('/admin/candidates')}
              className={`nav-item ${isActive('/admin/candidates') ? 'active' : ''}`}
            >
              <Users />
              <span>Candidates</span>
            </button>
            <button
              onClick={() => handleNav('/admin/exams')}
              className={`nav-item ${isActive('/admin/exams') ? 'active' : ''}`}
            >
              <BookMarked />
              <span>Exams library</span>
            </button>
            <button
              onClick={() => handleNav('/admin/authoring')}
              className={`nav-item ${isActive('/admin/authoring') ? 'active' : ''}`}
            >
              <ClipboardList />
              <span>Exam authoring</span>
            </button>
            <button
              onClick={() => handleNav('/admin/questions')}
              className={`nav-item ${isActive('/admin/questions') ? 'active' : ''}`}
            >
              <BookOpen />
              <span>Question Bank</span>
            </button>
            <button
              onClick={() => handleNav('/admin/governance')}
              className={`nav-item ${isActive('/admin/governance') || isActive('/admin/settings') ? 'active' : ''}`}
            >
              <Settings />
              <span>Governance &amp; Settings</span>
            </button>
          </nav>
        )}
      </div>

      {/* Footer / Sign out */}
      <div className="sb-foot border-t border-[#ffffff14] pt-3 mt-auto">
        <button
          onClick={handleSignout}
          className="signout mt-1 text-[#8fa3c4] hover:text-white text-[12px] flex items-center gap-2 py-1.5 px-1.5 rounded-lg w-full transition-all"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign out</span>
        </button>
      </div>
    </aside>
  );
}
