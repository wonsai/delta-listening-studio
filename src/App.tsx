import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, Lock, ShieldCheck, X } from 'lucide-react';
import {
  GenerationParams,
  ListeningItem,
  QuestionFormatType,
  TtsConfig,
} from './types/assessment';
import {
  QUESTION_FORMATS,
  VOCAB_LEVELS,
  getAchievementStandardsForSubject,
  getDefaultEnglishOptionSkills,
  getListeningPrimaryStandardsForSubject,
} from './data/taxonomy';
import { DEFAULT_OPERATION_GUIDE } from './data/sampleItems';
import {
  auditAndFixListeningItem,
  generateListeningItems,
  getSavedApiKey,
  hydrateModelPreference,
  hydratePersistedApiKey,
  refineSingleItem,
  saveApiKey,
} from './services/geminiService';
import { requestPersistentStorage } from './services/persistentStorage';
import { validateListeningItem } from './services/itemValidator';
import { sanitizeFilename, triggerBlobDownload } from './services/hwpxService';
import { OFFLINE, OpenProjectResult, offlineWording } from './edition';
import { ProjectVaultModal } from './components/ProjectVaultModal';
import { Header, WorkspaceMode } from './components/Header';
import { LandingIntro } from './components/LandingIntro';
import { StudioModeSelector } from './components/StudioModeSelector';
import { AudioScriptBuilder } from './components/AudioScriptBuilder';
import { Tutorial } from './components/Tutorial';
import { OfflineStart } from './components/OfflineStart';
import { Step1TypeGrade } from './components/Step1TypeGrade';
import { Step2Parameters } from './components/Step2Parameters';
import { Step3Editor } from './components/Step3Editor';
import { Step4HwpxExport } from './components/Step4HwpxExport';
import {
  AudioStudioPersistedState,
  Step5AudioStudio,
  createInitialAudioStudioState,
} from './components/Step5AudioStudio';
import { ManualWebAssistModal } from './components/ManualWebAssistModal';
import { FreeTtsPreloadBanner, useFreeTtsPreload } from './components/FreeTtsPreloadBanner';

const SUPPORT_MODE_SESSION_KEY = 'delta_support_team_mode';

function renumberItems(list: ListeningItem[]): ListeningItem[] {
  return list.map((it, idx) => ({
    ...it,
    itemNo: idx + 1,
  }));
}

function revokeItemAudioUrls(list: ListeningItem[]) {
  list.forEach((it) => {
    if (it.audioUrl) {
      URL.revokeObjectURL(it.audioUrl);
    }
  });
}

const INITIAL_PARAMS: GenerationParams = {
  mode: 'ib',
  ibStructureMode: 'single',
  schoolLevel: '고',
  grade: '1학년',
  subject: '공통영어1',
  evalPurpose: '정기시험',
  // 오프라인 버전은 음원만 만들므로 방송과 파일 이름에 쓰는 시험 이름으로 둡니다.
  assessmentTitle: OFFLINE ? '2027학년도 1학기 영어듣기 평가' : '2026학년도 1학기 영어듣기 평가 출제 원안',
  schoolName: '',
  itemCount: 4,
  questionFormatMode: 'auto',
  questionFormats: [
    'ib_mcq_3',
    'gap_poster',
    'ib_multi_true',
    'short_en',
    'ib_speaker_match',
    'ib_match_info',
  ],
  questionFormatCounts: {
    ib_mcq_3: 1,
    gap_poster: 1,
    ib_multi_true: 1,
    ib_speaker_match: 1,
  },
  stdTypeMode: 'auto',
  stdTypeCounts: {
    목적: 1,
    의견: 1,
    숫자: 1,
    긴응답: 1,
  },
  mcqOptionLanguage: 'auto',
  mcqEnglishSkills: getDefaultEnglishOptionSkills(),
  mcqPromptLanguage: 'ko',
  selectedStandards: [],
  selectedSkills: [],
  selectedDirective: '',
  selectedTopics: [],
  selectedSubtopic: '',
  customTopicDetail: '',
  textTypeMode: 'auto',
  textTypes: ['대화문', '담화문(안내 방송)', '담화문(음성 메시지)'],
  textTypeCounts: {
    '대화문': 2,
    '담화문(안내 방송)': 1,
    '담화문(음성 메시지)': 1,
  },
  targetWordCount: 115,
  vocabLevelId: 'high1_common',
  requiredWords: '',
  difficulty: '중',
  selectedExpressions: [],
  selectedStructures: [],
  includeOperationGuide: true,
  extraInstructions: '',
};

