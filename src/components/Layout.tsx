import type { MouseEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { RotateCcw, Search } from 'lucide-react';
import { curriculumCitations } from '../data/citations';
import curriculumStats from '../data/generated/curriculum-stats.json';
import { ConfirmActionButton } from './ConfirmActionButton';

export const STUDY_DATA_EVENT = 'cs-exp-study-data-changed';
export const STUDY_RESET_MESSAGES = {
  confirmLabel: '한 번 더 누르면 북마크·미션·프로젝트 초안이 모두 지워집니다',
  successMessage: '북마크·미션 기록·프로젝트 초안을 모두 지웠습니다',
  errorMessage: '기록을 지우지 못했습니다. 브라우저 저장소 설정을 확인한 뒤 다시 시도하세요.',
  title: '이 브라우저에 저장된 북마크·미션 기록·프로젝트 초안(기획서와 루브릭)을 모두 지웁니다.',
};

export function notifyStudyDataChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(STUDY_DATA_EVENT));
  }
}

export interface LayoutProps {
  hideChrome?: boolean;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { to: '/', label: '홈' },
  { to: '/labs', label: '체험 랩' },
  { to: '/curriculum', label: '개념 백과' },
  { to: '/guide', label: '일러두기' },
];

export function Layout({ hideChrome = false, children }: LayoutProps) {
  const { pathname } = useLocation();
  const section = pathname.startsWith('/lab/') ? '/labs'
    : /^\/(subject|unit)\//.test(pathname) ? '/curriculum' : pathname;
  const handleHeaderReset = async () => {
    const { clearStudyData } = await import('../lib/studyStorage');
    if (!clearStudyData()) return false;
    notifyStudyDataChanged();
    return true;
  };

  const handleSkipToContent = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const target = document.getElementById('top');
    if (target) {
      target.focus();
      if (
        typeof window !== 'undefined' &&
        typeof navigator !== 'undefined' &&
        !navigator.userAgent.includes('jsdom') &&
        typeof target.scrollIntoView === 'function'
      ) {
        const reducedMotion =
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        target.scrollIntoView({
          behavior: reducedMotion ? 'auto' : 'smooth',
          block: 'start',
        });
      }
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--p-bg)] text-[var(--p-ink)]">
      <a href="#top" onClick={handleSkipToContent} className="skip-link">
        본문으로 건너뛰기
      </a>

      {!hideChrome && (
        <header className="site-header no-print">
          <div className="site-row">
            <Link className="site-brand" to="/">
              <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" width="38" height="38">
                <rect width="40" height="40" rx="12" fill="var(--p-action)" />
                <path d="M7 10Q15 10 19 14V32Q14 28 7 28Z" fill="white" />
                <path d="M33 10Q25 10 21 14V32Q26 28 33 28Z" fill="#a3f5d1" />
                <path d="M11 16H14L16 18V24M25 24V20L29 16" stroke="var(--p-action)" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
              정보과 개념 탐구실
            </Link>
            <nav aria-label="주 메뉴" className="site-nav gap-2">
              {NAV_ITEMS.map(({ to, label }) => (
                <Link key={to} to={to} aria-current={section === to ? (pathname === to ? 'page' : 'location') : undefined}>
                  {label}
                </Link>
              ))}
            </nav>
            <div className="site-utils">
              <Link className="site-search" aria-label="체험 검색" to="/labs" state={{ focusSearch: true }}>
                <Search size={19} aria-hidden="true" /><span>체험 검색</span>
              </Link>
              <ConfirmActionButton
                compact
                label="내 기록 초기화"
                {...STUDY_RESET_MESSAGES}
                onConfirm={handleHeaderReset}
                icon={<RotateCcw size={16} aria-hidden="true" />}
                className="site-reset"
              />
            </div>
          </div>
        </header>
      )}

      <main
        id="top"
        tabIndex={-1}
        className={
          hideChrome
            ? 'w-full flex-1 px-3 py-3 sm:px-4'
            : `site-main flex-1 ${pathname.startsWith('/lab/') ? 'workspace-main' : ''}`
        }
      >
        {children}
      </main>

      {!hideChrome && (
        <footer className="no-print mt-12 border-t border-[var(--p-line)] bg-[var(--p-surface)] text-[var(--p-muted)]">
          <div className="site-row flex flex-col gap-4 py-7 md:flex-row md:items-center md:justify-between">
            <div className="space-y-1 text-[13px]">
              <p className="font-medium text-[var(--p-ink)]">
                2022 개정 교육과정 · 고등학교 정보과 인터랙티브 개념 탐구실
              </p>
              <p>
                {curriculumStats.subjectCount}개 과목 교육과정 출처 ·{' '}
                {curriculumCitations.join(' · ')}
              </p>
              <p>
                북마크·미션 기록·프로젝트 초안은 현재 브라우저에만 저장됩니다. 공용 크롬북 사용 후에는 기록을 초기화해 주세요.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[14px]">
              <Link
                to="/curriculum"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--r-btn)] px-3 text-[var(--p-ink)] underline-offset-4 hover:underline"
              >
                개념 백과
              </Link>
              <Link
                to="/labs"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--r-btn)] px-3 text-[var(--p-ink)] underline-offset-4 hover:underline"
              >
                체험 랩
              </Link>
              <Link
                to="/guide"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--r-btn)] px-3 text-[var(--p-accent)] underline-offset-4 hover:underline"
              >
                일러두기
              </Link>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}

export default Layout;
