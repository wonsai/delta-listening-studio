import React, { useEffect, useRef, useState } from 'react';
import {
  KeyRound,
  Download,
  Upload,
  ChevronDown,
  ChevronUp,
  Home,
  LayoutGrid,
} from 'lucide-react';
import { ApiKeyModal } from './ApiKeyModal';

export type WorkspaceMode = 'select' | 'audio' | 'exam';

interface HeaderProps {
  workspaceMode: WorkspaceMode;
  onSelectWorkspaceMode: (mode: WorkspaceMode) => void;
  currentStep: number;
  onSelectStep: (step: number) => void;
  onGoIntro?: () => void;
  itemCount: number;
  apiKey: string;
  onSaveApiKey: (key: string) => void;
  openApiKeyModalSignal?: number;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
}

const EXAM_STEPS = [
  { num: 1, title: '평가 유형 · 학년 선택', shortTitle: '유형·학년', sub: 'A·B 확장/통합 / C 단일형' },
  { num: 2, title: '출제 파라미터 설정', shortTitle: '파라미터', sub: '성취기준 · 어휘 · 지시어' },
  { num: 3, title: 'AI 출제 · 문항 편집', shortTitle: '문항 편집', sub: '원안 서식 인라인 수정' },
  { num: 4, title: 'HWPX 시험지 만들기', shortTitle: 'HWPX 출력', sub: '원안 양식 · 채점기준' },
  { num: 5, title: '듣기 음성 스튜디오', shortTitle: '음성 만들기', sub: '타임라인 · MP3 합본' },
];

const AUDIO_STEPS = [
  { num: 1, title: '스크립트 준비', shortTitle: '스크립트', sub: '직접 입력 · AI 대본만 생성' },
  { num: 2, title: '듣기 음성 스튜디오', shortTitle: '음성 만들기', sub: '원어민 MP3 · 합본 제작' },
];

