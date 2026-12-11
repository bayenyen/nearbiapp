import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import AuthLayout, { FormError } from './AuthLayout';
import FormInput from '../components/FormInput';
import EmailCodeStep from '../components/EmailCodeStep';
import NewPasswordForm from '../components/NewPasswordForm';
import Avatar from '../components/Avatar';
import { authApi } from '../api/auth';
import { errorMessage } from '../utils/format';

// Gmail address -> emailed 4-digit code -> new password.
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [challenge, setChallenge] = useState(null);
  const [verified, setVerified] = useState(null); // { resetToken, account }
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const sendCode = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { data } = await authApi.forgotPassword(email.trim());
      setChallenge(data);
    } catch (err) {
      setError(errorMessage(err, 'Could not send the code.'));
    } finally {
      setBusy(false);
    }
  };

  const confirmCode = async (code) => {
    const { data } = await authApi.forgotPasswordVerify(challenge.challengeId, code);
    setVerified(data);
  };

  const title = done ? 'Password changed' : verified ? 'Choose a new password' : challenge ? 'Check your email' : 'Forgot your password?';

  return (
    <AuthLayout
      title={title}
      subtitle={!challenge && !verified && !done ? 'We’ll email a 4-digit code to the Gmail linked to your account' : undefined}
      footer={<Link to="/login" className="font-bold text-coral">Back to log in</Link>}
    >
      {done ? (
        <div className="text-center">
          <CheckCircle2 size={56} className="mx-auto text-emerald-500" />
          <p className="mt-3 text-sm text-slate-faint">You’ve been signed out everywhere. Log in with your new password.</p>
          <Link to="/login" className="btn-brand mt-5 w-full !py-3">Log in</Link>
        </div>
      ) : verified ? (
        <>
          <div className="mb-4 flex items-center gap-3 rounded-2xl border border-ink-line p-3">
            <Avatar src={verified.account.profilePicture} alt={verified.account.username} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{verified.account.username}</p>
              <p className="truncate text-xs text-slate-faint">{verified.account.displayName}</p>
            </div>
            <ShieldCheck size={22} className="text-emerald-500" />
          </div>
          <NewPasswordForm token={verified.resetToken} onDone={() => setDone(true)} />
        </>
      ) : challenge ? (
        <EmailCodeStep
          email={challenge.email}
          onSubmit={confirmCode}
          onResend={() => authApi.resendCode(challenge.challengeId, 'password_reset')}
          onBack={() => setChallenge(null)}
        />
      ) : (
        <form onSubmit={sendCode} className="space-y-3">
          <FormInput label="Gmail address" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" autoCapitalize="none" required />
          <FormError>{error}</FormError>
          <button type="submit" disabled={busy || !email.trim()} className="btn-brand w-full !py-3">{busy ? 'Sending…' : 'Email me a code'}</button>
        </form>
      )}
    </AuthLayout>
  );
}
