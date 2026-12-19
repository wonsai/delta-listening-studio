import React from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  FileText,
  KeyRound,
  Lock,
  MousePointerClick,
  Sparkles,
  X,
} from 'lucide-react';

const CALLOUT_BADGE =
  'px-1.5 py-0.5 rounded-full bg-[#E6002D] text-white text-[9px] font-extrabold shadow-sm whitespace-nowrap';

/**
 * 크롬 브라우저 프레임 래퍼 (다크 테마 AI Studio 화면 재현)
 */
const BrowserScreenshotFrame: React.FC<{
  url: string;
  tabTitle: string;
  caption?: string;
  children: React.ReactNode;
}> = ({ url, tabTitle, caption, children }) => (
  <div className="rounded-2xl border border-slate-700/80 bg-[#202124] shadow-md overflow-hidden select-none">
    {/* 크롬 상단 탭 바 (다크) */}
    <div className="bg-[#202124] px-3 pt-2 flex items-end justify-between gap-2">
      <div className="flex items-center gap-2 pb-1.5">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F56] border border-[#E0443E]" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#FFBD2E] border border-[#DEA123]" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#27C93F] border border-[#1AAB29]" />
        </div>
        <div className="ml-1.5 px-3 py-1 rounded-t-lg bg-[#35363a] text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
          <Sparkles className="w-3 h-3 text-[#8AB4F8]" />
          <span className="truncate max-w-[190px]">{tabTitle}</span>
        </div>
      </div>
      <span className="text-[10px] font-bold text-slate-400 pb-1.5 hidden sm:inline">
        실제 화면 재현 (다크 테마)
      </span>
    </div>

    {/* 크롬 주소창 */}
    <div className="bg-[#35363a] px-3 py-1.5 border-b border-black/30 flex items-center gap-2">
      <div className="flex items-center gap-1 text-slate-400 text-[11px] font-bold">
        <span>←</span>
        <span>→</span>
        <span>↻</span>
      </div>
      <div className="flex-1 bg-[#202124] rounded-full px-3 py-1 flex items-center gap-1.5 text-[11px] text-slate-300 font-mono truncate">
        <Lock className="w-3 h-3 text-emerald-400 shrink-0" />
        <span className="truncate">{url}</span>
      </div>
    </div>

    {/* 본문 스크린샷 영역 */}
    <div className="bg-[#131314] text-slate-200">{children}</div>

    {caption && (
      <div className="px-3.5 py-2 bg-[#1b1c1e] border-t border-white/10 text-[11px] text-slate-400 flex items-start gap-2">
        <span className="leading-relaxed">{caption}</span>
      </div>
    )}
  </div>
);

/** 실제 AI Studio 좌측 사이드바 (다크 테마) */
const StudioSidebar: React.FC = () => (
  <aside className="hidden md:flex w-[120px] shrink-0 flex-col bg-[#0d0e10] border-r border-white/5 px-2.5 py-3 text-[9px] text-slate-400">
    <div className="flex items-center gap-1 px-1 mb-3">
      <Sparkles className="w-3 h-3 text-white shrink-0" />
      <span className="text-[10px] font-extrabold text-white tracking-tight truncate">
        Google AI Studio
      </span>
    </div>
    <div className="flex items-center gap-1 px-1 py-1 text-slate-400">
      <span>‹</span>
      <span>Dashboard</span>
    </div>
    <div className="mt-2 px-1 text-[8px] font-bold text-slate-600">프로젝트</div>
    <div className="mt-1 space-y-0.5">
      <div className="flex items-center gap-1.5 rounded-full bg-[#2d2f33] px-2 py-1 text-[10px] font-bold text-white">
        <KeyRound className="w-3 h-3 shrink-0" />
        API 키
      </div>
      <div className="flex items-center gap-1.5 px-2 py-1 text-[10px] text-slate-400">
        <span className="w-3 h-3 rounded-sm border border-slate-500 shrink-0" />
        프로젝트
      </div>
    </div>
    <div className="mt-2.5 px-1 text-[8px] font-bold text-slate-600">사용량 및 결제</div>
    <div className="mt-1 space-y-1 px-2 text-[10px] text-slate-400">
      <div>사용량</div>
      <div>비율 제한</div>
      <div>지출</div>
      <div>결제</div>
    </div>
    <div className="mt-2.5 px-1 text-[8px] font-bold text-slate-600">관찰</div>
    <div className="mt-1 px-2 text-[10px] text-slate-400">로그 및 데이터 세트</div>
    <div className="mt-2.5 px-2 text-[10px] text-slate-500">변경 로그 ↗</div>
  </aside>
);

