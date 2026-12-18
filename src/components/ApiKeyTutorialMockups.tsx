import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  FileText,
  KeyRound,
  Lightbulb,
  Lock,
  MousePointerClick,
  Sparkles,
  X,
} from 'lucide-react';

/**
 * 실제 크롬 브라우저 프레임 래퍼 (스크린샷 느낌 연출)
 */
const BrowserScreenshotFrame: React.FC<{
  url: string;
  tabTitle: string;
  caption?: string;
  children: React.ReactNode;
}> = ({ url, tabTitle, caption, children }) => (
  <div className="rounded-2xl border border-slate-300/90 bg-white shadow-md overflow-hidden select-none">
    {/* 크롬 상단 탭 바 */}
    <div className="bg-[#DEE1E6] px-3 pt-2 flex items-end justify-between gap-2">
      <div className="flex items-center gap-2 pb-1.5">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F56] border border-[#E0443E]" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#FFBD2E] border border-[#DEA123]" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#27C93F] border border-[#1AAB29]" />
        </div>
        <div className="ml-1.5 px-3 py-1 rounded-t-lg bg-white text-[11px] font-semibold text-slate-700 flex items-center gap-1.5 shadow-xs">
          <Sparkles className="w-3 h-3 text-[#1A73E8]" />
          <span className="truncate max-w-[180px]">{tabTitle}</span>
        </div>
      </div>
      <span className="text-[10px] font-bold text-slate-500 pb-1.5 hidden sm:inline">
        실제 화면 안내
      </span>
    </div>

    {/* 크롬 주소창 */}
    <div className="bg-white px-3 py-1.5 border-b border-slate-200 flex items-center gap-2">
      <div className="flex items-center gap-1 text-slate-400 text-[11px] font-bold">
        <span>←</span>
        <span>→</span>
        <span>↻</span>
      </div>
      <div className="flex-1 bg-[#F1F3F4] rounded-full px-3 py-1 flex items-center gap-1.5 text-[11px] text-slate-600 font-mono truncate">
        <Lock className="w-3 h-3 text-emerald-600 shrink-0" />
        <span className="truncate">{url}</span>
      </div>
    </div>

    {/* 본문 스크린샷 영역 */}
    <div className="bg-[#F8F9FA]">{children}</div>

    {caption && (
      <div className="px-3.5 py-2 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500 flex items-center justify-between gap-2">
        <span>{caption}</span>
      </div>
    )}
  </div>
);

/**
 * 2단계 스크린샷: Google AI Studio 첫 접속 및 약관 동의 화면
 */
