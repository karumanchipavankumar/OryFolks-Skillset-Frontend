import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader } from 'lucide-react';
import api from '../modules/candidate/services/api';

export default function SSOEntry() {
  const navigate = useNavigate();
  const [loadingMsg, setLoadingMsg] = useState('Authenticating securely...');

  useEffect(() => {
    const processSSO = async () => {
      const urlParams = new URLSearchParams(window.location.search);
      const token = urlParams.get('token');
      const role = urlParams.get('role');
      const name = urlParams.get('name');

      if (token) {
        const safeName = name && name !== 'undefined' && name !== 'null' ? name : 'User';
        try {
          // Attempt LMS token exchange with Certify backend
          const res = await api.post('/auth/lms-sso', { token });
          if (res.data && res.data.success && res.data.data) {
            const authData = res.data.data;
            const validToken = authData.token || token;
            const userRole = authData.role || role || 'ROLE_CANDIDATE';
            const username = authData.username || safeName;
            const fullName = authData.fullName || safeName;

            localStorage.setItem('token', validToken);
            localStorage.setItem('user', JSON.stringify({
              username,
              fullName,
              role: userRole,
              userId: authData.userId
            }));

            if (userRole === 'ROLE_ADMIN' || userRole === 'ADMIN') {
              localStorage.setItem('admin_token', validToken);
              localStorage.setItem('admin_user', JSON.stringify({
                name: fullName || username,
                fullName: fullName || username,
                username,
                email: username,
                role: userRole,
                userId: authData.userId
              }));
              navigate('/admin');
            } else {
              localStorage.removeItem('admin_token');
              localStorage.removeItem('admin_user');
              navigate('/candidate');
            }
            return;
          }
        } catch (err) {
          console.warn('[SSOEntry] /auth/lms-sso exchange warning, proceeding with fallback:', err);
        }

        // Fallback storing url token & user object with username
        localStorage.setItem('token', token);
        const userObj = {
          username: safeName,
          fullName: safeName,
          email: safeName,
          role: role || 'ROLE_CANDIDATE'
        };
        localStorage.setItem('user', JSON.stringify(userObj));
        if (role === 'ROLE_ADMIN' || role === 'ADMIN') {
          localStorage.setItem('admin_token', token);
          localStorage.setItem('admin_user', JSON.stringify(userObj));
          navigate('/admin');
        } else {
          localStorage.removeItem('admin_token');
          localStorage.removeItem('admin_user');
          navigate('/candidate');
        }
      } else {
        const existingToken = localStorage.getItem('token');
        const storedUser = localStorage.getItem('user');
        if (existingToken) {
          try {
            const parsedUser = storedUser ? JSON.parse(storedUser) : null;
            if (parsedUser?.role === 'ROLE_ADMIN' || parsedUser?.role === 'ADMIN') {
              navigate('/admin');
            } else {
              navigate('/candidate');
            }
            return;
          } catch {
            // invalid stored user
          }
        }
        const lmsUrl = import.meta.env.VITE_LMS_URL || 'http://localhost:5173';
        window.location.href = lmsUrl;
      }
    };

    processSSO();
  }, [navigate]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', width: '100vw', alignItems: 'center', justifyContent: 'center', backgroundColor: '#f8fafc' }}>
        <Loader className="w-10 h-10 animate-spin text-blue-600 mb-4" />
        <h2 style={{ fontSize: '1.25rem', fontWeight: '600', color: '#334155' }}>Authenticating securely...</h2>
        <p style={{ color: '#64748b', marginTop: '0.5rem' }}>Please wait while we log you into the Proctoring Site.</p>
    </div>
  );
}
