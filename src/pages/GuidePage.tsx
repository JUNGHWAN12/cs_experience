import { SectionLinks } from '../components/SectionLinks';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RotateCcw } from 'lucide-react';
import { curriculumStats } from '../data/curriculum';
import { curriculumSources } from '../data/curriculumMeta';
import { getMappingStats } from '../data/conceptLabMap';
import { getPlannedLabs, getReadyLabs } from '../labs/registry';
import { clearStudyData, getBookmarks } from '../lib/studyStorage';
import { STUDY_DATA_EVENT, STUDY_RESET_MESSAGES, notifyStudyDataChanged } from '../components/Layout';
import { ConfirmActionButton } from '../components/ConfirmActionButton';

export function GuidePage() {
  const [bookmarkCount, setBookmarkCount] = useState<number>(
    () => getBookmarks().length,
  );

  const mappingStats = getMappingStats();
  const readyLabsCount = getReadyLabs().length;
  const hasPlannedLabs = getPlannedLabs().length > 0;

  useEffect(() => {
    const sync = () => {
      setBookmarkCount(getBookmarks().length);
    };
    window.addEventListener(STUDY_DATA_EVENT, sync);
    return () => window.removeEventListener(STUDY_DATA_EVENT, sync);
  }, []);

  const handleReset = () => {
    if (!clearStudyData()) return false;
    notifyStudyDataChanged();
    return true;
  };

  return (
    <div className="reading-page mx-auto max-w-4xl space-y-10">
      <header className="border-b border-[var(--p-line)] pb-6">
        <h1 className="mt-2 text-3xl font-medium tracking-[-0.04em] text-[var(--p-ink)]">
          일러두기
        </h1>
        <p className="mt-3 text-base leading-relaxed text-[var(--p-muted)]">
          <Link to="/labs">체험 랩</Link>에서 궁금한 질문을 골라 직접 실험해 보세요.
          무엇이 달라졌는지 내 말로 설명한 뒤 <Link to="/curriculum">개념 백과</Link>에서 관련 용어를 찾아볼 수 있습니다.
        </p>
        <SectionLinks
          items={[
            ['guide-criteria-heading', '표기 기준'],
            ['guide-mapping-heading', '체험 연결'],
            ['guide-source-heading', '자료 출처'],
            ['guide-storage-heading', '공용 기기 사용'],
          ]}
        />
      </header>

      {/* 근거(명시/확장) & 수준(기본/심화) */}
      <section aria-labelledby="guide-criteria-heading" className="space-y-5">
        <h2
          id="guide-criteria-heading"
          tabIndex={-1}
          className="text-2xl font-medium text-[var(--p-ink)]"
        >
          개념 표기 기준 (근거 · 수준)
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-5">
            <h3 className="text-[17px] font-medium text-[var(--p-ink)]">
              근거: 명시 / 확장
            </h3>
            <dl className="mt-3 space-y-3 text-base">
              <div>
                <dt className="inline-flex items-center gap-2 font-medium text-[var(--p-ink)]">
                  <span className="rounded-[6px] border border-[var(--p-ink)] bg-[var(--p-bg)] px-2 py-0.5 text-[13px]">
                    명시
                  </span>
                  <span className="tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
                    {curriculumStats.basisCounts.명시}개
                  </span>
                </dt>
                <dd className="mt-1 leading-relaxed text-[var(--p-muted)]">
                  2022 개정 교육과정 원문의 성취기준, 내용 요소, 학습 요소(전문교과), 공식 성취기준 해설에 직접 제시된 개념입니다.
                </dd>
              </div>

              <div>
                <dt className="inline-flex items-center gap-2 font-medium text-[var(--p-ink)]">
                  <span className="rounded-[6px] border border-[var(--p-line)] bg-[var(--p-bg)] px-2 py-0.5 text-[13px] text-[var(--p-muted)]">
                    확장
                  </span>
                  <span className="tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
                    {curriculumStats.basisCounts.확장}개
                  </span>
                </dt>
                <dd className="mt-1 leading-relaxed text-[var(--p-muted)]">
                  성취기준을 구체적으로 이해하고 실습하기 위해 교과서와 수업 현장에서 함께 다루는 대표 알고리즘·기법·용어입니다. 실제 시험 및 수업 범위는 학교 교과서와 담당 교사의 안내를 따라야 합니다.
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-5">
            <h3 className="text-[17px] font-medium text-[var(--p-ink)]">
              수준: 기본 / 심화
            </h3>
            <dl className="mt-3 space-y-3 text-base">
              <div>
                <dt className="inline-flex items-center gap-2 font-medium text-[var(--p-ink)]">
                  <span className="rounded-[6px] border border-[var(--p-line)] bg-[var(--p-bg)] px-2 py-0.5 text-[13px] text-[var(--p-muted)]">
                    기본
                  </span>
                  <span className="tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
                    {curriculumStats.levelCounts.기본}개
                  </span>
                </dt>
                <dd className="mt-1 leading-relaxed text-[var(--p-muted)]">
                  해당 과목과 단원의 성취기준 도달을 위해 우선적으로 익혀야 하는 핵심 개념입니다.
                </dd>
              </div>

              <div>
                <dt className="inline-flex items-center gap-2 font-medium text-[var(--p-ink)]">
                  <span className="rounded-[6px] border border-[var(--p-accent)] bg-[var(--p-bg)] px-2 py-0.5 text-[13px] text-[var(--p-accent)]">
                    심화
                  </span>
                  <span className="tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
                    {curriculumStats.levelCounts.심화}개
                  </span>
                </dt>
                <dd className="mt-1 leading-relaxed text-[var(--p-muted)]">
                  기본 개념을 확장해 알고리즘 효율성, 수학적 원리, 모델 평가 등을 더 깊이 탐구할 수 있는 개념입니다.
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* 체험 연결 배지 안내 */}
      <section aria-labelledby="guide-mapping-heading" className="space-y-4">
        <h2
          id="guide-mapping-heading"
          tabIndex={-1}
          className="text-2xl font-medium text-[var(--p-ink)]"
        >
          개념과 체험 랩 연결 기준
        </h2>
        <p className="text-base leading-relaxed text-[var(--p-muted)]">
          전체{' '}
          <span className="tabular-nums font-medium text-[var(--p-ink)]">
            {mappingStats.total}개
          </span>{' '}
          개념 중 인터랙티브 체험이 실제로 의미를 갖는 개념만 선별해 연결하며, 읽기·토의 중심 개념은 억지로 랩에 연결하지 않습니다. 현재 바로 실행 가능한{' '}
          <span className="tabular-nums font-medium text-[var(--p-ink)]">
            {readyLabsCount}개 체험 랩
          </span>
          으로{' '}
          <span className="tabular-nums font-medium text-[var(--p-ink)]">
            {mappingStats.readyDirectOrGroup}개 개념
          </span>
          을 실습할 수 있습니다.
        </p>

        <div
          className={`grid grid-cols-1 gap-3 ${hasPlannedLabs ? 'sm:grid-cols-2' : 'md:grid-cols-3'}`}
        >
          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] p-4">
            <span className="inline-flex rounded-[6px] bg-[var(--p-action)] px-2.5 py-1 text-[13px] font-medium text-[var(--p-action-ink)]">
              맞춤 체험
            </span>
            <p className="mt-2 text-base leading-relaxed text-[var(--p-muted)]">
              해당 개념의 동작 원리를 직접 실험하는 전용 프리셋으로 바로 연결됩니다.
            </p>
          </div>
          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] p-4">
            <span className="inline-flex rounded-[6px] border border-[var(--p-accent)] px-2.5 py-1 text-[13px] font-medium text-[var(--p-accent)]">
              관련 랩 체험
            </span>
            <p className="mt-2 text-base leading-relaxed text-[var(--p-muted)]">
              같은 성취기준 묶음에 속한 관련 체험 랩으로 연결됩니다.
            </p>
          </div>
          {hasPlannedLabs && (
            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] p-4">
              <span className="inline-flex rounded-[6px] border border-[var(--p-line)] bg-[var(--p-surface)] px-2.5 py-1 text-[13px] text-[var(--p-muted)]">
                체험 추가 예정
              </span>
              <p className="mt-2 text-base leading-relaxed text-[var(--p-muted)]">
                향후 공개될 체험 랩과 연결 예정이며, 예정된 탐구 주제를 미리 확인할 수 있습니다.
              </p>
            </div>
          )}
          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] p-4">
            <span className="inline-flex rounded-[6px] border border-[var(--p-line)] bg-[var(--p-surface)] px-2.5 py-1 text-[13px] text-[var(--p-muted)]">
              읽기·탐구 자료
            </span>
            <p className="mt-2 text-base leading-relaxed text-[var(--p-muted)]">
              진로 설계, 저작권, 디지털 윤리, 프로젝트 성찰 등 읽기·토의 중심 개념입니다.
              현재 컴퓨터 시스템 일반의 운영 체제와 리눅스 개념도 읽기 자료로 제공합니다.
            </p>
          </div>
        </div>
      </section>

      {/* 공식 교육과정 출처 안내 */}
      <section aria-labelledby="guide-source-heading" className="space-y-4">
        <h2
          id="guide-source-heading"
          tabIndex={-1}
          className="text-2xl font-medium text-[var(--p-ink)]"
        >
          공식 교육과정 출처 및 데이터 안내
        </h2>
        <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-5 text-base leading-relaxed text-[var(--p-ink)]">
          <p>
            {curriculumStats.subjectCount}개 과목 {curriculumStats.unitCount}개 단원의 성취기준{' '}
            {curriculumStats.standardCount}개를 교육과정 원문과 대조했습니다. 과목별 성격과 목표,
            단원별 내용 체계, 성취기준 해설과 적용 시 고려 사항은 원문에 있는 항목만 수록합니다.
          </p>
          <ul className="space-y-2">
            {curriculumSources.map(({ citation, subjects }) => (
              <li key={citation}>
                <strong>{subjects.join(', ')}</strong> · {citation}
              </li>
            ))}
          </ul>
          <p className="text-[var(--p-muted)]">
            <strong>실습 데이터 안내:</strong> 체험 랩에 제공되는 표본 데이터는 학생 개인정보가 포함되지 않은 교육용 가상 데이터이거나 출처가 명시된 공개 데이터입니다.
          </p>
        </div>
      </section>

      {/* 공용 크롬북·실습실 PC 안내 및 기록 초기화 (E4) */}
      <section
        aria-labelledby="guide-storage-heading"
        className="rounded-[var(--r-lg)] border border-[var(--p-line)] bg-[var(--p-bg)] p-6"
      >
        <h2
          id="guide-storage-heading"
          tabIndex={-1}
          className="text-xl font-medium text-[var(--p-ink)]"
        >
          공용 크롬북 · 실습실 PC 사용 안내
        </h2>
        <p className="mt-2 text-base leading-relaxed text-[var(--p-muted)]">
          첫 실험에 적은 내 설명은 따로 저장되지 않습니다. 북마크·미션 기록·프로젝트 초안은 현재 브라우저에만 저장됩니다. 공용 기기에서 학습을 마치면
          화면 상단이나 아래의 ‘내 기록 초기화’ 버튼을 두 번 누르세요. 북마크·미션 기록·프로젝트 초안(기획서와 루브릭)이 모두 지워집니다.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-4">
          <ConfirmActionButton
            label="내 기록 초기화"
            {...STUDY_RESET_MESSAGES}
            onConfirm={handleReset}
            icon={<RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--r-btn)] border border-[var(--p-ink)] bg-[var(--p-bg)] px-4 text-[14px] font-medium text-[var(--p-ink)] transition-colors hover:bg-[var(--p-surface)] [--confirm-width:15em]"
          />

          <span className="tabular-nums text-[14px] text-[var(--p-muted)]">
            현재 이 브라우저에 저장된 북마크: {bookmarkCount}개
          </span>
        </div>
      </section>

      <div className="flex flex-wrap gap-3 pt-2">
        <Link
          to="/curriculum"
          className="inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] bg-[var(--p-action)] px-4 text-[14px] font-medium text-[var(--p-action-ink)] no-underline hover:opacity-90"
        >
          전체 개념 백과로 이동
        </Link>
        <Link
          to="/labs"
          className="inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border border-[var(--p-line)] px-4 text-[14px] font-medium text-[var(--p-ink)] no-underline hover:bg-[var(--p-surface)]"
        >
          체험 랩 목록 보기
        </Link>
      </div>
    </div>
  );
}

export default GuidePage;
