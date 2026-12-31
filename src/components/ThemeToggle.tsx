'use client';

import { useEffect, useState } from 'react';

export function ThemeToggle({ showLabel = false }: { showLabel?: boolean }) {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
  }, []);

  function toggle() {
    const next = document.documentElement.classList.toggle('dark');
    setIsDark(next);
    try {
      localStorage.setItem('aegispay_theme', next ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Toggle color theme"
      className={
        showLabel
          ? 'inline-flex flex-1 items-center justify-center gap-1.5 rounded-sm border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface px-2 py-1.5 text-[12px] font-medium text-light-secondary-ink dark:text-dark-secondary-ink transition-colors duration-100 hover:bg-light-surface-recessed dark:hover:bg-dark-surface-recessed hover:text-light-on-surface dark:hover:text-dark-on-surface'
          : 'inline-flex h-8 w-8 items-center justify-center rounded-sm border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-light-secondary-ink dark:text-dark-secondary-ink transition-colors duration-100 hover:bg-light-surface-recessed dark:hover:bg-dark-surface-recessed hover:text-light-on-surface dark:hover:text-dark-on-surface'
      }
    >
      {isDark ? (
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
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2" />
          <path d="M12 20v2" />
          <path d="m4.93 4.93 1.41 1.41" />
          <path d="m17.66 17.66 1.41 1.41" />
          <path d="M2 12h2" />
          <path d="M20 12h2" />
          <path d="m6.34 17.66-1.41 1.41" />
          <path d="m19.07 4.93-1.41 1.41" />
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
          <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
        </svg>
      )}
      {showLabel && <span>{isDark ? 'Light' : 'Dark'}</span>}
    </button>
  );
}
