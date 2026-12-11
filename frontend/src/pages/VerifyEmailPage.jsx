import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, CircleAlert } from 'lucide-react';
import AuthLayout from './AuthLayout';
import { Spinner } from '../components/ui';
import { authApi } from '../api/auth';
import { errorMessage } from '../utils/format';

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const [result, setResult] = useState(null);

  useEffect(() => {
    const token = params.get('token');
    if (!token) {
      setResult({ ok: false, message: 'This verification link is invalid.' });
      return;
    }
    authApi.verifyEmail(token)
      .then(() => setResult({ ok: true, message: 'Your email is verified.' }))
      .catch((err) => setResult({ ok: false, message: errorMessage(err, 'Verification failed.') }));
  }, [params]);

  return (
    <AuthLayout title="Email verification">
      <div className="text-center">
        {!result ? (
          <Spinner size={32} className="mx-auto" />
        ) : (
          <>
            {result.ok ? <CheckCircle2 size={56} className="mx-auto text-emerald-500" /> : <CircleAlert size={56} className="mx-auto text-coral" />}
            <p className="mt-3 text-sm">{result.message}</p>
            <Link to="/" className="btn-brand mt-5 w-full !py-3">Continue to nearbi</Link>
          </>
        )}
      </div>
    </AuthLayout>
  );
}
