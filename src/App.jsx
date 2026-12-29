import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/layout/Layout';

// Auth Pages
import SSOEntry from './pages/SSOEntry';

// Candidate Pages (Consolidated)
import CandidateDashboard from './modules/candidate/pages/Dashboard';
import CandidateCatalog from './modules/candidate/pages/Catalog';
import CandidateResults from './modules/candidate/pages/Results';
import CandidateHelp from './modules/candidate/pages/Help';
import CandidateInstructions from './modules/candidate/pages/Instructions';
import CandidateSystemCheck from './modules/candidate/pages/SystemCheck';
import ExamRunner from './modules/candidate/pages/ExamRunner';
import CandidateResultView from './modules/candidate/pages/ResultView';
import CandidateTerminatedView from './modules/candidate/pages/TerminatedView';

// Admin Pages (Consolidated)
import AdminDashboard from './modules/admin/pages/AdminDashboard';
import AdminAttempts from './modules/admin/pages/AttemptsPage';
import AdminReview from './modules/admin/pages/AttemptReviewPage';
import CandidatesPage from './modules/admin/pages/CandidatesPage';
import ExamsLibraryPage from './modules/admin/pages/ExamsLibraryPage';
import AuthoringPage from './modules/admin/pages/Authoringpage';
import QuestionBankPage from './modules/admin/pages/QuestionBankPage';
import GovernanceSettingsPage from './modules/admin/pages/Goveranancesettingspage';

// JWT Validation Helper
function isTokenValid(token) {
  if (!token) return false;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const payloadJson = atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'));
    const payload = JSON.parse(payloadJson);
    if (payload.exp && payload.exp * 1000 < Date.now()) {
      return false; // Token expired!
    }
    return true;
  } catch {
    return false;
  }
}

// Protected Route Component
function ProtectedRoute({ allowedRoles, children }) {
  const token = localStorage.getItem('token');
  const storedUser = localStorage.getItem('user');

  if (!token || !isTokenValid(token)) {
    // Clear stale or expired credentials
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('admin_token');

    // Redirect to LMS Login page
    const lmsUrl = import.meta.env.VITE_LMS_URL || 'http://localhost:5173';
    window.location.href = lmsUrl;
    return null;
  }

  let user = null;
  try {
    user = storedUser ? JSON.parse(storedUser) : null;
  } catch {
    user = null;
  }

  if (allowedRoles && allowedRoles.length > 0) {
    const userRole = user?.role;
    if (allowedRoles.includes('ROLE_ADMIN') && userRole !== 'ROLE_ADMIN') {
      // Non-admin trying to access admin route -> Redirect to candidate dashboard
      return <Navigate to="/candidate" replace />;
    }
  }

  return children;
}

export default function App() {
  return (
    <Router>
      <Routes>
        {/* Auth Route */}
        <Route path="/sso-entry" element={<SSOEntry />} />

        {/* Candidate Routes */}
        <Route
          path="/candidate"
          element={
            <ProtectedRoute>
              <Layout title="" />
            </ProtectedRoute>
          }
        >
          <Route index element={<CandidateDashboard />} />
          <Route path="catalog" element={<CandidateCatalog />} />
          <Route path="results" element={<CandidateResults />} />
          <Route path="help" element={<CandidateHelp />} />
          <Route path="instructions/:examId" element={<CandidateInstructions />} />
          <Route path="check/:examId" element={<CandidateSystemCheck />} />
          <Route path="result-view/:attemptId" element={<CandidateResultView />} />
          <Route path="terminated" element={<CandidateTerminatedView />} />
        </Route>

        {/* Proctored Exam Runner Overlay (No Sidebar/Topbar Shell) */}
        <Route
          path="/candidate/exam-runner/:attemptId"
          element={
            <ProtectedRoute>
              <ExamRunner />
            </ProtectedRoute>
          }
        />

        {/* Admin Routes */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['ROLE_ADMIN']}>
              <Layout title="Admin Panel" />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="attempts" element={<AdminAttempts />} />
          <Route path="attempts/:attemptId/review" element={<AdminReview />} />
          <Route path="review" element={<AdminAttempts />} />
          <Route path="candidates" element={<CandidatesPage />} />
          <Route path="exams" element={<ExamsLibraryPage />} />
          <Route path="authoring" element={<AuthoringPage />} />
          <Route path="questions" element={<QuestionBankPage />} />
          <Route path="governance" element={<GovernanceSettingsPage />} />
          <Route path="settings" element={<GovernanceSettingsPage />} />
        </Route>

        {/* Redirects */}
        <Route path="/" element={<Navigate to="/candidate" replace />} />
        <Route path="*" element={<Navigate to="/sso-entry" replace />} />
      </Routes>
    </Router>
  );
}

