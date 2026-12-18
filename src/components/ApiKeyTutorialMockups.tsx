import React, { useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Lock,
  MousePointerClick,
  Plus,
  Sparkles,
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
          <span className="truncate max-w-[160px]">{tabTitle}</span>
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
    caption="※ 처음 접속할 때만 약관 동의 창이 나타납니다. 이미 동의하셨다면 바로 3단계 화면으로 이동합니다."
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
 * 3단계 스크린샷: Google AI Studio에서 API 키 생성(화면 1) & 키 복사(화면 2)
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
          tabTitle="API keys — Google AI Studio"
          caption="위 빨간 번호 순서대로 ① Get API key → ② Create API key → ③ 새 프로젝트에서 키 만들기를 눌러주세요."
        >
          {/* Google AI Studio 실제 상단 헤더 */}
          <div className="bg-white px-3.5 py-2 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#1A73E8]" />
              <span className="text-xs font-bold text-slate-800">Google AI Studio</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-semibold text-slate-600">
                Free tier
              </span>
              <span className="w-5 h-5 rounded-full bg-[#1A73E8] text-white text-[10px] font-bold flex items-center justify-center">
                G
              </span>
            </div>
          </div>

          <div className="grid grid-cols-12 min-h-[215px]">
            {/* 좌측 Google Material 사이드바 */}
            <div className="col-span-4 sm:col-span-3 bg-[#F0F4F9] border-r border-slate-200 p-2 space-y-1.5">
              <div className="px-2 py-1.5 rounded-full bg-white border border-slate-200 text-[10px] font-semibold text-slate-500 truncate">
                + Create prompt
              </div>
              <div className="px-2 py-1 text-[10px] text-slate-500 truncate">My Library</div>

              {/* ① Get API key 메뉴 강조 */}
              <div className="relative pt-1">
                <div className="px-2.5 py-1.5 rounded-full bg-[#D3E3FD] text-[#041E49] text-[11px] font-extrabold flex items-center gap-1.5 ring-2 ring-[#E6002D]">
                  <KeyRound className="w-3.5 h-3.5 text-[#1A73E8] shrink-0" />
                  <span className="truncate">Get API key</span>
                </div>
                <span className="absolute -top-1.5 -right-1 px-1.5 py-0.5 rounded-full bg-[#E6002D] text-white text-[9px] font-extrabold shadow-sm">
                  ①
                </span>
              </div>

              <div className="px-2 py-1 text-[10px] text-slate-400 truncate">Documentation</div>
            </div>

            {/* 우측 메인 API Keys 화면 */}
            <div className="col-span-8 sm:col-span-9 bg-white p-3.5 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-extrabold text-slate-800">API keys</div>
                  <div className="text-[10px] text-slate-500">
                    Quickly create and manage your Gemini API keys
                  </div>
                </div>

                {/* ② Create API key 버튼 강조 */}
                <div className="relative">
                  <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#1A73E8] text-white text-[11px] font-bold shadow-sm ring-2 ring-[#E6002D] ring-offset-2">
                    <Plus className="w-3.5 h-3.5" />
                    Create API key
                    <MousePointerClick className="w-3 h-3 ml-0.5" />
                  </span>
                  <span className="absolute -top-2.5 -right-2 px-1.5 py-0.5 rounded-full bg-[#E6002D] text-white text-[9px] font-extrabold shadow-sm">
                    ② 클릭
                  </span>
                </div>
              </div>

              {/* ③ 프로젝트 선택 팝업 미리보기 */}
              <div className="relative rounded-xl border border-slate-200 bg-[#F8FAFD] p-3 shadow-xs">
                <div className="text-[10px] font-bold text-slate-500 mb-2">
                  버튼을 누르면 아래와 같은 선택 창이 뜹니다:
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-lg border-2 border-dashed border-[#E6002D]/80 px-3 py-2">
                  <div>
                    <div className="text-[11px] font-extrabold text-[#1A73E8]">
                      Create API key in new project
                    </div>
                    <div className="text-[10px] text-slate-500">
                      (새 프로젝트에서 API 키 만들기 — 처음이라면 이것을 클릭!)
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-[#E6002D] text-white text-[10px] font-extrabold shrink-0">
                    ③ 선택
                  </span>
                </div>
              </div>
            </div>
          </div>
        </BrowserScreenshotFrame>
      ) : (
        <BrowserScreenshotFrame
          url="https://aistudio.google.com/app/apikey"
          tabTitle="API key created — Google AI Studio"
          caption="생성된 AIzaSy... 키 옆의 [Copy] 버튼을 누르면 클립보드에 자동 복사됩니다. 이제 4단계로 넘어가세요!"
        >
          {/* Google AI Studio 실제 상단 헤더 */}
          <div className="bg-white px-3.5 py-2 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#1A73E8]" />
              <span className="text-xs font-bold text-slate-800">Google AI Studio</span>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
              Free tier (무료)
            </span>
          </div>

          <div className="p-4 sm:p-5 bg-[#F0F4F9] space-y-3">
            {/* 생성 완료 팝업 모형 */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-md p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </span>
                  <span className="text-xs sm:text-sm font-extrabold text-slate-800">
                    API key generated (키가 생성되었습니다!)
                  </span>
                </div>
              </div>

              {/* 복사 박스 + ④ 강조 */}
              <div className="relative rounded-xl bg-[#F8FAFD] border-2 border-[#1A73E8]/30 p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold text-slate-500">Your Gemini API key</div>
                  <div className="font-mono text-xs sm:text-sm font-bold text-slate-800 truncate mt-0.5">
                    AIzaSyD9xK2mN7pQ4rT8vW1yZ3bC6fH8QpL4v
                  </div>
                </div>

                <div className="relative shrink-0">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A73E8] text-white text-xs font-extrabold shadow-sm ring-2 ring-[#E6002D] ring-offset-2">
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </span>
                  <span className="absolute -top-3 -right-2 px-1.5 py-0.5 rounded-full bg-[#E6002D] text-white text-[9px] font-extrabold shadow-sm">
                    ④ 복사!
                  </span>
                </div>
              </div>

              {/* 하단 API Keys 테이블 행 예시 */}
              <div className="rounded-lg border border-slate-200 overflow-hidden text-[10px]">
                <div className="grid grid-cols-12 bg-slate-50 px-2.5 py-1.5 font-bold text-slate-500 border-b border-slate-200">
                  <div className="col-span-4">Project</div>
                  <div className="col-span-5">API key</div>
                  <div className="col-span-3 text-right">Plan</div>
                </div>
                <div className="grid grid-cols-12 px-2.5 py-2 items-center bg-white text-slate-700">
                  <div className="col-span-4 font-semibold truncate">Gemini API</div>
                  <div className="col-span-5 font-mono text-[#1A73E8] truncate">AIzaSy...pL4v</div>
                  <div className="col-span-3 text-right">
                    <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold">
                      Free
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
