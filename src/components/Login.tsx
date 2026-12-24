import React, { useState, useEffect } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../firebase';
import { User, Lock, AlertCircle, ArrowRight, Clock, MonitorSmartphone } from 'lucide-react';

const REASON_MESSAGES = {
  timeout: {
    icon: Clock,
    color: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.1)',
    border: 'rgba(245, 158, 11, 0.2)',
    text: 'You were signed out automatically after 30 minutes of inactivity.',
  },
  other_device: {
    icon: MonitorSmartphone,
    color: '#f87171',
    bg: 'rgba(239, 68, 68, 0.1)',
    border: 'rgba(239, 68, 68, 0.2)',
    text: 'Your session was terminated because you signed in from another device or browser.',
  },
};

const Login = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [signoutReason, setSignoutReason] = useState(null);

  useEffect(() => {
    const reason = sessionStorage.getItem('signout_reason');
    if (reason && REASON_MESSAGES[reason]) {
      setSignoutReason(reason);
      sessionStorage.removeItem('signout_reason');
    }
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      // If the user types a full email (contains @), use it as is.
      // Otherwise, assume it's the old admin username format and append @eduteria.local.
      const email = username.includes('@') ? username : `${username}@eduteria.local`;
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      let errorMessage = 'An error occurred. Please try again.';
      if (err.code === 'auth/invalid-credential') {
        errorMessage = 'Invalid email or password.';
      } else if (err.code === 'auth/invalid-email') {
        errorMessage = 'Please enter a valid email address.';
      }
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="glass-panel" style={{ width: '400px', maxWidth: '90%', padding: '32px', display: 'flex', flexDirection: 'column', gap: '24px', animation: 'modalSlideUp 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}>
        
        <div style={{ textAlign: 'center' }}>
          <div style={{ background: 'rgba(59, 130, 246, 0.1)', width: '64px', height: '64px', borderRadius: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', border: '1px solid rgba(59, 130, 246, 0.2)' }}>
            <Lock size={32} color="var(--accent-blue)" />
          </div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: '600', marginBottom: '8px' }}>
            Admin Login
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
            Authorized personnel only.
          </p>
        </div>

        {signoutReason && REASON_MESSAGES[signoutReason] && (() => {
          const msg = REASON_MESSAGES[signoutReason];
          const Icon = msg.icon;
          return (
            <div style={{ background: msg.bg, border: `1px solid ${msg.border}`, padding: '12px', borderRadius: '8px', color: msg.color, fontSize: '0.875rem', display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
              <Icon size={16} style={{ marginTop: '2px', flexShrink: 0 }} />
              <span>{msg.text}</span>
            </div>
          );
        })()}

        {error && (
          <div style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)', padding: '12px', borderRadius: '8px', color: '#f87171', fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertCircle size={16} /> {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="form-group">
            <label>Email Address / Username</label>
            <div style={{ position: 'relative' }}>
              <User size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input 
                type="text" 
                className="form-control" 
                placeholder="Enter your email or username" 
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                style={{ paddingLeft: '36px', width: '100%', boxSizing: 'border-box' }}
                required
              />
            </div>
          </div>
          <div className="form-group">
            <label>Password</label>
            <div style={{ position: 'relative' }}>
              <Lock size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input 
                type="password" 
                className="form-control" 
                placeholder="••••••••" 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{ paddingLeft: '36px', width: '100%', boxSizing: 'border-box' }}
                required
              />
            </div>
          </div>

          <button type="submit" className="btn btn-primary" style={{ marginTop: '8px', width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }} disabled={loading}>
            {loading ? 'Authenticating...' : 'Sign In'}
            {!loading && <ArrowRight size={16} />}
          </button>
        </form>

      </div>
    </div>
  );
};

export default Login;