export const App: React.FC = () => {
  const initialKey = getSavedApiKey();

  const [hasEntered, setHasEntered] = useState<boolean>(false);
  const [showManualWebModal, setShowManualWebModal] = useState<boolean>(false);
  const [supportTeamMode, setSupportTeamMode] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(SUPPORT_MODE_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [showSupportModal, setShowSupportModal] = useState<boolean>(false);
  const [supportPassDraft, setSupportPassDraft] = useState<string>('');
  const [supportPassError, setSupportPassError] = useState<string>('');
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('select');
  const [audioStep, setAudioStep] = useState<1 | 2>(1);
  // 오프라인 시작 화면에서 고른 모드: 'ai'(AI가 대본 작성) 또는 'paste'(가진 대본으로 음원 생성)
  const [audioEntry, setAudioEntry] = useState<'ai' | 'paste'>('paste');
  const [currentStep, setCurrentStep] = useState<number>(1);
  const isPoppingHistoryRef = useRef<boolean>(false);
  const historyInitializedRef = useRef<boolean>(false);

  // 브라우저 뒤로가기/앞으로가기 버튼으로 단계 이동 지원 (페이지 이탈 방지)
  useEffect(() => {
    try {
      window.history.replaceState(
        { hasEntered: false, workspaceMode: 'select', audioStep: 1, currentStep: 1 },
        '',
        '#intro'
      );
      historyInitializedRef.current = true;
    } catch {
      // ignore restricted history environments
    }

    const handlePopState = (e: PopStateEvent) => {
      const state = e.state as {
        hasEntered?: boolean;
        workspaceMode?: WorkspaceMode;
        audioStep?: 1 | 2;
        currentStep?: number;
      } | null;
      if (state && typeof state.hasEntered === 'boolean') {
        isPoppingHistoryRef.current = true;
        setHasEntered(state.hasEntered);
        setWorkspaceMode(state.workspaceMode || 'select');
        setAudioStep(state.audioStep === 2 ? 2 : 1);
        setCurrentStep(state.currentStep || 1);
      } else {
        // 루트 히스토리로 돌아온 경우 첫 화면(또는 작업 선택)으로 유지
        isPoppingHistoryRef.current = true;
        setHasEntered(false);
        setWorkspaceMode('select');
        setAudioStep(1);
        setCurrentStep(1);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (!historyInitializedRef.current) return;
    if (isPoppingHistoryRef.current) {
      isPoppingHistoryRef.current = false;
      return;
    }
    const curState = window.history.state as {
      hasEntered?: boolean;
      workspaceMode?: WorkspaceMode;
      audioStep?: 1 | 2;
      currentStep?: number;
    } | null;
    if (
      curState?.hasEntered === hasEntered &&
      curState?.workspaceMode === workspaceMode &&
      curState?.audioStep === audioStep &&
      curState?.currentStep === currentStep
    ) {
      return;
    }
    try {
      const hash = !hasEntered
        ? '#intro'
        : workspaceMode === 'select'
        ? '#mode-select'
        : workspaceMode === 'audio'
        ? `#audio-step-${audioStep}`
        : `#step-${currentStep}`;
      window.history.pushState(
        { hasEntered, workspaceMode, audioStep, currentStep },
        '',
        hash
      );
    } catch {
      // ignore restricted history environments
    }
  }, [hasEntered, workspaceMode, audioStep, currentStep]);

  const [apiKey, setApiKey] = useState<string>(initialKey);
  const [params, setParams] = useState<GenerationParams>(INITIAL_PARAMS);
  const [items, setItems] = useState<ListeningItem[]>([]);
  const [activeIndex, setActiveIndex] = useState<number>(0);

  // 브라우저 영구 저장 권한 요청 및 IndexedDB 백업 설정(API 키·모델 우선순위) 복원
  useEffect(() => {
    let cancelled = false;
    void requestPersistentStorage();
    void hydrateModelPreference();
    void (async () => {
      const recoveredKey = await hydratePersistedApiKey();
      if (cancelled || !recoveredKey) return;
      if (!initialKey.trim()) {
        setApiKey(recoveredKey);
        setTtsConfig((prev) =>
          prev.engine === 'browser' ? { ...prev, engine: 'gemini' } : prev
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialKey]);

  // 출제 문항이 있을 때 탭 닫기/새로고침 실수 방지
  useEffect(() => {
    if (items.length === 0) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [items.length]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [currentStep, hasEntered, workspaceMode, audioStep]);

  useEffect(() => {
    if (!showSupportModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowSupportModal(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showSupportModal]);

  const [generating, setGenerating] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [generateElapsedSec, setGenerateElapsedSec] = useState<number>(0);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [apiKeyModalSignal, setApiKeyModalSignal] = useState<number>(0);
  const generateAbortRef = useRef<AbortController | null>(null);
  const [refiningId, setRefiningId] = useState<string | null>(null);

  useEffect(() => {
    if (!generating) {
      setGenerateElapsedSec(0);
      return;
    }
    const startedAt = Date.now();
    setGenerateElapsedSec(0);
    const id = window.setInterval(() => {
      setGenerateElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [generating]);
  const [auditingAll, setAuditingAll] = useState<boolean>(false);
  const [auditProgressText, setAuditProgressText] = useState<string>('');
  const [toast, setToast] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const [ttsConfig, setTtsConfig] = useState<TtsConfig>(() => ({
    engine: initialKey.trim() ? 'gemini' : 'browser',
    speed: 1.0,
    pauseLine: 0.45,
    pausePara: 0.9,
    includeChime: false,
    includeKoreanIntro: false,
    koreanVoice: 'F1',
    koreanSpeed: 1.0,
    gapBetweenItemsSec: 10,
    geminiVoices: {
      W: 'Kore',
      M: 'Puck',
      N: 'Aoede',
    },
    browserVoices: {
      W: 'af_heart',
      M: OFFLINE ? 'am_fenrir' : 'am_michael',
      N: 'af_sarah',
    },
  }));

  // 최초 접속 시 무료 Kokoro TTS 모델을 백그라운드로 미리 다운로드·설치
  const { banner: freeTtsPreloadBanner, dismiss: dismissFreeTtsPreload } =
    useFreeTtsPreload(!OFFLINE && !apiKey.trim());

  const [combinedBlob, setCombinedBlob] = useState<Blob | null>(null);
  const [combinedUrl, setCombinedUrl] = useState<string | null>(null);
  const [audioStudioState, setAudioStudioState] = useState<AudioStudioPersistedState>(() =>
    createInitialAudioStudioState()
  );

  const handleSetCombinedAudio = (blob: Blob | null) => {
    setCombinedUrl((prevUrl) => {
      if (prevUrl) URL.revokeObjectURL(prevUrl);
      return blob ? URL.createObjectURL(blob) : null;
    });
    setCombinedBlob(blob);
  };

  const showNotice = (
    type: 'success' | 'error' | 'info',
    message: string,
    autoHideMs = 5500
  ) => {
    message = offlineWording(message);
    setToast({ type, message });
    if (autoHideMs > 0) {
      setTimeout(() => {
        setToast((prev) => (prev?.message === message ? null : prev));
      }, autoHideMs);
    }
  };

  const handleSaveApiKey = (key: string) => {
    saveApiKey(key);
    setApiKey(key);
    if (key.trim()) {
      setGenerateError(null);
      setTtsConfig((prev) => ({ ...prev, engine: 'gemini' }));
      showNotice('success', 'Gemini API 키가 브라우저에 안전하게 저장되었습니다.');
    } else {
      setTtsConfig((prev) => ({ ...prev, engine: 'browser' }));
      showNotice('info', 'Gemini API 키가 초기화되었습니다. 무료 브라우저 TTS 모드로 전환됩니다.');
    }
  };

  const openSupportModeModal = () => {
    setSupportPassDraft('');
    setSupportPassError('');
    setShowSupportModal(true);
  };

  const handleSubmitSupportPassword = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (supportPassDraft.trim().toLowerCase() !== 'delta') {
      setSupportPassError('비밀번호가 올바르지 않습니다. 다시 확인해 주세요.');
      return;
    }
    setSupportTeamMode(true);
    try {
      sessionStorage.setItem(SUPPORT_MODE_SESSION_KEY, '1');
    } catch {
      // ignore storage errors
    }
    setShowSupportModal(false);
    setSupportPassDraft('');
    setSupportPassError('');
    showNotice(
      'success',
      '지원단 모드가 활성화되었습니다. 이제 [문항 생성] 기능도 함께 이용하실 수 있습니다.'
    );
  };

  const handleDisableSupportMode = () => {
    setSupportTeamMode(false);
    try {
      sessionStorage.removeItem(SUPPORT_MODE_SESSION_KEY);
    } catch {
      // ignore storage errors
    }
    setShowSupportModal(false);
    if (workspaceMode === 'exam') {
      setWorkspaceMode('select');
    }
    showNotice(
      'info',
      '지원단 모드가 해제되어 음원 생성 전용 화면으로 전환되었습니다.'
    );
  };

  const handleChangeParams = (patch: Partial<GenerationParams>) => {
    setGenerateError(null);
    setParams((prev) => ({ ...prev, ...patch }));
  };

  const handleChangeTtsConfig = (patch: Partial<TtsConfig>) => {
    setTtsConfig((prev) => ({ ...prev, ...patch }));
  };

  const handleCancelGenerate = () => {
    if (generateAbortRef.current) {
      generateAbortRef.current.abort();
      generateAbortRef.current = null;
    }
  };

  const handleImportManualWebItems = (generated: ListeningItem[]) => {
    const prevCount = items.length;
    const normalizedNew = generated.map((it) =>
      prevCount > 0 ? { ...it, includeOperationGuide: false } : it
    );
    const merged = renumberItems([...items, ...normalizedNew]);
    handleSetCombinedAudio(null);
    setItems(merged);
    setActiveIndex(prevCount);
    setCurrentStep(3);

    const reports = normalizedNew.map((it) =>
      validateListeningItem(it, params.targetWordCount, {
        schoolLevel: params.schoolLevel,
        grade: params.grade,
      })
    );
    const totalErrors = reports.reduce((s, r) => s + r.errorCount, 0);
    const totalWarnings = reports.reduce((s, r) => s + r.warningCount, 0);
    const countHeadline =
      prevCount > 0
        ? `기존 ${prevCount}문항에 ${normalizedNew.length}문항이 추가되어 총 ${merged.length}문항이 되었습니다!`
        : `무료 AI 웹 결과에서 총 ${merged.length}문항을 불러왔습니다!`;

    if (totalErrors > 0 || totalWarnings > 0) {
      showNotice(
        'info',
        `${countHeadline} 자동 타당도 점검에서 오류 ${totalErrors}건 · 주의 ${totalWarnings}건이 감지되었습니다. 문항을 검토한 뒤 HWPX·음원으로 내보내세요.`,
        8000
      );
    } else {
      showNotice(
        'success',
        `${countHeadline} 듣기 타당도·구어체 자동 점검을 모두 통과했습니다! 바로 확인 후 HWPX·음원으로 내보낼 수 있습니다.`
      );
    }
  };

  const handleGenerate = async () => {
    if (!apiKey.trim()) {
      const msg =
        'AI 자동 출제를 위해 Gemini API 키를 먼저 입력해 주세요. (API 키 없이도 [직접 문항 출제 및 편집하기]로 바로 작성·출력할 수 있습니다)';
      setGenerateError(msg);
      showNotice('error', msg, 7000);
      setApiKeyModalSignal((s) => s + 1);
      return;
    }

    if (generateAbortRef.current) {
      generateAbortRef.current.abort();
    }
    const abortController = new AbortController();
    generateAbortRef.current = abortController;

    setGenerating(true);
    setGenerateError(null);
    setStatusMessage('2022 개정 교육과정 성취기준 및 어휘 수준 분석 중...');
    setToast(null);

    try {
      const generated = await generateListeningItems(
        apiKey,
        params,
        (msg) => {
          setStatusMessage(msg);
        },
        abortController.signal
      );
      const prevCount = items.length;
      const normalizedNew = generated.map((it) =>
        prevCount > 0 ? { ...it, includeOperationGuide: false } : it
      );
      const merged = renumberItems([...items, ...normalizedNew]);
      handleSetCombinedAudio(null);
      setItems(merged);
      setActiveIndex(prevCount);
      setCurrentStep(3);

      const reports = normalizedNew.map((it) =>
        validateListeningItem(it, params.targetWordCount, {
          schoolLevel: params.schoolLevel,
          grade: params.grade,
        })
      );
      const totalErrors = reports.reduce((s, r) => s + r.errorCount, 0);
      const totalWarnings = reports.reduce((s, r) => s + r.warningCount, 0);

      const countHeadline =
        prevCount > 0
          ? `기존 ${prevCount}문항에 ${normalizedNew.length}문항이 추가되어 총 ${merged.length}문항이 되었습니다!`
          : `총 ${merged.length}문항이 출제되었습니다!`;

      if (totalErrors > 0 || totalWarnings > 0) {
        showNotice(
          'info',
          `${countHeadline} 새로 생성된 문항의 자동 타당도 점검에서 오류 ${totalErrors}건 · 주의 ${totalWarnings}건이 감지되었습니다. 상단 [AI 원어민·타당도 자동 교정] 버튼으로 한 번에 정리할 수 있습니다.`,
          8000
        );
      } else {
        showNotice(
          'success',
          `${countHeadline} 새로 생성된 문항이 듣기 타당도·구어체 자동 점검을 모두 통과했습니다! 바로 확인 후 음원·HWPX로 내보낼 수 있습니다.`
        );
      }
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : 'AI 문항 생성 중 오류가 발생했습니다.';
      setGenerateError(errMsg);
      showNotice('error', errMsg, 10000);
    } finally {
      if (generateAbortRef.current === abortController) {
        generateAbortRef.current = null;
      }
      setGenerating(false);
      setStatusMessage('');
    }
  };

  const handleUpdateItem = (id: string, patch: Partial<ListeningItem>) => {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, ...patch } : it))
    );
  };

  const handleUpdateItemAudio = (
    itemId: string,
    audioData: {
      audioUrl?: string;
      audioBlob?: Blob;
      audioExt?: '.mp3' | '.wav';
      audioSizeBytes?: number;
      audioEngineLabel?: string;
      audioChimeBlob?: Blob;
      audioIntroBlob?: Blob;
      audioMainBlob?: Blob;
    }
  ) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        if (audioData.audioUrl && it.audioUrl && it.audioUrl !== audioData.audioUrl) {
          URL.revokeObjectURL(it.audioUrl);
        }
        return {
          ...it,
          ...audioData,
        };
      })
    );
  };

  const handleUpdateItemPrompt = (itemId: string, questionPrompt: string) => {
    setItems((prev) =>
      prev.map((it) => (it.id === itemId ? { ...it, questionPrompt } : it))
    );
  };

  const createBlankItem = (itemNo: number, includeOpGuide: boolean): ListeningItem => {
    const vocabMeta =
      VOCAB_LEVELS.find((v) => v.id === params.vocabLevelId) || VOCAB_LEVELS[1];
    const allStandards = getAchievementStandardsForSubject(params.subject);
    const primaryStandards = getListeningPrimaryStandardsForSubject(params.subject);

    let questionFormat: QuestionFormatType = 'mcq_5';
    if (params.mode === 'ib') {
      if (params.questionFormatMode === 'counts' && params.questionFormatCounts) {
        const firstCountFmt = QUESTION_FORMATS.find(
          (f) => Number(params.questionFormatCounts?.[f.id] || 0) > 0
        );
        questionFormat = firstCountFmt?.id || params.questionFormats[0] || 'ib_mcq_3';
      } else {
        questionFormat = params.questionFormats[0] || 'ib_mcq_3';
      }
    }
    const isConstructed = questionFormat !== 'mcq_5' && questionFormat !== 'ib_mcq_3';

    const selectedStdText =
      params.selectedStandards[0] ||
      primaryStandards[0]?.text ||
      allStandards[0]?.text ||
      '[10공영1-01-01] 말이나 글에 포함된 세부 정보를 파악한다.';
    const matchedStd = allStandards.find((s) => s.text === selectedStdText);

    const firstStdCountSkill =
      params.mode === 'std' && params.stdTypeMode === 'counts' && params.stdTypeCounts
        ? Object.keys(params.stdTypeCounts).find(
            (k) => Number(params.stdTypeCounts[k] || 0) > 0
          )
        : undefined;

    const skill =
      firstStdCountSkill ||
      params.selectedSkills[0] ||
      (params.mode === 'ib'
        ? matchedStd?.recommendedSkillIb || '세부 정보 파악'
        : matchedStd?.recommendedSkillStd || '목적');
    const directive = params.selectedDirective || matchedStd?.directive || '파악';
    const now = Date.now();

    return {
      id: `manual-${now}-${itemNo}`,
      itemNo,
      mode: params.mode,
      questionFormat,
      includeOperationGuide: includeOpGuide,
      operationGuide: { ...DEFAULT_OPERATION_GUIDE },
      gradeSubject: `${params.grade} / ${params.subject}`,
      evalMethod: isConstructed
        ? '정기시험 혹은 수행평가(서술형/서답형)'
        : '정기시험(선택형)',
      achievementStandard: selectedStdText,
      directive,
      skill,
      topic: params.selectedTopics[0] || '학교생활',
      subtopic: params.selectedSubtopic || '',
      expressions: [...params.selectedExpressions],
      structures: [...params.selectedStructures],
      vocabLevelId: params.vocabLevelId,
      vocabLevelLabel: vocabMeta.shortLabel,
      targetWordCount: 0,
      keyVocab: params.requiredWords,
      difficulty: params.difficulty,
      taskDescription: '',
      materialType: params.textTypes[0] || '대화문',
      source: '자체 제작',
      transcript: '',
      koreanTranslation: '',
      questionPrompt: '',
      stimulusTitle: '',
      stimulusBody: '',
      options: ['', '', '', '', ''],
      isConstructedResponse: isConstructed,
      correctChoice: 1,
      modelAnswer: '',
      totalMarks: isConstructed ? 3 : 2,
      rubricRows: isConstructed
        ? [
            {
              id: `rub-${now}-1`,
              scoreLabel: '3점',
              criteria: '',
            },
            {
              id: `rub-${now}-2`,
              scoreLabel: '0점',
              criteria: '',
            },
          ]
        : [],
      explanation: '',
    };
  };

  const handleAddItem = () => {
    const newItem = createBlankItem(
      items.length + 1,
      items.length === 0 && params.includeOperationGuide
    );
    const next = renumberItems([...items, newItem]);
    setItems(next);
    setActiveIndex(next.length - 1);
  };

  const handleDirectCreateOrEdit = () => {
    if (items.length === 0) {
      const firstItem = createBlankItem(1, params.includeOperationGuide);
      setItems([firstItem]);
      setActiveIndex(0);
    }
    setCurrentStep(3);
  };

  const handleDuplicateItem = (id: string) => {
    const idx = items.findIndex((it) => it.id === id);
    if (idx < 0) return;
    const src = items[idx];
    const copy: ListeningItem = {
      ...src,
      id: `dup-${Date.now()}`,
      includeOperationGuide: false,
      operationGuide: { ...src.operationGuide },
      expressions: [...src.expressions],
      structures: [...src.structures],
      options: [...src.options],
      rubricRows: src.rubricRows.map((r, rIdx) => ({
        ...r,
        id: `rub-${Date.now()}-${rIdx}`,
      })),
      audioUrl: undefined,
      audioBlob: undefined,
      audioExt: undefined,
      audioSizeBytes: undefined,
      audioEngineLabel: undefined,
    };
    const updated = [...items.slice(0, idx + 1), copy, ...items.slice(idx + 1)];
    setItems(renumberItems(updated));
    setActiveIndex(idx + 1);
  };

  const handleDeleteItem = (id: string) => {
    const target = items.find((it) => it.id === id);
    if (target?.audioUrl) {
      URL.revokeObjectURL(target.audioUrl);
    }
    const filtered = renumberItems(items.filter((it) => it.id !== id));
    setItems(filtered);
    setActiveIndex((prev) => Math.max(0, Math.min(prev, filtered.length - 1)));
  };

  const handleMoveItem = (index: number, dir: -1 | 1) => {
    const nextIdx = index + dir;
    if (nextIdx < 0 || nextIdx >= items.length) return;
    const clone = [...items];
    const [moved] = clone.splice(index, 1);
    clone.splice(nextIdx, 0, moved);
    setItems(renumberItems(clone));
    setActiveIndex(nextIdx);
  };

  const handleRefineItem = async (item: ListeningItem, instruction: string) => {
    if (!apiKey.trim()) {
      showNotice(
        'error',
        'AI 문항 다듬기/재출제를 사용하려면 상단 [API 키 설정]에서 Gemini API 키를 입력해 주세요.'
      );
      return;
    }

    setRefiningId(item.id);
    try {
      const refined = await refineSingleItem(
        apiKey,
        item,
        instruction,
        params
      );
      if (item.audioUrl) {
        URL.revokeObjectURL(item.audioUrl);
      }
      setItems((prev) =>
        prev.map((it) => (it.id === item.id ? refined : it))
      );
      showNotice(
        'success',
        `${item.itemNo}번 문항이 AI 요청사항에 맞춰 새롭게 업데이트되었습니다.`
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : '문항 재출제 중 오류가 발생했습니다.'
      );
    } finally {
      setRefiningId(null);
    }
  };

  const handleAuditItem = async (item: ListeningItem) => {
    if (!apiKey.trim()) {
      showNotice(
        'error',
        'AI 원어민·타당도 검수를 사용하려면 상단 [API 키 설정]에서 Gemini API 키를 입력해 주세요.'
      );
      return;
    }

    setRefiningId(item.id);
    try {
      const report = validateListeningItem(item, params.targetWordCount);
      const fixed = await auditAndFixListeningItem(
        apiKey,
        item,
        params,
        report
      );
      if (item.audioUrl) {
        URL.revokeObjectURL(item.audioUrl);
      }
      setItems((prev) =>
        prev.map((it) => (it.id === item.id ? fixed : it))
      );
      const afterReport = validateListeningItem(fixed, params.targetWordCount);
      showNotice(
        'success',
        afterReport.status === 'pass'
          ? `${item.itemNo}번 문항의 원어민 구어체·듣기 타당도 검수 및 교정이 완료되었습니다! (자동 점검 통과)`
          : `${item.itemNo}번 문항을 AI가 검수·교정했습니다. 남은 주의 항목(${afterReport.errorCount + afterReport.warningCount}건)을 확인해 주세요.`
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : '문항 검수 중 오류가 발생했습니다.'
      );
    } finally {
      setRefiningId(null);
    }
  };

  const handleAuditAllItems = async (onlyFlagged = false) => {
    if (!apiKey.trim()) {
      showNotice(
        'error',
        'AI 일괄 검수를 사용하려면 상단 [API 키 설정]에서 Gemini API 키를 입력해 주세요.'
      );
      return;
    }

    const targets = onlyFlagged
      ? items.filter(
          (it) => validateListeningItem(it, params.targetWordCount).status !== 'pass'
        )
      : [...items];

    if (targets.length === 0) {
      showNotice('success', '현재 오류나 주의가 감지된 문항이 없습니다.');
      return;
    }

    setAuditingAll(true);
    let fixedCount = 0;
    try {
      for (let i = 0; i < targets.length; i++) {
        const target = targets[i];
        setRefiningId(target.id);
        setAuditProgressText(
          `${target.itemNo}번 문항 원어민 구어체·타당도 검수 중 (${i + 1}/${targets.length})...`
        );
        const report = validateListeningItem(target, params.targetWordCount);
        const fixed = await auditAndFixListeningItem(
          apiKey,
          target,
          params,
          report
        );
        if (target.audioUrl) {
          URL.revokeObjectURL(target.audioUrl);
        }
        setItems((prev) =>
          prev.map((it) => (it.id === target.id ? fixed : it))
        );
        fixedCount++;
      }
      showNotice(
        'success',
        `총 ${fixedCount}개 문항의 원어민 구어체·듣기 타당도 일괄 검수 및 자동 교정을 완료했습니다!`
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? `${fixedCount}개 완료 후 오류 발생: ${err.message}`
          : '일괄 검수 중 오류가 발생했습니다.'
      );
    } finally {
      setRefiningId(null);
      setAuditingAll(false);
      setAuditProgressText('');
    }
  };

  // 오프라인 버전: 암호화 저장(.delta) / 불러오기
  const [vaultDialog, setVaultDialog] = useState<
    { mode: 'save'; payload: string } | { mode: 'unlock'; fileName: string } | null
  >(null);

  const handleVaultSave = async (mode: 'windows' | 'password', password?: string) => {
    if (vaultDialog?.mode !== 'save' || !window.deltaDesktop) return null;
    const r = await window.deltaDesktop.saveProject({
      json: vaultDialog.payload,
      suggestedName: `${sanitizeFilename(params.assessmentTitle)}_출제프로젝트`,
      mode,
      password,
    });
    if (r.status === 'error') return r.message;
    if (r.status === 'saved') {
      setVaultDialog(null);
      showNotice('success', `'${r.fileName}'에 암호화하여 저장했습니다. 음원은 포함되지 않으니 MP3로 따로 저장해 주세요.`, 8000);
    }
    return null;
  };

  const applyOpenResult = async (r: OpenProjectResult): Promise<string | null> => {
    if (r.status === 'error') return r.message;
    if (r.status === 'password') setVaultDialog({ mode: 'unlock', fileName: r.fileName });
    if (r.status === 'opened') {
      setVaultDialog(null);
      await importProjectText(r.json);
    }
    return null;
  };

  const handleOpenVault = async () => {
    if (!window.deltaDesktop) return;
    const message = await applyOpenResult(await window.deltaDesktop.openProject());
    if (message) showNotice('error', message, 8000);
  };

  const handleExportJson = () => {
    if (items.length === 0) {
      showNotice('info', '저장할 문항이 없습니다. 먼저 문항을 출제하거나 작성해 주세요.');
      return;
    }
    const cleanItems = items.map(
      ({
        audioBlob: _b,
        audioUrl: _u,
        audioChimeBlob: _cb,
        audioIntroBlob: _ib,
        audioMainBlob: _mb,
        ...serializable
      }) => serializable
    );
    const payload = JSON.stringify(
      {
        version: '1.0',
        savedAt: new Date().toISOString(),
        params,
        items: cleanItems,
      },
      null,
      2
    );
    if (OFFLINE) {
      setVaultDialog({ mode: 'save', payload });
      return;
    }
    const blob = new Blob([payload], { type: 'application/json' });
    const filename = `${sanitizeFilename(params.assessmentTitle)}_출제프로젝트.json`;
    triggerBlobDownload(blob, filename);
    showNotice(
      'success',
      `출제 프로젝트 백업 파일('${filename}')을 저장했습니다. (※ 음원은 백업되지 않으니 [듣기 음성 스튜디오]에서 반드시 별도로 다운로드해 두세요)`,
      8000
    );
  };

  const handleImportJson = async (file: File) => importProjectText(await file.text());

  const importProjectText = async (text: string) => {
    try {
      const parsed = JSON.parse(text);
      if (!parsed || !Array.isArray(parsed.items)) {
        throw new Error('올바른 DELTA 출제 프로젝트 JSON 형식이 아닙니다.');
      }
      revokeItemAudioUrls(items);
      handleSetCombinedAudio(null);
      audioStudioState.customClips.forEach((c) => {
        if (c.audioUrl) {
          try {
            URL.revokeObjectURL(c.audioUrl);
          } catch {
            // ignore revoke errors
          }
        }
      });
      setAudioStudioState(createInitialAudioStudioState());
      if (parsed.params) {
        setParams((prev) => ({ ...prev, ...parsed.params }));
      }
      const sanitizedItems = (parsed.items as ListeningItem[]).map((raw) => {
        const {
          audioBlob: _b,
          audioUrl: _u,
          audioChimeBlob: _cb,
          audioIntroBlob: _ib,
          audioMainBlob: _mb,
          ...rest
        } = raw;
        return rest as ListeningItem;
      });
      setItems(renumberItems(sanitizedItems));
      setActiveIndex(0);
      if (supportTeamMode) {
        setWorkspaceMode('exam');
        setCurrentStep(3);
      } else {
        setWorkspaceMode('audio');
        setAudioStep(1);
      }
      showNotice(
        'info',
        `프로젝트 파일에서 총 ${parsed.items.length}문항을 불러왔습니다. (※ 백업 파일에는 음원이 포함되지 않으므로 [듣기 음성 스튜디오]에서 음원을 다시 생성해 주세요)`,
        8000
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'JSON 파일을 읽는 중 오류가 발생했습니다.'
      );
    }
  };

  const renderSupportModeModal = () => {
    if (!showSupportModal) return null;
    return (
      <div
        className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
      >
        <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full overflow-hidden border border-slate-200">
          <div className="delta-brand-band" />
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    supportTeamMode
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-[#EAF2FB] text-[#09396A]'
                  }`}
                >
                  {supportTeamMode ? (
                    <ShieldCheck className="w-5 h-5" />
                  ) : (
                    <Lock className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    {supportTeamMode ? '지원단 모드 활성화됨' : '지원단 모드 인증'}
                  </h2>
                  <p className="text-[11px] font-semibold text-slate-500">
                    {supportTeamMode
                      ? '문항 생성 · HWPX 출력 사용 가능'
                      : '비밀번호 입력 시 문항 생성 활성화'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSupportModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition"
                aria-label="닫기"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {supportTeamMode ? (
              <div className="space-y-4">
                <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed bg-emerald-50 border border-emerald-200 rounded-xl p-3.5">
                  현재 <strong>지원단 모드</strong>가 켜져 있어 <strong>음원 생성</strong>과{' '}
                  <strong>문항 생성</strong> 기능을 모두 사용할 수 있습니다.
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleDisableSupportMode}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 transition"
                  >
                    지원단 모드 해제
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSupportModal(false)}
                    className="px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-[#09396A] hover:bg-[#0c4b8a] transition"
                  >
                    닫기
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitSupportPassword} className="space-y-3.5">
                <p className="text-xs text-slate-600 leading-relaxed">
                  지원단 비밀번호를 입력하시면 <strong>문항 생성</strong>({OFFLINE ? '문항 작성' : 'AI 출제'} · 편집 · HWPX 시험지 출력) 기능이 함께 표시됩니다.
                </p>
                <div>
                  <input
                    type="password"
                    autoFocus
                    value={supportPassDraft}
                    onChange={(e) => {
                      setSupportPassDraft(e.target.value);
                      if (supportPassError) setSupportPassError('');
                    }}
                    placeholder="지원단 비밀번호 입력"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#357DC7] bg-white"
                  />
                  {supportPassError && (
                    <p className="mt-1.5 text-xs font-semibold text-rose-600">
                      {supportPassError}
                    </p>
                  )}
                </div>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowSupportModal(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition"
                  >
                    취소
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-[#09396A] hover:bg-[#0c4b8a] transition shadow-xs"
                  >
                    확인 · 지원단 모드 켜기
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  };

  if (!hasEntered) {
    return (
      <>
        <LandingIntro
          supportTeamMode={supportTeamMode}
          onOpenSupportModeModal={openSupportModeModal}
          onEnter={() => {
            setWorkspaceMode('select');
            setHasEntered(true);
          }}
        />
        {renderSupportModeModal()}
        {OFFLINE && <Tutorial />}
        <FreeTtsPreloadBanner
          banner={freeTtsPreloadBanner}
          onDismiss={dismissFreeTtsPreload}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7FA] text-slate-900">
      <Header
        workspaceMode={workspaceMode}
        onSelectWorkspaceMode={(mode) => {
          setWorkspaceMode(mode);
          if (mode === 'audio') setAudioStep(1);
          if (mode === 'exam') setCurrentStep(1);
        }}
        currentStep={workspaceMode === 'audio' ? audioStep : currentStep}
        onSelectStep={(step) => {
          if (workspaceMode === 'audio') {
            setAudioStep(step === 2 ? 2 : 1);
          } else {
            setCurrentStep(step);
          }
        }}
        onGoIntro={() => setHasEntered(false)}
        itemCount={items.length}
        readyAudioCount={items.filter((it) => Boolean(it.audioBlob)).length}
        hasCombinedAudio={Boolean(combinedBlob)}
        apiKey={apiKey}
        onSaveApiKey={handleSaveApiKey}
        openApiKeyModalSignal={apiKeyModalSignal}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onOpenProject={OFFLINE ? handleOpenVault : undefined}
        supportTeamMode={supportTeamMode}
        onOpenSupportModeModal={openSupportModeModal}
      />

      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[min(92vw,44rem)] print:hidden">
          <div
            className={`rounded-xl border px-4 py-3 flex items-start justify-between gap-3 text-sm shadow-xl ${
              toast.type === 'error'
                ? 'bg-red-50 border-red-300 text-red-800'
                : toast.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : 'bg-blue-50 border-blue-300 text-[#09396A]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {toast.type === 'error' ? (
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              ) : toast.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <Info className="w-5 h-5 text-[#357DC7] shrink-0 mt-0.5" />
              )}
              <span className="font-semibold leading-relaxed">{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-slate-400 hover:text-slate-600 p-0.5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {workspaceMode === 'select' && OFFLINE && (
          <OfflineStart
            existingItemCount={items.length}
            supportTeamMode={supportTeamMode}
            onSelectAudio={() => {
              setAudioEntry('paste');
              setWorkspaceMode('audio');
              setAudioStep(1);
            }}
            onSelectAi={() => {
              setAudioEntry('ai');
              setWorkspaceMode('audio');
              setAudioStep(1);
            }}
            onSelectExam={() => {
              setWorkspaceMode('exam');
              setCurrentStep(1);
            }}
            onNotify={showNotice}
          />
        )}
        {workspaceMode === 'select' && !OFFLINE && (
          <StudioModeSelector
            existingItemCount={items.length}
            supportTeamMode={supportTeamMode}
            onSelectAudioMode={() => {
              setWorkspaceMode('audio');
              setAudioStep(1);
            }}
            onSelectExamMode={() => {
              setWorkspaceMode('exam');
              setCurrentStep(1);
            }}
          />
        )}

        {workspaceMode === 'audio' && audioStep === 1 && (
          <AudioScriptBuilder
            entry={audioEntry}
            items={items}
            apiKey={apiKey}
            onChangeItems={(next) => {
              setItems(next);
              handleSetCombinedAudio(null);
            }}
            onBackToModeSelect={() => setWorkspaceMode('select')}
            onNextToAudioStudio={() => setAudioStep(2)}
            onOpenApiKeyModal={() => setApiKeyModalSignal((s) => s + 1)}
            onNotify={showNotice}
          />
        )}

        {workspaceMode === 'audio' && audioStep === 2 && (
          <Step5AudioStudio
            items={items}
            params={params}
            ttsConfig={ttsConfig}
            onChangeTtsConfig={handleChangeTtsConfig}
            apiKey={apiKey}
            onUpdateItemAudio={handleUpdateItemAudio}
            onUpdateItemPrompt={handleUpdateItemPrompt}
            combinedUrl={combinedUrl}
            combinedBlob={combinedBlob}
            onSetCombinedAudio={handleSetCombinedAudio}
            onBack={() => setAudioStep(1)}
            audioOnlyMode
            persistedStudioState={audioStudioState}
            onPersistStudioState={setAudioStudioState}
          />
        )}

        {workspaceMode === 'exam' && currentStep === 1 && (
          <Step1TypeGrade
            params={params}
            onChangeParams={handleChangeParams}
            onNext={() => setCurrentStep(2)}
          />
        )}

        {workspaceMode === 'exam' && currentStep === 2 && (
          <Step2Parameters
            params={params}
            onChangeParams={handleChangeParams}
            onBack={() => setCurrentStep(1)}
            onGenerate={handleGenerate}
            onCancelGenerate={handleCancelGenerate}
            onSkipToEditor={handleDirectCreateOrEdit}
            generating={generating}
            generateElapsedSec={generateElapsedSec}
            statusMessage={statusMessage}
            generateError={generateError}
            existingItemCount={items.length}
            hasApiKey={Boolean(apiKey.trim())}
            onOpenApiKeyModal={() => setApiKeyModalSignal((s) => s + 1)}
            onOpenManualWebAssist={() => setShowManualWebModal(true)}
          />
        )}

        {workspaceMode === 'exam' && currentStep === 3 && (
          <Step3Editor
            items={items}
            params={params}
            activeIndex={activeIndex}
            onSelectIndex={setActiveIndex}
            onUpdateItem={handleUpdateItem}
            onAddItem={handleAddItem}
            onDuplicateItem={handleDuplicateItem}
            onDeleteItem={handleDeleteItem}
            onMoveItem={handleMoveItem}
            onRefineItem={handleRefineItem}
            onAuditItem={handleAuditItem}
            onAuditAllItems={handleAuditAllItems}
            refiningId={refiningId}
            auditingAll={auditingAll}
            auditProgressText={auditProgressText}
            onBack={() => setCurrentStep(2)}
            onNext={() => setCurrentStep(4)}
          />
        )}

        {workspaceMode === 'exam' && currentStep === 4 && (
          <Step4HwpxExport
            items={items}
            params={params}
            ttsConfig={ttsConfig}
            combinedBlob={combinedBlob}
            onSetCombinedAudio={handleSetCombinedAudio}
            onBack={() => setCurrentStep(3)}
            onNext={() => setCurrentStep(5)}
          />
        )}

        {workspaceMode === 'exam' && currentStep === 5 && (
          <Step5AudioStudio
            items={items}
            params={params}
            ttsConfig={ttsConfig}
            onChangeTtsConfig={handleChangeTtsConfig}
            apiKey={apiKey}
            onUpdateItemAudio={handleUpdateItemAudio}
            onUpdateItemPrompt={handleUpdateItemPrompt}
            combinedUrl={combinedUrl}
            combinedBlob={combinedBlob}
            onSetCombinedAudio={handleSetCombinedAudio}
            onBack={() => setCurrentStep(4)}
            persistedStudioState={audioStudioState}
            onPersistStudioState={setAudioStudioState}
          />
        )}
      </main>

      <ManualWebAssistModal
        isOpen={showManualWebModal}
        params={params}
        existingItemCount={items.length}
        onClose={() => setShowManualWebModal(false)}
        onImportItems={handleImportManualWebItems}
      />

      {renderSupportModeModal()}

      {OFFLINE && <Tutorial />}
      {OFFLINE && vaultDialog && (
        <ProjectVaultModal
          mode={vaultDialog.mode}
          fileName={vaultDialog.mode === 'unlock' ? vaultDialog.fileName : undefined}
          onClose={() => setVaultDialog(null)}
          onSave={handleVaultSave}
          onUnlock={async (password) =>
            window.deltaDesktop
              ? applyOpenResult(await window.deltaDesktop.unlockProject(password))
              : null
          }
        />
      )}

      <FreeTtsPreloadBanner
        banner={freeTtsPreloadBanner}
        onDismiss={dismissFreeTtsPreload}
      />

      <footer className="border-t border-slate-200 bg-white py-4 px-4 sm:px-6 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <span>
              <strong className="text-[#09396A]">DELTA 영어 듣기 평가 지원 스튜디오</strong> · 2022 개정 교육과정 성취기준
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

export default App;
