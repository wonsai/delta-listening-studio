import { OFFLINE } from '../edition';
import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Sparkles,
  BookMarked,
  Sliders,
  MessageSquareText,
  Layers,
  ChevronDown,
  ChevronUp,
  Loader2,
  Edit3,
  Compass,
  Minus,
  Plus,
  Wand2,
  RotateCcw,
  Settings2,
  AlertCircle,
  KeyRound,
  Square,
  Check,
  ClipboardCopy,
} from 'lucide-react';
import {
  DifficultyLevel,
  DistributionMode,
  GenerationParams,
  McqOptionLanguageMode,
  McqPromptLanguageMode,
  VocabLevelId,
} from '../types/assessment';
import {
  DIRECTIVES,
  EXPRESSION_GROUPS,
  IB_SKILLS,
  STD_SKILLS,
  STRUCTURE_ITEMS,
  TEXT_TYPES,
  TOPICS,
  VOCAB_LEVELS,
  getAchievementStandardsForSubject,
  getDefaultEnglishOptionSkills,
  getListeningPrimaryStandardsForSubject,
  getSubjectInfo,
} from '../data/taxonomy';
import { PAST_DB_STATS } from '../data/pastItemsDb';
import { QuestionDistributionPanel } from './QuestionDistributionPanel';

interface Step2Props {
  params: GenerationParams;
  onChangeParams: (patch: Partial<GenerationParams>) => void;
  onBack: () => void;
  onGenerate: () => void;
  onCancelGenerate?: () => void;
  onSkipToEditor: () => void;
  generating: boolean;
  generateElapsedSec?: number;
  statusMessage: string;
  generateError?: string | null;
  existingItemCount?: number;
  hasApiKey?: boolean;
  onOpenApiKeyModal?: () => void;
  onOpenManualWebAssist?: () => void;
}

type WizardStep = 1 | 2 | 3 | 4;

function sumCounts(map: Record<string, number | undefined>): number {
  return Object.values(map).reduce<number>((acc, v) => acc + (Number(v) || 0), 0);
}

function clampCountsToMax<K extends string>(
  counts: Partial<Record<K, number>>,
  maxTotal: number
): Partial<Record<K, number>> {
  const next: Partial<Record<K, number>> = { ...counts };
  let total = sumCounts(next as Record<string, number | undefined>);
  if (total <= maxTotal) return next;

  const keys = Object.keys(next).reverse() as K[];
  for (const k of keys) {
    if (total <= maxTotal) break;
    const cur = Number(next[k] || 0);
    if (cur > 0) {
      const dec = Math.min(cur, total - maxTotal);
      const updated = cur - dec;
      if (updated <= 0) {
        delete next[k];
      } else {
        next[k] = updated;
      }
      total -= dec;
    }
  }
  return next;
}

function buildRecommendedTextCounts(total: number): Record<string, number> {
  const order = [
    '대화문',
    '담화문(안내 방송)',
    '대화문',
    '담화문(음성 메시지)',
    '대화문',
    '담화문(강연·발표)',
    '인터뷰',
    '대화문',
    '담화문(안내 방송)',
    '토론·의견 교환',
  ];
  const res: Record<string, number> = {};
  for (let i = 0; i < total; i++) {
    const key = order[i % order.length];
    res[key] = (res[key] || 0) + 1;
  }
  return res;
}

