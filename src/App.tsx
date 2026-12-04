import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';

const HomePage = lazy(() => import('./pages/HomePage'));
const GuidePage = lazy(() => import('./pages/GuidePage'));
const CurriculumPage = lazy(() => import('./pages/CurriculumPage'));
const SubjectPage = lazy(() => import('./pages/SubjectPage'));
const UnitPage = lazy(() => import('./pages/UnitPage'));
const LabsDirectoryPage = lazy(() => import('./pages/LabsDirectoryPage'));
const LabWorkspacePage = lazy(() => import('./pages/LabWorkspacePage'));

function PageLoadingFallback() {
  return (
    <div
      role="status"
      className="flex min-h-[240px] items-center justify-center text-[15px] text-[var(--p-muted)]"
    >
      화면을 불러오는 중입니다...
    </div>
  );
}

function NotFoundPage() {
  return (
    <section className="mx-auto max-w-2xl space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-8 text-center">
      <p className="font-mono text-[13px] text-[var(--p-muted)]">404</p>
      <h1 className="text-2xl font-medium text-[var(--p-ink)]">
        요청하신 페이지를 찾을 수 없습니다.
      </h1>
      <p className="text-base text-[var(--p-muted)]">
        주소가 변경되었거나 존재하지 않는 경로입니다. 홈 또는 개념 백과로 이동해 탐색을 이어가세요.
      </p>
      <div className="flex flex-wrap justify-center gap-3 pt-2">
        <Link
          to="/"
          className="inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] bg-[var(--p-action)] px-4 text-[14px] font-medium text-[var(--p-action-ink)] no-underline hover:opacity-90"
        >
          홈으로 돌아가기
        </Link>
        <Link
          to="/curriculum"
          className="inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-4 text-[14px] font-medium text-[var(--p-ink)] no-underline hover:bg-[var(--p-surface)]"
        >
          개념 백과 보기
        </Link>
      </div>
    </section>
  );
}

export default function App() {
  const location = useLocation();
  const [presentationActive, setPresentationActive] = useState(false);

  const isLabRoute = location.pathname.startsWith('/lab/');
  const hideChrome = isLabRoute && presentationActive;

  useEffect(() => {
    if (!isLabRoute) {
      setPresentationActive(false);
    }
  }, [isLabRoute]);

  const prevPathnameRef = useRef(location.pathname);

  useEffect(() => {
    const pathnameChanged = prevPathnameRef.current !== location.pathname;
    prevPathnameRef.current = location.pathname;
    if (!pathnameChanged) {
      return;
    }
    if (new URLSearchParams(location.search).has('focus')) {
      return;
    }
    if (
      typeof window !== 'undefined' &&
      typeof navigator !== 'undefined' &&
      !navigator.userAgent.includes('jsdom') &&
      typeof window.scrollTo === 'function'
    ) {
      window.scrollTo(0, 0);
    }
  }, [location.pathname, location.search]);

  return (
    <Layout hideChrome={hideChrome}>
      <Suspense fallback={<PageLoadingFallback />}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/guide" element={<GuidePage />} />
          <Route path="/curriculum" element={<CurriculumPage />} />
          <Route path="/subject/:subjectId" element={<SubjectPage />} />
          <Route path="/unit/:unitId" element={<UnitPage />} />
          <Route path="/labs" element={<LabsDirectoryPage />} />
          <Route
            path="/lab/:labId"
            element={
              <LabWorkspacePage
                onPresentationActiveChange={setPresentationActive}
              />
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </Layout>
  );
}
