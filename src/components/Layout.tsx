import type { MouseEvent } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { RotateCcw } from 'lucide-react';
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
  { to: '/', label: '홈', end: true },
  { to: '/curriculum', label: '개념 백과', end: false },
  { to: '/labs', label: '체험 랩', end: false },
  { to: '/guide', label: '일러두기', end: false },
] as const;

export function Layout({ hideChrome = false, children }: LayoutProps) {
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
        <header className="no-print border-b border-[var(--p-line)] bg-[var(--p-bg)]">
          <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <Link
                to="/"
                className="inline-flex min-h-[44px] items-center gap-2.5 text-[var(--p-ink)] no-underline"
              >
                <span className="rounded-[6px] border border-[var(--p-line)] bg-[var(--p-surface)] px-2 py-0.5 font-mono text-[13px] text-[var(--p-muted)]">
                  2022 개정
                </span>
                <span className="text-[17px] font-medium tracking-[-0.03em]">
                  정보과 개념 탐구실
                </span>
              </Link>

              <nav aria-label="주 메뉴" className="flex flex-wrap items-center gap-2">
                {NAV_ITEMS.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      [
                        'inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--r-btn)] px-3 text-[15px] no-underline transition-colors',
                        isActive
                          ? 'bg-[var(--p-surface)] font-medium text-[var(--p-accent)]'
                          : 'text-[var(--p-ink)] hover:bg-[var(--p-surface)]',
                      ].join(' ')
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
              </nav>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="hidden text-[13px] text-[var(--p-muted)] xl:inline">
                공용 크롬북·PC는 수업 후 기록 초기화
              </span>
              <ConfirmActionButton
                label="내 기록 초기화"
                {...STUDY_RESET_MESSAGES}
                onConfirm={handleHeaderReset}
                icon={<RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--r-btn)] border border-[#858585] bg-[var(--p-bg)] px-3 text-[13px] font-medium text-[var(--p-ink)] transition-colors hover:bg-[var(--p-surface)] [--confirm-width:15em]"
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
            : 'mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8'
        }
      >
        {children}
      </main>

      {!hideChrome && (
        <footer className="no-print mt-12 border-t border-[var(--p-line)] bg-[var(--p-surface)] text-[var(--p-muted)]">
          <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-4 px-4 py-6 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
            <div className="space-y-1 text-[13px]">
              <p className="font-medium text-[var(--p-ink)]">
                고등학교 정보과 인터랙티브 개념 탐구실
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
