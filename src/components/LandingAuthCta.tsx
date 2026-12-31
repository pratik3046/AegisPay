'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

export function LandingAuthCta({ variant = 'header' }: { variant?: 'header' | 'footer' }) {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/v1/auth/me')
      .then((res) => {
        if (active && res.ok) setSignedIn(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const href = signedIn ? '/dashboard' : '/login';
  const label = signedIn ? 'Open Console' : 'Admin Sign In';

  if (variant === 'footer') {
    return (
      <Link
        href={href}
        className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-on-surface dark:text-dark-on-surface hover:underline"
      >
        {label} →
      </Link>
    );
  }

  return (
    <Link
      href={href}
      className="inline-flex items-center justify-center gap-2 rounded-sm bg-light-primary dark:bg-dark-primary px-4 py-1.5 text-[13px] font-medium text-light-on-primary dark:text-dark-on-primary transition-colors duration-100 hover:bg-light-primary-hover dark:hover:bg-dark-primary-hover"
    >
      <span>{label}</span>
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
    </Link>
  );
}