export const Step2GoogleStudioMockup: React.FC = () => (
  <BrowserScreenshotFrame
    url="https://aistudio.google.com/app/apikey"
    tabTitle="Google AI Studio"
    caption="※ 처음 접속할 때만 약관 동의 창이 나타납니다. 이미 동의하셨다면 바로 3단계('API 키' 화면)로 이동합니다."
  >
    <div className="relative p-4 sm:p-5 bg-gradient-to-b from-[#F0F4F9] to-[#E8EEF6]">
      {/* 배경 Google AI Studio 상단바 흐릿하게 */}
      <div className="flex items-center justify-between mb-3 opacity-60">
        <div className="flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-[#1A73E8]" />
          <span className="text-xs font-bold text-slate-700">Google AI Studio</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] text-slate-500">teacher@gmail.com</span>
          <span className="w-6 h-6 rounded-full bg-[#1A73E8] text-white text-[10px] font-bold flex items-center justify-center">
            G
          </span>
        </div>
      </div>

      {/* 중앙 Google Material 약관 동의 팝업 카드 */}
      <div className="max-w-md mx-auto bg-white rounded-2xl shadow-lg border border-slate-200 p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-[#E8F0FE] flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-[#1A73E8]" />
          </div>
          <div>
            <div className="text-xs sm:text-sm font-extrabold text-slate-800">
              Welcome to Google AI Studio
            </div>
            <div className="text-[10px] text-slate-500">
              서비스 이용을 위해 약관에 동의해 주세요
            </div>
          </div>
        </div>

        {/* 체크박스 영역 + ① 콜아웃 */}
        <div className="relative p-2.5 rounded-xl bg-[#F8FAFD] border-2 border-dashed border-[#E6002D]/80 flex items-start gap-2.5">
          <span className="w-4 h-4 mt-0.5 rounded bg-[#1A73E8] text-white flex items-center justify-center shrink-0">
            <Check className="w-3 h-3 stroke-[3]" />
          </span>
          <div className="text-[11px] text-slate-700 leading-snug pr-12">
            <span className="font-semibold">I consent to the Google APIs Terms of Service</span>
            <span className="block text-[10px] text-slate-500">
              (Google API 서비스 약관에 동의합니다)
            </span>
          </div>
          <span className="absolute -top-2.5 right-2 px-2 py-0.5 rounded-full bg-[#E6002D] text-white text-[10px] font-extrabold shadow-sm">
            ① 체크
          </span>
        </div>

        {/* 계속 버튼 + ② 콜아웃 */}
        <div className="flex items-center justify-end pt-1">
          <div className="relative inline-flex items-center">
            <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#1A73E8] text-white text-xs font-bold shadow-sm ring-2 ring-[#E6002D] ring-offset-2">
              I accept / 계속
              <MousePointerClick className="w-3.5 h-3.5" />
            </span>
            <span className="absolute -top-3 -right-2 px-2 py-0.5 rounded-full bg-[#E6002D] text-white text-[10px] font-extrabold shadow-sm">
              ② 클릭
            </span>
          </div>
        </div>
      </div>
    </div>
  </BrowserScreenshotFrame>
);

/**
 * 3단계 스크린샷: Google AI Studio 최신 한국어 UI 기준
 * - 화면 1: [API 키 만들기] 버튼 → [새 키 만들기] 팝업에서 프로젝트 선택 후 [키 만들기]
 * - 화면 2: [API 키 세부정보] 팝업에서 [키 복사] (또는 API 키 우측 복사 아이콘) 클릭
 */
