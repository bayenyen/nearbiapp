import React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import AuthLayout from './AuthLayout';
import NewPasswordForm from '../components/NewPasswordForm';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') || '';

  return (
    <AuthLayout
      title={token ? 'Set a new password' : 'Invalid link'}
      footer={<Link to="/forgot-password" className="font-bold text-coral">Get a new code instead</Link>}
    >
      {token ? (
        <NewPasswordForm token={token} onDone={() => navigate('/login')} />
      ) : (
        <p className="text-center text-sm text-slate-faint">This reset link is missing its code.</p>
      )}
    </AuthLayout>
  );
}