export const Header: React.FC<HeaderProps> = ({
  workspaceMode,
  onSelectWorkspaceMode,
  currentStep,
  onSelectStep,
  onGoIntro,
  itemCount,
  apiKey,
  onSaveApiKey,
  openApiKeyModalSignal = 0,
  onExportJson,
  onImportJson,
}) => {
  const activeSteps =
    workspaceMode === 'audio'
      ? AUDIO_STEPS
      : workspaceMode === 'exam'
      ? EXAM_STEPS
      : [];
  const badgeStepNum = workspaceMode === 'audio' ? 1 : 3;
  const [showKeyModal, setShowKeyModal] = useState(false);

  // 스크롤 다운 시 상단 메뉴 자동 축소 상태 (히스테리시스 + 문서 높이 보존으로 떨림 원천 방지)
  const [isScrolled, setIsScrolled] = useState(false);
  const [manualExpand, setManualExpand] = useState(false);
  const [reservedHeight, setReservedHeight] = useState(144);
  const fullHeaderRef = useRef<HTMLElement | null>(null);
  const expandAnchorScrollRef = useRef(0);

  const isCompact = isScrolled && !manualExpand;

  useEffect(() => {
    let rafId = 0;
    const updateOnScroll = () => {
      rafId = 0;
      const y = window.scrollY || window.pageYOffset || 0;
      setIsScrolled((prev) => {
        if (!prev && y > 56) return true;
        if (prev && y < 16) return false;
        return prev;
      });
      if (y < 16) {
        setManualExpand(false);
      } else if (manualExpand && Math.abs(y - expandAnchorScrollRef.current) > 80) {
        setManualExpand(false);
      }
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateOnScroll);
      }
    };

    updateOnScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [manualExpand]);

  useEffect(() => {
    if (isCompact) {
      document.documentElement.style.setProperty('--header-offset', '60px');
      return;
    }
    const el = fullHeaderRef.current;
    if (!el) return;

    const measure = () => {
      const h = el.offsetHeight;
      if (h > 0) {
        setReservedHeight(h);
        document.documentElement.style.setProperty('--header-offset', `${h + 16}px`);
      }
    };

    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [isCompact, currentStep, workspaceMode]);

  const openModal = () => {
    setShowKeyModal(true);
  };

  useEffect(() => {
    if (openApiKeyModalSignal > 0) {
      setShowKeyModal(true);
    }
  }, [openApiKeyModalSignal]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) onImportJson(f);
    e.target.value = '';
  };

  return (
    <>
      <div
        className="print:hidden"
        style={isCompact ? { height: `${reservedHeight}px` } : undefined}
      >
        {isCompact ? (
          /* 스크롤 다운 시: 1줄 슬림 상단 바 (약 47px 높이) */
          <header className="fixed top-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/90 shadow-sm transition-all duration-200">
            <div className="h-[3px] bg-gradient-to-r from-[#E6002D] via-[#357DC7] to-[#09396A]" />
            <div className="max-w-7xl mx-auto px-3 sm:px-6 h-11 flex items-center justify-between gap-2">
              {/* 좌측 미니 로고 & 타이틀 */}
              <button
                type="button"
                onClick={() => onSelectWorkspaceMode('select')}
                className="flex items-center gap-2 shrink-0 text-left hover:opacity-85 transition"
                title="작업 선택 화면(음원 생성 / 문항 생성)으로 이동"
              >
                <span className="text-sm font-extrabold tracking-tight text-[#09396A]">
                  DELTA 영어 듣기 평가 지원 스튜디오
                </span>
              </button>

              {/* 중앙 1줄 컴팩트 스텝 탭 */}
              {activeSteps.length > 0 ? (
                <nav className="flex flex-nowrap items-center gap-1 overflow-x-auto py-0.5">
                  {activeSteps.map((step) => {
                    const isActive = currentStep === step.num;
                    const isDone = currentStep > step.num;
                    return (
                      <button
                        key={step.num}
                        type="button"
                        onClick={() => onSelectStep(step.num)}
                        title={`${step.num}단계: ${step.title}`}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 border transition-all ${
                          isActive
                            ? 'bg-[#09396A] text-white border-[#09396A] shadow-sm'
                            : isDone
                            ? 'bg-white text-slate-700 border-[#357DC7]/40 hover:border-[#357DC7]'
                            : 'bg-slate-50/80 text-slate-500 border-slate-200 hover:bg-white hover:text-slate-700'
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-extrabold shrink-0 ${
                            isActive
                              ? 'bg-white text-[#09396A]'
                              : isDone
                              ? 'bg-[#EAF2FB] text-[#09396A]'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {step.num}
                        </span>
                        <span className="hidden lg:inline">{step.title}</span>
                        <span className="lg:hidden">{step.shortTitle}</span>
                        {step.num === badgeStepNum && itemCount > 0 && (
                          <span
                            className={`px-1.5 rounded-full text-[10px] font-extrabold ${
                              isActive
                                ? 'bg-blue-400/30 text-white'
                                : 'bg-[#EAF2FB] text-[#09396A]'
                            }`}
                          >
                            {itemCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>
              ) : (
                <div className="text-xs font-bold text-slate-500 truncate">
                  작업 선택 (음원 생성 · 문항 생성)
                </div>
              )}

              {/* 우측 미니 유틸리티 버튼 & 상단 펼치기 */}
              <div className="flex items-center gap-1 shrink-0">
                {workspaceMode !== 'select' && (
                  <button
                    type="button"
                    onClick={() => onSelectWorkspaceMode('select')}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-[#09396A] bg-[#EAF2FB]/80 border border-[#357DC7]/30 hover:bg-[#EAF2FB] transition"
                    title="음원 생성 / 문항 생성 선택 화면으로 이동"
                  >
                    <LayoutGrid className="w-3 h-3" />
                    <span className="hidden sm:inline">작업 전환</span>
                  </button>
                )}

                {onGoIntro && (
                  <button
                    type="button"
                    onClick={onGoIntro}
                    className="p-1.5 rounded-lg text-slate-600 hover:text-[#09396A] hover:bg-slate-100 transition"
                    title="첫 화면으로 이동"
                  >
                    <Home className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={onExportJson}
                  className="hidden md:inline-flex p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition"
                  title="백업 저장 (JSON)"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>

                <label
                  className="hidden md:inline-flex p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
                  title="저장해 둔 JSON 프로젝트 파일 불러오기"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <input
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                </label>

                <button
                  type="button"
                  onClick={openModal}
                  title={apiKey ? 'Gemini API 연결됨 (설정 열기)' : 'Gemini API 키 설정'}
                  className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                    apiKey
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                      : 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                  }`}
                >
                  <KeyRound className="w-3 h-3" />
                  <span className="hidden xl:inline">
                    {apiKey ? 'API 연결됨' : 'API 키'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    expandAnchorScrollRef.current = window.scrollY || 0;
                    setManualExpand(true);
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
                  title="상단 메뉴 전체 펼치기"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            </div>
          </header>
        ) : (
          /* 페이지 최상단(또는 수동 펼침 시): 전체 브랜드 & 4단계 안내 헤더 */
          <header
            ref={fullHeaderRef}
            className={`${
              isScrolled ? 'fixed top-0 left-0 right-0' : 'sticky top-0'
            } z-30 bg-white border-b border-slate-200 shadow-sm`}
          >
            <div className="delta-brand-band" />

            {/* 상단 브랜드 & 유틸리티 바 */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
              <div
                className="flex items-center gap-3 cursor-pointer"
                onClick={() => onSelectWorkspaceMode('select')}
                title="작업 선택 화면(음원 생성 / 문항 생성)으로 이동"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-extrabold tracking-tight text-[#09396A]">
                      DELTA 영어 듣기 평가 지원 스튜디오
                    </span>
                    <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-[#EAF2FB] text-[#09396A]">
                      {workspaceMode === 'audio'
                        ? '음원 생성 전용'
                        : workspaceMode === 'exam'
                        ? '문항 출제 모드'
                        : '교사용 출제 지원'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    영어듣기 평가 출제 도움(영어 음원 제작, 문항 편집 등)
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {workspaceMode !== 'select' && (
                  <button
                    type="button"
                    onClick={() => onSelectWorkspaceMode('select')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold text-[#09396A] bg-[#EAF2FB]/80 border border-[#357DC7]/30 hover:bg-[#EAF2FB] transition"
                    title="음원 생성 / 문항 생성 선택 화면으로 이동"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    작업 전환
                  </button>
                )}

                {onGoIntro && (
                  <button
                    type="button"
                    onClick={onGoIntro}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 border border-slate-200 hover:bg-slate-50 transition"
                    title="첫 화면으로 이동"
                  >
                    <Home className="w-3.5 h-3.5" />
                    첫 화면
                  </button>
                )}

                <button
                  type="button"
                  onClick={onExportJson}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 border border-slate-200 hover:bg-slate-50 transition"
                  title="현재 작업 중인 문항 세트를 JSON 파일로 백업"
                >
                  <Download className="w-3.5 h-3.5" />
                  백업 저장
                </button>

                <label
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 border border-slate-200 hover:bg-slate-50 transition cursor-pointer"
                  title="저장해 둔 JSON 프로젝트 파일 불러오기"
                >
                  <Upload className="w-3.5 h-3.5" />
                  불러오기
                  <input
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                </label>

                <button
                  type="button"
                  onClick={openModal}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                    apiKey
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                      : 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  {apiKey ? 'Gemini API 연결됨' : 'API 키 설정'}
                </button>

                {isScrolled && manualExpand && (
                  <button
                    type="button"
                    onClick={() => setManualExpand(false)}
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition"
                    title="상단 메뉴 작게 접기"
                  >
                    <ChevronUp className="w-4 h-4" />
                    접기
                  </button>
                )}
              </div>
            </div>

            {/* 스텝 바이 스텝 진행 네비게이션 바 (작업 선택 화면에서는 숨김) */}
            {activeSteps.length > 0 && (
              <div className="bg-slate-50/90 border-t border-slate-200/80">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2">
                  <nav
                    className={
                      workspaceMode === 'audio'
                        ? 'grid grid-cols-2 gap-2 max-w-2xl'
                        : 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5'
                    }
                  >
                    {activeSteps.map((step) => {
                      const isActive = currentStep === step.num;
                      const isDone = currentStep > step.num;
                      return (
                        <button
                          key={step.num}
                          type="button"
                          onClick={() => onSelectStep(step.num)}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-left border transition-all ${
                            isActive
                              ? 'bg-[#09396A] text-white border-[#09396A] shadow-sm'
                              : isDone
                              ? 'bg-white text-slate-800 border-[#357DC7]/40 hover:border-[#357DC7]'
                              : 'bg-white/70 text-slate-600 border-slate-200 hover:bg-white'
                          }`}
                        >
                          <span
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-extrabold shrink-0 ${
                              isActive
                                ? 'bg-white text-[#09396A]'
                                : isDone
                                ? 'bg-[#EAF2FB] text-[#09396A]'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {step.num}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold truncate flex items-center gap-1">
                              <span className="truncate">{step.title}</span>
                              {step.num === badgeStepNum && itemCount > 0 && (
                                <span
                                  className={`px-1.5 py-0.2 rounded-full text-[10px] shrink-0 ${
                                    isActive
                                      ? 'bg-blue-400/30 text-white'
                                      : 'bg-[#EAF2FB] text-[#09396A]'
                                  }`}
                                >
                                  {itemCount}
                                </span>
                              )}
                            </div>
                            <div
                              className={`text-[10px] truncate ${
                                isActive ? 'text-blue-100' : 'text-slate-400'
                              }`}
                            >
                              {step.sub}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </nav>
                </div>
              </div>
            )}
          </header>
        )}
      </div>

      {/* Gemini API 키 설정 및 초보자 발급 튜토리얼 모달 */}
      <ApiKeyModal
        isOpen={showKeyModal}
        apiKey={apiKey}
        onClose={() => setShowKeyModal(false)}
        onSaveApiKey={onSaveApiKey}
      />
    </>
  );
};