export const Step3CreateAndCopyMockup: React.FC = () => {
  const [scene, setScene] = useState<'create' | 'copy'>('create');

  return (
    <div className="space-y-2.5">
      {/* 화면 전환 버튼 (화면 1: 키 만들기 / 화면 2: 키 복사하기) */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setScene('create')}
          className={`flex-1 px-3 py-2 rounded-xl text-xs font-extrabold border transition flex items-center justify-center gap-1.5 ${
            scene === 'create'
              ? 'bg-[#09396A] text-white border-[#09396A] shadow-xs'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <span
            className={`w-5 h-5 rounded-full text-[10px] flex items-center justify-center font-extrabold ${
              scene === 'create' ? 'bg-white text-[#09396A]' : 'bg-slate-200 text-slate-600'
            }`}
          >
            1
          </span>
          화면 ① : API 키 만들기
        </button>
        <button
          type="button"
          onClick={() => setScene('copy')}
          className={`flex-1 px-3 py-2 rounded-xl text-xs font-extrabold border transition flex items-center justify-center gap-1.5 ${
            scene === 'copy'
              ? 'bg-[#09396A] text-white border-[#09396A] shadow-xs'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <span
            className={`w-5 h-5 rounded-full text-[10px] flex items-center justify-center font-extrabold ${
              scene === 'copy' ? 'bg-white text-[#09396A]' : 'bg-slate-200 text-slate-600'
            }`}
          >
            2
          </span>
          화면 ② : 생성된 키 복사하기
        </button>
      </div>

      {scene === 'create' ? (
        <BrowserScreenshotFrame
          url="https://aistudio.google.com/app/apikey"
          tabTitle="API 키 — Google AI Studio"
          caption="① 우측 상단 [API 키 만들기] 클릭 → ② '새 키 만들기' 창에서 프로젝트 선택(없으면 새 프로젝트 만들기) → ③ [키 만들기]를 누른 뒤 위 [화면 ②] 탭을 확인하세요!"
        >
          {/* 실제 Google AI Studio 'API 키' 상단 헤더 영역 */}
          <div className="bg-white px-4 pt-3.5 pb-3 border-b border-slate-200/90 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                API 키
              </div>

              <div className="flex items-center gap-2.5">
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700">
                  <FileText className="w-3.5 h-3.5 text-slate-600" />
                  API 빠른 시작
                </span>

                {/* ① API 키 만들기 알약 버튼 */}
                <div className="relative">
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-slate-300 text-slate-900 text-xs font-bold shadow-xs ring-2 ring-[#E6002D] ring-offset-2">
                    <KeyRound className="w-3.5 h-3.5 text-slate-700" />
                    API 키 만들기
                    <MousePointerClick className="w-3.5 h-3.5 text-[#E6002D]" />
                  </span>
                  <span className="absolute -top-2.5 -right-2 px-1.5 py-0.5 rounded-full bg-[#E6002D] text-white text-[9px] font-extrabold shadow-sm">
                    ① 클릭
                  </span>
                </div>
              </div>
            </div>

            {/* 그룹화 기준 / 필터링 기준 바 */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] sm:text-[11px]">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 font-medium">그룹화 기준</span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F1F3F4] border border-slate-300 font-bold text-slate-900">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-900" />
                  API 키
                </span>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white border border-slate-200 font-medium text-slate-600">
                  프로젝트
                </span>
              </div>

              <div className="hidden sm:flex items-center gap-1.5">
                <span className="text-slate-500 font-medium">필터링 기준</span>
                <span className="inline-flex items-center gap-3 px-3 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 font-medium">
                  모든 프로젝트
                  <ChevronDown className="w-3 h-3 text-slate-500" />
                </span>
              </div>
            </div>
          </div>

          {/* '새 키 만들기' 모달 팝업 영역 */}
          <div className="p-3.5 sm:p-4 bg-slate-900/[0.04]">
            <div className="max-w-md mx-auto bg-white rounded-2xl shadow-lg border border-slate-200/90 p-4 sm:p-5 space-y-3.5">
              {/* 모달 타이틀 */}
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900">새 키 만들기</span>
                <X className="w-4 h-4 text-slate-500" />
              </div>

              {/* 키 이름 지정 */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-600">키 이름 지정</span>
                  <span className="text-[10px] text-slate-400">기본 이름 그대로 두어도 OK</span>
                </div>
                <div className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 font-medium">
                  Gemini API Key
                </div>
              </div>

              {/* ② 가져온 프로젝트 선택 */}
              <div className="space-y-1">
                <span className="text-[11px] font-medium text-slate-600">가져온 프로젝트 선택</span>
                <div className="relative">
                  <div className="px-3 py-2 rounded-lg border-2 border-dashed border-[#E6002D]/75 bg-[#F8FAFD] text-xs text-slate-800 font-semibold flex items-center justify-between gap-2">
                    <span className="truncate">
                      기본 프로젝트 선택 <span className="text-[10px] font-normal text-slate-500">(목록에 없으면 새 프로젝트 만들기)</span>
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  </div>
                  <span className="absolute -top-2.5 right-2 px-2 py-0.5 rounded-full bg-[#E6002D] text-white text-[9px] font-extrabold shadow-sm">
                    ② 프로젝트 확인·선택
                  </span>
                </div>
              </div>

              {/* 하단 취소 / ③ 키 만들기 버튼 */}
              <div className="flex items-center justify-end gap-3 pt-1">
                <span className="text-xs font-semibold text-slate-700 px-2 py-1">취소</span>
                <div className="relative">
                  <span className="inline-flex items-center gap-1 px-4 py-1.5 rounded-full bg-white border border-slate-300 text-xs font-bold text-slate-900 shadow-xs ring-2 ring-[#E6002D] ring-offset-2">
                    키 만들기
                    <MousePointerClick className="w-3.5 h-3.5 text-[#E6002D]" />
                  </span>
                  <span className="absolute -top-2.5 -right-2 px-1.5 py-0.5 rounded-full bg-[#E6002D] text-white text-[9px] font-extrabold shadow-sm">
                    ③ 클릭
                  </span>
                </div>
              </div>
            </div>
          </div>
        </BrowserScreenshotFrame>
      ) : (
        <BrowserScreenshotFrame
          url="https://aistudio.google.com/app/apikey"
          tabTitle="API 키 세부정보 — Google AI Studio"
          caption="생성된 키를 클릭하면 열리는 'API 키 세부정보' 창에서 우측 하단 [키 복사] 버튼(또는 API 키 줄 오른쪽 복사 아이콘)을 누른 뒤 4단계로 이동하세요!"
        >
          <div className="p-3.5 sm:p-4 bg-slate-900/[0.04]">
            {/* 실제 'API 키 세부정보' 모달 재현 */}
            <div className="max-w-md mx-auto bg-white rounded-2xl border border-slate-200 shadow-lg p-4 sm:p-5 space-y-3">
              {/* 상단 제목 */}
              <div className="flex items-center justify-between">
                <span className="text-sm sm:text-base font-bold text-slate-900">
                  API 키 세부정보
                </span>
                <X className="w-4 h-4 text-slate-500" />
              </div>

              {/* 파란 안내 배너 */}
              <div className="rounded-xl bg-[#E8F0FE] px-3 py-2.5 flex items-start gap-2">
                <Lightbulb className="w-4 h-4 text-[#1967D2] shrink-0 mt-0.5" />
                <div className="text-[11px] text-slate-800 leading-snug">
                  Gemini API에서 인증 키 사용에 대한 자세한 내용은{' '}
                  <span className="text-[#1967D2] font-semibold">API 키 문서</span>를 참고하세요.
                </div>
              </div>

              {/* 세부정보 필드 목록 */}
              <div className="space-y-2.5 pt-0.5">
                {/* API 키 행 (복사 가능 강조) */}
                <div className="relative rounded-xl bg-[#F8FAFD] border border-[#1A73E8]/35 px-2.5 py-2">
                  <div className="text-[10px] font-bold text-slate-800">API 키</div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <span className="font-mono text-xs font-semibold text-slate-700 truncate">
                      AQ.Ab8RN6K9xM2pQ4rT8vW1yZ3bC6fH8QpL4v
                    </span>
                    <span
                      className="p-1 rounded-md bg-white border border-slate-200 text-slate-700 shrink-0"
                      title="이 아이콘을 눌러도 복사됩니다"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>

                {/* 이름 / 프로젝트 이름 / 프로젝트 번호 (주의: 아래 항목이 아닌 위 API 키 복사!) */}
                <div className="grid grid-cols-1 gap-2 px-1 opacity-75">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[10px] font-semibold text-slate-800">이름</div>
                      <div className="text-[11px] text-slate-500">Gemini API Key</div>
                    </div>
                    <Copy className="w-3.5 h-3.5 text-slate-400" />
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[10px] font-semibold text-slate-800">프로젝트 이름</div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        projects/123456789012
                      </div>
                    </div>
                    <Copy className="w-3.5 h-3.5 text-slate-400" />
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[10px] font-semibold text-slate-800">프로젝트 번호</div>
                      <div className="text-[11px] text-slate-500 font-mono">123456789012</div>
                    </div>
                    <Copy className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                </div>
              </div>

              {/* 하단 액션 바: 키 삭제 | cURL 빠른 시작 복사 | [키 복사] */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <span className="text-[11px] font-semibold text-slate-700">키 삭제</span>

                <div className="flex items-center gap-2.5">
                  <span className="hidden sm:inline text-[11px] font-semibold text-slate-700">
                    cURL 빠른 시작 복사
                  </span>

                  {/* ④ 키 복사 알약 버튼 */}
                  <div className="relative">
                    <span className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-white border border-slate-300 text-xs font-bold text-slate-900 shadow-xs ring-2 ring-[#E6002D] ring-offset-2">
                      키 복사
                      <MousePointerClick className="w-3.5 h-3.5 text-[#E6002D]" />
                    </span>
                    <span className="absolute -top-3 -right-2 px-1.5 py-0.5 rounded-full bg-[#E6002D] text-white text-[9px] font-extrabold shadow-sm">
                      ④ 복사!
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </BrowserScreenshotFrame>
      )}
    </div>
  );
};
