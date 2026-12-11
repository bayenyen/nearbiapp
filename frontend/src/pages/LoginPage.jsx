import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, Navigate, useNavigate, useLocation } from 'react-router-dom';
import AuthLayout, { Divider, FormError } from './AuthLayout';
import FormInput from '../components/FormInput';
import GoogleButton from '../components/GoogleButton';
import EmailCodeStep from '../components/EmailCodeStep';
import { clearAuthError, googleLogin, loginUser, verifyLogin } from '../features/auth/authSlice';
import { authApi } from '../api/auth';
import { trustedDevices } from '../utils/trustedDevices';

export default function LoginPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, status, error } = useSelector((s) => s.auth);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [challenge, setChallenge] = useState(null); // a code was emailed

  const destination = location.state?.from
    ? `${location.state.from.pathname}${location.state.from.search || ''}`
    : '/feed';

  if (user) return <Navigate to={destination} replace />;

  const handleSubmit = async (event) => {
    event.preventDefault();
    const result = await dispatch(loginUser({ identifier, password, trustedDevices: trustedDevices() }));
    if (result.payload?.verificationRequired) setChallenge(result.payload);
  };

  const handleGoogle = async (credential) => {
    const result = await dispatch(googleLogin(credential));
    if (!googleLogin.fulfilled.match(result)) return;
    if (result.payload.verificationRequired) setChallenge(result.payload);
    if (result.payload.needsSignup) navigate('/register', { state: { credential, profile: result.payload.profile } });
  };

  const confirmCode = async (code) => {
    const result = await dispatch(verifyLogin({ challengeId: challenge.challengeId, code }));
    if (verifyLogin.rejected.match(result)) {
      dispatch(clearAuthError());
      throw new Error(result.payload);
    }
  };

  if (challenge) {
    return (
      <AuthLayout title="Check your email" subtitle="Confirm it’s really you signing in">
        <EmailCodeStep
          email={challenge.email}
          submitLabel="Log in"
          onSubmit={confirmCode}
          onResend={() => authApi.resendCode(challenge.challengeId, 'login')}
          onBack={() => { setChallenge(null); dispatch(clearAuthError()); }}
        />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Log in to see what’s happening close by"
      footer={<>Don’t have an account? <Link to="/register" className="font-bold text-coral">Sign up</Link></>}
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <FormInput label="Email or username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoComplete="username" autoCapitalize="none" required />
        <FormInput label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        <div className="text-right">
          <Link to="/forgot-password" className="text-xs font-semibold text-sky-500">Forgot password?</Link>
        </div>
        <FormError>{error}</FormError>
        <button type="submit" disabled={status === 'loading' || !identifier || !password} className="btn-brand w-full !py-3">
          {status === 'loading' ? 'Logging in…' : 'Log in'}
        </button>
      </form>
      <Divider />
      <GoogleButton onCredential={handleGoogle} />
    </AuthLayout>
  );
}
