import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import { RequireRole, RoleRedirect } from '@/components/layout/RouteGuard';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/EmptyState';
import { usePlatformStore } from '@/hooks/usePlatformStore';
import { LandingPage } from '@/pages/LandingPage';

const DonorDashboardPage = lazy(() =>
  import('@/pages/DonorDashboardPage').then((m) => ({ default: m.DonorDashboardPage })),
);
const NgoDashboardPage = lazy(() =>
  import('@/pages/NgoDashboardPage').then((m) => ({ default: m.NgoDashboardPage })),
);
const IntelligencePage = lazy(() =>
  import('@/pages/IntelligencePage').then((m) => ({ default: m.IntelligencePage })),
);

function RouteLoadingFallback() {
  return (
    <div className="min-h-screen bg-[var(--zw-canvas)] px-6 py-12">
      <div className="mx-auto max-w-[1440px] space-y-4">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
      </div>
    </div>
  );
}

function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--zw-canvas)]">
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-12 text-center">
        <h1 className="font-serif text-[40px] font-semibold text-[var(--zw-ink)]">
          Route not found
        </h1>
        <p className="mt-2 max-w-md text-[15px] text-[var(--zw-ink-muted)]">
          The requested ZeroWaste route does not exist. Return to the redistribution network overview or open your workspace.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link to="/">
            <Button variant="primary">Return home</Button>
          </Link>
          <Link to="/app">
            <Button variant="secondary">Open workspace</Button>
          </Link>
        </div>
      </div>
      <SiteFooter variant="workspace" />
    </div>
  );
}

function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) return;
    if (typeof window === 'undefined' || /jsdom/i.test(window.navigator?.userAgent ?? '')) {
      return;
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);

  return null;
}

export function App() {
  useEffect(() => {
    void usePlatformStore.getState().initSupabase();
  }, []);

  return (
    <BrowserRouter>
      <ScrollToTop />
      <Toaster
        position="bottom-right"
        richColors
        toastOptions={{
          style: {
            background: 'var(--zw-surface)',
            color: 'var(--zw-ink)',
            border: '1px solid var(--zw-border)',
            fontFamily: 'Manrope, system-ui, sans-serif',
          },
        }}
      />
      <Suspense fallback={<RouteLoadingFallback />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/app" element={<RoleRedirect />} />
          <Route
            path="/donor"
            element={
              <RequireRole role="donor">
                <DonorDashboardPage />
              </RequireRole>
            }
          />
          <Route
            path="/ngo"
            element={
              <RequireRole role="ngo">
                <NgoDashboardPage />
              </RequireRole>
            }
          />
          <Route path="/intelligence" element={<IntelligencePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
