import { OFFLINE } from '../edition';
import React from 'react';
import {
  ArrowRight,
  FileSpreadsheet,
  Headphones,
  Mic2,
  PenLine,
  Sparkles,
  CheckCircle2,
  FileText,
} from 'lucide-react';

interface StudioModeSelectorProps {
  existingItemCount: number;
  supportTeamMode: boolean;
  onSelectAudioMode: () => void;
  onSelectExamMode: () => void;
}

export const StudioModeSelector: React.FC<StudioModeSelectorProps> = ({
  existingItemCount,
  supportTeamMode,
  onSelectAudioMode,
  onSelectExamMode,
}) => {
  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-10 shadow-xs">
        <div className="text-center max-w-2xl mx-auto">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-[#EAF2FB] text-[#09396A]">
            <Sparkles className="w-3.5 h-3.5 text-[#357DC7]" />
            {supportTeamMode
              ? '작업 모드 선택 · 원하는 작업부터 바로 시작하세요'
              : '원어민 영어 듣기 음원 제작'}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#09396A] mt-3">
            {supportTeamMode
              ? '어떤 작업을 진행하시겠습니까?'
              : '음원 생성을 바로 시작해 보세요'}
          </h1>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            {supportTeamMode ? (
              <>
                원어민 영어 <b>음원(MP3)만 빠르게 제작</b>하거나, 2022 개정 교육과정 기반{' '}
                <b>듣기 문항 출제·시험지(HWPX)·음원</b>까지 한 번에 진행할 수 있습니다.
              </>
            ) : (
              <>
                {OFFLINE ? '영어 대본을 직접 입력해' : '영어 대본을 직접 입력하거나 AI로 대본을 생성해'}{' '}
                <b>원어민 MP3 음원과 시험 방송용 합본</b>을 빠르게 제작할 수 있습니다.
              </>
            )}
          </p>
        </div>

        {existingItemCount > 0 && (
          <div className="mt-5 max-w-2xl mx-auto rounded-xl bg-blue-50/80 border border-blue-200 px-4 py-2.5 text-center text-xs font-bold text-[#09396A]">
            현재 작업 중인 {supportTeamMode ? '대본/문항' : '대본'}{' '}
            <b>{existingItemCount}개</b>가 유지되고 있습니다.{' '}
            {supportTeamMode
              ? '어느 모드로 들어가도 기존 작업을 이어서 사용할 수 있습니다.'
              : '이어서 음원 제작을 진행할 수 있습니다.'}
          </div>
        )}

        <div
          className={
            supportTeamMode
              ? 'grid grid-cols-1 md:grid-cols-2 gap-5 mt-8'
              : 'max-w-xl mx-auto mt-8'
          }
        >
          {/* 카드 1: 음원 생성 전용 */}
          <button
            type="button"
            onClick={onSelectAudioMode}
            className="group relative text-left p-6 sm:p-7 rounded-2xl border-2 border-emerald-200 bg-gradient-to-b from-emerald-50/40 to-white hover:border-emerald-600 hover:shadow-lg transition-all flex flex-col justify-between gap-5 cursor-pointer"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="w-13 h-13 p-3 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                  <Headphones className="w-7 h-7" />
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-emerald-100 text-emerald-800">
                  보기·문항 없이 음원만 빠르게
                </span>
              </div>

              <h2 className="text-xl font-extrabold text-slate-900 mt-5">
                음원 생성
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                보기·발문·채점기준 생성 과정을 모두 생략하고, <b>영어 대본만 준비해 원어민 MP3 음원</b>을 바로 제작합니다.
              </p>

              <ul className="mt-5 pt-4 border-t border-emerald-100 space-y-2 text-xs text-slate-700">
                <li className="flex items-center gap-2">
                  <PenLine className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    <b>스크립트 직접 입력하기</b>: 가지고 있는 영어 대본 붙여넣기 · 화자(`W:`, `M:`) 구분
                  </span>
                </li>
{!OFFLINE && (
                <li className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    <b>AI로 대본만 생성하기</b>: 주제·분량·수준만 정해 원어민 구어체 대본 빠르게 작성
                  </span>
                </li>
)}
                <li className="flex items-center gap-2">
                  <Mic2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    <b>원어민 MP3 제작</b>: {OFFLINE ? '내장 음성(인터넷 불필요)' : 'Gemini 멀티화자 TTS / 브라우저 무료 TTS'} · 타임라인 합본 저장
                  </span>
                </li>
              </ul>
            </div>

            <div className="inline-flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-extrabold text-white bg-emerald-600 group-hover:bg-emerald-700 transition shadow-xs">
              <span>음원 생성 시작하기</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </div>
          </button>

          {/* 카드 2: 문항 생성 (지원단 모드 활성화 시에만 표시) */}
          {supportTeamMode && (
            <button
              type="button"
              onClick={onSelectExamMode}
              className="group relative text-left p-6 sm:p-7 rounded-2xl border-2 border-[#357DC7]/35 bg-gradient-to-b from-[#F4F8FD] to-white hover:border-[#09396A] hover:shadow-lg transition-all flex flex-col justify-between gap-5 cursor-pointer"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="w-13 h-13 p-3 rounded-2xl bg-[#09396A] text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                    <FileSpreadsheet className="w-7 h-7" />
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-[#EAF2FB] text-[#09396A]">
                    출제 · 편집 · HWPX · 음원 통합
                  </span>
                </div>

                <h2 className="text-xl font-extrabold text-slate-900 mt-5">
                  문항 생성
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                  평가 유형·학년·성취기준 설정부터 <b>{OFFLINE ? '문항 작성' : 'AI 문항 자동 출제'}, 인라인 편집, HWPX 시험지 출력, 원어민 음원 제작</b>까지 기존 전체 프로세스로 진행합니다.
                </p>

                <ul className="mt-5 pt-4 border-t border-blue-100 space-y-2 text-xs text-slate-700">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#357DC7] shrink-0" />
                    <span>
                      <b>확장·통합 서답/선택형(A·B형)</b> &amp; <b>수능 영어 듣기(1~17번)</b> 맞춤 문항 출제
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#357DC7] shrink-0" />
                    <span>
                      <b>자동 타당도 검수 · 인라인 편집</b> 및 학교 정기고사 원안지(HWPX) 출력
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Headphones className="w-4 h-4 text-[#357DC7] shrink-0" />
                    <span>
                      출제한 문항 대본을 그대로 <b>듣기 음성 스튜디오(MP3)</b>로 연동
                    </span>
                  </li>
                </ul>
              </div>

              <div className="inline-flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-extrabold text-white bg-gradient-to-r from-[#09396A] to-[#357DC7] group-hover:opacity-95 transition shadow-xs">
                <span>문항 생성 시작하기</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </div>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
