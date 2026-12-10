import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, XCircle } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { apiFetch, PLATFORM_NAME } from '../lib/api';

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('Verifying your email address...');

  useEffect(() => {
    document.title = 'GurukulSetu | Verify Email';
  }, []);

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Verification token is missing.');
      return;
    }
    apiFetch<{ message: string }>('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    })
      .then((res) => {
        setStatus('success');
        setMessage(res.message);
      })
      .catch((err: unknown) => {
        setStatus('error');
        setMessage((err as Error).message || 'Verification failed.');
      });
  }, [token]);

  return (
    <div className="min-h-screen bg-[#F5F7FC] dark:bg-[#0B1120] flex flex-col justify-center px-4">
      <div className="max-w-md w-full mx-auto space-y-6 text-center">
        <div className="flex justify-center">
          <BrandLogo subtitle={PLATFORM_NAME} />
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 border border-slate-200 dark:border-slate-800 shadow-lg space-y-4">
          {status === 'loading' && <p className="text-slate-600 dark:text-slate-300">{message}</p>}
          {status === 'success' && (
            <>
              <CheckCircle2 className="w-12 h-12 text-[#16A36A] mx-auto" />
              <h1 className="font-display text-xl font-bold">Email Verified</h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">{message}</p>
            </>
          )}
          {status === 'error' && (
            <>
              <XCircle className="w-12 h-12 text-rose-500 mx-auto" />
              <h1 className="font-display text-xl font-bold">Verification Failed</h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">{message}</p>
            </>
          )}
          <Link
            to="/login"
            className="inline-block w-full py-3 rounded-xl bg-[#3155D9] hover:bg-[#2543B5] text-white font-semibold"
          >
            Go to Login
          </Link>
        </div>
      </div>
    </div>
  );
}
