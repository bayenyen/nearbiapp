import React from 'react';
import { useSelector } from 'react-redux';
import { Navigate, useLocation } from 'react-router-dom';
import Logo from './Logo';

export default function ProtectedRoute({ children }) {
  const { user, checkingSession } = useSelector((s) => s.auth);
  const location = useLocation();

  if (checkingSession) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center">
        <Logo size={180} className="animate-pulse" />
      </div>
    );
  }

  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;

  return children;
}
