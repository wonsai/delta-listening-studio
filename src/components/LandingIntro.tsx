import { OFFLINE } from '../edition';
import React from 'react';
import {
  ArrowRight,
  BookMarked,
  FileText,
  Headphones,
  Lock,
  PenLine,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

interface LandingIntroProps {
  onEnter: () => void;
  supportTeamMode: boolean;
  onOpenSupportModeModal: () => void;
}

export const LandingIntro: React.FC<LandingIntroProps> = ({
  onEnter,
  supportTeamMode,
  onOpenSupportModeModal,
}) => {
  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-white via-[#F5F7FA] to-[#EAF2FB]/60 text-slate-900">
      <div className="delta-brand-band rounded-none" />

      {/* 우측 상단 지원단 모드 진입 버튼 */}
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-3 flex justify-end">
        <button
          type="button"
          onClick={onOpenSupportModeModal}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition shadow-2xs ${
            supportTeamMode
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
              : 'bg-white/90 text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-[#09396A]'
          }`}
          title={
            supportTeamMode
              ? '지원단 모드 활성화됨 (클릭하여 해제/확인)'
              : '지원단 비밀번호 입력 후 문항 생성 기능 활성화'
          }
        >
          {supportTeamMode ? (
            <>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>지원단 모드 ON</span>
            </>
          ) : (
            <>
              <Lock className="w-3.5 h-3.5 text-slate-500" />
              <span>지원단 모드</span>
            </>
          )}
        </button>
      </div>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-14">
        <div className="max-w-4xl w-full bg-white rounded-3xl border border-slate-200/90 shadow-lg p-8 sm:p-12 text-center">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-extrabold bg-[#EAF2FB] text-[#09396A]">
            {supportTeamMode
              ? '교사용 영어듣기 출제 지원 플랫폼'
              : '교사용 영어듣기 음원 제작 플랫폼'}
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#09396A] mt-4">
            DELTA 영어 듣기 평가 지원 스튜디오
          </h1>

          <p className="text-sm sm:text-base text-slate-600 mt-2.5 max-w-xl mx-auto leading-relaxed font-medium">
            {supportTeamMode
              ? '영어듣기 평가 출제 도움(영어 음원 제작, 문항 편집 등)'
              : '영어듣기 평가 원어민 음원(MP3) 제작 및 타임라인 편집 지원'}
          </p>

          <div className="mt-8">
            <button
              type="button"
              onClick={onEnter}
              className="group inline-flex items-center justify-center gap-2.5 px-9 py-4 rounded-2xl text-base sm:text-lg font-extrabold text-white bg-gradient-to-r from-[#09396A] to-[#357DC7] hover:from-[#072d54] hover:to-[#2868ad] shadow-md hover:shadow-lg transition-all cursor-pointer"
            >
              <span>
                {supportTeamMode ? '플랫폼 접속하기' : '음원 스튜디오 접속하기'}
              </span>
              <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-1" />
            </button>
          </div>

          {supportTeamMode ? (
            <div className="mt-10 pt-8 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-4 text-left">
              <div className="rounded-2xl bg-slate-50/90 border border-slate-200/70 p-4">
                <div className="w-9 h-9 rounded-xl bg-[#EAF2FB] text-[#09396A] flex items-center justify-center mb-3">
                  <BookMarked className="w-4 h-4" />
                </div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  2022 개정 교육과정 반영
                </h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  중·고등학교 듣기 성취기준, 수행지시어, 권장 어휘 수준 맞춤 설정
                </p>
              </div>

              <div className="rounded-2xl bg-slate-50/90 border border-slate-200/70 p-4">
                <div className="w-9 h-9 rounded-xl bg-[#EAF2FB] text-[#09396A] flex items-center justify-center mb-3">
                  <FileText className="w-4 h-4" />
                </div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  문항 설계 · 인라인 편집
                </h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  확장·통합 서답·선택형 채점 기준표 및 5지선다 객관식 문항 편집 지원
                </p>
              </div>

              <div className="rounded-2xl bg-slate-50/90 border border-slate-200/70 p-4">
                <div className="w-9 h-9 rounded-xl bg-[#EAF2FB] text-[#09396A] flex items-center justify-center mb-3">
                  <Headphones className="w-4 h-4" />
                </div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  영어 음원 · HWPX 출력
                </h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  화자별 원어민 음성(MP3) 제작 및 한글(HWPX) 원안지·시험지 다운로드
                </p>
              </div>
            </div>
          ) : (
            <div className="mt-10 pt-8 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-4 text-left">
              <div className="rounded-2xl bg-slate-50/90 border border-slate-200/70 p-4">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-3">
                  <PenLine className="w-4 h-4" />
                </div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  스크립트 직접 입력
                </h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  기존 영어 대본을 붙여넣고 화자(W:, M:, N:)별로 손쉽게 구성
                </p>
              </div>

              <div className="rounded-2xl bg-slate-50/90 border border-slate-200/70 p-4">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-3">
                  <Sparkles className="w-4 h-4" />
                </div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  {OFFLINE ? '인터넷 없이 동작' : 'AI 영어 대본 생성'}
                </h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {OFFLINE
                    ? '대본이 PC 밖으로 전송되지 않고, 자동 저장도 하지 않음'
                    : '주제·분량·어휘 수준만 선택해 원어민 구어체 대본 빠르게 작성'}
                </p>
              </div>

              <div className="rounded-2xl bg-slate-50/90 border border-slate-200/70 p-4">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-3">
                  <Headphones className="w-4 h-4" />
                </div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  원어민 MP3 · 타임라인 편집
                </h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {OFFLINE ? '내장' : 'Gemini·무료'} 원어민 음성 합성, 차임벨·간격 조절 및 합본 저장
                </p>
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 px-4 sm:px-6 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <span>
              <strong className="text-[#09396A]">
                DELTA 영어 듣기 평가 지원 스튜디오
              </strong>{' '}
              · 2022 개정 교육과정 성취기준
            </span>
          </span>
          <span>
            {supportTeamMode
              ? '교사 출제·인쇄 전용 (원어민 MP3 음원 + 한컴 HWPX 문서 출력)'
              : '교사 음원 제작 지원 (원어민 MP3 음원 제작 · 타임라인 편집)'}
          </span>
        </div>
      </footer>
    </div>
  );
};
