'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BrandMark } from '@/components/BrandMark';
import { ThemeToggle } from '@/components/ThemeToggle';

export default function LoginPage() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [inputsUnlocked, setInputsUnlocked] = useState(false);
  const [expired, setExpired] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const resetForm = () => {
      setEmail('');
      setPassword('');
      setInputsUnlocked(false);
      formRef.current?.reset();
    };

    resetForm();

    if (typeof window !== 'undefined' && window.location.search.includes('expired=1')) {
      setExpired(true);
    }

    const handlePageShow = () => resetForm();
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Invalid email or password. Verify admin credentials.');
        setLoading(false);
        return;
      }

      router.push('/dashboard');
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-12">
      {/* Left Panel: Security Manifesto */}
      <aside className="flex flex-col border-b border-light-border dark:border-dark-border bg-light-surface-recessed dark:bg-dark-surface-recessed p-6 lg:col-span-5 lg:min-h-screen lg:border-b-0 lg:border-r lg:p-8">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-light-on-surface dark:text-dark-on-surface"
          >
            <BrandMark size={22} />
            <span className="text-[14px] font-semibold">AegisPay</span>
          </Link>

          <Link
            href="/"
            className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink transition-colors duration-100 hover:text-light-on-surface dark:hover:text-dark-on-surface"
          >
            ← Portal
          </Link>
        </div>

        <div className="my-auto flex max-w-md flex-col gap-2 py-8">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
            Internal Clearinghouse Access
          </p>
          <h1 className="text-[30px] font-semibold leading-[34px] tracking-[-0.03em] text-light-on-surface-recessed dark:text-dark-on-surface-recessed">
            Strict RBAC &amp; audit-attributed settlement.
          </h1>
          <p className="pt-2 text-[13px] leading-[18px] text-light-secondary-ink dark:text-dark-secondary-ink">
            Every review decision and transaction reversal is signed with your verified Redis
            session identity and persisted to PostgreSQL.
          </p>
        </div>

        <div className="hidden border-t border-light-border dark:border-dark-border pt-4 font-mono text-[11px] uppercase tracking-[0.06em] text-light-muted-ink dark:text-dark-muted-ink lg:block">
          HMAC-SHA256 Cookie · Revocable Redis Session
        </div>
      </aside>

      {/* Right Panel: Sign-In Form */}
      <main className="flex flex-col justify-between bg-light-surface dark:bg-dark-surface p-6 lg:col-span-7 lg:p-8">
        <div className="flex justify-end">
          <ThemeToggle />
        </div>

        <div className="mx-auto my-auto flex w-full max-w-md flex-col gap-6 py-8">
          <div className="flex flex-col gap-1">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
              Operator Authentication
            </p>
            <h2 className="text-[24px] font-semibold leading-[30px] tracking-[-0.02em] text-light-on-surface dark:text-dark-on-surface">
              Sign in to Operations Console
            </h2>
            <p className="text-[13px] leading-[18px] text-light-secondary-ink dark:text-dark-secondary-ink">
              Authenticate with your AegisPay administrator credentials.
            </p>
          </div>

          {expired && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-sm border border-light-border dark:border-dark-border bg-light-hold-container dark:bg-dark-hold-container px-4 py-2.5 text-light-on-hold-container dark:text-dark-on-hold-container"
            >
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="mt-0.5 shrink-0"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" x2="12" y1="8" y2="12" />
                <line x1="12" x2="12.01" y1="16" y2="16" />
              </svg>
              <span className="text-[13px]">
                Your admin session expired. Sign in to resume operations.
              </span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-sm border border-light-border dark:border-dark-border bg-light-block-container dark:bg-dark-block-container px-4 py-2.5 text-light-on-block-container dark:text-dark-on-block-container"
            >
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="mt-0.5 shrink-0"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="m15 9-6 6" />
                <path d="m9 9 6 6" />
              </svg>
              <span className="text-[13px]">{error}</span>
            </div>
          )}

          <form ref={formRef} onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="email"
                className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink"
              >
                Admin Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                readOnly={!inputsUnlocked}
                onFocus={() => setInputsUnlocked(true)}
                onPointerDown={() => setInputsUnlocked(true)}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@aegispay.local"
                className="w-full cursor-text rounded-sm border border-light-border-strong dark:border-dark-border-strong bg-light-surface dark:bg-dark-surface px-3 py-2 font-mono text-[13px] text-light-on-surface dark:text-dark-on-surface read-only:bg-light-surface read-only:dark:bg-dark-surface read-only:text-light-on-surface read-only:dark:text-dark-on-surface read-only:opacity-100 focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="password"
                className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  readOnly={!inputsUnlocked}
                  onFocus={() => setInputsUnlocked(true)}
                  onPointerDown={() => setInputsUnlocked(true)}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full cursor-text rounded-sm border border-light-border-strong dark:border-dark-border-strong bg-light-surface dark:bg-dark-surface py-2 pl-3 pr-10 font-mono text-[13px] text-light-on-surface dark:text-dark-on-surface read-only:bg-light-surface read-only:dark:bg-dark-surface read-only:text-light-on-surface read-only:dark:text-dark-on-surface read-only:opacity-100 focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-sm text-light-secondary-ink dark:text-dark-secondary-ink hover:text-light-on-surface dark:hover:text-dark-on-surface"
                >
                  {showPassword ? (
                    <svg
                      aria-hidden="true"
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
                      <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
                      <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
                      <line x1="2" x2="22" y1="2" y2="22" />
                    </svg>
                  ) : (
                    <svg
                      aria-hidden="true"
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-sm bg-light-primary dark:bg-dark-primary px-4 py-2 text-[13px] font-medium text-light-on-primary dark:text-dark-on-primary transition-colors duration-100 hover:bg-light-primary-hover dark:hover:bg-dark-primary-hover disabled:opacity-50"
            >
              <span>{loading ? 'Signing in...' : 'Sign In to Ops Console'}</span>
              {!loading && (
                <svg
                  aria-hidden="true"
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              )}
            </button>
          </form>
        </div>

        <div className="flex items-center justify-between border-t border-light-border dark:border-dark-border pt-4 font-mono text-[11px] uppercase tracking-[0.06em] text-light-muted-ink dark:text-dark-muted-ink">
          <span>AegisPay Ops</span>
          <span>INR Ledger Console</span>
        </div>
      </main>
    </div>
  );
}
