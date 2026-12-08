import React, { useEffect, useState } from 'react';
import { LandingPage } from './components/LandingPage';
import { PrivacyPage } from './components/PrivacyPage';
import { DemoFilmPage } from './components/DemoFilmPage';

export default function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname || '/');

  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname || '/');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  function navigate(path: string) {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setPathname(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const normalized = pathname.replace(/\/+$/, '') || '/';
  if (normalized === '/demo') {
    return <DemoFilmPage onNavigate={navigate} />;
  }
  if (normalized === '/privacy' || normalized === '/privacy.html') {
    return <PrivacyPage onNavigate={navigate} />;
  }
  return <LandingPage onNavigate={navigate} />;
}
