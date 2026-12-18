import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Download,
  FileText,
  FileCheck2,
  ClipboardCheck,
  PackageCheck,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  GenerationParams,
  ListeningItem,
  TtsConfig,
} from '../types/assessment';
import { buildCombinedExamMp3 } from '../services/ttsService';
import {
  OfficialExamOptions,
  OfficialNumberingMode,
  buildAnswerKeyHwpx,
  buildFullPackageZip,
  buildMasterSpecHwpx,
  buildOfficialExamHwpx,
  deriveDefaultCoverTitle,
  sanitizeFilename,
  summarizeOfficialExamComposition,
  triggerBlobDownload,
} from '../services/hwpxService';

interface Step4HwpxExportProps {
  items: ListeningItem[];
  params: GenerationParams;
  ttsConfig: TtsConfig;
  combinedBlob: Blob | null;
  onSetCombinedAudio: (blob: Blob | null) => void;
  onBack: () => void;
  onNext: () => void;
}

const HWPX_MIME = 'application/vnd.hancom.hwpx';

export const Step4HwpxExport: React.FC<Step4HwpxExportProps> = ({
  items,
  params,
  ttsConfig,
  combinedBlob,
  onSetCombinedAudio,
  onBack,
  onNext,
}) => {
  const [progressText, setProgressText] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const [includeTranslation, setIncludeTranslation] = useState(true);
  const [includeExplanation, setIncludeExplanation] = useState(true);

  // [원안 양식] 문제지 표지 · 인쇄 옵션 상태
  const [includeCoverPage, setIncludeCoverPage] = useState(true);
  const [coverTitle, setCoverTitle] = useState(() =>
    deriveDefaultCoverTitle(params.assessmentTitle)
  );
  const [examDate, setExamDate] = useState('2026. 00. 00.');
  const [examPeriod, setExamPeriod] = useState('1');
  const [subjectCode, setSubjectCode] = useState('01');
  const [schoolNameInput, setSchoolNameInput] = useState(
    () => params.schoolName.trim() || '○○고등학교'
  );
  const [pageCountOverride, setPageCountOverride] = useState('');
  const [numberingMode, setNumberingMode] =
    useState<OfficialNumberingMode>('exam_standard');

  const [exportingDoc, setExportingDoc] = useState<
    'official' | 'master' | 'answer' | 'zip' | null
  >(null);
  const [exportSuccessMsg, setExportSuccessMsg] = useState('');

  const examComp = summarizeOfficialExamComposition(items);
  const officialOptions: OfficialExamOptions = {
    includeCoverPage,
    coverTitle,
    examDate,
    examPeriod,
    subjectCode,
    schoolName: schoolNameInput.trim() || params.schoolName.trim() || '○○고등학교',
    pageCountOverride,
    numberingMode,
  };

  const readyAudioCount = items.filter((it) => Boolean(it.audioBlob)).length;

  const showExportBanner = (msg: string) => {
    setExportSuccessMsg(msg);
    setTimeout(() => setExportSuccessMsg(''), 4500);
  };

  const handleExportOfficialHwpx = async () => {
    setErrorMessage('');
    setExportingDoc('official');
    try {
      const bytes = await buildOfficialExamHwpx(items, params, officialOptions);
      const blob = new Blob([new Uint8Array(bytes)], { type: HWPX_MIME });
      const baseName = sanitizeFilename(params.assessmentTitle);
      const filename = `[원안_양식]_${baseName}_문제지.hwpx`;
      triggerBlobDownload(blob, filename);
      showExportBanner(
        `'${filename}' 파일이 다운로드되었습니다. (B4 2단 원안 양식 · 표지/꼬리말/저작권란 적용)`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : '원안 양식 문제지 HWPX 생성에 실패했습니다.'
      );
    } finally {
      setExportingDoc(null);
    }
  };

  const handleExportMasterHwpx = async () => {
    setErrorMessage('');
    setExportingDoc('master');
    try {
      const bytes = await buildMasterSpecHwpx(items, params, {
        includeTranslation,
        includeExplanation,
      });
      const blob = new Blob([new Uint8Array(bytes)], { type: HWPX_MIME });
      const baseName = sanitizeFilename(params.assessmentTitle);
      const filename = `${baseName}_교사용_문항명세_채점기준서.hwpx`;
      triggerBlobDownload(blob, filename);
      showExportBanner(`'${filename}' 파일이 다운로드되었습니다.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : '교사용 문항 명세서 HWPX 생성에 실패했습니다.'
      );
    } finally {
      setExportingDoc(null);
    }
  };

  const handleExportAnswerHwpx = async () => {
    setErrorMessage('');
    setExportingDoc('answer');
    try {
      const bytes = await buildAnswerKeyHwpx(items, params);
      const blob = new Blob([new Uint8Array(bytes)], { type: HWPX_MIME });
      const baseName = sanitizeFilename(params.assessmentTitle);
      const filename = `${baseName}_대본_정답_채점기준표.hwpx`;
      triggerBlobDownload(blob, filename);
      showExportBanner(`'${filename}' 파일이 다운로드되었습니다.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : '대본·채점기준 별지 HWPX 생성에 실패했습니다.'
      );
    } finally {
      setExportingDoc(null);
    }
  };

  const handleExportFullZip = async () => {
    setErrorMessage('');
    setExportingDoc('zip');
    try {
      let mergedForZip = combinedBlob;
      if (!mergedForZip && readyAudioCount > 0) {
        setProgressText('통합 패키지용 전체 합본 MP3 자동 병합 중...');
        try {
          mergedForZip = await buildCombinedExamMp3(
            items,
            ttsConfig.gapBetweenItemsSec
          );
          onSetCombinedAudio(mergedForZip);
        } catch {
          // 개별 음원만 포함하여 계속 진행
        }
      }
      setProgressText('한글(HWPX) 3종(원안 양식 포함) 및 음원 통합 ZIP 압축 중...');
      const zipBlob = await buildFullPackageZip(
        items,
        params,
        mergedForZip,
        officialOptions,
        { includeTranslation, includeExplanation }
      );
      const baseName = sanitizeFilename(params.assessmentTitle);
      const filename = `${baseName}_시험진행_통합패키지.zip`;
      triggerBlobDownload(zipBlob, filename);
      showExportBanner(
        `통합 패키지('${filename}') 다운로드가 완료되었습니다. 압축을 풀어 바로 시험을 진행하세요!`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : '통합 ZIP 패키지 생성 중 오류가 발생했습니다.'
      );
    } finally {
      setExportingDoc(null);
      setProgressText('');
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* 상단 네비게이션 및 요약 배너 */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs sm:text-sm font-bold transition"
          >
            <ArrowLeft className="w-4 h-4" />
            3단계 문항 편집
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full ${
                  params.mode === 'ib'
                    ? 'bg-blue-100 text-[#09396A]'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                {params.mode === 'ib' ? '[A·B형] 확장·통합 서답형' : '[C형] 단일 문항 (EBS·수능)'}
              </span>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                4단계 · HWPX 시험지 만들기
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {params.schoolLevel}등학교 {params.grade} · {params.subject} · 총{' '}
              <strong className="text-slate-700">{items.length}문항</strong> · 원어민 음원{' '}
              <strong className="text-emerald-700">
                {readyAudioCount}/{items.length}개
              </strong>{' '}
              준비됨
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportFullZip}
            disabled={exportingDoc !== null || items.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#09396A]/30 bg-blue-50/70 hover:bg-blue-100/80 disabled:opacity-50 text-[#09396A] text-xs sm:text-sm font-extrabold transition"
          >
            {exportingDoc === 'zip' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <PackageCheck className="w-4 h-4" />
            )}
            통합 패키지 (.zip)
          </button>

          <button
            type="button"
            onClick={onNext}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#09396A] hover:bg-[#072B50] text-white text-xs sm:text-sm font-extrabold shadow-sm transition"
          >
            5단계: 듣기 음성 스튜디오
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 알림 / 진행 상태 배너 */}
      {errorMessage && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3 text-red-800 text-sm">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-bold">작업 중 확인이 필요합니다</p>
            <p className="text-xs mt-0.5 leading-relaxed">{errorMessage}</p>
          </div>
        </div>
      )}

      {exportSuccessMsg && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 flex items-center gap-2.5 text-emerald-800 text-sm font-bold">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{exportSuccessMsg}</span>
        </div>
      )}

      {progressText && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 flex items-center gap-2.5 text-[#09396A] text-sm font-semibold">
          <Loader2 className="w-4 h-4 animate-spin text-[#357DC7] shrink-0" />
          <span>{progressText}</span>
        </div>
      )}

      {/* 한글(HWPX) 문서 및 통합 패키지 출력 */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-[#09396A] to-[#1E4E8C] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-blue-200" />
            <div>
              <h3 className="text-base font-extrabold">
                한글(HWPX) 문서 출력 · 정기고사 원안 양식 다운로드
              </h3>
              <p className="text-xs text-blue-100 mt-0.5">
                학교 정기고사 [원안_양식] (문제지 표지 · B4 2단 테두리 · 한글 자동 문제번호 · 꼬리말 · 저작권 상자) 그대로 .hwpx를 출력합니다.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs bg-white/10 px-3 py-1.5 rounded-xl">
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeTranslation}
                onChange={(e) => setIncludeTranslation(e.target.checked)}
                className="rounded text-blue-500 focus:ring-0"
              />
              <span>교사용 명세서에 우리말 해석 포함</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeExplanation}
                onChange={(e) => setIncludeExplanation(e.target.checked)}
                className="rounded text-blue-500 focus:ring-0"
              />
              <span>교사용 명세서에 출제 해설 포함</span>
            </label>
          </div>
        </div>

        {/* [원안 양식] 표지 · 꼬리말 · 번호 체계 세부 설정 패널 */}
        <div className="px-5 sm:px-6 pt-5 pb-1">
          <div className="rounded-2xl border border-blue-200/80 bg-gradient-to-br from-blue-50/70 via-white to-slate-50 p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#09396A] text-white">
                  원안 양식 설정
                </span>
                <span className="text-xs sm:text-sm font-extrabold text-slate-900">
                  문제지 표지 · 꼬리말 · 저작권란 자동 기입 정보
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <label className="inline-flex items-center gap-1.5 font-bold text-[#09396A] bg-white border border-blue-200 px-2.5 py-1 rounded-lg cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeCoverPage}
                    onChange={(e) => setIncludeCoverPage(e.target.checked)}
                    className="rounded text-[#09396A] focus:ring-0"
                  />
                  <span>1쪽 문제지 표지 포함</span>
                </label>

                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold">
                  선택형 {examComp.mcqCount}문항({examComp.mcqPoints}점)
                </span>
                {examComp.shortAnswerCount > 0 && (
                  <span className="px-2.5 py-1 rounded-lg bg-blue-100/80 text-[#09396A] font-semibold">
                    단답형 {examComp.shortAnswerCount}문항({examComp.shortAnswerPoints}점) · 5열 표 적용
                  </span>
                )}
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold">
                  서술형 {examComp.essayCount}문항({examComp.essayPoints}점)
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
                  예상 본문 {examComp.estimatedBodyPages}면 (B4 2단)
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  표지 제목
                </label>
                <input
                  type="text"
                  value={coverTitle}
                  onChange={(e) => setCoverTitle(e.target.value)}
                  disabled={!includeCoverPage}
                  placeholder="2026학년도 2학기 기말시험 문제지 표지"
                  className="w-full rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  시험일자 (좌상단 상자)
                </label>
                <input
                  type="text"
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  disabled={!includeCoverPage}
                  placeholder="2026. 12. 10."
                  className="w-full rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    교시
                  </label>
                  <input
                    type="text"
                    value={examPeriod}
                    onChange={(e) => setExamPeriod(e.target.value)}
                    disabled={!includeCoverPage}
                    placeholder="1"
                    className="w-full rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-800 text-center"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    과목코드
                  </label>
                  <input
                    type="text"
                    value={subjectCode}
                    onChange={(e) => setSubjectCode(e.target.value)}
                    disabled={!includeCoverPage}
                    placeholder="01"
                    className="w-full rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-800 text-center"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  학교명 (표지·꼬리말·저작권란)
                </label>
                <input
                  type="text"
                  value={schoolNameInput}
                  onChange={(e) => setSchoolNameInput(e.target.value)}
                  placeholder="예: ○○고등학교"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    면 수(표지 제외)
                  </label>
                  <input
                    type="text"
                    value={pageCountOverride}
                    onChange={(e) => setPageCountOverride(e.target.value)}
                    placeholder={`자동(${examComp.estimatedBodyPages})`}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-800 text-center"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    문항 번호 체계
                  </label>
                  <select
                    value={numberingMode}
                    onChange={(e) =>
                      setNumberingMode(e.target.value as OfficialNumberingMode)
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-1.5 py-1.5 text-[11px] font-semibold text-slate-800"
                  >
                    <option value="exam_standard">선택형→[서답형]</option>
                    <option value="sequential">1번~N번 순차</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-bold text-slate-700">현재 출제된 문항이 없습니다.</p>
            <p className="text-xs text-slate-500 mt-1">
              2단계 또는 3단계에서 문항을 출제한 뒤 HWPX 시험지 문서를 출력할 수 있습니다.
            </p>
          </div>
        ) : (
          <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 카드 1: 업로드된 [원안 양식] 정기고사 문제지 */}
            <div className="rounded-2xl border-2 border-[#357DC7] bg-blue-50/50 p-4 flex flex-col justify-between gap-4 shadow-sm hover:border-[#09396A] transition">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#09396A] text-white">
                    학교 정기고사 원안 양식 · B4 2단
                  </span>
                  <FileCheck2 className="w-5 h-5 text-[#09396A]" />
                </div>
                <h4 className="text-base font-extrabold text-slate-900">
                  [원안 양식] 정기고사 문제지 (.hwpx)
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  문제지 표지(시험일자·교시·과목코드·배점표·유의사항 1~5) + B4 2단 테두리 본문 + 한글 자동 문제번호(13pt 굵게, 1. / [서답형1]) + &lt;보기&gt;·포스터 상자 + 꼬리말 + 우하단 저작권 상자 완비
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportOfficialHwpx}
                disabled={exportingDoc !== null || items.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#09396A] hover:bg-[#072B50] disabled:opacity-50 text-white text-xs font-extrabold transition"
              >
                {exportingDoc === 'official' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                [원안 양식] 문제지 HWPX 다운로드
              </button>
            </div>

            {/* 카드 2: 교사용 문항 명세 · 채점기준서 */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 flex flex-col justify-between gap-4 hover:border-[#357DC7] transition">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                    교사용 문항 명세 서식
                  </span>
                  <FileText className="w-5 h-5 text-emerald-700" />
                </div>
                <h4 className="text-base font-extrabold text-slate-900">
                  교사용 문항 명세 · 채점기준서 (.hwpx)
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  표준 문항 명세 서식(가. 운영 방안 + 나. 문항 명세표 + 성취기준·수행지시어·어휘 수 + 듣기 대본 + 4열 세부 채점기준표) 전체 수록
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportMasterHwpx}
                disabled={exportingDoc !== null || items.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-extrabold transition"
              >
                {exportingDoc === 'master' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                교사용 문항 명세서 HWPX 다운로드
              </button>
            </div>

            {/* 카드 3: 대본·정답·채점기준 별지 */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 flex flex-col justify-between gap-4 hover:border-[#357DC7] transition">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                    공동 채점 · 사후 배부용
                  </span>
                  <ClipboardCheck className="w-5 h-5 text-amber-700" />
                </div>
                <h4 className="text-base font-extrabold text-slate-900">
                  대본 · 정답 · 채점기준 별지 (.hwpx)
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  문항별 정답·배점 빠른 요약표 + 영어 듣기 대본, 우리말 해석, 서답형 모범답안·세부 채점기준 및 해설 정리본
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportAnswerHwpx}
                disabled={exportingDoc !== null || items.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white text-xs font-extrabold transition"
              >
                {exportingDoc === 'answer' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                대본·채점기준 HWPX 다운로드
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
