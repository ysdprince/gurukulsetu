import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Copy, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { validateStrongPassword } from '@gurukulsetu/shared';
import { BrandLogo } from '../components/BrandLogo';
import { apiFetch, PLATFORM_NAME } from '../lib/api';
import { useToast } from '../components/Toast';

export function RegisterPage() {
  const { showToast } = useToast();
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    mobileNumber: '',
    password: '',
    confirmPassword: '',
  });
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [registered, setRegistered] = useState<{
    username: string;
    email: string;
    devVerificationToken?: string;
  } | null>(null);

  useEffect(() => {
    document.title = 'GurukulSetu | Student Registration';
  }, []);

  const pwCheck = validateStrongPassword(form.password);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        student: { username: string; email: string };
        devVerificationToken?: string;
      }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setRegistered({
        username: res.student.username,
        email: res.student.email,
        devVerificationToken: res.devVerificationToken,
      });
      showToast('Registration successful!', 'success');
    } catch (err: unknown) {
      setError((err as Error).message || 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FC] dark:bg-[#0B1120] flex flex-col justify-center py-10 px-4 sm:px-6">
      <div className="max-w-md w-full mx-auto space-y-6">
        <div className="flex justify-center">
          <Link to="/">
            <BrandLogo subtitle={PLATFORM_NAME} />
          </Link>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-lg">
          {registered ? (
            <div className="text-center space-y-5">
              <div className="w-14 h-14 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-[#16A36A] mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-bold">Welcome to GurukulSetu!</h1>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  Your student account has been created. Please save your permanent username below.
                </p>
              </div>

              <div className="bg-[#F5F7FC] dark:bg-slate-800 rounded-2xl p-4 border border-slate-200 dark:border-slate-700">
                <div className="text-xs text-slate-500 dark:text-slate-400">Your Permanent Username</div>
                <div className="flex items-center justify-center gap-2 mt-1">
                  <span className="font-mono font-bold text-lg text-[#3155D9] dark:text-blue-400">
                    {registered.username}
                  </span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(registered.username);
                      showToast('Username copied!', 'success');
                    }}
                    className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700"
                    title="Copy username"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                  Provide this username to your GurukulSetu administrator to receive course access.
                </p>
              </div>

              {registered.devVerificationToken && (
                <div className="text-xs bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-xl p-3 text-left">
                  <div className="font-semibold text-amber-900 dark:text-amber-200">
                    Development Email Verification:
                  </div>
                  <Link
                    to={`/verify-email?token=${registered.devVerificationToken}`}
                    className="text-[#3155D9] dark:text-blue-400 underline font-medium inline-block mt-1"
                  >
                    Click here to verify {registered.email}
                  </Link>
                </div>
              )}

              <Link
                to="/login"
                className="block w-full py-3 rounded-xl bg-[#3155D9] hover:bg-[#2543B5] text-white font-semibold transition-colors"
              >
                Continue to Student Login
              </Link>
            </div>
          ) : (
            <>
              <div className="mb-6">
                <h1 className="font-display text-2xl font-bold">Student Registration</h1>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Seekho. Badho. Safal Bano.
                </p>
              </div>

              {error && (
                <div className="mb-4 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-sm">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:outline-none focus:ring-2 focus:ring-[#3155D9]"
                    placeholder="Rahul Sharma"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:outline-none focus:ring-2 focus:ring-[#3155D9]"
                    placeholder="rahul@example.com"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Mobile Number</label>
                  <input
                    type="tel"
                    required
                    value={form.mobileNumber}
                    onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:outline-none focus:ring-2 focus:ring-[#3155D9]"
                    placeholder="+91 9876543210"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Password</label>
                  <div className="relative">
                    <input
                      type={showPw ? 'text' : 'password'}
                      required
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:outline-none focus:ring-2 focus:ring-[#3155D9]"
                      placeholder="Create a strong password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
                    >
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {form.password && (
                    <div className="mt-1.5 text-xs">
                      {pwCheck.valid ? (
                        <span className="text-[#16A36A] flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5" /> Strong password
                        </span>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400">{pwCheck.errors[0]}</span>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Confirm Password</label>
                  <input
                    type={showPw ? 'text' : 'password'}
                    required
                    value={form.confirmPassword}
                    onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:outline-none focus:ring-2 focus:ring-[#3155D9]"
                    placeholder="Re-enter password"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl bg-[#3155D9] hover:bg-[#2543B5] text-white font-semibold shadow-sm disabled:opacity-60 transition-colors"
                >
                  {submitting ? 'Creating Account...' : 'Create Student Account'}
                </button>
              </form>

              <p className="text-center text-sm text-slate-500 dark:text-slate-400 mt-6">
                Already registered?{' '}
                <Link to="/login" className="text-[#3155D9] dark:text-blue-400 font-semibold hover:underline">
                  Log in here
                </Link>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
