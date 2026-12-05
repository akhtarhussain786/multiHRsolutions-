import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogIn, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { SeoHead } from '../components/SeoHead.jsx';
import { PasswordInput } from '../components/PasswordInput.jsx';

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const targetAfterLogin = location.state?.from || '/app';
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      navigate(targetAfterLogin, { replace: true });
    }
  }, [user, navigate, targetAfterLogin]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(identifier, password);
      navigate(targetAfterLogin, { replace: true });
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 55%, #312e81 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
    >
      <SeoHead
        title="Admin Login | Multi-Company HR Document Automation"
        description="Secure admin authentication for Multi-Company HR Document Automation."
        canonicalPath="/login"
        noIndex={true}
      />

      <div className="card" style={{ width: '100%', maxWidth: 420, padding: 28 }}>
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 12,
              background: '#3730a3',
              color: '#5eead4',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 10,
            }}
          >
            <ShieldCheck size={26} />
          </div>
          <h1 style={{ margin: '0 0 4px', fontSize: 20 }}>HR Admin Sign In</h1>
          <p style={{ margin: 0, fontSize: 13, color: '#64748b' }}>
            Access Multi-Company Documents, Payroll &amp; QR Verification
          </p>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="login-identifier">Username or Email</label>
            <input
              id="login-identifier"
              className="input"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Enter username or email"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="login-password">Password</label>
            <PasswordInput
              id="login-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
            />
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: 6 }} disabled={submitting}>
            <LogIn size={16} /> {submitting ? 'Signing In...' : 'Sign In to Workspace'}
          </button>
        </form>

        <div style={{ marginTop: 16, textAlign: 'center', fontSize: 12.5 }}>
          <Link to="/" style={{ color: '#3730a3', fontWeight: 600 }}>
            &larr; Back to Public Portal
          </Link>
        </div>
      </div>
    </div>
  );
}