export const Step2Parameters: React.FC<Step2Props> = ({
  params,
  onChangeParams,
  onBack,
  onGenerate,
  onCancelGenerate,
  onSkipToEditor,
  generating,
  generateElapsedSec = 0,
  statusMessage,
  generateError,
  existingItemCount = 0,
  hasApiKey = true,
  onOpenApiKeyModal,
  onOpenManualWebAssist,
}) => {
  const [setupMode, setSetupMode] = useState<'simple' | 'advanced'>('simple');
  const [wizardStep, setWizardStep] = useState<WizardStep>(1);
  const [showMcqMapping, setShowMcqMapping] = useState(false);
  const [showExpressions, setShowExpressions] = useState(false);
  const [stdDomainTab, setStdDomainTab] = useState<'first' | 'second' | 'all'>('first');
  const [activePresetId, setActivePresetId] = useState<string>('');

  const goWizardStep = (next: WizardStep) => {
    setWizardStep(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const standards = getAchievementStandardsForSubject(params.subject);
  const primaryStandards = getListeningPrimaryStandardsForSubject(params.subject);
  const subjectMeta = getSubjectInfo(params.subject);
  const availableDomains = Array.from(new Set(standards.map((s) => s.domain)));
  const visibleStandards =
    availableDomains.length <= 1 || stdDomainTab === 'all'
      ? standards
      : stdDomainTab === 'second' && availableDomains[1]
      ? standards.filter((s) => s.domain === availableDomains[1])
      : standards.filter((s) => s.domain === availableDomains[0]);
  const skillsList = params.mode === 'ib' ? IB_SKILLS : STD_SKILLS;
  const activeDirectiveMeta = DIRECTIVES.find(
    (d) => d.value === params.selectedDirective
  );

  const toggleArrayItem = <T extends string>(
    arr: T[],
    val: T,
    minOne = false
  ): T[] => {
    if (arr.includes(val)) {
      if (minOne && arr.length <= 1) return arr;
      return arr.filter((x) => x !== val);
    }
    return [...arr, val];
  };

  const handleItemCountChange = (newCount: number) => {
    const clampedFmt = clampCountsToMax(
      params.questionFormatCounts || {},
      newCount
    );
    const clampedStd = clampCountsToMax(
      params.stdTypeCounts || {},
      newCount
    ) as Record<string, number>;
    const clampedTxt = clampCountsToMax(
      params.textTypeCounts || {},
      newCount
    ) as Record<string, number>;

    onChangeParams({
      itemCount: newCount,
      questionFormatCounts: clampedFmt,
      stdTypeCounts: clampedStd,
      textTypeCounts: clampedTxt,
    });
  };

  const formatAllocated = sumCounts(
    (params.questionFormatCounts || {}) as Record<string, number | undefined>
  );
  const formatRemaining = Math.max(0, params.itemCount - formatAllocated);
  const stdAllocated = sumCounts(params.stdTypeCounts || {});
  const textAllocated = sumCounts(params.textTypeCounts || {});
  const textRemaining = Math.max(0, params.itemCount - textAllocated);

  const handleAdjustTextTypeCount = (typeId: string, delta: number) => {
    const currentMap = { ...(params.textTypeCounts || {}) };
    const curVal = Number(currentMap[typeId] || 0);
    if (delta > 0 && textAllocated >= params.itemCount) return;
    const nextVal = Math.max(0, curVal + delta);
    if (nextVal === 0) {
      delete currentMap[typeId];
    } else {
      currentMap[typeId] = nextVal;
    }
    onChangeParams({ textTypeCounts: currentMap });
  };

  const handleSwitchTextTypeMode = (mode: DistributionMode) => {
    if (mode === 'counts' && sumCounts(params.textTypeCounts || {}) === 0) {
      onChangeParams({
        textTypeMode: 'counts',
        textTypeCounts: buildRecommendedTextCounts(params.itemCount),
      });
    } else {
      onChangeParams({ textTypeMode: mode });
    }
  };

  const hasMcqSelected =
    params.mode === 'std' ||
    (params.questionFormatMode === 'counts'
      ? Number(params.questionFormatCounts?.mcq_5 || 0) > 0 ||
        Number(params.questionFormatCounts?.ib_mcq_3 || 0) > 0 ||
        (formatRemaining > 0 &&
          (params.questionFormats.includes('mcq_5') ||
            params.questionFormats.includes('ib_mcq_3')))
      : params.questionFormats.includes('mcq_5') ||
        params.questionFormats.includes('ib_mcq_3'));

  const mcqOptionLanguage: McqOptionLanguageMode =
    params.mcqOptionLanguage || 'auto';
  const mcqPromptLanguage: McqPromptLanguageMode =
    params.mcqPromptLanguage || 'ko';
  const activeEnglishSkillSet = new Set(
    params.mcqEnglishSkills || getDefaultEnglishOptionSkills()
  );
  const currentModeDefaultEnSkills = getDefaultEnglishOptionSkills(params.mode);
  const currentModeEnSkills = skillsList.filter((s) =>
    activeEnglishSkillSet.has(s.value)
  );
  const currentModeKoSkills = skillsList.filter(
    (s) => !activeEnglishSkillSet.has(s.value)
  );
  const isAutoMappingCustomized =
    currentModeEnSkills.length !== currentModeDefaultEnSkills.length ||
    currentModeEnSkills.some(
      (s) => !currentModeDefaultEnSkills.includes(s.value)
    );

  const isSkillEnglishOption = (skillValue: string): boolean => {
    if (mcqOptionLanguage === 'en') return true;
    if (mcqOptionLanguage === 'ko') return false;
    return activeEnglishSkillSet.has(skillValue);
  };

  const handleToggleSkillEnglishOption = (skillValue: string) => {
    const currentList =
      params.mcqEnglishSkills || getDefaultEnglishOptionSkills();
    const nextList = currentList.includes(skillValue)
      ? currentList.filter((v) => v !== skillValue)
      : [...currentList, skillValue];
    onChangeParams({ mcqEnglishSkills: nextList });
  };

  const handleResetModeOptionDefaults = () => {
    const currentModeNames = new Set(skillsList.map((s) => s.value));
    const otherModeKept = (
      params.mcqEnglishSkills || getDefaultEnglishOptionSkills()
    ).filter((v) => !currentModeNames.has(v));
    onChangeParams({
      mcqEnglishSkills: [...otherModeKept, ...currentModeDefaultEnSkills],
    });
  };

  const targetStandardsForPreview =
    params.selectedStandards.length > 0
      ? standards.filter((s) => params.selectedStandards.includes(s.text))
      : primaryStandards;

  const autoMatchedSkillPreview = Array.from(
    new Set(
      targetStandardsForPreview.map((s) =>
        params.mode === 'ib' ? s.recommendedSkillIb : s.recommendedSkillStd
      )
    )
  );

  const matchingSubtopics = TOPICS.filter((t) =>
    params.selectedTopics.includes(t.value)
  ).flatMap((t) =>
    t.subtopics.map((sub) => ({ ...sub, parentTopic: t.value }))
  );

  const estSeconds = Math.round((params.targetWordCount / 140) * 60 + 6);

  const quickPresets: Array<{
    id: string;
    title: string;
    badge: string;
    desc: string;
    patch: Partial<GenerationParams>;
  }> =
    params.mode === 'ib'
      ? [
          {
            id: 'ib_paper2_core',
            title: '확장·통합 핵심 (추천)',
            badge: '4문항 · 중',
            desc: '5지선다 · 노트 빈칸 · 참인 진술 · 화자 매칭',
            patch: {
              itemCount: 4,
              difficulty: '중',
              targetWordCount: 115,
              questionFormatMode: 'counts',
              questionFormats: [
                'ib_mcq_3',
                'gap_poster',
                'ib_multi_true',
                'ib_speaker_match',
              ],
              questionFormatCounts: {
                ib_mcq_3: 1,
                gap_poster: 1,
                ib_multi_true: 1,
                ib_speaker_match: 1,
              },
              textTypeMode: 'auto',
              selectedStandards: [],
              selectedSkills: [],
            },
          },
          {
            id: 'ib_perf',
            title: '빈칸·단답 수행평가',
            badge: '4문항 · 중',
            desc: '노트 빈칸 · 영어 단답 · 정보 매칭 · T/F 근거',
            patch: {
              itemCount: 4,
              difficulty: '중',
              targetWordCount: 115,
              questionFormatMode: 'counts',
              questionFormats: ['gap_poster', 'short_en', 'ib_match_info', 'tf_justify'],
              questionFormatCounts: {
                gap_poster: 1,
                short_en: 1,
                ib_match_info: 1,
                tf_justify: 1,
              },
              textTypeMode: 'auto',
              selectedStandards: [],
              selectedSkills: [],
            },
          },
          {
            id: 'ib_daegu_hybrid',
            title: '핵심 + 우리말 서술 혼합',
            badge: '4문항 · 중',
            desc: '5지선다 · 노트 빈칸 · 참인 진술 · 우리말 서술',
            patch: {
              itemCount: 4,
              difficulty: '중',
              targetWordCount: 115,
              questionFormatMode: 'counts',
              questionFormats: ['ib_mcq_3', 'gap_poster', 'ib_multi_true', 'short_kr'],
              questionFormatCounts: {
                ib_mcq_3: 1,
                gap_poster: 1,
                ib_multi_true: 1,
                short_kr: 1,
              },
              textTypeMode: 'auto',
              selectedStandards: [],
              selectedSkills: [],
            },
          },
          {
            id: 'ib_deep',
            title: '고난도 심화 추론 세트',
            badge: '4문항 · 상',
            desc: '화자 매칭 · 정보 매칭 · 영어 단답 · T/F 근거',
            patch: {
              itemCount: 4,
              difficulty: '상',
              targetWordCount: 140,
              questionFormatMode: 'counts',
              questionFormats: [
                'ib_speaker_match',
                'ib_match_info',
                'short_en',
                'tf_justify',
              ],
              questionFormatCounts: {
                ib_speaker_match: 1,
                ib_match_info: 1,
                short_en: 1,
                tf_justify: 1,
              },
              textTypeMode: 'auto',
              selectedStandards: [],
              selectedSkills: [],
            },
          },
        ]
      : [
          {
            id: 'std_csat_core',
            title: '수능 핵심 5문항 (추천)',
            badge: '5문항 · 중',
            desc: '목적 · 의견 · 금액 · 도표 · 긴 응답',
            patch: {
              itemCount: 5,
              difficulty: '중',
              targetWordCount: 115,
              mcqOptionLanguage: 'auto',
              stdTypeMode: 'counts',
              stdTypeCounts: {
                목적: 1,
                의견: 1,
                숫자: 1,
                도표: 1,
                긴응답: 1,
              },
              selectedSkills: ['목적', '의견', '숫자', '도표', '긴응답'],
              textTypeMode: 'auto',
              selectedStandards: [],
            },
          },
          {
            id: 'std_csat_speaking',
            title: '간접 말하기 집중',
            badge: '5문항 · 중',
            desc: '짧은 응답(2) · 긴 응답(2) · 상황(1)',
            patch: {
              itemCount: 5,
              difficulty: '중',
              targetWordCount: 115,
              mcqOptionLanguage: 'auto',
              stdTypeMode: 'counts',
              stdTypeCounts: { 짧은응답: 2, 긴응답: 2, 상황: 1 },
              selectedSkills: ['짧은응답', '긴응답', '상황'],
              textTypeMode: 'auto',
              selectedStandards: [],
            },
          },
          {
            id: 'std_csat_detail',
            title: '세부정보·담화 집중',
            badge: '5문항 · 중',
            desc: '요지 · 할 일 · 이유 · 언급안됨 · 내용일치',
            patch: {
              itemCount: 5,
              difficulty: '중',
              targetWordCount: 110,
              mcqOptionLanguage: 'auto',
              stdTypeMode: 'counts',
              stdTypeCounts: { 요지: 1, 할일: 1, 이유: 1, 언급안됨: 1, 내용일치: 1 },
              selectedSkills: ['요지', '할일', '이유', '언급안됨', '내용일치'],
              textTypeMode: 'auto',
              selectedStandards: [],
            },
          },
          {
            id: 'std_csat_mock',
            title: '수능 실전 미니세트',
            badge: '8문항 · 상',
            desc: '1~17번 전 영역 균형 배분',
            patch: {
              itemCount: 8,
              difficulty: '상',
              targetWordCount: 130,
              mcqOptionLanguage: 'auto',
              stdTypeMode: 'counts',
              stdTypeCounts: {
                목적: 1,
                의견: 1,
                숫자: 1,
                도표: 1,
                짧은응답: 1,
                긴응답: 1,
                상황: 1,
                '복합(주제+언급안됨)': 1,
              },
              selectedSkills: [
                '목적',
                '의견',
                '숫자',
                '도표',
                '짧은응답',
                '긴응답',
                '상황',
                '복합(주제+언급안됨)',
              ],
              textTypeMode: 'auto',
              selectedStandards: [],
            },
          },
        ];

  const applyQuickPreset = (preset: (typeof quickPresets)[number]) => {
    setActivePresetId(preset.id);
    onChangeParams(preset.patch);
  };

  // 각 위저드 단계별 짧은 요약 라벨
  const step1Summary = `${params.itemCount}문항 · 난이도 ${params.difficulty} · ${params.targetWordCount}단어`;
  const step2Summary =
    params.mode === 'std'
      ? params.stdTypeMode === 'counts'
        ? `수능 개수 지정 (${stdAllocated}/${params.itemCount})`
        : params.selectedSkills.length > 0
        ? `수능 ${params.selectedSkills.length}개 유형`
        : '수능 1~17번 자동'
      : params.questionFormatMode === 'counts'
      ? `유형 개수 지정 (${formatAllocated}/${params.itemCount})`
      : `${params.questionFormats.length}종 자동 균형`;
  const step3Summary =
    params.selectedTopics.length > 0
      ? `주제 ${params.selectedTopics.length}개`
      : params.customTopicDetail.trim()
      ? '직접 주제 입력'
      : '소재·담화 자동';
  const extraCount =
    params.selectedStandards.length +
    (params.selectedDirective ? 1 : 0) +
    params.selectedExpressions.length +
    params.selectedStructures.length +
    (params.extraInstructions.trim() ? 1 : 0);
  const step4Summary = extraCount > 0 ? `${extraCount}개 항목 지정` : '선택 · 자동 최적화';

  const wizardTabs: Array<{
    step: WizardStep;
    title: string;
    summary: string;
    optional?: boolean;
  }> = [
    { step: 1, title: '기본 정보', summary: step1Summary },
    { step: 2, title: '문항 형식', summary: step2Summary },
    { step: 3, title: '소재 · 어휘', summary: step3Summary },
    { step: 4, title: '교육과정 세부', summary: step4Summary, optional: true },
  ];

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      {/* 상단 컴팩트 헤더 + 간편/상세 모드 전환 */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#357DC7] uppercase tracking-wider">
              <Sliders className="w-3.5 h-3.5" />
              {setupMode === 'simple'
                ? '2단계 · 출제 조건 설정 (간편 모드)'
                : `2단계 · 상세 맞춤 설정 (${wizardStep} / 4)`}
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#09396A] mt-0.5">
              {setupMode === 'simple'
                ? '문항 수와 난이도만 고르면 바로 출제됩니다'
                : wizardStep === 1
                ? '1. 기본 출제 정보를 정해 주세요'
                : wizardStep === 2
                ? '2. 각 문항의 형식과 유형을 정해 주세요'
                : wizardStep === 3
                ? '3. 소재·주제와 어휘 조건을 정해 주세요'
                : '4. 교육과정 세부 옵션 (선택 사항)'}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              <span className="font-bold text-[#09396A]">
                {params.mode === 'ib'
                  ? '확장·통합 서답형'
                  : '수능·EBS 5지선다형'}
              </span>{' '}
              · {params.schoolLevel}등학교 {params.grade} ({params.subject}) · {params.evalPurpose}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* 간편 출제 / 상세 맞춤 전환 토글 */}
            <div className="inline-flex rounded-xl bg-slate-100 p-1 gap-1">
              <button
                type="button"
                onClick={() => setSetupMode('simple')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold transition ${
                  setupMode === 'simple'
                    ? 'bg-white text-[#09396A] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Wand2 className="w-3.5 h-3.5 text-[#357DC7]" />
                간편 출제
              </button>
              <button
                type="button"
                onClick={() => setSetupMode('advanced')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold transition ${
                  setupMode === 'advanced'
                    ? 'bg-white text-[#09396A] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Settings2 className="w-3.5 h-3.5 text-[#357DC7]" />
                상세 설정
              </button>
            </div>

            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              1단계
            </button>
          </div>
        </div>

        {/* 상세 설정 모드에서만 4단계 스텝 탭 표시 */}
        {setupMode === 'advanced' && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 pt-3 border-t border-slate-100">
            {wizardTabs.map((tab) => {
              const isActive = wizardStep === tab.step;
              const isDone = wizardStep > tab.step;
              return (
                <button
                  key={tab.step}
                  type="button"
                  onClick={() => goWizardStep(tab.step)}
                  className={`text-left px-3.5 py-2.5 rounded-xl border transition flex items-center gap-2.5 ${
                    isActive
                      ? 'bg-[#09396A] text-white border-[#09396A] shadow-sm'
                      : isDone
                      ? 'bg-[#F4F8FD] text-slate-800 border-[#357DC7]/40 hover:border-[#357DC7]'
                      : 'bg-slate-50/70 text-slate-600 border-slate-200 hover:bg-white'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 ${
                      isActive
                        ? 'bg-white text-[#09396A]'
                        : isDone
                        ? 'bg-[#357DC7] text-white'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {isDone ? <Check className="w-3.5 h-3.5" /> : tab.step}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-extrabold flex items-center gap-1 truncate">
                      <span className="truncate">{tab.title}</span>
                      {tab.optional && (
                        <span
                          className={`text-[9px] px-1.5 py-0.2 rounded-full font-bold shrink-0 ${
                            isActive
                              ? 'bg-white/20 text-white'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          선택
                        </span>
                      )}
                    </div>
                    <div
                      className={`text-[10px] truncate mt-0.5 ${
                        isActive ? 'text-blue-100' : 'text-slate-500'
                      }`}
                    >
                      {tab.summary}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* 간편 출제 모드 (1화면 핵심 설정)                                     */}
      {/* ================================================================= */}
      {setupMode === 'simple' && (
        <div className="space-y-4">
          {/* 1) 원클릭 추천 세트 */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wand2 className="w-4 h-4 text-[#357DC7]" />
                <h2 className="text-sm font-extrabold text-slate-900">
                  ① 추천 세트로 한 번에 고르기 <span className="text-xs font-normal text-slate-400">(선택)</span>
                </h2>
              </div>
              <span className="text-[11px] font-semibold text-slate-400">
                기출 {PAST_DB_STATS.totalCount.toLocaleString()}문항 기반
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {quickPresets.map((preset) => {
                const isSelected = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyQuickPreset(preset)}
                    className={`text-left p-3.5 rounded-xl border-2 transition ${
                      isSelected
                        ? 'border-[#09396A] bg-[#F4F8FD] shadow-xs'
                        : 'border-slate-200 bg-white hover:border-[#357DC7]/60 hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="text-xs font-extrabold text-[#09396A]">
                        {preset.title}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#EAF2FB] text-[#09396A] shrink-0">
                        {preset.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-snug">
                      {preset.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2) 문항 수 & 난이도 (좌우 2열 직관 배치) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 문항 수 */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-extrabold text-slate-900">
                  ② 몇 문항을 만들까요?
                </label>
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setActivePresetId('');
                      handleItemCountChange(Math.max(1, params.itemCount - 1));
                    }}
                    className="w-7 h-7 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 flex items-center justify-center text-slate-700"
                    aria-label="문항 수 감소"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="min-w-[54px] text-center px-2.5 py-1 rounded-lg bg-[#09396A] text-white text-xs font-extrabold">
                    {params.itemCount}문항
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setActivePresetId('');
                      handleItemCountChange(Math.min(10, params.itemCount + 1));
                    }}
                    className="w-7 h-7 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 flex items-center justify-center text-slate-700"
                    aria-label="문항 수 증가"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-6 gap-1.5">
                {[1, 2, 3, 4, 5, 8].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      setActivePresetId('');
                      handleItemCountChange(n);
                    }}
                    className={`py-2 rounded-xl text-xs font-bold border transition ${
                      params.itemCount === n
                        ? 'bg-[#09396A] text-white border-[#09396A] shadow-xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {n}개
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-400">
                문항 수에 맞춰 유형과 대본 길이(약 {params.targetWordCount}단어)가 자동 배분됩니다.
              </p>
            </div>

            {/* 난이도 */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3.5">
              <label className="block text-sm font-extrabold text-slate-900">
                ③ 난이도는 어느 정도로 할까요?
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {(
                  [
                    { lv: '하' as DifficultyLevel, label: '하 · 쉬움', sub: '명확한 단서' },
                    { lv: '중' as DifficultyLevel, label: '중 · 표준', sub: '정기고사 기준' },
                    { lv: '상' as DifficultyLevel, label: '상 · 심화', sub: '추론·함정 강화' },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.lv}
                    type="button"
                    onClick={() => {
                      setActivePresetId('');
                      onChangeParams({ difficulty: d.lv });
                    }}
                    className={`p-3 rounded-xl border-2 text-center transition ${
                      params.difficulty === d.lv
                        ? 'bg-[#09396A] text-white border-[#09396A] shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-sm font-extrabold">{d.label}</div>
                    <div
                      className={`text-[10px] mt-0.5 ${
                        params.difficulty === d.lv ? 'text-blue-100' : 'text-slate-400'
                      }`}
                    >
                      {d.sub}
                    </div>
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-400">
                어휘 수준은 선택한 학년·과목({params.subject})에 맞춰 자동 적용됩니다.
              </p>
            </div>
          </div>

          {/* 3) 원하는 주제·상황 (선택 사항) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <Compass className="w-4 h-4 text-[#357DC7]" />
                ④ 원하는 주제나 상황이 있나요?{' '}
                <span className="text-xs font-normal text-slate-400">(비워두면 자동으로 다양하게 출제)</span>
              </label>
              {params.selectedTopics.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChangeParams({ selectedTopics: [], selectedSubtopic: '' })}
                  className="text-[11px] font-bold text-slate-500 hover:text-rose-600"
                >
                  소재 초기화
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {TOPICS.map((topic) => {
                const isSelected = params.selectedTopics.includes(topic.value);
                return (
                  <button
                    key={topic.value}
                    type="button"
                    onClick={() => {
                      const next = isSelected
                        ? params.selectedTopics.filter((t) => t !== topic.value)
                        : [...params.selectedTopics, topic.value];
                      onChangeParams({ selectedTopics: next });
                    }}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                      isSelected
                        ? 'bg-[#09396A] text-white border-[#09396A]'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {topic.value}
                  </button>
                );
              })}
            </div>

            <input
              type="text"
              value={params.customTopicDetail}
              onChange={(e) => onChangeParams({ customTopicDetail: e.target.value })}
              placeholder="예: 학교 축제 부스 운영, 환경 보호 캠페인, 도서관 이용 안내 (입력하지 않아도 됩니다)"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#357DC7]"
            />

            {/* 상세 설정 바로가기 요약 스트립 */}
            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                자동 적용 중: <strong className="text-slate-700">{step2Summary}</strong> ·{' '}
                <strong className="text-slate-700">약 {params.targetWordCount}단어</strong> ·{' '}
                <strong className="text-slate-700">{step4Summary}</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  setSetupMode('advanced');
                  setWizardStep(2);
                }}
                className="inline-flex items-center gap-1 text-xs font-extrabold text-[#357DC7] hover:text-[#09396A] hover:underline"
              >
                <Settings2 className="w-3.5 h-3.5" />
                문항 형식·어휘·성취기준 세부 조정하기 →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 상세 맞춤 설정 모드 (기존 4단계 전체 옵션 보존)                       */}
      {/* ================================================================= */}
      {setupMode === 'advanced' && (
        <>
      {/* ================================================================= */}
      {/* STEP 2-1: 기본 정보 (문항 수 · 난이도 · 단어 수 + 원클릭 추천 세트)   */}
      {/* ================================================================= */}
      {wizardStep === 1 && (
        <div className="space-y-5">
          {/* 원클릭 추천 세트 */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wand2 className="w-4 h-4 text-[#357DC7]" />
                <h2 className="text-sm font-extrabold text-slate-900">
                  빠른 시작 · 원클릭 추천 세트 (선택 사항)
                </h2>
              </div>
              <span className="text-[11px] font-semibold text-slate-500">
                기출 DB {PAST_DB_STATS.totalCount.toLocaleString()}문항 기반
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {quickPresets.map((preset) => {
                const isSelected = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyQuickPreset(preset)}
                    className={`text-left p-3.5 rounded-xl border-2 transition ${
                      isSelected
                        ? 'border-[#09396A] bg-[#F4F8FD] shadow-xs'
                        : 'border-slate-200 bg-white hover:border-[#357DC7]/60 hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="text-xs font-extrabold text-[#09396A]">
                        {preset.title}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#EAF2FB] text-[#09396A] shrink-0">
                        {preset.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-snug">
                      {preset.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 핵심 기본 정보 3종 */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
            {/* 1) 문항 수 */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-sm font-extrabold text-slate-900">
                  ① 출제 문항 수
                </label>
                <span className="px-3 py-1 rounded-full bg-[#09396A] text-white text-xs font-extrabold">
                  총 {params.itemCount}문항
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                value={params.itemCount}
                onChange={(e) => {
                  setActivePresetId('');
                  handleItemCountChange(Number(e.target.value));
                }}
                className="w-full accent-[#09396A]"
              />
              <div className="grid grid-cols-6 gap-2">
                {[1, 2, 3, 4, 5, 8].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      setActivePresetId('');
                      handleItemCountChange(n);
                    }}
                    className={`py-2 rounded-xl text-xs font-bold border transition ${
                      params.itemCount === n
                        ? 'bg-[#09396A] text-white border-[#09396A]'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {n}문항
                  </button>
                ))}
              </div>
            </div>

            {/* 2) 난이도 */}
            <div className="pt-5 border-t border-slate-100 space-y-3">
              <label className="block text-sm font-extrabold text-slate-900">
                ② 문항 난이도
              </label>
              <div className="grid grid-cols-3 gap-3">
                {(
                  [
                    { lv: '하' as DifficultyLevel, sub: '명시적 단서 · 쉬운 구어체' },
                    { lv: '중' as DifficultyLevel, sub: '표준 일상 구어 · 적절한 재진술' },
                    { lv: '상' as DifficultyLevel, sub: '복합 추론 · 매력적 오답 강화' },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.lv}
                    type="button"
                    onClick={() => {
                      setActivePresetId('');
                      onChangeParams({ difficulty: d.lv });
                    }}
                    className={`p-3.5 rounded-xl border-2 text-center transition ${
                      params.difficulty === d.lv
                        ? 'bg-[#09396A] text-white border-[#09396A] shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-sm font-extrabold">난이도 {d.lv}</div>
                    <div
                      className={`text-[11px] mt-1 ${
                        params.difficulty === d.lv
                          ? 'text-blue-100'
                          : 'text-slate-500'
                      }`}
                    >
                      {d.sub}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* 3) 지문 단어 수 */}
            <div className="pt-5 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-sm font-extrabold text-slate-900">
                  ③ 지문당 목표 단어 수 (대본 길이)
                </label>
                <span className="text-xs font-extrabold text-[#09396A] bg-[#EAF2FB] px-3 py-1 rounded-full">
                  약 {params.targetWordCount}단어 · 재생 약 {estSeconds}초
                </span>
              </div>
              <input
                type="range"
                min={50}
                max={220}
                step={5}
                value={params.targetWordCount}
                onChange={(e) => {
                  setActivePresetId('');
                  onChangeParams({ targetWordCount: Number(e.target.value) });
                }}
                className="w-full accent-[#09396A]"
              />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { w: 85, label: '짧게 (85단어)' },
                  { w: 115, label: '표준 (115단어)' },
                  { w: 145, label: '중장문 (145단어)' },
                  { w: 175, label: '심화 (175단어)' },
                ].map((len) => (
                  <button
                    key={len.w}
                    type="button"
                    onClick={() => {
                      setActivePresetId('');
                      onChangeParams({ targetWordCount: len.w });
                    }}
                    className={`py-2 rounded-xl text-xs font-bold border transition ${
                      Math.abs(params.targetWordCount - len.w) <= 10
                        ? 'bg-[#EAF2FB] text-[#09396A] border-[#357DC7]'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {len.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* STEP 2-2: 문항 형식 · 유형 배분 + 객관식 보기 언어                   */}
      {/* ================================================================= */}
      {wizardStep === 2 && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-[#09396A]" />
                <h2 className="text-base font-extrabold text-slate-900">
                  문항 형식 · 유형 배분 (총 {params.itemCount}문항 연동)
                </h2>
              </div>
              <span className="text-xs font-bold text-[#357DC7] bg-[#EAF2FB] px-3 py-1 rounded-full">
                자동 균형 배정 또는 유형별 개수 직접 지정
              </span>
            </div>

            <QuestionDistributionPanel
              params={params}
              onChangeParams={onChangeParams}
              onClearPreset={() => setActivePresetId('')}
              showMcqLanguageBar={false}
            />
          </div>

          {/* 객관식 보기 및 발문 언어 설정 (선택형 포함 시에만 표시) */}
          {hasMcqSelected && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-slate-900">
                  객관식 보기(선택지) 및 발문 언어
                </h3>
                {mcqOptionLanguage === 'auto' && (
                  <button
                    type="button"
                    onClick={() => setShowMcqMapping((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#357DC7] hover:underline"
                  >
                    유형별 EN/KO 개별 조정
                    {showMcqMapping ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* 보기 언어 */}
                <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      {
                        id: 'auto' as McqOptionLanguageMode,
                        title: '✨ 기출 유형별 자동',
                        desc: '응답·숫자·도표는 영어, 목적·의견 등은 한국어',
                      },
                      {
                        id: 'en' as McqOptionLanguageMode,
                        title: '🅰️ 전체 영어 보기',
                        desc: '모든 객관식 선택지를 영어로 통일',
                      },
                      {
                        id: 'ko' as McqOptionLanguageMode,
                        title: '가 전체 한국어 보기',
                        desc: '모든 객관식 선택지를 한국어로 통일',
                      },
                    ] as const
                  ).map((opt) => {
                    const active = mcqOptionLanguage === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onChangeParams({ mcqOptionLanguage: opt.id })
                        }
                        className={`text-left p-3 rounded-xl border transition ${
                          active
                            ? 'bg-[#F4F8FD] border-[#09396A] ring-1 ring-[#09396A]'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="text-xs font-extrabold text-slate-900">
                          {opt.title}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                          {opt.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* 발문 언어 */}
                <div className="lg:col-span-4 grid grid-cols-2 lg:grid-cols-1 gap-2">
                  {(
                    [
                      { id: 'ko' as McqPromptLanguageMode, title: '한국어 발문 (표준)' },
                      { id: 'en' as McqPromptLanguageMode, title: '영어 발문 (영문 스타일)' },
                    ] as const
                  ).map((pm) => {
                    const active = mcqPromptLanguage === pm.id;
                    return (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() =>
                          onChangeParams({ mcqPromptLanguage: pm.id })
                        }
                        className={`text-left px-3.5 py-2.5 rounded-xl border text-xs font-extrabold transition ${
                          active
                            ? 'bg-[#F4F8FD] border-[#09396A] text-[#09396A] ring-1 ring-[#09396A]'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        {pm.title}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 유형별 EN/KO 개별 조정 (접기/펼치기) */}
              {mcqOptionLanguage === 'auto' && showMcqMapping && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-700">
                      칩을 클릭해 영어 보기 ↔ 한국어 보기를 개별 전환할 수 있습니다.
                    </span>
                    {isAutoMappingCustomized && (
                      <button
                        type="button"
                        onClick={handleResetModeOptionDefaults}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold text-[#357DC7] bg-white border border-[#357DC7]/40 hover:bg-[#EAF2FB]"
                      >
                        <RotateCcw className="w-3 h-3" />
                        기본값 복원
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="bg-white rounded-xl border border-blue-200 p-3 space-y-2">
                      <div className="text-[11px] font-extrabold text-[#09396A]">
                        🅰️ 영어 보기 유형 ({currentModeEnSkills.length})
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {currentModeEnSkills.map((sk) => (
                          <button
                            key={sk.value}
                            type="button"
                            onClick={() => handleToggleSkillEnglishOption(sk.value)}
                            className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#EAF2FB] text-[#09396A] border border-[#357DC7]/50 hover:bg-blue-100"
                          >
                            EN · {sk.csatNo ? `${sk.csatNo} ${sk.label || sk.value}` : sk.value}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
                      <div className="text-[11px] font-extrabold text-slate-700">
                        가 한국어 보기 유형 ({currentModeKoSkills.length})
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {currentModeKoSkills.map((sk) => (
                          <button
                            key={sk.value}
                            type="button"
                            onClick={() => handleToggleSkillEnglishOption(sk.value)}
                            className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100"
                          >
                            KO · {sk.csatNo ? `${sk.csatNo} ${sk.label || sk.value}` : sk.value}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* STEP 2-3: 소재·주제 + 어휘 수준·필수 어휘 + 담화 유형                */}
      {/* ================================================================= */}
      {wizardStep === 3 && (
        <div className="space-y-5">
          {/* 소재 · 주제 */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Compass className="w-5 h-5 text-[#09396A]" />
                <h2 className="text-base font-extrabold text-slate-900">
                  ① 소재 · 주제 선택
                </h2>
              </div>
              <span className="text-xs text-slate-500">
                {params.selectedTopics.length === 0
                  ? '자동 다양화 (권장)'
                  : `${params.selectedTopics.length}개 선택됨`}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  onChangeParams({ selectedTopics: [], selectedSubtopic: '' })
                }
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                  params.selectedTopics.length === 0
                    ? 'bg-[#09396A] text-white border-[#09396A]'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                ✨ 전체 자동 다양화
              </button>
              {TOPICS.map((tp) => {
                const selected = params.selectedTopics.includes(tp.value);
                return (
                  <button
                    key={tp.value}
                    type="button"
                    title={tp.description}
                    onClick={() =>
                      onChangeParams({
                        selectedTopics: toggleArrayItem(
                          params.selectedTopics,
                          tp.value
                        ),
                      })
                    }
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                      selected
                        ? 'bg-[#357DC7] text-white border-[#357DC7]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {tp.value}
                  </button>
                );
              })}
            </div>

            {matchingSubtopics.length > 0 && (
              <div className="pt-2 space-y-1.5">
                <label className="block text-xs font-bold text-slate-600">
                  세부 소범주 (선택)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChangeParams({ selectedSubtopic: '' })}
                    className={`px-2.5 py-1 rounded-lg text-xs border ${
                      !params.selectedSubtopic
                        ? 'bg-[#EAF2FB] text-[#09396A] border-[#357DC7] font-bold'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    자동 선택
                  </button>
                  {matchingSubtopics.map((sub) => (
                    <button
                      key={`${sub.parentTopic}-${sub.value}`}
                      type="button"
                      onClick={() => onChangeParams({ selectedSubtopic: sub.value })}
                      className={`px-2.5 py-1 rounded-lg text-xs border ${
                        params.selectedSubtopic === sub.value
                          ? 'bg-[#EAF2FB] text-[#09396A] border-[#357DC7] font-bold'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {sub.value}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <input
              type="text"
              value={params.customTopicDetail}
              onChange={(e) =>
                onChangeParams({ customTopicDetail: e.target.value })
              }
              placeholder="구체적 상황·주제를 직접 입력할 수 있습니다 (예: 학교 축제 부스 운영, 도서관 이용 안내)"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#357DC7]"
            />
          </div>

          {/* 어휘 수준 & 필수 어휘 */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2">
              <MessageSquareText className="w-5 h-5 text-[#09396A]" />
              <h2 className="text-base font-extrabold text-slate-900">
                ② 어휘 수준 및 필수 목표 어휘
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {VOCAB_LEVELS.map((vl) => (
                <button
                  key={vl.id}
                  type="button"
                  onClick={() =>
                    onChangeParams({ vocabLevelId: vl.id as VocabLevelId })
                  }
                  className={`text-left p-3 rounded-xl border transition ${
                    params.vocabLevelId === vl.id
                      ? 'bg-[#F4F8FD] border-[#09396A] ring-1 ring-[#09396A]'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="text-xs font-extrabold text-slate-900">
                    {vl.shortLabel}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {vl.wordPoolDesc}
                  </div>
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                반드시 포함할 핵심 어휘{' '}
                <span className="text-slate-400 font-normal">(선택 · 쉼표로 구분)</span>
              </label>
              <input
                type="text"
                value={params.requiredWords}
                onChange={(e) =>
                  onChangeParams({ requiredWords: e.target.value })
                }
                placeholder="예: venue, auditorium, register, reusable (비워 두면 자동 선정)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#357DC7]"
              />
            </div>
          </div>

          {/* 담화 / 대화 유형 배분 */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  ③ 듣기 자료 담화 · 대화 유형
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  대화문, 안내 방송, 음성 메시지, 발표 등의 비율을 정합니다.
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-slate-100 p-1 gap-1">
                <button
                  type="button"
                  onClick={() => handleSwitchTextTypeMode('auto')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    params.textTypeMode !== 'counts'
                      ? 'bg-[#09396A] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  ✨ 자동 균형 배정
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchTextTypeMode('counts')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    params.textTypeMode === 'counts'
                      ? 'bg-[#09396A] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  개수 직접 지정 ({textAllocated}/{params.itemCount})
                </button>
              </div>
            </div>

            {params.textTypeMode === 'counts' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-extrabold ${
                      textRemaining === 0
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {textAllocated} / {params.itemCount}문항 지정됨
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeParams({
                          textTypeCounts: buildRecommendedTextCounts(params.itemCount),
                        })
                      }
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#357DC7] hover:underline"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      추천 비율 채우기
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeParams({ textTypeCounts: {} })}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-700"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      초기화
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {TEXT_TYPES.map((tt) => {
                    const cnt = Number(params.textTypeCounts?.[tt.id] || 0);
                    return (
                      <div
                        key={tt.id}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-2 transition ${
                          cnt > 0
                            ? 'bg-[#F4F8FD] border-[#09396A]'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-slate-900">
                            {tt.label}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {tt.desc}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleAdjustTextTypeCount(tt.id, -1)}
                            disabled={cnt <= 0}
                            className="w-7 h-7 rounded-lg border border-slate-300 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-35"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-10 text-center text-xs font-extrabold text-[#09396A]">
                            {cnt}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleAdjustTextTypeCount(tt.id, 1)}
                            disabled={textAllocated >= params.itemCount}
                            className="w-7 h-7 rounded-lg border border-slate-300 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-35"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* STEP 2-4: 교육과정 세부 설정 (성취기준 · 지시어 · 별표2/4 · 프롬프트) */}
      {/* ================================================================= */}
      {wizardStep === 4 && (
        <div className="space-y-5">
          {/* 성취기준 · 수행지시어 · 평가 기능 */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookMarked className="w-5 h-5 text-[#09396A]" />
                <h2 className="text-base font-extrabold text-slate-900">
                  2022 개정 교육과정 성취기준 및 수행지시어
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onChangeParams({ selectedStandards: [] })}
                className={`px-3 py-1 rounded-lg text-xs font-bold border transition ${
                  params.selectedStandards.length === 0
                    ? 'bg-[#09396A] text-white border-[#09396A]'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                ✨ 자동 배정 (듣기 적합 성취기준)
              </button>
            </div>

            {availableDomains.length > 1 && (
              <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                <button
                  type="button"
                  onClick={() => setStdDomainTab('first')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                    stdDomainTab === 'first'
                      ? 'bg-white text-[#09396A] shadow-2xs'
                      : 'text-slate-600'
                  }`}
                >
                  {availableDomains[0]} ({standards.filter((s) => s.domain === availableDomains[0]).length})
                </button>
                <button
                  type="button"
                  onClick={() => setStdDomainTab('second')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                    stdDomainTab === 'second'
                      ? 'bg-white text-[#09396A] shadow-2xs'
                      : 'text-slate-600'
                  }`}
                >
                  {availableDomains[1]} ({standards.filter((s) => s.domain === availableDomains[1]).length})
                </button>
                <button
                  type="button"
                  onClick={() => setStdDomainTab('all')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                    stdDomainTab === 'all'
                      ? 'bg-white text-[#09396A] shadow-2xs'
                      : 'text-slate-600'
                  }`}
                >
                  전체 ({standards.length})
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
              {visibleStandards.map((std) => {
                const checked = params.selectedStandards.includes(std.text);
                const recSkill =
                  params.mode === 'ib'
                    ? std.recommendedSkillIb
                    : std.recommendedSkillStd;
                return (
                  <button
                    key={std.code}
                    type="button"
                    onClick={() =>
                      onChangeParams({
                        selectedStandards: toggleArrayItem(
                          params.selectedStandards,
                          std.text
                        ),
                      })
                    }
                    className={`text-left px-3 py-2 rounded-xl border text-xs transition flex items-start gap-2 ${
                      checked
                        ? 'bg-[#F4F8FD] border-[#357DC7] text-[#09396A] font-bold'
                        : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-white'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      readOnly
                      className="mt-0.5 accent-[#09396A]"
                    />
                    <div className="flex-1">
                      <span>{std.text}</span>
                      <div className="mt-1 text-[10px] text-slate-500 font-semibold">
                        지시어: {std.directive} · 추천 기능: {recSkill}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 수행지시어 */}
            <div className="pt-4 border-t border-slate-100 space-y-2">
              <label className="block text-xs font-bold text-slate-700">
                DELTA 수행지시어 (10종)
              </label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeParams({ selectedDirective: '' })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                    params.selectedDirective === ''
                      ? 'bg-[#09396A] text-white border-[#09396A]'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  ✨ 자동 배정
                </button>
                {DIRECTIVES.map((dir) => (
                  <button
                    key={dir.value}
                    type="button"
                    onClick={() => onChangeParams({ selectedDirective: dir.value })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                      params.selectedDirective === dir.value
                        ? 'bg-[#357DC7] text-white border-[#357DC7]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {dir.value} ({dir.en})
                  </button>
                ))}
              </div>
              {activeDirectiveMeta && (
                <p className="text-xs text-[#09396A] bg-[#EAF2FB]/70 px-3 py-2 rounded-lg">
                  <b>[{activeDirectiveMeta.value}]</b> {activeDirectiveMeta.description}
                </p>
              )}
            </div>

            {/* IB 인지 기능 */}
            {params.mode === 'ib' && (
              <div className="pt-4 border-t border-slate-100 space-y-2">
                <label className="block text-xs font-bold text-slate-700">
                  측정할 듣기 인지 기능 (확장·통합 평가 기능)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChangeParams({ selectedSkills: [] })}
                    className={`px-3 py-1.5 rounded-full text-xs font-extrabold border transition ${
                      params.selectedSkills.length === 0
                        ? 'bg-[#09396A] text-white border-[#09396A]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    ✨ 자동 배정 ({autoMatchedSkillPreview.slice(0, 3).join(', ')} 등)
                  </button>
                  {skillsList.map((sk) => {
                    const active = params.selectedSkills.includes(sk.value);
                    const optIsEn = isSkillEnglishOption(sk.value);
                    return (
                      <button
                        key={sk.value}
                        type="button"
                        title={sk.description}
                        onClick={() =>
                          onChangeParams({
                            selectedSkills: toggleArrayItem(
                              params.selectedSkills,
                              sk.value
                            ),
                          })
                        }
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                          active
                            ? 'bg-[#EAF2FB] text-[#09396A] border-[#357DC7] font-bold'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <span>{sk.value}</span>
                        {hasMcqSelected && (
                          <span className="text-[9px] px-1 rounded bg-white/80 text-slate-600 font-bold">
                            {optIsEn ? 'EN' : 'KO'}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* [별표 2·4] 의사소통 기능 & 언어 형식 (접기/펼치기) */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <button
              type="button"
              onClick={() => setShowExpressions((v) => !v)}
              className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-slate-50 transition"
            >
              <div className="flex items-center gap-2">
                <Settings2 className="w-4 h-4 text-[#09396A]" />
                <span className="text-sm font-extrabold text-slate-800">
                  [별표 2] 의사소통 기능 · [별표 4] 핵심 문법 구문
                </span>
                {(params.selectedExpressions.length > 0 ||
                  params.selectedStructures.length > 0) && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#EAF2FB] text-[#09396A]">
                    {params.selectedExpressions.length + params.selectedStructures.length}개 선택
                  </span>
                )}
              </div>
              {showExpressions ? (
                <ChevronUp className="w-4 h-4 text-slate-500" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-500" />
              )}
            </button>

            {showExpressions && (
              <div className="px-6 pb-6 pt-3 border-t border-slate-100 space-y-4">
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-700">
                    [별표 2] 의사소통 기능
                  </label>
                  {EXPRESSION_GROUPS.map((grp) => (
                    <div key={grp.group}>
                      <div className="text-[11px] font-bold text-slate-500 mb-1">
                        {grp.group}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {grp.items.map((exp) => {
                          const sel = params.selectedExpressions.includes(exp);
                          return (
                            <button
                              key={exp}
                              type="button"
                              onClick={() =>
                                onChangeParams({
                                  selectedExpressions: toggleArrayItem(
                                    params.selectedExpressions,
                                    exp
                                  ),
                                })
                              }
                              className={`px-2.5 py-1 rounded-lg text-xs border transition ${
                                sel
                                  ? 'bg-[#09396A] text-white border-[#09396A] font-semibold'
                                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {exp}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <label className="block text-xs font-bold text-slate-700">
                    [별표 4] 핵심 언어 형식(구문)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {STRUCTURE_ITEMS.map((stItem) => {
                      const sel = params.selectedStructures.includes(stItem.id);
                      return (
                        <button
                          key={stItem.id}
                          type="button"
                          title={stItem.example}
                          onClick={() =>
                            onChangeParams({
                              selectedStructures: toggleArrayItem(
                                params.selectedStructures,
                                stItem.id
                              ),
                            })
                          }
                          className={`px-2.5 py-1 rounded-lg text-xs border transition ${
                            sel
                              ? 'bg-[#357DC7] text-white border-[#357DC7] font-semibold'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {stItem.ko} ({stItem.id})
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 운영 방안 표 & 추가 요청사항 */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={params.includeOperationGuide}
                onChange={(e) =>
                  onChangeParams({ includeOperationGuide: e.target.checked })
                }
                className="mt-1 accent-[#09396A]"
              />
              <div>
                <div className="text-xs font-bold text-slate-800">
                  ‘가. 평가 운영 및 적용 방안’ 표 포함
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  교사용 문항 명세서 상단에 운영 방법·기대효과·채점 유의사항 표를 함께 포함합니다.
                </div>
              </div>
            </label>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                교사 추가 요청사항 (프롬프트)
              </label>
              <textarea
                rows={2}
                value={params.extraInstructions}
                onChange={(e) =>
                  onChangeParams({ extraInstructions: e.target.value })
                }
                placeholder="예: 1번 문항은 할인 계산을 포함하고, 2번 문항은 환경 캠페인 포스터로 출제해 주세요."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#357DC7]"
              />
            </div>
          </div>
        </div>
      )}
        </>
      )}

      {/* ================================================================= */}
      {/* 하단 네비게이션 & AI 출제 액션 바                                    */}
      {/* ================================================================= */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
        {generateError && !generating && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-800">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span className="font-bold leading-relaxed break-words">
                {generateError}
              </span>
            </div>
            {onOpenApiKeyModal && /API 키|API_KEY|만료/i.test(generateError) && (
              <button
                type="button"
                onClick={onOpenApiKeyModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-extrabold shrink-0 transition"
              >
                <KeyRound className="w-3.5 h-3.5" />
                API 키 설정 열기
              </button>
            )}
          </div>
        )}

        {!OFFLINE && !hasApiKey && !generateError && !generating && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <span className="font-semibold">
              API 키가 없어도 <b>무료 AI 웹(ChatGPT·Gemini) 복사·붙여넣기</b> 또는 <b>직접 문항 편집</b>으로 바로 출제할 수 있어요.
            </span>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {onOpenManualWebAssist && (
                <button
                  type="button"
                  onClick={onOpenManualWebAssist}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 font-bold transition"
                >
                  <ClipboardCopy className="w-3.5 h-3.5" />
                  키 없이 출제하기
                </button>
              )}
              {onOpenApiKeyModal && (
                <button
                  type="button"
                  onClick={onOpenApiKeyModal}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold transition"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  API 키 입력
                </button>
              )}
            </div>
          </div>
        )}

        {/* 현재 설정 요약 + 버튼 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* 좌측: 이전 단계 또는 진행 상태 */}
          <div className="flex items-center gap-2.5 min-w-0">
            {generating ? (
              <div className="flex items-center gap-2.5 text-sm font-bold text-[#09396A] min-w-0">
                <Loader2 className="w-5 h-5 animate-spin text-[#357DC7] shrink-0" />
                <div className="min-w-0">
                  <div className="truncate">
                    {statusMessage || 'AI가 출제 원안을 작성하고 있습니다...'}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-500">
                    경과 {generateElapsedSec}초 · 안정 모델 우선 출제 중
                  </div>
                </div>
              </div>
            ) : (
              <>
                {setupMode === 'advanced' && wizardStep > 1 && (
                  <button
                    type="button"
                    onClick={() => goWizardStep((wizardStep - 1) as WizardStep)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    이전
                  </button>
                )}
                <button
                  type="button"
                  onClick={onSkipToEditor}
                  className={
                    OFFLINE
                      ? 'inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-extrabold text-white bg-[#09396A] hover:bg-[#0D4A88] transition'
                      : 'inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-slate-600 border border-slate-200 hover:bg-slate-50 transition'
                  }
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  {OFFLINE ? '문항 직접 작성하기' : '직접 편집'}
                </button>
                <span className="hidden md:inline text-[11px] text-slate-500 truncate">
                  {existingItemCount > 0 && !OFFLINE
                    ? `기존 ${existingItemCount}문항 + 신규 ${params.itemCount}문항`
                    : `${step1Summary} · ${step2Summary}`}
                </span>
              </>
            )}
          </div>

          {/* 우측: 다음 단계 / AI 자동 출제 */}
          <div className="flex flex-wrap items-center gap-2">
            {generating && onCancelGenerate ? (
              <button
                type="button"
                onClick={onCancelGenerate}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 transition"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                생성 중지
              </button>
            ) : (
              <>
                {setupMode === 'advanced' && wizardStep < 4 && (
                  <button
                    type="button"
                    onClick={() => goWizardStep((wizardStep + 1) as WizardStep)}
                    className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-extrabold transition ${
                      wizardStep < 3
                        ? 'bg-[#09396A] hover:bg-[#0D4A88] text-white shadow-sm'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    {wizardStep === 1 && '다음: 문항 형식 정하기'}
                    {wizardStep === 2 && '다음: 소재 · 어휘 정하기'}
                    {wizardStep === 3 && '세부 교육과정 설정 (선택)'}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}

                {!OFFLINE && onOpenManualWebAssist && (
                  <button
                    type="button"
                    disabled={generating}
                    onClick={onOpenManualWebAssist}
                    title="API 키 없이 프롬프트를 복사해 ChatGPT·Gemini·Claude 무료 웹에서 출제한 뒤 결과를 불러옵니다"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-extrabold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition disabled:opacity-60"
                  >
                    <ClipboardCopy className="w-3.5 h-3.5" />
                    키 없이 출제 (복사·붙여넣기)
                  </button>
                )}

{!OFFLINE && (
                <button
                  type="button"
                  disabled={generating}
                  onClick={onGenerate}
                  className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition disabled:opacity-60 ${
                    setupMode === 'simple' || wizardStep >= 3
                      ? 'text-white bg-gradient-to-r from-[#09396A] to-[#357DC7] hover:opacity-95 shadow-md'
                      : 'text-[#09396A] bg-[#EAF2FB] hover:bg-blue-100 border border-[#357DC7]/40'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                  {existingItemCount > 0
                    ? `기존 ${existingItemCount}문항에 ${params.itemCount}문항 추가 출제`
                    : `AI 문항 출제 (${params.itemCount}문항)`}
                </button>
)}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
