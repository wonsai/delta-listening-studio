import React from 'react';
import {
  Sparkles,
  CheckCircle2,
  ArrowRight,
  GraduationCap,
  FileSpreadsheet,
  ListChecks,
} from 'lucide-react';
import {
  AssessmentMode,
  GenerationParams,
  SchoolLevel,
  VocabLevelId,
} from '../types/assessment';
import {
  EVAL_PURPOSES,
  getSubjectInfo,
  getSubjectsForSchoolAndGrade,
} from '../data/taxonomy';
import { getGradeCorpusProfile } from '../data/corpusBenchmarks';

function getRecommendedWordCount(
  mode: AssessmentMode,
  schoolLevel: SchoolLevel,
  grade: string
): number {
  const profile = getGradeCorpusProfile(schoolLevel, grade);
  if (mode === 'ib') {
    return Math.round((profile.recommendedWordCount * 1.15) / 5) * 5;
  }
  return profile.recommendedWordCount;
}

interface Step1Props {
  params: GenerationParams;
  onChangeParams: (patch: Partial<GenerationParams>) => void;
  onNext: () => void;
}

export const Step1TypeGrade: React.FC<Step1Props> = ({
  params,
  onChangeParams,
  onNext,
}) => {
  const handleModeSelect = (mode: AssessmentMode) => {
    const nextTargetWc = getRecommendedWordCount(
      mode,
      params.schoolLevel,
      params.grade
    );
    if (mode === 'std') {
      onChangeParams({
        mode: 'std',
        questionFormatMode: 'auto',
        questionFormats: ['mcq_5'],
        stdTypeMode: 'auto',
        evalPurpose: EVAL_PURPOSES.includes(params.evalPurpose)
          ? params.evalPurpose
          : '정기시험',
        targetWordCount: nextTargetWc,
        selectedStandards: [],
        selectedSkills: [],
      });
    } else {
      onChangeParams({
        mode: 'ib',
        questionFormatMode: 'auto',
        questionFormats: [
          'ib_mcq_3',
          'gap_poster',
          'ib_multi_true',
          'short_en',
          'ib_speaker_match',
          'ib_match_info',
        ],
        evalPurpose: EVAL_PURPOSES.includes(params.evalPurpose)
          ? params.evalPurpose
          : '정기시험',
        targetWordCount: nextTargetWc,
        selectedStandards: [],
        selectedSkills: [],
      });
    }
  };

  const handleSchoolLevelChange = (level: SchoolLevel) => {
    if (level === '중') {
      onChangeParams({
        schoolLevel: '중',
        grade: '2학년',
        subject: '영어',
        vocabLevelId: 'mid_basic',
        targetWordCount: getRecommendedWordCount(params.mode, '중', '2학년'),
        selectedStandards: [],
        selectedSkills: [],
      });
    } else {
      onChangeParams({
        schoolLevel: '고',
        grade: '1학년',
        subject: '공통영어1',
        vocabLevelId: 'high1_common',
        targetWordCount: getRecommendedWordCount(params.mode, '고', '1학년'),
        selectedStandards: [],
        selectedSkills: [],
      });
    }
  };

  const handleGradeChange = (grade: string) => {
    const validList = getSubjectsForSchoolAndGrade(params.schoolLevel, grade);
    const currentStillValid = validList.some((s) => s.subject === params.subject);

    let nextSubj = params.subject;
    let vocabLevelId: VocabLevelId = params.vocabLevelId;
    const targetWordCount = getRecommendedWordCount(
      params.mode,
      params.schoolLevel,
      grade
    );

    if (params.schoolLevel === '고') {
      if (grade === '1학년') {
        nextSubj = currentStillValid ? params.subject : '공통영어1';
      } else if (grade === '2학년') {
        nextSubj = currentStillValid ? params.subject : '영어Ⅰ';
      } else {
        nextSubj = currentStillValid ? params.subject : '영어Ⅱ';
      }
      vocabLevelId =
        getSubjectInfo(nextSubj)?.recommendedVocabLevel || vocabLevelId;
    } else {
      nextSubj = '영어';
      vocabLevelId = 'mid_basic';
    }

    onChangeParams({
      grade,
      subject: nextSubj,
      vocabLevelId,
      targetWordCount,
      selectedStandards: nextSubj === params.subject ? params.selectedStandards : [],
    });
  };

  const handleSubjectChange = (nextSubject: string) => {
    const subjMeta = getSubjectInfo(nextSubject);
    onChangeParams({
      subject: nextSubject,
      vocabLevelId: subjMeta?.recommendedVocabLevel || params.vocabLevelId,
      selectedStandards: [],
    });
  };

  const availableSubjects = getSubjectsForSchoolAndGrade(
    params.schoolLevel,
    params.grade
  );
  const subjectCategories = Array.from(
    new Set(availableSubjects.map((s) => s.category))
  );
  const selectedSubjectMeta = getSubjectInfo(params.subject);

  return (
    <div className="space-y-6">
      {/* 안내 헤더 */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#357DC7] uppercase tracking-wider mb-1">
              <Sparkles className="w-4 h-4" />
              1단계 · 평가 유형 및 학년 선택
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#09396A]">
              어떤 방식의 영어듣기 문항을 만들까요?
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              평가 유형과 학년·과목만 고르면 다음 화면에서 바로 출제할 수 있습니다.
            </p>
          </div>
        </div>

        {/* 평가 유형 선택 대형 카드 2종 */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
          {/* 확장·통합형 카드 */}
          <button
            type="button"
            onClick={() => handleModeSelect('ib')}
            className={`relative text-left p-5 rounded-2xl border-2 transition-all ${
              params.mode === 'ib'
                ? 'border-[#09396A] bg-[#F4F8FD] shadow-md ring-2 ring-[#357DC7]/20'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#09396A] text-white flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              {params.mode === 'ib' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold bg-[#09396A] text-white">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  선택됨
                </span>
              )}
            </div>

            <div className="mt-3.5">
              <div className="inline-block px-2 py-0.5 rounded text-[11px] font-bold bg-blue-100 text-[#09396A] mb-1">
                A·B형 · 수행평가 / 서답형 추천
              </div>
              <h2 className="text-lg font-extrabold text-slate-900">
                확장 · 통합 서답형
              </h2>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                5지선다부터 빈칸 완성·단답형·화자 매칭·서술형까지 다양한 사고력 문항과 채점 기준표를 함께 만듭니다.
              </p>
            </div>

            <div className="mt-3.5 pt-3 border-t border-slate-200/80 flex flex-wrap gap-1.5">
              {['5지선다', '빈칸 완성', '단답·서술형', '화자·정보 매칭', '채점 기준표 자동'].map(
                (tag) => (
                  <span
                    key={tag}
                    className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-white border border-slate-200 text-slate-700"
                  >
                    {tag}
                  </span>
                )
              )}
            </div>
          </button>

          {/* 수능·EBS 단일형 카드 */}
          <button
            type="button"
            onClick={() => handleModeSelect('std')}
            className={`relative text-left p-5 rounded-2xl border-2 transition-all ${
              params.mode === 'std'
                ? 'border-[#09396A] bg-[#F4F8FD] shadow-md ring-2 ring-[#357DC7]/20'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-700 text-white flex items-center justify-center shrink-0">
                <ListChecks className="w-5 h-5" />
              </div>
              {params.mode === 'std' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold bg-[#09396A] text-white">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  선택됨
                </span>
              )}
            </div>

            <div className="mt-3.5">
              <div className="inline-block px-2 py-0.5 rounded text-[11px] font-bold bg-slate-200 text-slate-700 mb-1">
                C형 · 정기시험 / 듣기평가 추천
              </div>
              <h2 className="text-lg font-extrabold text-slate-900">
                수능 · EBS 5지선다형
              </h2>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                EBS·시도교육청·수능 1~17번 유형(목적·의견·할 일·금액·도표·응답 등)을 1지문 1문항 5지선다로 출제합니다.
              </p>
            </div>

            <div className="mt-3.5 pt-3 border-t border-slate-200/80 flex flex-wrap gap-1.5">
              {['100% 5지선다', '수능 1~17번 유형', '한·영 보기 자동', '정답·오답 해설'].map(
                (tag) => (
                  <span
                    key={tag}
                    className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-white border border-slate-200 text-slate-700"
                  >
                    {tag}
                  </span>
                )
              )}
            </div>
          </button>
        </div>
      </div>

      {/* 학교급 · 학년 · 과목 · 문서 기본 정보 */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
        <div className="flex items-center gap-2 mb-4">
          <GraduationCap className="w-5 h-5 text-[#09396A]" />
          <h2 className="text-base font-extrabold text-slate-900">
            대상 학교급 · 학년 · 과목 및 평가 정보
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* 학교급 */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-2">
              학교급 선택
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['고', '중'] as SchoolLevel[]).map((lv) => (
                <button
                  key={lv}
                  type="button"
                  onClick={() => handleSchoolLevelChange(lv)}
                  className={`py-2.5 px-3 rounded-xl text-sm font-bold border transition ${
                    params.schoolLevel === lv
                      ? 'bg-[#09396A] text-white border-[#09396A]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {lv === '고' ? '고등학교' : '중학교'}
                </button>
              ))}
            </div>
          </div>

          {/* 학년 */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-2">
              학년 선택
            </label>
            <div className="grid grid-cols-3 gap-2">
              {['1학년', '2학년', '3학년'].map((gr) => (
                <button
                  key={gr}
                  type="button"
                  onClick={() => handleGradeChange(gr)}
                  className={`py-2.5 px-3 rounded-xl text-sm font-bold border transition ${
                    params.grade === gr
                      ? 'bg-[#357DC7] text-white border-[#357DC7]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {gr}
                </button>
              ))}
            </div>
          </div>

          {/* 과목 */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs font-bold text-slate-700">
                과목 선택 (2022 개정 · 듣기 성취기준 과목)
              </label>
              <span className="text-[11px] font-semibold text-[#357DC7]">
                {params.schoolLevel === '고'
                  ? params.grade === '1학년'
                    ? `고1 공통과목 (${availableSubjects.length}종)`
                    : `${params.grade} 선택과목 (${availableSubjects.length}종)`
                  : '중학교 공통 교육과정'}
              </span>
            </div>
            <select
              value={
                params.subject === '중학교 영어' ? '영어' : params.subject
              }
              onChange={(e) => handleSubjectChange(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#357DC7]"
            >
              {subjectCategories.length > 1
                ? subjectCategories.map((cat) => (
                    <optgroup key={cat} label={`[${cat}]`}>
                      {availableSubjects
                        .filter((s) => s.category === cat)
                        .map((s) => (
                          <option key={s.subject} value={s.subject}>
                            {s.subject} ({s.category} · {s.vocabWords.toLocaleString()}단어 이내)
                          </option>
                        ))}
                    </optgroup>
                  ))
                : availableSubjects.map((s) => (
                    <option key={s.subject} value={s.subject}>
                      {s.schoolLevel === '중'
                        ? `${s.subject} (중학교 1~3학년 · ${s.vocabWords.toLocaleString()}단어 이내)`
                        : `${s.subject} (${s.category}${
                            s.curriculumNote ? ` · ${s.curriculumNote}` : ''
                          } · ${s.vocabWords.toLocaleString()}단어 이내)`}
                    </option>
                  ))}
            </select>
            {selectedSubjectMeta && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                <span className="px-1.5 py-0.5 rounded bg-[#EAF2FB] text-[#09396A] font-bold">
                  {selectedSubjectMeta.category}
                </span>
                <span>
                  코드 <b>[{selectedSubjectMeta.codePrefix}]</b> · [별표 3] 권장 어휘{' '}
                  <b>{selectedSubjectMeta.vocabWords.toLocaleString()}단어 이내</b>
                  {selectedSubjectMeta.curriculumNote
                    ? ` (${selectedSubjectMeta.curriculumNote})`
                    : ''}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-5 pt-5 border-t border-slate-100">
          {/* 평가 방법/목적 (정기시험 / 수행평가 2버튼 토글) */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              평가 활용 방법 (원안지 표기)
            </label>
            <div className="grid grid-cols-2 gap-2">
              {EVAL_PURPOSES.map((ep) => {
                const activeVal = EVAL_PURPOSES.includes(params.evalPurpose)
                  ? params.evalPurpose
                  : EVAL_PURPOSES[0];
                const isSelected = activeVal === ep;
                return (
                  <button
                    key={ep}
                    type="button"
                    onClick={() => onChangeParams({ evalPurpose: ep })}
                    className={`py-2.5 px-3 rounded-xl text-sm font-bold border transition ${
                      isSelected
                        ? 'bg-[#09396A] text-white border-[#09396A] shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {ep}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 문서 제목 */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              출제 문서 제목 (HWPX 상단 표기)
            </label>
            <input
              type="text"
              value={params.assessmentTitle}
              onChange={(e) => onChangeParams({ assessmentTitle: e.target.value })}
              placeholder="예: 2026학년도 1학기 영어듣기 평가 출제 원안"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#357DC7]"
            />
          </div>

          {/* 학교명 */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              학교명 <span className="text-slate-400 font-normal">(선택 · 학생용 시험지 표기)</span>
            </label>
            <input
              type="text"
              value={params.schoolName}
              onChange={(e) => onChangeParams({ schoolName: e.target.value })}
              placeholder="예: ○○고등학교"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#357DC7]"
            />
          </div>
        </div>

        {/* 다음 단계 버튼 */}
        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onNext}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-extrabold text-white bg-[#09396A] hover:bg-[#0c4b8a] shadow-sm transition"
          >
            다음 단계: 출제 조건 선택 및 바로 출제
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