/** 실제 AI Studio API 키 페이지 상단 헤더 + 그룹/필터 행 */
const StudioKeysHeader: React.FC<{
  highlightCreate?: boolean;
  createLabel?: string;
}> = ({ highlightCreate = false, createLabel = '① 클릭' }) => (
  <div className="bg-[#1b1c1e] px-4 pt-4 pb-3 border-b border-white/5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-base font-bold text-white tracking-tight">API 키</h3>
      <div className="flex items-center gap-2.5">
        <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-semibold text-slate-300">
          <FileText className="w-3 h-3" />
          API 빠른 시작
        </span>
        <div className="relative">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#303134] border text-white text-[11px] font-bold ${
              highlightCreate
                ? 'border-[#FF6B81] ring-2 ring-[#E6002D] ring-offset-2 ring-offset-[#1b1c1e]'
                : 'border-white/10'
            }`}
          >
            <KeyRound className="w-3 h-3" />
            API 키 만들기
            {highlightCreate && <MousePointerClick className="w-3.5 h-3.5 text-[#FF6B81]" />}
          </span>
          {highlightCreate && (
            <span className={`absolute -top-2.5 -right-2 ${CALLOUT_BADGE}`}>{createLabel}</span>
          )}
        </div>
      </div>
    </div>

    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[9px] sm:text-[10px]">
      <div className="flex items-center gap-1.5">
        <span className="text-slate-500">그룹화 기준</span>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#2d2f33] border border-white/10 px-2 py-0.5 font-bold text-white">
          <span className="w-1.5 h-1.5 rounded-full bg-white" />
          API 키
        </span>
        <span className="rounded-full px-2 py-0.5 text-slate-400">프로젝트</span>
      </div>
      <div className="hidden sm:flex items-center gap-1.5">
        <span className="text-slate-500">필터링 기준</span>
        <span className="inline-flex items-center gap-2 rounded-full bg-[#232427] border border-white/10 px-2.5 py-0.5 text-slate-200">
          모든 프로젝트
          <ChevronDown className="w-3 h-3 text-slate-400" />
        </span>
      </div>
    </div>
  </div>
);

/** 실제 API 키 목록 테이블 (복사 아이콘 강조 지원) */
const StudioKeysTable: React.FC<{ highlightCopy?: boolean }> = ({ highlightCopy = false }) => (
  <div className="px-4 py-3">
    <div className="grid grid-cols-[1.25fr_1fr_0.8fr_0.75fr_auto] items-end gap-2 border-b border-white/5 pb-1.5 text-[9px] font-semibold text-slate-500">
      <span>키</span>
      <span>프로젝트</span>
      <span>생성일</span>
      <span>결제 등급</span>
      <span className="w-16" />
    </div>
    <div
      className={`mt-1 grid grid-cols-[1.25fr_1fr_0.8fr_0.75fr_auto] items-center gap-2 rounded-lg px-1 py-2 text-[10px] ${
        highlightCopy ? 'bg-white/[0.05] ring-1 ring-[#FF6B81]/40' : ''
      }`}
    >
      <span className="truncate font-mono text-slate-100">AQ.Ab8RN6K9xM2pQ4r…</span>
      <span className="truncate text-slate-400">My First Project</span>
      <span className="text-slate-300 whitespace-nowrap">2026. 12. 19.</span>
      <span className="text-slate-300 leading-tight">
        무료 계정
        <span className="block text-[8px] text-slate-500">Tier 1</span>
      </span>
      <div className="flex items-center justify-end gap-1.5">
        <div className="relative">
          <span
            className={`inline-flex items-center justify-center rounded-md p-1 ${
              highlightCopy
                ? 'bg-white text-slate-900 ring-2 ring-[#E6002D] ring-offset-2 ring-offset-[#1b1c1e]'
                : 'text-slate-300 bg-white/5'
            }`}
          >
            <Copy className="w-3.5 h-3.5" />
          </span>
          {highlightCopy && (
            <span className={`absolute -top-3.5 -right-3 ${CALLOUT_BADGE}`}>① 복사 클릭</span>
          )}
        </div>
        <span className="hidden sm:inline-flex text-slate-500 text-[11px]" aria-hidden>
          ▤
        </span>
        <span className="hidden sm:inline-flex text-slate-500 text-[11px]" aria-hidden>
          ⋮
        </span>
      </div>
    </div>
    <div className="mt-2 text-[9px] text-slate-500">
      ※ 예시 화면입니다. 실제 키·프로젝트 이름과 생성일은 계정마다 다릅니다.
    </div>
  </div>
);

/**
 * 2단계 스크린샷: Google 로그인 → (첫 방문 시) 약관 동의 → API 키 페이지
 */
export const Step2GoogleStudioMockup: React.FC = () => (
  <BrowserScreenshotFrame
    url="https://aistudio.google.com/apikey"
    tabTitle="Google AI Studio"
    caption="① Google 계정 선택 → ② 첫 방문이면 약관 동의 → ③ API 키 페이지로 이동합니다. 이미 동의한 계정은 약관 창이 생략됩니다."
  >
    <div className="p-4 sm:p-5 space-y-2.5">
      {/* ① Google 로그인 계정 선택 카드 */}
      <div className="max-w-sm mx-auto rounded-xl bg-white p-3.5 shadow-lg border border-slate-200 text-slate-800 relative">
        <div className="flex items-center gap-1.5">
          <span className="w-5 h-5 rounded-full bg-white border border-slate-200 flex items-center justify-center text-[11px] font-extrabold">
            <span className="text-[#4285F4]">G</span>
          </span>
          <span className="text-xs font-bold">Google에 로그인</span>
        </div>
        <p className="text-[10px] text-slate-500 mt-1">
          AI Studio를 사용하려면 Google 계정을 선택하세요
        </p>
        <div className="relative mt-2.5 flex items-center gap-2 rounded-lg border-2 border-dashed border-[#E6002D]/70 bg-[#F8FAFD] px-2.5 py-2">
          <span className="w-6 h-6 rounded-full bg-[#1A73E8] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
            G
          </span>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold truncate">teacher@gmail.com</div>
            <div className="text-[9px] text-slate-500">개인 Gmail 계정 (권장)</div>
          </div>
          <span className={`absolute -top-2.5 right-2 ${CALLOUT_BADGE}`}>① 계정 선택</span>
        </div>
      </div>

      <div className="text-center text-[11px] font-extrabold text-slate-500">↓</div>

      {/* ② 첫 접속 시 약관 동의 (다크) */}
      <div className="relative max-w-sm mx-auto rounded-xl bg-[#232426] border border-white/10 p-3.5 shadow-lg">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-[#1c2a3f] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-[#8AB4F8]" />
          </div>
          <div>
            <div className="text-[11px] font-extrabold text-white">Google AI Studio 시작하기</div>
            <div className="text-[9px] text-slate-400">첫 방문에만 서비스 약관 동의 창이 표시됩니다</div>
          </div>
        </div>

        <div className="relative mt-2.5 rounded-lg bg-white/[0.04] border-2 border-dashed border-[#E6002D]/70 p-2.5 flex items-start gap-2">
          <span className="w-4 h-4 mt-0.5 rounded bg-[#1A73E8] text-white flex items-center justify-center shrink-0">
            <Check className="w-3 h-3 stroke-[3]" />
          </span>
          <div className="text-[10px] text-slate-200 leading-snug pr-14">
            <span className="font-semibold">Google API 서비스 약관에 동의합니다</span>
            <span className="block text-[9px] text-slate-500">
              (I consent to the Google APIs Terms of Service)
            </span>
          </div>
          <span className={`absolute -top-2.5 right-2 ${CALLOUT_BADGE}`}>② 체크</span>
        </div>

        <div className="flex items-center justify-end mt-2.5">
          <div className="relative inline-flex items-center">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#1A73E8] text-white text-[10px] font-bold shadow-sm ring-2 ring-[#E6002D] ring-offset-2 ring-offset-[#232426]">
              동의하고 계속
              <MousePointerClick className="w-3.5 h-3.5 text-white" />
            </span>
            <span className={`absolute -top-3 -right-2 ${CALLOUT_BADGE}`}>③ 클릭</span>
          </div>
        </div>
      </div>

      <div className="rounded-xl bg-[#1f2a20] border border-emerald-500/25 px-3 py-2 text-[10px] text-emerald-200 leading-relaxed">
        약관 동의 후 <strong>API 키 페이지</strong>로 이동합니다. 신규 계정은 기본 프로젝트와 API 키가 자동으로 만들어져 목록에 보일 수 있습니다.
      </div>
    </div>
  </BrowserScreenshotFrame>
);

/**
 * 3단계 스크린샷: 실제 다크 테마 AI Studio '새 키 만들기' 모달
 */
export const Step3CreateKeyMockup: React.FC = () => (
  <BrowserScreenshotFrame
    url="https://aistudio.google.com/apikey"
    tabTitle="API 키 — Google AI Studio"
    caption="목록에 키가 이미 있으면 새로 만들지 말고 4단계로 넘어가세요. 새 키가 필요할 때만 [API 키 만들기] → [키 만들기] 순서로 진행합니다."
  >
    <div className="flex min-h-[300px]">
      <StudioSidebar />
      <div className="relative flex-1 min-w-0">
        <StudioKeysHeader highlightCreate createLabel="① 클릭" />

        {/* 배경 목록 영역 (모달 뒤) */}
        <div className="p-4 space-y-3 opacity-60">
          <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5 text-[10px] text-slate-300 leading-relaxed">
            <span className="font-bold text-white">여기에 API 키가 표시되지 않나요?</span>
            <br />
            기존 Google Cloud 프로젝트는 AI Studio로 가져온 뒤 키를 만들 수 있습니다.
          </div>
          <StudioKeysTable />
        </div>

        {/* 실제 '새 키 만들기' 모달 (다크) */}
        <div className="absolute inset-0 bg-black/45 flex items-center justify-center p-3">
          <div className="w-full max-w-[350px] rounded-2xl border border-white/10 bg-[#202124] p-4 shadow-2xl space-y-3">
            <div className="flex items-start justify-between">
              <span className="text-sm font-bold text-white">새 키 만들기</span>
              <X className="w-4 h-4 text-slate-400" />
            </div>

            <div>
              <div className="text-[10px] font-semibold text-slate-400">키 이름 지정</div>
              <div className="mt-1 rounded-lg border border-white/10 bg-[#17181a] px-3 py-2 text-[11px] text-slate-100">
                Gemini API Key
              </div>
              <div className="mt-1 text-[9px] text-slate-500">
                기본 이름 그대로 두어도 됩니다 (예: DELTA 영어듣기로 바꿔도 됨)
              </div>
            </div>

            <div className="relative">
              <div className="text-[10px] font-semibold text-slate-400">가져온 프로젝트 선택</div>
              <div className="mt-1 rounded-lg border-2 border-dashed border-[#E6002D]/75 bg-[#17181a] px-3 py-2 text-[11px] text-slate-100 flex items-center justify-between gap-2">
                <span className="truncate">기본 프로젝트 (My First Project)</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </div>
              <span className={`absolute -top-2.5 right-1 ${CALLOUT_BADGE}`}>② 프로젝트 선택</span>
            </div>

            <div className="flex items-center justify-end gap-3 pt-1">
              <span className="text-[11px] font-semibold text-slate-300 px-1">취소</span>
              <div className="relative">
                <span className="inline-flex items-center gap-1 px-4 py-1.5 rounded-full bg-[#3c4043] text-white text-[11px] font-bold shadow-sm ring-2 ring-[#E6002D] ring-offset-2 ring-offset-[#202124]">
                  키 만들기
                  <MousePointerClick className="w-3.5 h-3.5 text-[#FF6B81]" />
                </span>
                <span className={`absolute -top-3 -right-2 ${CALLOUT_BADGE}`}>③ 클릭</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </BrowserScreenshotFrame>
);

/**
 * 4단계 스크린샷: 실제 다크 테마 API 키 목록에서 복사 아이콘 클릭
 */
export const Step4CopyKeyMockup: React.FC = () => (
  <BrowserScreenshotFrame
    url="https://aistudio.google.com/apikey"
    tabTitle="API 키 — Google AI Studio"
    caption="목록에서 방금 만든 키 오른쪽의 복사 아이콘(두 장 겹친 모양)을 누르세요. 키 이름을 클릭해 'API 키 세부정보' 창이 열리면 그 안의 [키 복사] 버튼을 눌러도 됩니다."
  >
    <div className="flex">
      <StudioSidebar />
      <div className="flex-1 min-w-0">
        <StudioKeysHeader />
        <StudioKeysTable highlightCopy />
        <div className="px-4 pb-4">
          <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-[10px] text-amber-100 flex items-start gap-2 leading-relaxed">
            <Copy className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-300" />
            <span>
              복사할 대상은 <strong className="text-white">AQ.</strong> 또는{' '}
              <strong className="text-white">AIza</strong>로 시작하는 <strong>API 키</strong>입니다.
              키 이름·프로젝트 이름·프로젝트 번호를 복사하지 않도록 주의하세요.
            </span>
          </div>
        </div>
      </div>
    </div>
  </BrowserScreenshotFrame>
);
