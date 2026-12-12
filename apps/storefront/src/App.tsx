import React, { useEffect, useState } from 'react';
import { SpreeArrowLeftIcon } from './components/SpreeIcons';
import { LandingPage } from './components/LandingPage';
import { PrivacyPage } from './components/PrivacyPage';
import { DemoFilmPage } from './components/DemoFilmPage';

export default function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname || '/');

  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    window.scrollTo(0, 0);
    const onPop = () => {
      setPathname(window.location.pathname || '/');
      window.scrollTo(0, 0);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const normalized = pathname.replace(/\/+$/, '') || '/';

  useEffect(() => {
    window.scrollTo(0, 0);
    if (normalized === '/demo') {
      document.title = 'Product Demo | SPREE';
    } else if (normalized === '/privacy' || normalized === '/privacy.html') {
      document.title = 'Privacy Policy | SPREE';
    } else if (normalized === '/') {
      document.title = 'SPREE | Spend crypto on any Naira checkout';
    } else {
      document.title = 'Page Not Found | SPREE';
    }
  }, [normalized]);

  function navigate(path: string) {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setPathname(path);
    window.scrollTo(0, 0);
  }

  if (normalized === '/demo') {
    return <DemoFilmPage onNavigate={navigate} />;
  }
  if (normalized === '/privacy' || normalized === '/privacy.html') {
    return <PrivacyPage onNavigate={navigate} />;
  }
  if (normalized === '/') {
    return <LandingPage onNavigate={navigate} />;
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex flex-col justify-between px-4 sm:px-6 py-10">
      <header className="max-w-3xl w-full mx-auto flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-2.5 cursor-pointer"
          aria-label="SPREE Home"
        >
          <svg width="28" height="28" viewBox="12 10 40 44" fill="none" aria-hidden="true">
            <path d="M16 26L38 14L48 26L26 38L16 26Z" fill="#B8FF57" />
            <path d="M16 38L38 26L48 38L26 50L16 38Z" fill="#FFFFFF" />
          </svg>
          <span className="spree-wordmark text-base">
            <span className="text-[var(--accent)]">SP</span>
            <span className="text-white">REE</span>
          </span>
        </button>
      </header>

      <main className="max-w-xl w-full mx-auto py-16 space-y-5">
        <p className="font-mono-code text-sm text-[var(--text-muted)]">404</p>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
          That page isn&apos;t here.
        </h1>
        <p className="text-base text-[var(--text-muted)] max-w-[52ch]">
          The link you followed may have moved or been mistyped. Return to SPREE to install the
          extension or watch the checkout walkthrough.
        </p>
        <div className="pt-2 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] font-bold text-sm hover:bg-[var(--accent-hover)] transition cursor-pointer"
          >
            <SpreeArrowLeftIcon className="w-4 h-4" />
            Back to SPREE
          </button>
          <button
            type="button"
            onClick={() => navigate('/demo')}
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--line)] text-white font-semibold text-sm hover:border-zinc-500 transition cursor-pointer"
          >
            Watch Product Demo
          </button>
        </div>
      </main>

      <footer className="max-w-3xl w-full mx-auto text-sm text-[var(--text-muted)]">
        spendingspree.xyz
      </footer>
    </div>
  );
}
