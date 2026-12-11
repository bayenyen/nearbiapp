import React, { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import AuthLayout, { FormError } from './AuthLayout';
import FormInput from '../components/FormInput';
import GoogleButton from '../components/GoogleButton';
import EmailCodeStep from '../components/EmailCodeStep';
import { authApi } from '../api/auth';
import { errorMessage } from '../utils/format';
import { Spinner } from '../components/ui';
import { clearAuthError, registerUser } from '../features/auth/authSlice';
import { useConfig } from '../utils/config';

const STEPS = ['Verify', 'Account', 'About you'];

// Only used to prefill the form; the server verifies the token itself.
function readCredential(credential) {
  try {
    const base64 = credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(Array.from(atob(base64), (c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join(''));
    return JSON.parse(json);
  } catch {
    return {};
  }
}

const suggestUsername = (email = '') => email.split('@')[0].replace(/[^a-zA-Z0-9._]/g, '').toLowerCase().slice(0, 30);

function calculateAge(value) {
  const birthday = new Date(`${value}T00:00:00`);
  const today = new Date();
  let age = today.getFullYear() - birthday.getFullYear();
  const hadBirthday = today.getMonth() > birthday.getMonth()
    || (today.getMonth() === birthday.getMonth() && today.getDate() >= birthday.getDate());
  if (!hadBirthday) age -= 1;
  return age;
}

export default function RegisterPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, status, error } = useSelector((s) => s.auth);
  const { loading: configLoading, googleClientId, emailCodes, error: configError } = useConfig();
  const preset = location.state;

  const [credential, setCredential] = useState(preset?.credential || '');
  const [step, setStep] = useState(0);
  const [challenge, setChallenge] = useState(null); // a code was emailed to the Google address
  const [signupToken, setSignupToken] = useState('');
  const [sending, setSending] = useState(false);
  const started = useRef(false);
  const [agreed, setAgreed] = useState(false);
  const [stepError, setStepError] = useState('');
  const [form, setForm] = useState({
    email: preset?.profile?.email || '',
    displayName: preset?.profile?.name?.slice(0, 50) || '',
    username: suggestUsername(preset?.profile?.email),
    password: '', confirmPassword: '', birthday: '', gender: '', nationality: '',
  });

  // Arriving from "Continue with Google" on the login page: confirm that account straight away.
  useEffect(() => {
    if (!configLoading && preset?.credential && !started.current) {
      started.current = true;
      confirmGoogle(preset.credential);
    }
  }, [configLoading]);

  if (user) return <Navigate to="/feed" replace />;

  const googleRequired = Boolean(googleClientId);
  const update = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const goTo = (next) => {
    setStepError('');
    dispatch(clearAuthError());
    setStep(next);
  };

  async function confirmGoogle(token) {
    const profile = readCredential(token);
    setCredential(token);
    setForm((f) => ({
      ...f,
      email: profile.email || f.email,
      displayName: f.displayName || profile.name?.slice(0, 50) || '',
      username: f.username || suggestUsername(profile.email),
    }));
    setStepError('');
    if (!emailCodes) return goTo(1);

    setSending(true);
    try {
      const { data } = await authApi.signupCode(token);
      setChallenge(data);
    } catch (err) {
      setCredential('');
      setStepError(errorMessage(err, 'Could not send the code.'));
    } finally {
      setSending(false);
    }
  }

  const confirmCode = async (code) => {
    const { data } = await authApi.signupVerify(challenge.challengeId, code);
    setSignupToken(data.signupToken);
    setChallenge(null);
    goTo(1);
  };

  const confirmed = Boolean(credential) && (!emailCodes || Boolean(signupToken));

  const problem = () => {
    if (step === 0) {
      if (googleRequired && !confirmed) return 'Link your Google account to continue.';
      return /^\S+@\S+\.\S+$/.test(form.email) ? '' : 'Enter a valid email address.';
    }
    if (step === 1) {
      if (!/^[a-zA-Z0-9._]{3,30}$/.test(form.username)) return 'Username: 3-30 letters, numbers, dots or underscores.';
      if (form.password.length < 8 || !/\d/.test(form.password)) return 'Password needs at least 8 characters, including a number.';
      return form.password === form.confirmPassword ? '' : 'The passwords don’t match.';
    }
    if (!form.birthday) return 'Enter your birth date.';
    if (calculateAge(form.birthday) < 13) return 'You must be at least 13 years old to join.';
    if (!form.gender) return 'Select a gender.';
    if (form.nationality.trim().length < 2) return 'Enter your nationality.';
    return agreed ? '' : 'Please confirm your details are correct.';
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const message = problem();
    if (message) {
      setStepError(message);
      return;
    }
    if (step < STEPS.length - 1) {
      goTo(step + 1);
      return;
    }
    setStepError('');
    const { confirmPassword, ...payload } = form;
    const result = await dispatch(registerUser({ ...payload, credential: credential || undefined, signupToken: signupToken || undefined }));
    if (registerUser.fulfilled.match(result)) navigate('/feed', { replace: true });
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Connect with the people actually around you"
      footer={<>Have an account? <Link to="/login" className="font-bold text-coral">Log in</Link></>}
    >
      <ol className="mb-6 flex gap-2" aria-label="Progress">
        {STEPS.map((name, index) => (
          <li key={name} className="flex-1">
            <div className={`h-1.5 rounded-full ${index <= step ? 'bg-brand' : 'bg-ink-line'}`} />
            <p className={`mt-1.5 text-center text-[11px] font-semibold ${index === step ? 'text-paper' : 'text-slate-mute'}`}>{name}</p>
          </li>
        ))}
      </ol>

      {configLoading || sending ? (
        <div className="flex justify-center py-8"><Spinner /></div>
      ) : challenge ? (
        <EmailCodeStep
          email={challenge.email}
          onSubmit={confirmCode}
          onResend={() => authApi.resendCode(challenge.challengeId, 'signup')}
          onBack={() => { setChallenge(null); setCredential(''); }}
        />
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3" noValidate>
          {step === 0 && (googleRequired ? (
            <>
              <p className="text-center text-sm text-slate-faint">
                First, link your Google account. We use it to confirm it’s really you and to recover your password.
              </p>
              {confirmed ? (
                <>
                  <LinkedChip email={form.email} />
                  <button type="submit" className="btn-brand w-full !py-3">Continue</button>
                </>
              ) : (
                <GoogleButton onCredential={confirmGoogle} text="signup_with" />
              )}
            </>
          ) : (
            <>
              {!configError && <p className="rounded-xl border border-dashed border-ink-line px-3 py-2.5 text-center text-xs text-slate-faint">Google linking isn’t set up on this server yet, so sign up with your email.</p>}
              <FormInput label="Email" type="email" value={form.email} onChange={update('email')} autoComplete="email" />
              <button type="submit" className="btn-brand w-full !py-3">Continue</button>
            </>
          ))}

          {step === 1 && (
            <>
              {credential && <LinkedChip email={form.email} />}
              <FormInput label="Display name" value={form.displayName} onChange={update('displayName')} maxLength={50} autoComplete="name" />
              <FormInput label="Username" value={form.username} onChange={update('username')} maxLength={30} autoComplete="username" autoCapitalize="none" />
              <FormInput label="Password" type="password" value={form.password} onChange={update('password')} autoComplete="new-password" hint="At least 8 characters, including a number." />
              <FormInput label="Confirm password" type="password" value={form.confirmPassword} onChange={update('confirmPassword')} autoComplete="new-password" />
            </>
          )}

          {step === 2 && (
            <>
              <FormInput label="Birth date" type="date" value={form.birthday} onChange={update('birthday')} max={new Date().toISOString().slice(0, 10)} />
              <div>
                <label htmlFor="gender" className="mb-1.5 block text-xs font-semibold text-slate-faint">Gender</label>
                <select id="gender" value={form.gender} onChange={update('gender')} className="field">
                  <option value="" disabled>Select gender</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                  <option value="prefer_not_to_say">Prefer not to say</option>
                </select>
              </div>
              <FormInput label="Nationality" value={form.nationality} onChange={update('nationality')} maxLength={60} />
              <label className="flex items-start gap-2.5 py-1 text-xs text-slate-faint">
                <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 accent-rose-500" />
                I confirm these details are correct and I am at least 13 years old.
              </label>
            </>
          )}

          <FormError>{stepError || error}</FormError>

          {step > 0 && (
            <div className="flex gap-2">
              <button type="button" onClick={() => goTo(step - 1)} className="btn-secondary !py-3">Back</button>
              <button type="submit" disabled={status === 'loading'} className="btn-brand flex-1 !py-3">
                {step < STEPS.length - 1 ? 'Continue' : status === 'loading' ? 'Creating account…' : 'Create account'}
              </button>
            </div>
          )}
        </form>
      )}
    </AuthLayout>
  );
}

function LinkedChip({ email }) {
  return (
    <p className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2.5 text-sm">
      <CheckCircle2 size={18} className="shrink-0 text-emerald-500" />
      <span className="min-w-0 truncate">Google verified: <strong>{email}</strong></span>
    </p>
  );
}
