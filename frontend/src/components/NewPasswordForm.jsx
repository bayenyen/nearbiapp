import React, { useState } from 'react';
import FormInput from './FormInput';
import { FormError } from '../pages/AuthLayout';
import { authApi } from '../api/auth';
import { errorMessage } from '../utils/format';

export default function NewPasswordForm({ token, onDone }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    if (password.length < 8 || !/\d/.test(password)) return setError('Password needs at least 8 characters, including a number.');
    if (password !== confirm) return setError('The passwords don’t match.');
    setBusy(true);
    setError('');
    try {
      await authApi.resetPassword(token, password);
      onDone();
    } catch (err) {
      setError(errorMessage(err, 'Could not reset your password.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <FormInput label="New password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
      <FormInput label="Confirm new password" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
      <FormError>{error}</FormError>
      <button type="submit" disabled={busy || !password || !confirm} className="btn-brand w-full !py-3">{busy ? 'Saving…' : 'Reset password'}</button>
    </form>
  );
}
