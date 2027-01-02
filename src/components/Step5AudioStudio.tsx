import { OFFLINE, offlineWording } from '../edition';
import { StudioCoach } from './StudioCoach';

// 도우미 안내는 프로그램을 켠 뒤 한 번만 먼저 권합니다. (그 뒤에는 버튼으로 엽니다)
let coachOffered = false;
import { HqVoicePanel } from './HqVoicePanel';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Volume2,
  Download,
  Loader2,
  Sparkles,
  RefreshCw,
  Disc3,
  AlertCircle,
  Sliders,
  Mic2,
  Square,
  Play,
  GripVertical,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Clock,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
  Scissors,
  Repeat,
  Bell,
  Upload,
  Trash2,
  Wand2,
  Radio,
  Pencil,
  X,
  Copy,
  ClipboardPaste,
  Undo2,
  SkipBack,
  MousePointerClick,
  Timer,
} from 'lucide-react';
import {
  GenerationParams,
  ListeningItem,
  TtsConfig,
  TtsEngineType,
} from '../types/assessment';
import {
  DecodedAudioMetrics,
  GEMINI_VOICES,
  KOKORO_VOICES,
  KOREAN_TTS_VOICES,
  KokoroCacheInfo,
  TimelineAudioClipEntry,
  buildTimelineExamMp3,
  clearKokoroModelCache,
  createGapCuePcm,
  createStandaloneChimeBlob,
  decodeAudioMetrics,
  getKokoroCacheInfo,
  rebuildSingleItemAudioBlob,
  synthesizeAnnouncementMp3,
  synthesizeItemMp3,
  synthesizeKoreanIntroMp3,
} from '../services/ttsService';
import { sanitizeFilename, triggerBlobDownload } from '../services/hwpxService';
import {
  countTranscriptWords,
  detectSpeakers,
  estimateDurationSec,
  formatDuration,
  formatTranscriptBySpeaker,
} from '../services/wordUtils';

interface Step5AudioStudioProps {
  items: ListeningItem[];
  params: GenerationParams;
  ttsConfig: TtsConfig;
  onChangeTtsConfig: (patch: Partial<TtsConfig>) => void;
  apiKey: string;
  onUpdateItemAudio: (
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
  ) => void;
  onUpdateItemPrompt?: (itemId: string, prompt: string) => void;
  combinedUrl: string | null;
  combinedBlob: Blob | null;
  onSetCombinedAudio: (blob: Blob | null) => void;
  onBack: () => void;
  audioOnlyMode?: boolean;
  persistedStudioState?: AudioStudioPersistedState;
  onPersistStudioState?: (next: AudioStudioPersistedState) => void;
}

export type TimelineClipKind =
  | 'item'
  | 'intro'
  | 'outro'
  | 'announce'
  | 'upload'
  | 'chime'
  | 'chime_custom'
  | 'intro_part'
  | 'pause'
  | 'copy';

export interface CustomStudioClip {
  id: string;
  kind: 'intro' | 'outro' | 'announce' | 'upload' | 'chime_custom' | 'pause' | 'copy';
  title: string;
  badgeLabel?: string;
  scriptText?: string;
  includeChime?: boolean;
  pauseDurationSec?: number;
  audioBlob?: Blob;
  audioUrl?: string;
}

export interface ClipEditState {
  trimStartSec: number;
  trimEndSec?: number;
  gain: number;
  repeatCount: 1 | 2;
  repeatGapSec: number;
}

export interface AudioStudioPersistedState {
  customClips: CustomStudioClip[];
  hiddenPartIds: string[];
  timelineOrder: string[];
  gapByClipId: Record<string, number>;
  editByClipId: Record<string, ClipEditState>;
  gapEndCue: 'none' | 'beep' | 'chime';
  synthesizedPromptById: Record<string, string>;
  pxPerSec: number;
}

export function createInitialAudioStudioState(): AudioStudioPersistedState {
  return {
    customClips: [],
    hiddenPartIds: [],
    timelineOrder: [],
    gapByClipId: {},
    editByClipId: {},
    gapEndCue: 'none',
    synthesizedPromptById: {},
    pxPerSec: 8,
  };
}

interface CopiedStudioClip {
  sourceLabel: string;
  sourceSubLabel: string;
  sourceKind: TimelineClipKind;
  audioBlob?: Blob;
  pauseDurationSec?: number;
  editState: ClipEditState;
  gapAfterSec: number;
}

interface StudioSnapshot {
  label: string;
  timelineOrder: string[];
  customClips: CustomStudioClip[];
  hiddenPartIds: string[];
  gapByClipId: Record<string, number>;
  editByClipId: Record<string, ClipEditState>;
  gapEndCue: 'none' | 'beep' | 'chime';
  selectedClipId: string | null;
}

function formatPauseDurationLabel(sec: number): string {
  const safe = Math.max(1, Math.min(180, Math.round(sec)));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  if (m > 0 && s > 0) return `${m}분 ${s}초`;
  if (m > 0) return `${m}분`;
  return `${s}초`;
}

const DEFAULT_EDIT_STATE: ClipEditState = {
  trimStartSec: 0,
  trimEndSec: undefined,
  gain: 1.0,
  repeatCount: 1,
  repeatGapSec: 2.0,
};

function formatTimePrecise(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  const wholeSec = Math.floor(rem);
  const tenth = Math.floor((rem - wholeSec) * 10);
  return `${String(mins).padStart(2, '0')}:${String(wholeSec).padStart(2, '0')}.${tenth}`;
}

export const Step5AudioStudio: React.FC<Step5AudioStudioProps> = ({
  items,
  params,
  ttsConfig,
  onChangeTtsConfig,
  apiKey,
  onUpdateItemAudio,
  onUpdateItemPrompt,
  combinedUrl,
  combinedBlob,
  onSetCombinedAudio,
  onBack,
  audioOnlyMode = false,
  persistedStudioState,
  onPersistStudioState,
}) => {
  const [synthesizingId, setSynthesizingId] = useState<string | null>(null);
  const [batchRunning, setBatchRunning] = useState(false);
  const [progressText, setProgressTextRaw] = useState('');
  const setProgressText = (text: string) => setProgressTextRaw(offlineWording(text));
  const [errorMessage, setErrorMessage] = useState('');
  const [buildingCombined, setBuildingCombined] = useState(false);
  const [showVoiceSettings, setShowVoiceSettings] = useState(!OFFLINE);
  // 도우미: 지금 설명하는 곳만 밝게 보여 주며 방송 순서를 하나씩 함께 정합니다.
  const [coachOpen, setCoachOpen] = useState(false);
  const [coachOffer, setCoachOffer] = useState(OFFLINE && !coachOffered);
  const closeCoachOffer = () => {
    coachOffered = true;
    setCoachOffer(false);
  };
  const [introModalState, setIntroModalState] = useState<{
    itemId: string;
    draftPrompt: string;
  } | null>(null);
  const [broadcastModalState, setBroadcastModalState] = useState<{
    kind: 'intro' | 'outro' | 'announce';
    editingClipId?: string;
    anchorNodeId?: string | null;
    insertPosition?: 'before' | 'after';
    draftScript: string;
    includeChime: boolean;
    busy: boolean;
  } | null>(null);
  const [pauseModalState, setPauseModalState] = useState<{
    editingClipId?: string;
    anchorNodeId: string | null;
    insertPosition: 'before' | 'after';
    durationSec: number;
  } | null>(null);
  const [synthesizedPromptById, setSynthesizedPromptById] = useState<
    Record<string, string>
  >(() => persistedStudioState?.synthesizedPromptById ?? {});

  const cancelBatchRef = useRef(false);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const lastSliderUndoAtRef = useRef<number>(0);

  const registerObjectUrl = (blob: Blob): string => URL.createObjectURL(blob);

  // 타임라인 순서, 커스텀 클립(인트로/아웃트로/중간 안내/Pause/차임벨/복사본), 분리 파트 숨김, 대기 간격, 편집 상태
  const [customClips, setCustomClips] = useState<CustomStudioClip[]>(
    () => persistedStudioState?.customClips ?? []
  );
  const [hiddenPartIds, setHiddenPartIds] = useState<Set<string>>(
    () => new Set(persistedStudioState?.hiddenPartIds ?? [])
  );
  const [timelineOrder, setTimelineOrder] = useState<string[]>(() =>
    persistedStudioState && persistedStudioState.timelineOrder.length > 0
      ? persistedStudioState.timelineOrder
      : items.map((it) => it.id)
  );
  const [gapByClipId, setGapByClipId] = useState<Record<string, number>>(
    () => persistedStudioState?.gapByClipId ?? {}
  );
  const [editByClipId, setEditByClipId] = useState<Record<string, ClipEditState>>(
    () => persistedStudioState?.editByClipId ?? {}
  );
  const [gapEndCue, setGapEndCue] = useState<'none' | 'beep' | 'chime'>(
    () => persistedStudioState?.gapEndCue ?? 'none'
  );
  const [pxPerSec, setPxPerSec] = useState<number>(
    () => persistedStudioState?.pxPerSec ?? 8
  );
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<StudioSnapshot[]>([]);
  const [copiedClip, setCopiedClip] = useState<CopiedStudioClip | null>(null);
  const [studioNotice, setStudioNotice] = useState<string>('');

  // 1단계↔2단계 이동 시에도 인트로/발문/안내/Pause/순서/간격이 유지되도록 App 상태에 실시간 동기화
  useEffect(() => {
    if (!onPersistStudioState) return;
    onPersistStudioState({
      customClips,
      hiddenPartIds: Array.from(hiddenPartIds),
      timelineOrder,
      gapByClipId,
      editByClipId,
      gapEndCue,
      synthesizedPromptById,
      pxPerSec,
    });
  }, [
    onPersistStudioState,
    customClips,
    hiddenPartIds,
    timelineOrder,
    gapByClipId,
    editByClipId,
    gapEndCue,
    synthesizedPromptById,
    pxPerSec,
  ]);

  const showStudioNotice = (msg: string, ms = 2800) => {
    if (noticeTimerRef.current) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    setStudioNotice(msg);
    if (ms > 0) {
      noticeTimerRef.current = window.setTimeout(() => {
        setStudioNotice((prev) => (prev === msg ? '' : prev));
        noticeTimerRef.current = null;
      }, ms);
    }
  };

  // 드래그 앤 드롭 상태
  const [draggedClipId, setDraggedClipId] = useState<string | null>(null);
  const [dragOverClipId, setDragOverClipId] = useState<string | null>(null);

  // 디코딩된 실제 오디오 길이 및 파형 피크 캐시
  const [metricsById, setMetricsById] = useState<Record<string, DecodedAudioMetrics>>({});
  const unmountedRef = useRef(false);
  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
    };
  }, []);
  const decodedBlobRef = useRef<Record<string, Blob>>({});

  // 타임라인 실시간 재생 상태
  const [isPlayingTimeline, setIsPlayingTimeline] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [hoverCursor, setHoverCursor] = useState<{ xPx: number; sec: number } | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    nodeId: string;
  } | null>(null);
  const timelineCanvasRef = useRef<HTMLDivElement | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const playbackRafRef = useRef<number | null>(null);
  const playbackStartWallRef = useRef<number>(0);
  const playbackOffsetRef = useRef<number>(0);
  const playbackTotalRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);
  const playheadSecRef = useRef<number>(0);
  const playbackSessionIdRef = useRef<number>(0);

  const updatePlayhead = (sec: number) => {
    const safe = Math.max(0, sec);
    playheadSecRef.current = safe;
    setPlayheadSec(safe);
  };
  const [kokoroCacheInfo, setKokoroCacheInfo] = useState<KokoroCacheInfo | null>(null);
  const [clearingKokoroCache, setClearingKokoroCache] = useState(false);

  const refreshKokoroCacheInfo = async () => {
    try {
      const info = await getKokoroCacheInfo();
      setKokoroCacheInfo(info);
    } catch {
      // ignore cache check errors
    }
  };

  useEffect(() => {
    void refreshKokoroCacheInfo();
  }, []);

  const handleClearKokoroCache = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const ok = window.confirm(
      '브라우저에 저장된 무료 원어민 TTS(Kokoro) 음성 모델을 삭제할까요?\n다음번에 무료 TTS를 사용할 때 다시 다운로드합니다.'
    );
    if (!ok) return;
    setClearingKokoroCache(true);
    try {
      await clearKokoroModelCache();
      await refreshKokoroCacheInfo();
    } finally {
      setClearingKokoroCache(false);
    }
  };

  // 분리된 문항 파트 맵 (차임벨 / 문항번호 안내)
  const partClipMap = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        parentItemId: string;
        kind: 'chime' | 'intro_part';
        label: string;
        subLabel: string;
        audioBlob: Blob;
      }
    >();
    items.forEach((it) => {
      if (it.audioChimeBlob) {
        const id = `${it.id}::chime`;
        if (!hiddenPartIds.has(id)) {
          map.set(id, {
            id,
            parentItemId: it.id,
            kind: 'chime',
            label: `#${it.itemNo} 차임`,
            subLabel: '시작 차임벨',
            audioBlob: it.audioChimeBlob,
          });
        }
      }
      if (it.audioIntroBlob) {
        const id = `${it.id}::intro`;
        if (!hiddenPartIds.has(id)) {
          map.set(id, {
            id,
            parentItemId: it.id,
            kind: 'intro_part',
            label: `#${it.itemNo} 발문`,
            subLabel: '문항번호·발문 안내',
            audioBlob: it.audioIntroBlob,
          });
        }
      }
    });
    return map;
  }, [items, hiddenPartIds]);

  // 문항 목록 및 분리 파트(차임/안내) 변경 시 타임라인 순서 동기화
  useEffect(() => {
    const validIds = new Set([
      ...items.map((it) => it.id),
      ...Array.from(partClipMap.keys()),
      ...customClips.map((c) => c.id),
    ]);
    setTimelineOrder((prev) => {
      const kept = Array.from(new Set(prev.filter((id) => validIds.has(id))));
      const keptSet = new Set(kept);
      const next = [...kept];

      // 새 문항 추가
      items.forEach((it) => {
        if (!keptSet.has(it.id)) {
          next.push(it.id);
          keptSet.add(it.id);
        }
      });

      // 새 차임/안내 파트를 해당 문항 직전에 자동 삽입
      items.forEach((it) => {
        const chimeId = `${it.id}::chime`;
        const introId = `${it.id}::intro`;
        const itemIdx = next.indexOf(it.id);
        if (itemIdx >= 0) {
          const toInsert: string[] = [];
          if (partClipMap.has(chimeId) && !keptSet.has(chimeId)) {
            toInsert.push(chimeId);
            keptSet.add(chimeId);
          }
          if (partClipMap.has(introId) && !keptSet.has(introId)) {
            toInsert.push(introId);
            keptSet.add(introId);
          }
          if (toInsert.length > 0) {
            next.splice(itemIdx, 0, ...toInsert);
          }
        }
      });

      return next;
    });
  }, [items, partClipMap, customClips]);

  // 오디오 Blob 디코딩 (문항 본문 + 분리된 차임/안내 + 커스텀 클립)
  useEffect(() => {
    const allSources: Array<{ id: string; blob?: Blob }> = [
      ...items.map((it) => ({ id: it.id, blob: it.audioMainBlob ?? it.audioBlob })),
      ...Array.from(partClipMap.values()).map((p) => ({ id: p.id, blob: p.audioBlob })),
      ...customClips.map((c) => ({ id: c.id, blob: c.audioBlob })),
    ];

    allSources.forEach(({ id, blob }) => {
      if (!blob) return;
      if (decodedBlobRef.current[id] === blob) return;
      decodedBlobRef.current[id] = blob;
      decodeAudioMetrics(blob, 56)
        .then((metrics) => {
          // 다른 클립이 바뀌어 이 효과가 다시 실행되어도, 같은 음원의 분석 결과는 버리지 않습니다.
          // (버리면 그 클립은 다시 분석되지 않아 음파가 끝내 표시되지 않습니다.)
          if (unmountedRef.current || decodedBlobRef.current[id] !== blob) return;
          setMetricsById((prev) => ({ ...prev, [id]: metrics }));
        })
        .catch(() => {
          // 실패하면 다음 기회에 다시 분석할 수 있게 표시를 지웁니다.
          if (decodedBlobRef.current[id] === blob) delete decodedBlobRef.current[id];
        });
    });

  }, [items, partClipMap, customClips]);

  // 언마운트 시 재생만 정리 (커스텀 클립 Object URL은 단계 이동 후 복귀 시에도 유지되도록 App에서 관리)
  useEffect(() => {
    return () => {
      playbackSessionIdRef.current++;
      if (playbackRafRef.current) cancelAnimationFrame(playbackRafRef.current);
      if (playbackCtxRef.current) {
        playbackCtxRef.current.close().catch(() => {});
      }
      if (noticeTimerRef.current) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const itemMap = useMemo(() => {
    const map = new Map<string, ListeningItem>();
    items.forEach((it) => map.set(it.id, it));
    return map;
  }, [items]);

  const customClipMap = useMemo(() => {
    const map = new Map<string, CustomStudioClip>();
    customClips.forEach((c) => map.set(c.id, c));
    return map;
  }, [customClips]);

  const pushUndoSnapshot = (label: string, coalesceSlider = false) => {
    if (coalesceSlider) {
      const now = Date.now();
      if (now - lastSliderUndoAtRef.current < 600) {
        return;
      }
      lastSliderUndoAtRef.current = now;
    }
    const copiedEdits: Record<string, ClipEditState> = {};
    Object.entries(editByClipId).forEach(([k, v]) => {
      copiedEdits[k] = { ...v };
    });
    const snapshot: StudioSnapshot = {
      label,
      timelineOrder: [...timelineOrder],
      customClips: [...customClips],
      hiddenPartIds: Array.from(hiddenPartIds),
      gapByClipId: { ...gapByClipId },
      editByClipId: copiedEdits,
      gapEndCue,
      selectedClipId,
    };
    setUndoStack((prev) => [...prev.slice(-39), snapshot]);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) {
      showStudioNotice('되돌릴 작업이 없습니다.');
      return;
    }
    const snap = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    stopTimelinePlayback();
    setCustomClips(snap.customClips);
    setHiddenPartIds(new Set(snap.hiddenPartIds));
    setTimelineOrder(snap.timelineOrder);
    setGapByClipId(snap.gapByClipId);
    setEditByClipId(snap.editByClipId);
    setGapEndCue(snap.gapEndCue);
    setSelectedClipId(snap.selectedClipId);
    onSetCombinedAudio(null);
    showStudioNotice(`↩ 되돌림: ${snap.label}`);
  };

  const getEditState = (clipId: string): ClipEditState =>
    editByClipId[clipId] ?? DEFAULT_EDIT_STATE;

  const updateEditState = (
    clipId: string,
    patch: Partial<ClipEditState>,
    undoLabel = '클립 편집',
    coalesceSlider = false
  ) => {
    pushUndoSnapshot(undoLabel, coalesceSlider);
    setEditByClipId((prev) => ({
      ...prev,
      [clipId]: { ...(prev[clipId] ?? DEFAULT_EDIT_STATE), ...patch },
    }));
    onSetCombinedAudio(null);
  };

  const getGapAfter = (clipId: string) => {
    if (gapByClipId[clipId] !== undefined) return gapByClipId[clipId];
    const part = partClipMap.get(clipId);
    if (part?.kind === 'chime') return 0;
    if (part?.kind === 'intro_part') return 1;
    const custom = customClipMap.get(clipId);
    if (custom?.kind === 'pause' || custom?.kind === 'chime_custom') return 0;
    return ttsConfig.gapBetweenItemsSec;
  };

  // 타임라인 세그먼트 계산 (트리밍 + 1~2회 반복 + 대기 간격 반영)
  const timelineLayout = useMemo(() => {
    let cursorSec = 0;
    const nodes: Array<{
      id: string;
      kind: TimelineClipKind;
      label: string;
      subLabel: string;
      item?: ListeningItem;
      customClip?: CustomStudioClip;
      audioBlob?: Blob;
      rawDurationSec: number;
      trimmedDurationSec: number;
      effectiveDurationSec: number;
      trimStartSec: number;
      trimEndSec: number;
      gain: number;
      repeatCount: 1 | 2;
      repeatGapSec: number;
      startSec: number;
      endSec: number;
      gapAfterSec: number;
      gapEndSec: number;
      isActualDuration: boolean;
      peaks: number[];
      clipWidthPx: number;
      gapWidthPx: number;
    }> = [];

    const validIds = timelineOrder.filter(
      (id) => itemMap.has(id) || partClipMap.has(id) || customClipMap.has(id)
    );

    validIds.forEach((id, idx) => {
      const item = itemMap.get(id);
      const part = partClipMap.get(id);
      const custom = customClipMap.get(id);
      if (!item && !part && !custom) return;

      const metrics = metricsById[id];
      const isPause = custom?.kind === 'pause';
      const rawDurationSec = isPause
        ? Math.max(1, Math.min(180, custom?.pauseDurationSec ?? 10))
        : metrics
        ? metrics.durationSec
        : item
        ? estimateDurationSec(item.transcript, ttsConfig.speed)
        : part?.kind === 'chime' || custom?.kind === 'chime_custom'
        ? 1.6
        : 4;

      const edit = getEditState(id);
      const trimStartSec = isPause
        ? 0
        : Math.max(0, Math.min(rawDurationSec - 0.3, edit.trimStartSec));
      const trimEndSec = isPause
        ? rawDurationSec
        : edit.trimEndSec !== undefined
        ? Math.max(trimStartSec + 0.3, Math.min(rawDurationSec, edit.trimEndSec))
        : rawDurationSec;
      const trimmedDurationSec = isPause
        ? rawDurationSec
        : Math.max(0.3, trimEndSec - trimStartSec);
      const effectiveDurationSec =
        !isPause && edit.repeatCount === 2
          ? trimmedDurationSec * 2 + edit.repeatGapSec
          : trimmedDurationSec;

      const isLast = idx === validIds.length - 1;
      const gapAfterSec = isLast ? 0 : getGapAfter(id);
      const startSec = cursorSec;
      const endSec = startSec + effectiveDurationSec;
      const gapEndSec = endSec + gapAfterSec;
      cursorSec = gapEndSec;

      const basePeaks = isPause
        ? Array.from({ length: 24 }, () => 0.08)
        : metrics?.peaks ||
          Array.from({ length: 32 }, (_, k) =>
            0.22 + 0.45 * Math.abs(Math.sin((k + (item?.itemNo ?? 3)) * 0.75))
          );

      const startIdx = Math.floor((trimStartSec / Math.max(0.1, rawDurationSec)) * basePeaks.length);
      const endIdx = Math.max(
        startIdx + 4,
        Math.ceil((trimEndSec / Math.max(0.1, rawDurationSec)) * basePeaks.length)
      );
      const slicedPeaks = basePeaks.slice(startIdx, endIdx);
      const displayPeaks =
        !isPause && edit.repeatCount === 2
          ? [...slicedPeaks, 0.05, 0.05, ...slicedPeaks]
          : slicedPeaks;

      const clipWidthPx = isPause
        ? Math.min(340, Math.max(124, Math.round(effectiveDurationSec * pxPerSec)))
        : Math.max(
            part?.kind === 'chime' || custom?.kind === 'chime_custom'
              ? 124
              : part?.kind === 'intro_part'
              ? 136
              : 132,
            Math.round(effectiveDurationSec * pxPerSec)
          );
      // 막대 하나에 4px(막대 2 + 간격 2)는 있어야 보입니다. 폭이 좁으면 막대 수를 줄여 묶습니다.
      const maxBars = Math.max(8, Math.floor((clipWidthPx - 22) / 4));
      const fittedPeaks =
        displayPeaks.length <= maxBars
          ? displayPeaks
          : Array.from({ length: maxBars }, (_, b) => {
              const from = Math.floor((b * displayPeaks.length) / maxBars);
              const to = Math.max(from + 1, Math.floor(((b + 1) * displayPeaks.length) / maxBars));
              return Math.max(...displayPeaks.slice(from, to));
            });

      nodes.push({
        id,
        kind: item ? 'item' : part ? part.kind : custom!.kind,
        label: item
          ? `#${item.itemNo} 지문`
          : part
          ? part.label
          : custom!.badgeLabel ||
            (custom!.kind === 'intro'
              ? 'INTRO'
              : custom!.kind === 'outro'
              ? 'OUTRO'
              : custom!.kind === 'announce'
              ? '안내'
              : custom!.kind === 'pause'
              ? 'PAUSE'
              : custom!.kind === 'chime_custom'
              ? '차임벨'
              : custom!.kind === 'copy'
              ? '복사본'
              : '외부'),
        subLabel: item ? item.skill : part ? part.subLabel : custom!.title,
        item,
        customClip: custom,
        audioBlob: isPause
          ? undefined
          : item
          ? item.audioMainBlob ?? item.audioBlob
          : part
          ? part.audioBlob
          : custom?.audioBlob,
        rawDurationSec,
        trimmedDurationSec,
        effectiveDurationSec,
        trimStartSec,
        trimEndSec,
        gain: isPause ? 1 : edit.gain,
        repeatCount: isPause ? 1 : edit.repeatCount,
        repeatGapSec: edit.repeatGapSec,
        startSec,
        endSec,
        gapAfterSec,
        gapEndSec,
        isActualDuration: isPause || Boolean(metrics),
        peaks: fittedPeaks,
        clipWidthPx,
        gapWidthPx: isLast ? 0 : Math.max(46, Math.round(gapAfterSec * pxPerSec)),
      });
    });

    return {
      nodes,
      totalSec: cursorSec,
    };
  }, [
    timelineOrder,
    itemMap,
    partClipMap,
    customClipMap,
    metricsById,
    ttsConfig.speed,
    ttsConfig.gapBetweenItemsSec,
    gapByClipId,
    editByClipId,
    pxPerSec,
  ]);

  const totalTimelineWidthPx = useMemo(() => {
    return timelineLayout.nodes.reduce(
      (sum, n) => sum + n.clipWidthPx + n.gapWidthPx,
      0
    );
  }, [timelineLayout]);

  const playheadXPx = useMemo(() => {
    let x = 0;
    for (const n of timelineLayout.nodes) {
      if (playheadSec <= n.startSec) return x;
      if (playheadSec <= n.endSec) {
        const ratio =
          n.effectiveDurationSec > 0
            ? (playheadSec - n.startSec) / n.effectiveDurationSec
            : 0;
        return x + ratio * n.clipWidthPx;
      }
      x += n.clipWidthPx;
      if (n.gapAfterSec > 0 && playheadSec <= n.gapEndSec) {
        const ratio = (playheadSec - n.endSec) / n.gapAfterSec;
        return x + ratio * n.gapWidthPx;
      }
      x += n.gapWidthPx;
    }
    return x;
  }, [timelineLayout, playheadSec]);

  const selectedNode = useMemo(
    () => timelineLayout.nodes.find((n) => n.id === selectedClipId) || null,
    [timelineLayout.nodes, selectedClipId]
  );

  const readyAudioCount = items.filter((it) => Boolean(it.audioBlob)).length;
  const readyTimelineCount = timelineLayout.nodes.filter(
    (n) => Boolean(n.audioBlob) || n.kind === 'pause'
  ).length;
  const voiceList = ttsConfig.engine === 'gemini' ? GEMINI_VOICES : KOKORO_VOICES;
  const activeVoices =
    ttsConfig.engine === 'gemini' ? ttsConfig.geminiVoices : ttsConfig.browserVoices;

  const stopTimelinePlayback = () => {
    playbackSessionIdRef.current++;
    if (playbackRafRef.current) {
      cancelAnimationFrame(playbackRafRef.current);
      playbackRafRef.current = null;
    }
    if (playbackCtxRef.current) {
      playbackCtxRef.current.close().catch(() => {});
      playbackCtxRef.current = null;
    }
    isPlayingRef.current = false;
    setIsPlayingTimeline(false);
  };

  // 타임라인 X 픽셀 좌표를 초(sec)로 역변환 (마우스 커서 위치 탐색용)
  const xPxToSec = (xPx: number): number => {
    let accX = 0;
    for (const n of timelineLayout.nodes) {
      if (xPx <= accX + n.clipWidthPx) {
        const ratio = Math.max(0, Math.min(1, (xPx - accX) / Math.max(1, n.clipWidthPx)));
        return n.startSec + ratio * n.effectiveDurationSec;
      }
      accX += n.clipWidthPx;
      if (n.gapWidthPx > 0 && xPx <= accX + n.gapWidthPx) {
        const ratio = Math.max(0, Math.min(1, (xPx - accX) / Math.max(1, n.gapWidthPx)));
        return n.endSec + ratio * n.gapAfterSec;
      }
      accX += n.gapWidthPx;
    }
    return timelineLayout.totalSec;
  };

  // 클립 복사 (Ctrl+C)
  const handleCopyClip = (nodeId?: string) => {
    const targetId = nodeId ?? selectedClipId;
    const node = targetId
      ? timelineLayout.nodes.find((n) => n.id === targetId)
      : undefined;
    if (!node || (!node.audioBlob && node.kind !== 'pause')) {
      showStudioNotice('복사할 생성된 음원(또는 Pause) 클립을 먼저 선택해 주세요.');
      return;
    }
    setCopiedClip({
      sourceLabel: node.label,
      sourceSubLabel: node.subLabel,
      sourceKind: node.kind,
      audioBlob: node.audioBlob,
      pauseDurationSec: node.kind === 'pause' ? node.rawDurationSec : undefined,
      editState: { ...getEditState(node.id) },
      gapAfterSec: getGapAfter(node.id),
    });
    showStudioNotice(`복사됨: ${node.label} (Ctrl+V로 원하는 위치에 붙여넣기)`);
  };

  // 클립 붙여넣기 (Ctrl+V)
  const handlePasteClip = (afterNodeId?: string) => {
    if (!copiedClip) {
      showStudioNotice('먼저 복사(Ctrl+C)할 음원 클립을 선택해 주세요.');
      return;
    }
    pushUndoSnapshot('클립 붙여넣기');
    const isPauseCopy = copiedClip.sourceKind === 'pause';
    const isChimeCopy =
      copiedClip.sourceKind === 'chime' || copiedClip.sourceKind === 'chime_custom';
    const newId = `custom-copy-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const badgeLabel = isPauseCopy
      ? 'PAUSE'
      : isChimeCopy
      ? '차임벨'
      : `${copiedClip.sourceLabel} 복사`;
    const newClip: CustomStudioClip = {
      id: newId,
      kind: isPauseCopy ? 'pause' : isChimeCopy ? 'chime_custom' : 'copy',
      badgeLabel,
      title: isPauseCopy
        ? copiedClip.sourceSubLabel
        : `${copiedClip.sourceSubLabel} (복사)`,
      pauseDurationSec: isPauseCopy ? copiedClip.pauseDurationSec ?? 10 : undefined,
      audioBlob: isPauseCopy ? undefined : copiedClip.audioBlob,
      audioUrl:
        !isPauseCopy && copiedClip.audioBlob
          ? registerObjectUrl(copiedClip.audioBlob)
          : undefined,
    };

    const anchorId = afterNodeId ?? selectedClipId;
    setCustomClips((prev) => [...prev, newClip]);
    setTimelineOrder((prev) => {
      const idx = anchorId ? prev.indexOf(anchorId) : -1;
      if (idx >= 0) {
        const next = [...prev];
        next.splice(idx + 1, 0, newId);
        return next;
      }
      return [...prev, newId];
    });
    setEditByClipId((prev) => ({
      ...prev,
      [newId]: { ...copiedClip.editState },
    }));
    setGapByClipId((prev) => ({
      ...prev,
      [newId]: copiedClip.gapAfterSec,
    }));
    setSelectedClipId(newId);
    onSetCombinedAudio(null);
    showStudioNotice(`붙여넣기 완료: ${badgeLabel} (Ctrl+Z로 취소 가능)`);
  };

  // 차임벨 앞/뒤 삽입 (실행 취소·복사·드래그 완전 지원)
  const handleInsertChimeRelative = (
    anchorNodeId: string | null,
    position: 'before' | 'after'
  ) => {
    pushUndoSnapshot(position === 'before' ? '차임벨 앞 삽입' : '차임벨 뒤 삽입');
    const chimeBlob = createStandaloneChimeBlob();
    const url = registerObjectUrl(chimeBlob);
    const id = `custom-chime-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const clip: CustomStudioClip = {
      id,
      kind: 'chime_custom',
      badgeLabel: '차임벨',
      title: position === 'before' ? '앞 차임벨' : '뒤 차임벨',
      audioBlob: chimeBlob,
      audioUrl: url,
    };

    const prevAnchorGap =
      position === 'after' && anchorNodeId ? getGapAfter(anchorNodeId) : 1;

    setCustomClips((prev) => [...prev, clip]);
    setTimelineOrder((prev) => {
      const idx = anchorNodeId ? prev.indexOf(anchorNodeId) : -1;
      if (idx >= 0) {
        const next = [...prev];
        next.splice(position === 'before' ? idx : idx + 1, 0, id);
        return next;
      }
      return [...prev, id];
    });
    setGapByClipId((prev) => {
      if (position === 'before') {
        return { ...prev, [id]: 0 };
      }
      if (anchorNodeId) {
        return {
          ...prev,
          [anchorNodeId]: 1,
          [id]: prevAnchorGap,
        };
      }
      return { ...prev, [id]: 1 };
    });
    setSelectedClipId(id);
    onSetCombinedAudio(null);
    showStudioNotice(
      position === 'before'
        ? '차임벨을 클립 앞에 삽입했습니다.'
        : '차임벨을 클립 뒤에 삽입했습니다.'
    );
  };

  // 무음 대기(Pause) 클립 삽입·수정 (1초 ~ 최대 3분 = 180초)
  const openPauseModal = (
    anchorNodeId: string | null,
    insertPosition: 'before' | 'after' = 'after',
    editingClip?: CustomStudioClip
  ) => {
    setPauseModalState({
      editingClipId: editingClip?.id,
      anchorNodeId,
      insertPosition,
      durationSec: Math.max(1, Math.min(180, editingClip?.pauseDurationSec ?? 15)),
    });
  };

  const handleConfirmPauseModal = () => {
    if (!pauseModalState) return;
    const sec = Math.max(1, Math.min(180, Math.round(pauseModalState.durationSec || 10)));
    const labelText = `무음 대기 ${formatPauseDurationLabel(sec)}`;

    if (pauseModalState.editingClipId) {
      pushUndoSnapshot('Pause 길이 변경');
      const targetId = pauseModalState.editingClipId;
      setCustomClips((prev) =>
        prev.map((c) =>
          c.id === targetId ? { ...c, title: labelText, pauseDurationSec: sec } : c
        )
      );
      setSelectedClipId(targetId);
      onSetCombinedAudio(null);
      setPauseModalState(null);
      showStudioNotice(`Pause 길이를 ${formatPauseDurationLabel(sec)}로 변경했습니다.`);
      return;
    }

    pushUndoSnapshot('Pause(무음) 삽입');
    const id = `custom-pause-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const clip: CustomStudioClip = {
      id,
      kind: 'pause',
      badgeLabel: 'PAUSE',
      title: labelText,
      pauseDurationSec: sec,
    };

    const { anchorNodeId, insertPosition } = pauseModalState;
    setCustomClips((prev) => [...prev, clip]);
    setTimelineOrder((prev) => {
      const idx = anchorNodeId ? prev.indexOf(anchorNodeId) : -1;
      if (idx >= 0) {
        const next = [...prev];
        next.splice(insertPosition === 'before' ? idx : idx + 1, 0, id);
        return next;
      }
      return [...prev, id];
    });
    setGapByClipId((prev) => ({
      ...prev,
      [id]: 0,
    }));
    setSelectedClipId(id);
    onSetCombinedAudio(null);
    setPauseModalState(null);
    showStudioNotice(`${formatPauseDurationLabel(sec)} Pause(무음)를 삽입했습니다.`);
  };

  const handleUpdatePauseDurationDirect = (clipId: string, sec: number) => {
    const clamped = Math.max(1, Math.min(180, Math.round(sec)));
    pushUndoSnapshot('Pause 길이 조절', true);
    setCustomClips((prev) =>
      prev.map((c) =>
        c.id === clipId
          ? {
              ...c,
              pauseDurationSec: clamped,
              title: `무음 대기 ${formatPauseDurationLabel(clamped)}`,
            }
          : c
      )
    );
    onSetCombinedAudio(null);
  };

  // 스페이스바 / Ctrl+C / Ctrl+V / Ctrl+Z 통합 단축키 (최신 클로저 보장)
  const handleToggleTimelinePlayback = () => {
    if (isPlayingRef.current) {
      stopTimelinePlayback();
      return;
    }
    const total = timelineLayout.totalSec;
    const startAt = playheadSecRef.current >= total - 0.08 ? 0 : playheadSecRef.current;
    void handlePlayNodes(timelineLayout.nodes, startAt, false);
  };

  const shortcutsRef = useRef({
    togglePlay: () => {},
    copyClip: () => {},
    pasteClip: () => {},
    undo: () => {},
    hasModalOpen: false,
    closeOverlays: () => {},
  });
  shortcutsRef.current = {
    togglePlay: handleToggleTimelinePlayback,
    copyClip: () => handleCopyClip(),
    pasteClip: () => handlePasteClip(),
    undo: handleUndo,
    hasModalOpen: Boolean(introModalState || broadcastModalState || pauseModalState),
    closeOverlays: () => {
      setContextMenu(null);
      if (pauseModalState) {
        setPauseModalState(null);
      }
      if (broadcastModalState && !broadcastModalState.busy) {
        setBroadcastModalState(null);
      }
      if (introModalState && !synthesizingId) {
        setIntroModalState(null);
      }
    },
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        shortcutsRef.current.closeOverlays();
        return;
      }
      if (shortcutsRef.current.hasModalOpen) return;

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (e.repeat) return;
        if (document.activeElement instanceof HTMLButtonElement) {
          document.activeElement.blur();
        }
        shortcutsRef.current.togglePlay();
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.altKey && !e.shiftKey && (e.code === 'KeyZ' || e.key.toLowerCase() === 'z')) {
        e.preventDefault();
        shortcutsRef.current.undo();
        return;
      }

      if (mod && !e.altKey && (e.code === 'KeyC' || e.key.toLowerCase() === 'c')) {
        const selectedText = window.getSelection?.()?.toString();
        if (selectedText) return;
        e.preventDefault();
        shortcutsRef.current.copyClip();
        return;
      }

      if (mod && !e.altKey && (e.code === 'KeyV' || e.key.toLowerCase() === 'v')) {
        e.preventDefault();
        shortcutsRef.current.pasteClip();
      }
    };

    const closeMenu = () => setContextMenu(null);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('click', closeMenu);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('click', closeMenu);
    };
  }, []);

  // 특정 문항의 문항번호·발문 안내 음성 생성 또는 교체 (발문이 비어 있으면 입력 모달을 열어 직접 입력 유도)
  const handleInsertIntroForItem = async (
    item: ListeningItem,
    promptOverride?: string
  ): Promise<boolean> => {
    const promptText = (promptOverride ?? item.questionPrompt ?? '').trim();
    if (!promptText) {
      setIntroModalState({
        itemId: item.id,
        draftPrompt: item.questionPrompt || '',
      });
      return false;
    }
    onUpdateItemPrompt?.(item.id, promptText);
    setErrorMessage('');
    setSynthesizingId(item.id);
    setProgressText(`${item.itemNo}번 문항 발문 무료 한국어 TTS 생성 중...`);
    try {
      const res = await synthesizeKoreanIntroMp3(
        item.itemNo,
        promptText,
        ttsConfig,
        apiKey,
        (msg) => setProgressText(msg)
      );
      setHiddenPartIds((prev) => {
        const next = new Set(prev);
        next.delete(`${item.id}::intro`);
        return next;
      });
      setSynthesizedPromptById((prev) => ({
        ...prev,
        [item.id]: promptText,
      }));

      const mainBlob = item.audioMainBlob ?? item.audioBlob;
      if (mainBlob) {
        setProgressText(`${item.itemNo}번 문항 개별 MP3에 새 발문 음성 반영 중...`);
        const rebuiltBlob = await rebuildSingleItemAudioBlob({
          chimeBlob: item.audioChimeBlob,
          introBlob: res.blob,
          mainBlob,
        });
        const rebuiltUrl = URL.createObjectURL(rebuiltBlob);
        onUpdateItemAudio(item.id, {
          audioUrl: rebuiltUrl,
          audioBlob: rebuiltBlob,
          audioExt: '.mp3',
          audioSizeBytes: rebuiltBlob.size,
          audioIntroBlob: res.blob,
          audioMainBlob: mainBlob,
        });
      } else {
        onUpdateItemAudio(item.id, {
          audioIntroBlob: res.blob,
        });
      }
      onSetCombinedAudio(null);
      setIntroModalState(null);
      return true;
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : '문항 안내 음성 생성 중 오류가 발생했습니다.'
      );
      return false;
    } finally {
      setSynthesizingId(null);
      setProgressText('');
    }
  };

  // 타임라인 전체 또는 특정 클립만 Web Audio API로 정밀 미리듣기 (항상 재생 시작; 토글은 handleToggleTimelinePlayback 담당)
  const handlePlayNodes = async (
    nodesToPlay: typeof timelineLayout.nodes,
    startFromSec = 0,
    isSingleClipPreview = false
  ) => {
    const readyNodes = nodesToPlay.filter((n) => n.audioBlob || n.kind === 'pause');
    if (readyNodes.length === 0) {
      setErrorMessage('미리 듣기 전에 먼저 음원을 생성하거나 추가해 주세요.');
      return;
    }

    setErrorMessage('');
    stopTimelinePlayback();

    const sessionId = ++playbackSessionIdRef.current;
    const totalSec = isSingleClipPreview
      ? readyNodes[0].effectiveDurationSec
      : nodesToPlay[nodesToPlay.length - 1]?.gapEndSec ?? 0;
    const effectiveStart = isSingleClipPreview
      ? 0
      : startFromSec >= totalSec - 0.08
      ? 0
      : Math.max(0, startFromSec);

    const ctx = new AudioContext();
    playbackCtxRef.current = ctx;
    playbackTotalRef.current = totalSec;
    playbackOffsetRef.current = effectiveStart;
    isPlayingRef.current = true;
    setIsPlayingTimeline(true);
    updatePlayhead(isSingleClipPreview ? readyNodes[0].startSec : effectiveStart);

    try {
      const decodedEntries: Array<{
        node: (typeof nodesToPlay)[number];
        decoded: AudioBuffer;
      }> = [];

      for (let idx = 0; idx < nodesToPlay.length; idx++) {
        const node = nodesToPlay[idx];
        if (!node.audioBlob) continue;
        const relEnd = isSingleClipPreview
          ? node.effectiveDurationSec
          : node.endSec - effectiveStart;
        if (relEnd <= 0) continue;

        const arrBuf = await node.audioBlob.arrayBuffer();
        if (sessionId !== playbackSessionIdRef.current) {
          ctx.close().catch(() => {});
          return;
        }
        const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
        if (sessionId !== playbackSessionIdRef.current) {
          ctx.close().catch(() => {});
          return;
        }
        decodedEntries.push({ node, decoded });
      }

      if (decodedEntries.length === 0 && !readyNodes.some((n) => n.kind === 'pause')) {
        if (sessionId === playbackSessionIdRef.current) {
          stopTimelinePlayback();
        }
        return;
      }

      await ctx.resume().catch(() => {});
      if (sessionId !== playbackSessionIdRef.current) {
        ctx.close().catch(() => {});
        return;
      }

      // 디코딩 완료 직후 시점을 기준으로 스케줄링해 앞부분 잘림 및 커서 오차 방지
      const baseAudioTime = ctx.currentTime + 0.05;
      const scheduleBufferSlice = (
        decoded: AudioBuffer,
        whenSec: number,
        trimStart: number,
        trimDur: number,
        gainVal: number
      ) => {
        const src = ctx.createBufferSource();
        src.buffer = decoded;
        const gainNode = ctx.createGain();
        gainNode.gain.value = gainVal;
        src.connect(gainNode);
        gainNode.connect(ctx.destination);
        src.start(baseAudioTime + whenSec, trimStart, trimDur);
      };

      for (const { node, decoded } of decodedEntries) {
        const relStart = isSingleClipPreview ? 0 : node.startSec - effectiveStart;
        if (relStart >= 0) {
          scheduleBufferSlice(
            decoded,
            relStart,
            node.trimStartSec,
            node.trimmedDurationSec,
            node.gain
          );
          if (node.repeatCount === 2) {
            scheduleBufferSlice(
              decoded,
              relStart + node.trimmedDurationSec + node.repeatGapSec,
              node.trimStartSec,
              node.trimmedDurationSec,
              node.gain
            );
          }
        } else {
          // 중간 지점부터 이어서 재생
          const intoClip = -relStart;
          if (intoClip < node.trimmedDurationSec) {
            scheduleBufferSlice(
              decoded,
              0,
              node.trimStartSec + intoClip,
              node.trimmedDurationSec - intoClip,
              node.gain
            );
            if (node.repeatCount === 2) {
              scheduleBufferSlice(
                decoded,
                node.trimmedDurationSec - intoClip + node.repeatGapSec,
                node.trimStartSec,
                node.trimmedDurationSec,
                node.gain
              );
            }
          } else if (node.repeatCount === 2) {
            const secondStart = node.trimmedDurationSec + node.repeatGapSec;
            if (intoClip >= secondStart) {
              const offset2 = intoClip - secondStart;
              scheduleBufferSlice(
                decoded,
                0,
                node.trimStartSec + offset2,
                Math.max(0.05, node.trimmedDurationSec - offset2),
                node.gain
              );
            } else {
              scheduleBufferSlice(
                decoded,
                secondStart - intoClip,
                node.trimStartSec,
                node.trimmedDurationSec,
                node.gain
              );
            }
          }
        }

        // 대기 종료 알림음 스케줄링
        if (!isSingleClipPreview && gapEndCue !== 'none' && node.gapAfterSec >= 2.5) {
          const cueWhen = node.gapEndSec - 1.5 - effectiveStart;
          if (cueWhen >= 0) {
            const cuePcm = createGapCuePcm(ctx.sampleRate, gapEndCue);
            const cueBuf = ctx.createBuffer(1, cuePcm.length, ctx.sampleRate);
            cueBuf.getChannelData(0).set(cuePcm);
            const cueSrc = ctx.createBufferSource();
            cueSrc.buffer = cueBuf;
            cueSrc.connect(ctx.destination);
            cueSrc.start(baseAudioTime + cueWhen);
          }
        }
      }

      playbackStartWallRef.current = performance.now();

      const tick = () => {
        if (sessionId !== playbackSessionIdRef.current) return;
        const elapsed = (performance.now() - playbackStartWallRef.current) / 1000;
        const pos = playbackOffsetRef.current + elapsed;
        if (pos >= playbackTotalRef.current) {
          updatePlayhead(0);
          stopTimelinePlayback();
          return;
        }
        updatePlayhead(isSingleClipPreview ? readyNodes[0].startSec + pos : pos);
        playbackRafRef.current = requestAnimationFrame(tick);
      };
      playbackRafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      if (sessionId === playbackSessionIdRef.current) {
        stopTimelinePlayback();
        setErrorMessage(
          err instanceof Error ? err.message : '타임라인 재생 중 오류가 발생했습니다.'
        );
      }
    }
  };

  // 방송에서 읽을 시험 이름: 문서 제목의 "출제 원안" 같은 꼬리말은 읽지 않습니다.
  const spokenTitle =
    (params.assessmentTitle || '').replace(/\s*출제\s*원안\s*$/, '').trim() || '영어듣기 평가';
  const getDefaultBroadcastScript = (kind: 'intro' | 'outro' | 'announce'): string => {
    if (kind === 'intro') {
      return `지금부터 ${spokenTitle}를 시작합니다.`;
    }
    if (kind === 'outro') {
      return `이상으로 ${spokenTitle}를 모두 마치겠습니다. 수고하셨습니다.`;
    }
    return '이제 다음 문제로 넘어가겠습니다. 각 문항을 잘 듣고 답하시기 바랍니다.';
  };

  // 시작(Intro) / 종료(Outro) / 중간 자유 안내 방송(Announce) 커스텀 편집 모달 열기
  const openBroadcastModal = (
    kind: 'intro' | 'outro' | 'announce',
    editingClip?: CustomStudioClip,
    anchorNodeId?: string | null,
    insertPosition: 'before' | 'after' = 'after'
  ) => {
    // 중간 안내 방송(announce)은 언제든 여러 개를 추가할 수 있으므로 editingClip이 있을 때만 수정 모드
    const existing =
      kind === 'announce'
        ? editingClip
        : editingClip ?? customClips.find((c) => c.kind === kind);
    setBroadcastModalState({
      kind,
      editingClipId: existing?.id,
      anchorNodeId: anchorNodeId ?? selectedClipId ?? null,
      insertPosition,
      draftScript: existing?.scriptText || getDefaultBroadcastScript(kind),
      includeChime: existing?.includeChime ?? kind === 'intro',
      busy: false,
    });
  };

  // 모달에서 입력한 커스텀 멘트로 시작/종료/중간 안내 방송 음성 생성 또는 교체 (한국어는 무료 한국어 TTS 우선 사용!)
  const handleGenerateBroadcastFromModal = async (
    chimeOnly = false,
    direct?: NonNullable<typeof broadcastModalState>
  ): Promise<boolean> => {
    const request = direct ?? broadcastModalState;
    if (!request) return false;
    const {
      kind,
      editingClipId,
      anchorNodeId,
      insertPosition = 'after',
      includeChime,
    } = request;
    const script = request.draftScript.trim();

    if (!chimeOnly && !script) {
      setErrorMessage('안내 방송 멘트를 입력해 주세요.');
      return false;
    }

    const hasKorean = /[가-힣]/.test(script);
    const hasEnglish = /[A-Za-z]/.test(script);
    if (!chimeOnly && !hasKorean && !hasEnglish) {
      setErrorMessage('읽을 한국어 또는 영어 문장을 입력해 주세요.');
      return false;
    }

    setErrorMessage('');
    setBroadcastModalState((prev) => (prev ? { ...prev, busy: true } : null));
    const title =
      kind === 'intro'
        ? '시험 시작 안내 방송'
        : kind === 'outro'
        ? '시험 종료 안내 방송'
        : script.slice(0, 22) + (script.length > 22 ? '…' : '');
    let blob: Blob;

    try {
      if (chimeOnly) {
        blob = createStandaloneChimeBlob();
      } else {
        setProgressText(`${title} 음성 생성 중...`);
        const res = await synthesizeAnnouncementMp3(
          script,
          ttsConfig,
          apiKey,
          { includeChime },
          (msg) => setProgressText(msg)
        );
        blob = res.blob;
      }

      pushUndoSnapshot(
        editingClipId
          ? kind === 'intro'
            ? '시작 안내 수정'
            : kind === 'outro'
            ? '종료 안내 수정'
            : '안내 방송 수정'
          : kind === 'intro'
          ? '시작 안내 추가'
          : kind === 'outro'
          ? '종료 안내 추가'
          : '중간 안내 방송 삽입'
      );

      const url = registerObjectUrl(blob);
      const nextTitle = chimeOnly
        ? kind === 'intro'
          ? '시작 안내(차임벨)'
          : kind === 'outro'
          ? '종료 안내(차임벨)'
          : '안내(차임벨)'
        : title;

      if (editingClipId) {
        delete decodedBlobRef.current[editingClipId];
        setCustomClips((prev) =>
          prev.map((c) =>
            c.id === editingClipId
              ? {
                  ...c,
                  title: nextTitle,
                  scriptText: chimeOnly ? c.scriptText : script,
                  includeChime,
                  audioBlob: blob,
                  audioUrl: url,
                }
              : c
          )
        );
        setSelectedClipId(editingClipId);
        showStudioNotice(`${nextTitle}을 수정된 멘트로 교체했습니다.`);
      } else {
        const id = `custom-${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
        const clip: CustomStudioClip = {
          id,
          kind,
          badgeLabel:
            kind === 'intro' ? 'INTRO' : kind === 'outro' ? 'OUTRO' : '안내',
          title: nextTitle,
          scriptText: chimeOnly ? undefined : script,
          includeChime,
          audioBlob: blob,
          audioUrl: url,
        };
        setCustomClips((prev) => [...prev, clip]);
        setTimelineOrder((prev) => {
          if (kind === 'intro') return [id, ...prev];
          if (kind === 'outro') return [...prev, id];
          const idx = anchorNodeId ? prev.indexOf(anchorNodeId) : -1;
          if (idx >= 0) {
            const next = [...prev];
            next.splice(insertPosition === 'before' ? idx : idx + 1, 0, id);
            return next;
          }
          return [...prev, id];
        });
        setGapByClipId((prev) => ({
          ...prev,
          [id]: kind === 'intro' ? 3 : kind === 'outro' ? 0 : 2,
        }));
        setSelectedClipId(id);
        showStudioNotice(
          kind === 'announce'
            ? '중간 안내 방송을 타임라인에 삽입했습니다.'
            : `${title}을 타임라인에 추가했습니다.`
        );
      }

      onSetCombinedAudio(null);
      setBroadcastModalState(null);
      return true;
    } catch (err) {
      setBroadcastModalState((prev) => (prev ? { ...prev, busy: false } : null));
      setErrorMessage(
        err instanceof Error ? err.message : `${title} 음성 생성 중 오류가 발생했습니다.`
      );
      return false;
    } finally {
      setProgressText('');
    }
  };

  // 외부 오디오 파일(MP3/WAV) 업로드 추가
  const handleUploadCustomAudio = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    pushUndoSnapshot('외부 음원 추가');
    const id = `custom-upload-${Date.now()}`;
    const url = registerObjectUrl(file);
    const cleanName = file.name.replace(/\.[^.]+$/, '');
    const clip: CustomStudioClip = {
      id,
      kind: 'upload',
      title: cleanName || '외부 음원',
      audioBlob: file,
      audioUrl: url,
    };

    setCustomClips((prev) => [...prev, clip]);
    setTimelineOrder((prev) => [...prev, id]);
    setSelectedClipId(id);
    onSetCombinedAudio(null);
    showStudioNotice(`외부 음원 추가됨: ${clip.title}`);
  };

  const handleRemoveCustomClip = (clipId: string) => {
    pushUndoSnapshot('클립 삭제');
    if (partClipMap.has(clipId)) {
      setHiddenPartIds((prev) => {
        const next = new Set(prev);
        next.add(clipId);
        return next;
      });
      setTimelineOrder((prev) => prev.filter((id) => id !== clipId));
      if (selectedClipId === clipId) setSelectedClipId(null);
      onSetCombinedAudio(null);
      showStudioNotice('클립을 삭제했습니다. (Ctrl+Z로 복구 가능)');
      return;
    }
    // Undo(Ctrl+Z) 복구를 위해 여기서 ObjectURL을 즉시 해제하지 않음 (언마운트 시 일괄 해제)
    setCustomClips((prev) => prev.filter((c) => c.id !== clipId));
    setTimelineOrder((prev) => prev.filter((id) => id !== clipId));
    if (selectedClipId === clipId) setSelectedClipId(null);
    onSetCombinedAudio(null);
    showStudioNotice('클립을 삭제했습니다. (Ctrl+Z로 복구 가능)');
  };

  // 전체 음량 자동 평준화 (RMS 기반)
  const handleNormalizeAllVolumes = () => {
    const decodedIds = timelineLayout.nodes
      .filter((n) => n.audioBlob && metricsById[n.id]?.rms)
      .map((n) => n.id);
    if (decodedIds.length === 0) return;

    pushUndoSnapshot('전체 음량 평준화');
    const targetRms = 0.16;
    const nextEdits: Record<string, ClipEditState> = { ...editByClipId };
    decodedIds.forEach((id) => {
      const rms = Math.max(0.03, metricsById[id].rms);
      const computedGain = Math.max(0.6, Math.min(1.5, Number((targetRms / rms).toFixed(2))));
      nextEdits[id] = {
        ...(nextEdits[id] ?? DEFAULT_EDIT_STATE),
        gain: computedGain,
      };
    });
    setEditByClipId(nextEdits);
    onSetCombinedAudio(null);
    showStudioNotice('전체 클립 음량을 평준화했습니다.');
  };

  const handleEngineSwitch = (engine: TtsEngineType) => {
    onChangeTtsConfig({ engine });
    setErrorMessage('');
  };

  const handleVoiceChange = (role: 'W' | 'M' | 'N', voiceId: string) => {
    if (ttsConfig.engine === 'gemini') {
      onChangeTtsConfig({
        geminiVoices: { ...ttsConfig.geminiVoices, [role]: voiceId },
      });
    } else {
      onChangeTtsConfig({
        browserVoices: { ...ttsConfig.browserVoices, [role]: voiceId },
      });
    }
  };

  const handleGlobalGapChange = (newGap: number) => {
    pushUndoSnapshot('일괄 대기 간격 변경', true);
    onChangeTtsConfig({ gapBetweenItemsSec: newGap });
    setGapByClipId({});
    onSetCombinedAudio(null);
  };

  const handleSingleGapAdjust = (clipId: string, delta: number) => {
    pushUndoSnapshot('대기 간격 조절');
    const current = getGapAfter(clipId);
    const next = Math.max(0, Math.min(30, current + delta));
    setGapByClipId((prev) => ({ ...prev, [clipId]: next }));
    onSetCombinedAudio(null);
  };

  const moveClipInTimeline = (clipId: string, direction: -1 | 1) => {
    pushUndoSnapshot('클립 순서 이동');
    setTimelineOrder((prev) => {
      const idx = prev.indexOf(clipId);
      if (idx < 0) return prev;
      const target = idx + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
    onSetCombinedAudio(null);
  };

  const handleDropClip = (targetId: string) => {
    if (!draggedClipId || draggedClipId === targetId) {
      setDraggedClipId(null);
      setDragOverClipId(null);
      return;
    }
    pushUndoSnapshot('드래그 순서 이동');
    setTimelineOrder((prev) => {
      const fromIdx = prev.indexOf(draggedClipId);
      const toIdx = prev.indexOf(targetId);
      if (fromIdx < 0 || toIdx < 0) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
    setDraggedClipId(null);
    setDragOverClipId(null);
    onSetCombinedAudio(null);
  };

  const handleResetAll = () => {
    pushUndoSnapshot('타임라인 초기화');
    setHiddenPartIds(new Set());
    const ordered: string[] = [
      ...customClips.filter((c) => c.kind === 'intro').map((c) => c.id),
    ];
    items.forEach((it) => {
      if (it.audioChimeBlob) ordered.push(`${it.id}::chime`);
      if (it.audioIntroBlob) ordered.push(`${it.id}::intro`);
      ordered.push(it.id);
    });
    ordered.push(...customClips.filter((c) => c.kind !== 'intro').map((c) => c.id));
    setTimelineOrder(ordered);
    setGapByClipId({});
    setEditByClipId({});
    onSetCombinedAudio(null);
    showStudioNotice('타임라인을 초기화했습니다. (Ctrl+Z로 복구 가능)');
  };

  const handleSynthesizeOne = async (item: ListeningItem) => {
    setErrorMessage('');
    setSynthesizingId(item.id);
    setProgressText(`${item.itemNo}번 문항 음성 합성 준비 중...`);
    try {
      const result = await synthesizeItemMp3(item, ttsConfig, apiKey, (msg) =>
        setProgressText(msg)
      );
      setHiddenPartIds((prev) => {
        const next = new Set(prev);
        next.delete(`${item.id}::chime`);
        next.delete(`${item.id}::intro`);
        return next;
      });
      if (result.introBlob) {
        setSynthesizedPromptById((prev) => ({
          ...prev,
          [item.id]: (item.questionPrompt || '').trim(),
        }));
      }
      const url = URL.createObjectURL(result.blob);
      onUpdateItemAudio(item.id, {
        audioUrl: url,
        audioBlob: result.blob,
        audioExt: result.ext,
        audioSizeBytes: result.blob.size,
        audioEngineLabel: result.engineLabel,
        audioChimeBlob: result.chimeBlob,
        audioIntroBlob: result.introBlob,
        audioMainBlob: result.mainBlob,
      });
      onSetCombinedAudio(null);
      if (ttsConfig.engine === 'browser') {
        void refreshKokoroCacheInfo();
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : '음성 생성 중 오류가 발생했습니다.'
      );
    } finally {
      setSynthesizingId(null);
      setProgressText('');
    }
  };

  const handleSynthesizeAll = async (onlyMissing = false) => {
    const targets = onlyMissing
      ? items.filter((it) => !it.audioBlob)
      : items;
    if (targets.length === 0) return;

    setErrorMessage('');
    setBatchRunning(true);
    cancelBatchRef.current = false;

    try {
      for (let i = 0; i < targets.length; i++) {
        if (cancelBatchRef.current) break;
        const item = targets[i];
        setSynthesizingId(item.id);
        setProgressText(
          `[전체 ${i + 1}/${targets.length}] ${item.itemNo}번 문항 원어민 음성 합성 중...`
        );
        const result = await synthesizeItemMp3(item, ttsConfig, apiKey, (msg) =>
          setProgressText(`[${i + 1}/${targets.length}] ${msg}`)
        );
        setHiddenPartIds((prev) => {
          const next = new Set(prev);
          next.delete(`${item.id}::chime`);
          next.delete(`${item.id}::intro`);
          return next;
        });
        if (result.introBlob) {
          setSynthesizedPromptById((prev) => ({
            ...prev,
            [item.id]: (item.questionPrompt || '').trim(),
          }));
        }
        const url = URL.createObjectURL(result.blob);
        onUpdateItemAudio(item.id, {
          audioUrl: url,
          audioBlob: result.blob,
          audioExt: result.ext,
          audioSizeBytes: result.blob.size,
          audioEngineLabel: result.engineLabel,
          audioChimeBlob: result.chimeBlob,
          audioIntroBlob: result.introBlob,
          audioMainBlob: result.mainBlob,
        });
        if (ttsConfig.engine === 'gemini' && i < targets.length - 1 && !cancelBatchRef.current) {
          await new Promise((r) => setTimeout(r, 500));
        }
      }
      onSetCombinedAudio(null);
      if (ttsConfig.engine === 'browser') {
        void refreshKokoroCacheInfo();
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : '일괄 음성 합성 중 오류가 발생했습니다.'
      );
    } finally {
      setSynthesizingId(null);
      setBatchRunning(false);
      setProgressText('');
    }
  };

  const handleStopBatch = () => {
    cancelBatchRef.current = true;
  };

  const handleDownloadSingleAudio = (item: ListeningItem) => {
    if (!item.audioBlob) return;
    const num = String(item.itemNo).padStart(2, '0');
    const ext = item.audioExt || '.mp3';
    const filename = `${num}번_문항_${sanitizeFilename(item.skill)}${ext}`;
    triggerBlobDownload(item.audioBlob, filename);
  };

  const handleBuildAndDownloadCombined = async () => {
    setErrorMessage('');
    setBuildingCombined(true);
    setProgressText('타임라인 편집 내용(순서·자르기·음량·반복·알림음)으로 합본 MP3 병합 중...');
    try {
      const entries: TimelineAudioClipEntry[] = timelineLayout.nodes
        .filter((n) => Boolean(n.audioBlob) || n.kind === 'pause')
        .map((n) =>
          n.kind === 'pause'
            ? {
                label: n.subLabel,
                silenceDurationSec: n.effectiveDurationSec,
                gapAfterSec: n.gapAfterSec,
              }
            : {
                label: n.item ? `${n.item.itemNo}번 문항` : n.subLabel,
                audioBlob: n.audioBlob!,
                gapAfterSec: n.gapAfterSec,
                trimStartSec: n.trimStartSec,
                trimEndSec: n.trimEndSec,
                gain: n.gain,
                repeatCount: n.repeatCount,
                repeatGapSec: n.repeatGapSec,
              }
        );

      const merged = await buildTimelineExamMp3(
        entries,
        (msg) => setProgressText(msg),
        { gapEndCue }
      );
      onSetCombinedAudio(merged);
      const baseName = sanitizeFilename(params.assessmentTitle);
      triggerBlobDownload(merged, `00_${baseName}_시험진행용_전체합본.mp3`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : '합본 MP3 병합 중 오류가 발생했습니다.'
      );
    } finally {
      setBuildingCombined(false);
      setProgressText('');
    }
  };

  const rulerTicks = useMemo(() => {
    const total = Math.max(30, Math.ceil(timelineLayout.totalSec));
    const step = pxPerSec >= 12 ? 5 : 10;
    const list: number[] = [];
    for (let t = 0; t <= total; t += step) {
      list.push(t);
    }
    return list;
  }, [timelineLayout.totalSec, pxPerSec]);

  return (
    <div className="space-y-6 pb-12">
      {/* 숨겨진 외부 음원 파일 입력 */}
      <input
        ref={uploadInputRef}
        type="file"
        accept="audio/*"
        onChange={handleUploadCustomAudio}
        className="hidden"
      />

      {/* 상단 네비게이션 및 요약 배너 */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs sm:text-sm font-bold transition"
          >
            <ArrowLeft className="w-4 h-4" />
            {audioOnlyMode ? '1단계 스크립트 준비' : '4단계 HWPX 출력'}
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                AUDIO STUDIO
              </span>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                {audioOnlyMode
                  ? '2단계 · 듣기 음성 편집 스튜디오'
                  : '5단계 · 듣기 음성 편집 스튜디오'}
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              문항 <strong className="text-slate-700">{items.length}개</strong> · 음원{' '}
              <strong className="text-emerald-700">
                {readyAudioCount}/{items.length}개
              </strong>{' '}
              준비됨 · 전체 방송 길이{' '}
              <strong className="text-[#09396A]">
                {formatTimePrecise(timelineLayout.totalSec)}
              </strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {OFFLINE && (
            <button
              type="button"
              onClick={() => {
                closeCoachOffer();
                setCoachOpen(true);
              }}
              disabled={items.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 disabled:opacity-50 text-slate-900 text-xs font-extrabold shadow-xs"
            >
              <Wand2 className="w-4 h-4" />
              도우미와 함께 만들기
            </button>
          )}
          <button
            type="button"
            data-coach="generate-all"
            onClick={() => handleSynthesizeAll(false)}
            disabled={batchRunning || synthesizingId !== null || items.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#357DC7] hover:bg-[#2868AC] disabled:opacity-50 text-white text-xs font-extrabold shadow-sm transition"
          >
            {batchRunning ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            전체 문항 일괄 생성 ({items.length})
          </button>

          <button
            type="button"
            data-coach="save-mp3"
            onClick={handleBuildAndDownloadCombined}
            disabled={buildingCombined || readyTimelineCount === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-xs font-extrabold shadow-sm transition"
          >
            {buildingCombined ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Disc3 className="w-4 h-4" />
            )}
            타임라인 합본 MP3 저장
          </button>
        </div>
      </div>

      {/* 알림 / 진행 상태 배너 (스크롤 위치와 무관하게 항상 표시) */}
      {(errorMessage || progressText) && (
        <div className="sticky top-14 z-20 space-y-2">
          {errorMessage && (
            <div className="bg-red-50 border border-red-300 rounded-xl p-4 flex items-start gap-3 text-red-800 text-sm shadow-md">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-bold">작업 중 확인이 필요합니다</p>
                <p className="text-xs mt-0.5 leading-relaxed">{offlineWording(errorMessage)}</p>
                {ttsConfig.engine === 'gemini' &&
                  /일일 한도|한도를 모두|quota|429/i.test(errorMessage) && (
                    <button
                      type="button"
                      onClick={() => {
                        handleEngineSwitch('browser');
                        showStudioNotice(
                          '무료 브라우저 TTS(Kokoro)로 전환했습니다. API 한도 없이 무제한 생성됩니다!'
                        );
                      }}
                      className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-xs transition"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      무료 브라우저 TTS(Kokoro)로 바로 전환
                    </button>
                  )}
              </div>
            </div>
          )}

          {progressText && (
            <div className="bg-blue-50 border border-blue-300 rounded-xl p-3.5 flex items-center justify-between gap-3 text-[#09396A] text-sm shadow-md">
              <div className="flex items-center gap-2.5 font-semibold">
                <Loader2 className="w-4 h-4 animate-spin text-[#357DC7] shrink-0" />
                <span>{progressText}</span>
              </div>
              {batchRunning && (
                <button
                  type="button"
                  onClick={handleStopBatch}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-xs font-bold text-red-600 hover:bg-red-50"
                >
                  <Square className="w-3 h-3 fill-current" />
                  중지
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          SECTION 1: 시각적 타임라인 오디오 편집 스튜디오 (DAW 스타일)
         ===================================================================== */}
      <section className="rounded-2xl bg-slate-950 text-slate-100 border border-slate-800 shadow-lg overflow-hidden">
        {/* 스튜디오 1단: 트랜스포트 & 줌 컨트롤 */}
        <div className="px-4 sm:px-5 py-3 bg-slate-900/95 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleToggleTimelinePlayback}
              disabled={readyTimelineCount === 0}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold transition ${
                isPlayingTimeline
                  ? 'bg-rose-600 hover:bg-rose-700 text-white'
                  : 'bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 text-slate-950'
              }`}
              title="Space바로 재생/일시정지 (멈춘 위치에서 이어서 재생)"
            >
              {isPlayingTimeline ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  재생 일시정지
                </>
              ) : playheadSec > 0.05 ? (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  이어서 재생
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  전체 미리듣기
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                stopTimelinePlayback();
                updatePlayhead(0);
              }}
              disabled={playheadSec <= 0.01 && !isPlayingTimeline}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200 transition"
              title="커서를 처음으로 이동 (00:00.0)"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 font-mono text-xs">
              <Clock className="w-3.5 h-3.5 text-cyan-400" />
              <span className="text-cyan-300 font-bold">
                {formatTimePrecise(playheadSec)}
              </span>
              <span className="text-slate-600">/</span>
              <span className="text-slate-300">
                {formatTimePrecise(timelineLayout.totalSec)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* 일괄 풀이 대기 간격 실시간 조절 슬라이더 */}
            <div className="flex items-center gap-2 bg-slate-950/80 border border-slate-800 rounded-xl px-3 py-1.5">
              <span className="text-[11px] font-bold text-slate-300 whitespace-nowrap">
                일괄 대기 간격
              </span>
              <input
                type="range"
                min={2}
                max={25}
                step={1}
                value={ttsConfig.gapBetweenItemsSec}
                onChange={(e) => handleGlobalGapChange(parseInt(e.target.value, 10))}
                className="w-20 sm:w-28 accent-cyan-400 cursor-pointer"
              />
              <span className="text-xs font-mono font-extrabold text-cyan-300 w-7 text-right">
                {ttsConfig.gapBetweenItemsSec}s
              </span>
            </div>

            {/* 줌 조절 */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPxPerSec((z) => Math.max(4, z - 2))}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                title="타임라인 축소"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-mono text-slate-400 w-10 text-center">
                {pxPerSec}px/s
              </span>
              <button
                type="button"
                onClick={() => setPxPerSec((z) => Math.min(18, z + 2))}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                title="타임라인 확대"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200 text-[11px] font-bold transition"
              title={
                undoStack.length > 0
                  ? `마지막 작업 되돌리기: ${undoStack[undoStack.length - 1].label} (Ctrl+Z)`
                  : '실행 취소할 작업이 없습니다 (Ctrl+Z)'
              }
            >
              <Undo2 className="w-3 h-3" />
              실행 취소
              {undoStack.length > 0 && (
                <span className="px-1 rounded bg-slate-700 text-cyan-300 font-mono text-[10px]">
                  {undoStack.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleResetAll}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-bold"
              title="순서 · 간격 · 클립 편집 초기화"
            >
              <RotateCcw className="w-3 h-3" />
              초기화
            </button>
          </div>
        </div>

        {/* 스튜디오 2단: 실전 방송 & 오디오 툴바 */}
        <div className="px-4 sm:px-5 py-2.5 bg-slate-900/60 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-coach="intro-btn"
              onClick={() => openBroadcastModal('intro')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 text-indigo-200 font-bold transition"
              title="기본 시작 안내 멘트를 수정하거나 새로 생성합니다"
            >
              <Radio className="w-3 h-3" />
              + 시작 안내(Intro)
            </button>
            <button
              type="button"
              data-coach="outro-btn"
              onClick={() => openBroadcastModal('outro')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 text-indigo-200 font-bold transition"
              title="기본 종료 안내 멘트를 수정하거나 새로 생성합니다"
            >
              <Radio className="w-3 h-3" />
              + 종료 안내(Outro)
            </button>
            <button
              type="button"
              onClick={() => openBroadcastModal('announce', undefined, selectedClipId, 'after')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-fuchsia-500/20 hover:bg-fuchsia-500/30 border border-fuchsia-400/30 text-fuchsia-200 font-bold transition"
              title="중간에 자유 안내 방송(문항 번호 없음)을 언제든지 추가합니다"
            >
              <Mic2 className="w-3 h-3" />
              + 안내 방송
            </button>
            <button
              type="button"
              onClick={() => openPauseModal(selectedClipId, 'after')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/30 text-sky-200 font-bold transition"
              title="최대 3분까지 무음 대기(Pause) 클립을 중간에 추가합니다"
            >
              <Timer className="w-3 h-3" />
              + Pause(무음)
            </button>
            <button
              type="button"
              onClick={() => handleInsertChimeRelative(selectedClipId, 'after')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/30 text-amber-200 font-bold transition"
              title="선택한 클립 뒤에 차임벨(딩-동-댕)을 넣습니다. 앞·뒤 위치 지정은 클립 우클릭으로도 가능합니다."
            >
              <Bell className="w-3 h-3" />
              + 차임벨
            </button>
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold transition"
            >
              <Upload className="w-3 h-3" />
              + 외부 MP3/WAV 끼워넣기
            </button>
            <button
              type="button"
              onClick={handleNormalizeAllVolumes}
              disabled={readyTimelineCount === 0}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 border border-emerald-400/30 text-emerald-200 font-bold transition"
              title="생성된 모든 클립의 음량을 균일하게 자동 맞춤합니다"
            >
              <Wand2 className="w-3 h-3" />
              전체 음량 평준화
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-slate-400 font-semibold">
              <Bell className="w-3 h-3 text-amber-400" />
              대기 종료 알림음:
            </span>
            <select
              value={gapEndCue}
              onChange={(e) => {
                pushUndoSnapshot('대기 종료 알림음 변경');
                setGapEndCue(e.target.value as 'none' | 'beep' | 'chime');
                onSetCombinedAudio(null);
              }}
              className="rounded-lg bg-slate-950 border border-slate-700 text-slate-200 px-2 py-1 text-[11px] font-bold"
            >
              <option value="none">없음</option>
              <option value="beep">비프음 (1.5초 전)</option>
              <option value="chime">짧은 차임벨 (1.5초 전)</option>
            </select>
          </div>
        </div>

        {/* 스튜디오 3단: 마우스 우클릭 & 단축키 상시 안내 바 */}
        <div className="px-4 sm:px-5 py-2 bg-slate-950/95 border-b border-slate-800/90 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-2 text-slate-300">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-500/30 text-cyan-200 font-bold">
              <MousePointerClick className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
              마우스 우클릭 팁
            </span>
            <span className="text-slate-300">
              타임라인 클립을 <strong>마우스 우측 버튼</strong>으로 클릭하면{' '}
              <strong className="text-amber-300">차임벨 앞·뒤 삽입</strong>,{' '}
              <strong className="text-cyan-300">복사·붙여넣기</strong>,{' '}
              <strong className="text-violet-300">발문·안내 수정</strong>,{' '}
              반복 전환, 재생성 메뉴가 열립니다.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
            <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200 font-mono">
              Space
            </span>
            <span className="text-slate-400 mr-1">재생/일시정지</span>
            <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200 font-mono">
              Ctrl+C/V
            </span>
            <span className="text-slate-400 mr-1">복사·붙여넣기</span>
            <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200 font-mono">
              Ctrl+Z
            </span>
            <span className="text-slate-400">되돌리기</span>
            {(studioNotice || copiedClip) && (
              <span
                className={`ml-1.5 px-2 py-0.5 rounded-full font-bold ${
                  studioNotice
                    ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200'
                    : 'bg-cyan-500/15 border border-cyan-400/30 text-cyan-200'
                }`}
              >
                {studioNotice || `복사됨: ${copiedClip?.sourceLabel}`}
              </span>
            )}
          </div>
        </div>

        {/* 타임라인 캔버스 */}
        {timelineLayout.nodes.length === 0 ? (
          <div className="p-10 text-center text-slate-400 text-sm">
            출제된 문항이 없습니다. 2~3단계에서 문항을 먼저 생성하거나 외부 음원을 추가해 주세요.
          </div>
        ) : (
          <div className="overflow-x-auto px-4 sm:px-5 py-4">
            <div
              ref={timelineCanvasRef}
              className="relative select-none"
              style={{ minWidth: `${Math.max(640, totalTimelineWidthPx + 32)}px` }}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const xPx = Math.max(0, e.clientX - rect.left);
                setHoverCursor({ xPx, sec: xPxToSec(xPx) });
              }}
              onMouseLeave={() => setHoverCursor(null)}
            >
              {/* 시간 눈금자 (클릭 시 해당 커서 위치부터 즉시 재생) */}
              <div
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const xPx = Math.max(0, e.clientX - rect.left);
                  const targetSec = xPxToSec(xPx);
                  updatePlayhead(targetSec);
                  void handlePlayNodes(timelineLayout.nodes, targetSec, false);
                }}
                title="클릭한 시간 위치부터 바로 재생합니다 (Space: 재생/정지)"
                className="relative h-7 border-b border-slate-800 mb-3 text-[10px] font-mono text-slate-400 cursor-pointer hover:bg-slate-900/60 rounded-t"
              >
                {rulerTicks.map((t) => (
                  <div
                    key={t}
                    className="absolute top-0 flex flex-col items-start pointer-events-none"
                    style={{ left: `${t * pxPerSec}px` }}
                  >
                    <div className="h-2 w-px bg-slate-600" />
                    <span className="mt-0.5 -translate-x-1/2 pl-2">
                      {Math.floor(t / 60)}:{String(t % 60).padStart(2, '0')}
                    </span>
                  </div>
                ))}
              </div>

              {/* 마우스 호버 커서 가이드선 */}
              {hoverCursor && (
                <div
                  className="pointer-events-none absolute top-0 bottom-0 z-10 w-px border-l border-dashed border-cyan-400/70"
                  style={{ left: `${hoverCursor.xPx}px` }}
                >
                  <span className="absolute -top-0.5 left-1 px-1 py-0.5 rounded bg-cyan-950/90 border border-cyan-500/40 text-[9px] font-mono text-cyan-200 whitespace-nowrap">
                    {formatTimePrecise(hoverCursor.sec)}
                  </span>
                </div>
              )}

              {/* 재생 헤드 */}
              {(isPlayingTimeline || playheadSec > 0) && (
                <div
                  className="pointer-events-none absolute top-0 bottom-0 z-20 w-0.5 bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.9)]"
                  style={{ left: `${playheadXPx}px` }}
                >
                  <div className="w-2.5 h-2.5 -ml-[4px] -mt-0.5 rotate-45 bg-rose-500" />
                </div>
              )}

              {/* 트랙 클립 & 대기 간격 블록 */}
              <div className="flex items-stretch py-1">
                {timelineLayout.nodes.map((node, idx) => {
                  const hasAudio = Boolean(node.audioBlob);
                  const isSelected = selectedClipId === node.id;
                  const isDragging = draggedClipId === node.id;
                  const isDragOver = dragOverClipId === node.id && draggedClipId !== node.id;
                  const isChimePart = node.kind === 'chime' || node.kind === 'chime_custom';
                  const isIntroPart = node.kind === 'intro_part';
                  const isPauseClip = node.kind === 'pause';
                  const isAnnounceClip = node.kind === 'announce';
                  const isCopyClip = node.kind === 'copy';
                  const isCustom = node.kind === 'intro' || node.kind === 'outro' || node.kind === 'upload';
                  const isTrimmed =
                    node.trimStartSec > 0.05 || node.trimEndSec < node.rawDurationSec - 0.05;

                  return (
                    <React.Fragment key={node.id}>
                      <div
                        draggable
                        onClick={() => setSelectedClipId(node.id)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setSelectedClipId(node.id);
                          setContextMenu({
                            x: e.clientX,
                            y: e.clientY,
                            nodeId: node.id,
                          });
                        }}
                        onDragStart={() => setDraggedClipId(node.id)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dragOverClipId !== node.id) setDragOverClipId(node.id);
                        }}
                        onDragLeave={() => {
                          if (dragOverClipId === node.id) setDragOverClipId(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          handleDropClip(node.id);
                        }}
                        onDragEnd={() => {
                          setDraggedClipId(null);
                          setDragOverClipId(null);
                        }}
                        data-coach-clip={node.id}
                        data-coach-kind={node.kind}
                        style={{ width: `${node.clipWidthPx}px` }}
                        title="클릭: 정밀 편집 · 드래그: 순서 이동 · 마우스 우클릭: 차임벨 앞/뒤 삽입, 복사/붙여넣기 등 메뉴 열기"
                        className={`shrink-0 rounded-xl border p-2 flex flex-col justify-between transition-all cursor-pointer ${
                          isDragging ? 'opacity-40 scale-95' : ''
                        } ${
                          isDragOver
                            ? 'ring-2 ring-cyan-400 border-cyan-400'
                            : isSelected
                            ? 'ring-2 ring-amber-400 border-amber-400 bg-gradient-to-b from-[#1D477A] to-[#112F54]'
                            : isChimePart
                            ? 'bg-gradient-to-b from-amber-950/90 to-slate-900 border-amber-500/60 hover:border-amber-400'
                            : isPauseClip
                            ? 'bg-gradient-to-b from-sky-950/90 to-slate-900 border-dashed border-sky-400/70 hover:border-sky-300'
                            : isAnnounceClip
                            ? 'bg-gradient-to-b from-fuchsia-950/90 to-slate-900 border-fuchsia-500/60 hover:border-fuchsia-400'
                            : isIntroPart
                            ? 'bg-gradient-to-b from-violet-950/90 to-slate-900 border-violet-500/60 hover:border-violet-400'
                            : isCopyClip
                            ? 'bg-gradient-to-b from-teal-950/90 to-slate-900 border-teal-500/60 hover:border-teal-400'
                            : isCustom
                            ? 'bg-gradient-to-b from-indigo-900/90 to-slate-900 border-indigo-500/60 hover:border-indigo-400'
                            : hasAudio
                            ? 'bg-gradient-to-b from-[#153B68] to-[#0E294B] border-[#357DC7]/70 hover:border-cyan-400'
                            : 'bg-slate-900 border-dashed border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        {/* 상단 배지 */}
                        <div className="flex items-center justify-between gap-1 text-[10px]">
                          <div className="flex items-center gap-1 min-w-0">
                            <GripVertical className="w-3 h-3 text-slate-400 shrink-0 cursor-grab" />
                            <span className="font-extrabold text-white whitespace-nowrap">
                              {node.label}
                            </span>
                            {node.repeatCount === 2 && (
                              <span className="px-1 rounded bg-amber-500/25 text-amber-300 font-extrabold text-[9px]">
                                ×2
                              </span>
                            )}
                            {isTrimmed && (
                              <Scissors className="w-2.5 h-2.5 text-cyan-300 shrink-0" />
                            )}
                          </div>
                          <span
                            className={`font-mono font-bold px-1 py-0.5 rounded text-[9px] shrink-0 ${
                              node.isActualDuration
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {isPauseClip
                              ? formatPauseDurationLabel(node.effectiveDurationSec)
                              : `${node.effectiveDurationSec.toFixed(1)}s`}
                          </span>
                        </div>

                        {/* 파형 그래프 */}
                        <div className="h-12 my-1.5 flex items-center justify-between gap-[2px] px-0.5 overflow-hidden">
                          {node.peaks.map((pk, pIdx) => (
                            <div
                              key={pIdx}
                              className={`flex-1 min-w-[2px] rounded-full transition-all ${
                                isChimePart
                                  ? 'bg-amber-400/85'
                                  : isPauseClip
                                  ? 'bg-sky-400/45'
                                  : isAnnounceClip
                                  ? 'bg-fuchsia-400/85'
                                  : isIntroPart
                                  ? 'bg-violet-400/85'
                                  : isCopyClip
                                  ? 'bg-teal-400/85'
                                  : isCustom
                                  ? 'bg-indigo-400/85'
                                  : hasAudio
                                  ? 'bg-cyan-400/85'
                                  : 'bg-slate-700/60'
                              }`}
                              style={{
                                height: `${Math.max(10, Math.min(100, Math.round(pk * node.gain * 100)))}%`,
                              }}
                            />
                          ))}
                        </div>

                        {/* 하단: 시작시간 · 1x/2x 빠른 토글 · 순서이동 · 재생 */}
                        <div className="flex items-center justify-between gap-1 text-[9px] text-slate-400">
                          <span className="font-mono">
                            {formatTimePrecise(node.startSec)}
                          </span>
                          <div
                            className="flex items-center gap-0.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                updateEditState(
                                  node.id,
                                  {
                                    repeatCount: node.repeatCount === 2 ? 1 : 2,
                                  },
                                  '반복 횟수 변경'
                                )
                              }
                              className={`px-1 rounded font-bold text-[9px] ${
                                node.repeatCount === 2
                                  ? 'bg-amber-500/30 text-amber-200'
                                  : 'hover:bg-slate-700 text-slate-400'
                              }`}
                              title="1회 / 2회 반복 듣기 전환"
                            >
                              ×{node.repeatCount}
                            </button>
                            <button
                              type="button"
                              onClick={() => moveClipInTimeline(node.id, -1)}
                              disabled={idx === 0}
                              className="p-0.5 rounded hover:bg-slate-700 disabled:opacity-25 text-slate-300"
                              title="앞으로 이동"
                            >
                              <ChevronLeft className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveClipInTimeline(node.id, 1)}
                              disabled={idx === timelineLayout.nodes.length - 1}
                              className="p-0.5 rounded hover:bg-slate-700 disabled:opacity-25 text-slate-300"
                              title="뒤로 이동"
                            >
                              <ChevronRight className="w-3 h-3" />
                            </button>
                            {hasAudio && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handlePlayNodes(timelineLayout.nodes, node.startSec, false)
                                }
                                className="p-0.5 rounded bg-cyan-500/20 hover:bg-cyan-500/40 text-cyan-300 ml-0.5"
                                title="이 위치부터 타임라인 재생"
                              >
                                <Play className="w-2.5 h-2.5 fill-current" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* 문항 간 풀이 대기 간격 블록 */}
                      {idx < timelineLayout.nodes.length - 1 && (
                        <div
                          data-coach-gap={node.id}
                          style={{ width: `${node.gapWidthPx}px` }}
                          className="shrink-0 flex flex-col items-center justify-center px-1 transition-[width] duration-150"
                        >
                          <div className="w-full rounded-lg border border-dashed border-slate-700 bg-slate-900/60 py-2 px-1 flex flex-col items-center justify-center gap-1 relative">
                            <span className="text-[9px] font-mono font-bold text-amber-300 whitespace-nowrap flex items-center gap-0.5">
                              {node.gapAfterSec}s
                              {gapEndCue !== 'none' && node.gapAfterSec >= 2.5 && (
                                <Bell className="w-2.5 h-2.5 text-amber-400" />
                              )}
                            </span>
                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => handleSingleGapAdjust(node.id, -1)}
                                disabled={node.gapAfterSec <= 0}
                                className="p-0.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300"
                                title="대기 시간 1초 줄이기"
                              >
                                <Minus className="w-2.5 h-2.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSingleGapAdjust(node.id, 1)}
                                disabled={node.gapAfterSec >= 30}
                                className="p-0.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300"
                                title="대기 시간 1초 늘리기"
                              >
                                <Plus className="w-2.5 h-2.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* =====================================================================
            클립 정밀 편집 인스펙터 (클립 클릭 시 하단에 표시)
           ===================================================================== */}
        {selectedNode && (
          <div className="border-t border-slate-800 bg-slate-900/95 px-4 sm:px-5 py-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Scissors className="w-4 h-4 text-amber-400" />
                <span className="text-xs sm:text-sm font-extrabold text-white">
                  클립 정밀 편집 · {selectedNode.label} ({selectedNode.subLabel})
                </span>
                <span className="text-[11px] font-mono text-cyan-300">
                  실효 길이 {selectedNode.effectiveDurationSec.toFixed(1)}s
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedNode.audioBlob && (
                  <button
                    type="button"
                    onClick={() => handlePlayNodes([selectedNode], 0, true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 text-xs font-bold"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    편집 구간 미리듣기
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleCopyClip(selectedNode.id)}
                  disabled={!selectedNode.audioBlob && selectedNode.kind !== 'pause'}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-cyan-200 text-xs font-bold"
                  title="선택한 클립 복사 (Ctrl+C)"
                >
                  <Copy className="w-3 h-3" />
                  복사
                </button>
                <button
                  type="button"
                  onClick={() => handlePasteClip(selectedNode.id)}
                  disabled={!copiedClip}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-teal-200 text-xs font-bold"
                  title="복사한 클립을 이 클립 뒤에 붙여넣기 (Ctrl+V)"
                >
                  <ClipboardPaste className="w-3 h-3" />
                  붙여넣기
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateEditState(selectedNode.id, DEFAULT_EDIT_STATE, '클립 편집 초기화')
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold"
                >
                  <RotateCcw className="w-3 h-3" />
                  클립 초기화
                </button>
                {selectedNode.kind !== 'item' && (
                  <button
                    type="button"
                    onClick={() => handleRemoveCustomClip(selectedNode.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs font-bold"
                  >
                    <Trash2 className="w-3 h-3" />
                    트랙 삭제
                  </button>
                )}
              </div>
            </div>

            {/* 시작/종료/중간 안내 방송 클립 선택 시: 안내 멘트 확인 및 바로 수정 */}
            {(selectedNode.kind === 'intro' ||
              selectedNode.kind === 'outro' ||
              selectedNode.kind === 'announce') &&
              selectedNode.customClip && (
                <div className="bg-indigo-950/40 border border-indigo-500/40 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex-1 min-w-[200px]">
                    <div className="text-[11px] font-extrabold text-indigo-200 flex items-center gap-1">
                      <Radio className="w-3.5 h-3.5 text-indigo-300" />
                      {selectedNode.kind === 'intro'
                        ? '시작 안내(Intro) 멘트'
                        : selectedNode.kind === 'outro'
                        ? '종료 안내(Outro) 멘트'
                        : '중간 안내 방송 멘트'}
                    </div>
                    <p className="text-xs text-slate-200 mt-0.5 leading-relaxed">
                      {selectedNode.customClip.scriptText || '차임벨 전용 클립 (멘트 없음)'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      openBroadcastModal(
                        selectedNode.kind as 'intro' | 'outro' | 'announce',
                        selectedNode.customClip
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-extrabold transition shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    안내 멘트 수정 · 다시 생성
                  </button>
                </div>
              )}

            {/* Pause(무음 대기) 클립 전용 길이 조절 (1초 ~ 최대 3분) */}
            {selectedNode.kind === 'pause' && selectedNode.customClip && (
              <div className="bg-sky-950/40 border border-sky-500/40 rounded-xl p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-sky-200 flex items-center gap-1.5">
                    <Timer className="w-4 h-4 text-sky-300" />
                    무음 대기(Pause) 길이 설정 (최대 3분 = 180초)
                  </span>
                  <span className="font-mono text-xs font-extrabold text-sky-300">
                    {formatPauseDurationLabel(selectedNode.rawDurationSec)} ({Math.round(selectedNode.rawDurationSec)}s)
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={180}
                  step={1}
                  value={Math.round(selectedNode.rawDurationSec)}
                  onChange={(e) =>
                    handleUpdatePauseDurationDirect(
                      selectedNode.id,
                      parseInt(e.target.value, 10)
                    )
                  }
                  className="w-full accent-sky-400"
                />
                <div className="flex flex-wrap gap-1.5">
                  {[5, 10, 15, 30, 60, 120, 180].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => handleUpdatePauseDurationDirect(selectedNode.id, sec)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                        Math.round(selectedNode.rawDurationSec) === sec
                          ? 'bg-sky-500 text-slate-950 border-sky-400'
                          : 'bg-slate-900 text-sky-200 border-slate-700 hover:bg-slate-800'
                      }`}
                    >
                      {formatPauseDurationLabel(sec)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 발문 안내 파트 선택 시: 발문 텍스트 바로 수정 & 음성 교체 */}
            {selectedNode.kind === 'intro_part' && (() => {
              const partInfo = partClipMap.get(selectedNode.id);
              const parentItem = partInfo ? itemMap.get(partInfo.parentItemId) : undefined;
              if (!parentItem) return null;
              const isBusyParent = synthesizingId === parentItem.id;
              return (
                <div className="bg-violet-950/40 border border-violet-500/40 rounded-xl p-3 flex flex-wrap items-center gap-2.5">
                  <span className="text-[11px] font-extrabold text-violet-200 shrink-0 flex items-center gap-1">
                    <Mic2 className="w-3.5 h-3.5 text-violet-300" />
                    #{parentItem.itemNo} 발문 수정:
                  </span>
                  <input
                    type="text"
                    value={parentItem.questionPrompt || ''}
                    onChange={(e) =>
                      onUpdateItemPrompt?.(parentItem.id, e.target.value)
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (parentItem.questionPrompt || '').trim()) {
                        handleInsertIntroForItem(parentItem);
                      }
                    }}
                    placeholder="발문 안내 멘트를 입력하세요..."
                    className="flex-1 min-w-[220px] rounded-lg bg-slate-950 border border-violet-500/40 px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-400"
                  />
                  <button
                    type="button"
                    onClick={() => handleInsertIntroForItem(parentItem)}
                    disabled={
                      isBusyParent ||
                      batchRunning ||
                      !(parentItem.questionPrompt || '').trim()
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-500 hover:bg-violet-400 disabled:opacity-45 text-white text-xs font-extrabold transition shrink-0"
                  >
                    {isBusyParent ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    발문 음성 교체
                  </button>
                </div>
              );
            })()}

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
              {/* 앞 자르기 (Trim Start) */}
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-1.5">
                <div className="flex justify-between font-bold">
                  <span className="text-slate-300">앞 자르기 (시작점)</span>
                  <span className="font-mono text-amber-300">
                    {selectedNode.trimStartSec.toFixed(1)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0.1, Number((selectedNode.trimEndSec - 0.5).toFixed(1)))}
                  step={0.1}
                  value={selectedNode.trimStartSec}
                  onChange={(e) =>
                    updateEditState(
                      selectedNode.id,
                      { trimStartSec: parseFloat(e.target.value) },
                      '앞 자르기 조절',
                      true
                    )
                  }
                  className="w-full accent-amber-400"
                />
              </div>

              {/* 뒤 자르기 (Trim End) */}
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-1.5">
                <div className="flex justify-between font-bold">
                  <span className="text-slate-300">뒤 자르기 (종료점)</span>
                  <span className="font-mono text-amber-300">
                    {selectedNode.trimEndSec.toFixed(1)}s / {selectedNode.rawDurationSec.toFixed(1)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={Number((selectedNode.trimStartSec + 0.5).toFixed(1))}
                  max={Number(selectedNode.rawDurationSec.toFixed(1))}
                  step={0.1}
                  value={selectedNode.trimEndSec}
                  onChange={(e) =>
                    updateEditState(
                      selectedNode.id,
                      { trimEndSec: parseFloat(e.target.value) },
                      '뒤 자르기 조절',
                      true
                    )
                  }
                  className="w-full accent-amber-400"
                />
              </div>

              {/* 음량 (Gain) */}
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-1.5">
                <div className="flex justify-between font-bold">
                  <span className="text-slate-300">클립 음량 (Gain)</span>
                  <span className="font-mono text-emerald-300">
                    {Math.round(selectedNode.gain * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={1.5}
                  step={0.05}
                  value={selectedNode.gain}
                  onChange={(e) =>
                    updateEditState(
                      selectedNode.id,
                      { gain: parseFloat(e.target.value) },
                      '클립 음량 조절',
                      true
                    )
                  }
                  className="w-full accent-emerald-400"
                />
              </div>

              {/* 1회 / 2회 반복 설정 */}
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between font-bold">
                  <span className="text-slate-300 flex items-center gap-1">
                    <Repeat className="w-3.5 h-3.5 text-cyan-400" />
                    반복 재생
                  </span>
                  <div className="flex rounded-lg overflow-hidden border border-slate-700">
                    <button
                      type="button"
                      onClick={() =>
                        updateEditState(selectedNode.id, { repeatCount: 1 }, '1회 반복 설정')
                      }
                      className={`px-2 py-0.5 text-[11px] font-bold ${
                        selectedNode.repeatCount === 1
                          ? 'bg-cyan-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      1회
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateEditState(selectedNode.id, { repeatCount: 2 }, '2회 반복 설정')
                      }
                      className={`px-2 py-0.5 text-[11px] font-bold ${
                        selectedNode.repeatCount === 2
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      2회
                    </button>
                  </div>
                </div>
                {selectedNode.repeatCount === 2 && (
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-400">반복 간격</span>
                    <input
                      type="range"
                      min={1}
                      max={5}
                      step={0.5}
                      value={selectedNode.repeatGapSec}
                      onChange={(e) =>
                        updateEditState(
                          selectedNode.id,
                          { repeatGapSec: parseFloat(e.target.value) },
                          '반복 간격 조절',
                          true
                        )
                      }
                      className="w-20 accent-amber-400"
                    />
                    <span className="font-mono text-amber-300">
                      {selectedNode.repeatGapSec.toFixed(1)}s
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 합본 MP3 미리듣기 박스 (생성된 경우 표시) */}
      {combinedUrl && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 flex flex-wrap items-center justify-between gap-4 shadow-sm">
          <div className="space-y-0.5">
            <span className="text-xs sm:text-sm font-extrabold text-emerald-900 flex items-center gap-1.5">
              <Disc3 className="w-4 h-4 text-emerald-700" />
              시험 진행용 전체 합본 MP3 준비 완료 ({formatTimePrecise(timelineLayout.totalSec)})
            </span>
            <p className="text-[11px] text-emerald-700">
              타임라인 순서·자르기·음량·반복·알림음 설정이 모두 반영된 파일입니다.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <audio controls src={combinedUrl} className="h-9 w-64 sm:w-80" />
            {combinedBlob && (
              <button
                type="button"
                onClick={() =>
                  triggerBlobDownload(
                    combinedBlob,
                    `00_${sanitizeFilename(params.assessmentTitle)}_시험진행용_전체합본.mp3`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                <Download className="w-3.5 h-3.5" />
                합본 다시 저장
              </button>
            )}
          </div>
        </div>
      )}

      {OFFLINE && <HqVoicePanel onNotify={(m) => showStudioNotice(m, 6000)} />}

      {/* =====================================================================
          SECTION 2: 성우 · 엔진 · 발화 속도 설정 (접기/펼치기)
         ===================================================================== */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => setShowVoiceSettings((v) => !v)}
          className="w-full px-5 sm:px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-left"
        >
          <div className="flex items-center gap-2.5">
            <Sliders className="w-4 h-4 text-[#357DC7]" />
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                음성 합성 엔진 · 원어민 성우 · 호흡 설정
              </h3>
              <p className="text-[11px] text-slate-500">
                현재 엔진: {ttsConfig.engine === 'gemini' ? 'Gemini 원어민 멀티화자 TTS' : OFFLINE ? '내장 음성 (오프라인)' : '브라우저 무료 신경망 TTS (Kokoro)'} · 속도 {ttsConfig.speed.toFixed(2)}x · 호흡 {ttsConfig.pauseLine.toFixed(1)}초
              </p>
            </div>
          </div>
          {showVoiceSettings ? (
            <ChevronUp className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          )}
        </button>

        {showVoiceSettings && (
          <div className="p-5 space-y-4">
{OFFLINE ? (
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 leading-relaxed">
                <strong>내장 음성</strong>을 사용합니다. 대본은 이 PC 안에서만 처리되며 인터넷으로 전송되지 않습니다. 영어 성우는 Kokoro와 Supertonic 3 중에서 고를 수 있습니다.
              </p>
            ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleEngineSwitch('gemini')}
                className={`text-left p-3.5 rounded-xl border-2 transition ${
                  ttsConfig.engine === 'gemini'
                    ? 'border-[#357DC7] bg-blue-50/30 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                    <Mic2 className="w-4 h-4 text-[#357DC7]" />
                    Gemini 원어민 멀티화자 TTS (추천)
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      apiKey.trim()
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {apiKey.trim() ? 'API 키 연결됨' : 'API 키 필요'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  실제 시험 방송 수준의 자연스러운 2인 대화 호흡(Multi-Speaker)과 한국어 문항 안내 멘트를 지원합니다.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleEngineSwitch('browser')}
                className={`text-left p-3.5 rounded-xl border-2 transition ${
                  ttsConfig.engine === 'browser'
                    ? 'border-[#357DC7] bg-blue-50/30 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4 text-emerald-600" />
                    브라우저 무료 원어민 신경망 TTS (Kokoro ONNX)
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {kokoroCacheInfo?.cached ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        ✓ 모델 저장됨
                        {kokoroCacheInfo.totalBytes > 0
                          ? ` (${(kokoroCacheInfo.totalBytes / 1048576).toFixed(0)}MB)`
                          : ''}
                        {' · 재다운로드 없음'}
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-[#09396A]">
                        API 키 불필요 · 최초 1회 자동 저장
                      </span>
                    )}
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  API 키 없이도 브라우저에서 직접 미국·영국 원어민 남녀 발음을 합성해 MP3로 저장합니다. 최초 1회 모델 다운로드 후 IndexedDB·브라우저 캐시에 영구 저장되어 다음 접속부터는 재다운로드 없이 바로 사용됩니다.
                </p>
                {kokoroCacheInfo?.cached && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                    <span className="text-[10px] font-semibold text-emerald-700">
                      저장 상태: {kokoroCacheInfo.configLabel || 'Kokoro 모델'} ({kokoroCacheInfo.fileCount}개 파일 보관 중)
                    </span>
                    <button
                      type="button"
                      disabled={clearingKokoroCache}
                      onClick={handleClearKokoroCache}
                      className="text-[10px] font-bold text-slate-500 hover:text-rose-600 underline underline-offset-2 disabled:opacity-50"
                    >
                      {clearingKokoroCache ? '삭제 중...' : '저장 모델 삭제'}
                    </button>
                  </div>
                )}
                {kokoroCacheInfo?.isFileProtocol && (
                  <div className="mt-2 p-2 rounded-lg bg-amber-50 border border-amber-300 text-[10px] text-amber-900 leading-relaxed">
                    ⚠ 현재 HTML 파일을 직접(<code className="font-mono font-bold">file://</code>) 열어 사용 중이라 브라우저 보안 정책상 모델 영구 저장이 유지되지 않을 수 있습니다. <strong>DELTA_출제스튜디오_서버실행.bat</strong> 또는 배포된 <strong>https://</strong> 주소로 접속해 주세요.
                  </div>
                )}
              </button>
            </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  여성 화자 (W:) 성우
                </label>
                <select
                  value={activeVoices.W}
                  onChange={(e) => handleVoiceChange('W', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
                >
                  {voiceList.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  남성 화자 (M:) 성우
                </label>
                <select
                  value={activeVoices.M}
                  onChange={(e) => handleVoiceChange('M', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
                >
                  {voiceList.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  내레이터 / 안내 (N:) 성우
                </label>
                <select
                  value={activeVoices.N}
                  onChange={(e) => handleVoiceChange('N', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
                >
                  {voiceList.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 한국어 안내(문항 발문·시작/종료/중간 안내 방송) 전용 성우·속도 설정 */}
            <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-[#09396A]">
                  한국어 안내 음성 설정 (문항 발문·안내 방송)
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-indigo-200 text-indigo-800">
                  {OFFLINE ? '내장 Supertonic 3' : '무료 한국어 TTS(Supertonic) · Gemini 한도 미사용'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    한국어 안내 성우 (여성 F1~F5 / 남성 M1~M5)
                  </label>
                  <select
                    value={ttsConfig.koreanVoice}
                    onChange={(e) => onChangeTtsConfig({ koreanVoice: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
                  >
                    {KOREAN_TTS_VOICES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 mb-1">
                    <span>한국어 안내 발화 속도</span>
                    <span className="text-[#09396A] font-extrabold">
                      {ttsConfig.koreanSpeed.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.8}
                    max={1.2}
                    step={0.05}
                    value={ttsConfig.koreanSpeed}
                    onChange={(e) =>
                      onChangeTtsConfig({ koreanSpeed: parseFloat(e.target.value) })
                    }
                    className="w-full accent-indigo-600"
                  />
                </div>
              </div>
              <p className="text-[10px] text-slate-500 leading-relaxed">
                한국어 안내 음성은 위 영어 원어민 성우·속도 설정과 별도로 적용됩니다. 변경한 설정은 새로 생성하거나 교체하는 발문·안내 방송부터 반영됩니다.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200/80">
              <div>
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 mb-1">
                  <span>영어 원어민 발화 속도</span>
                  <span className="text-[#09396A] font-extrabold">
                    {ttsConfig.speed.toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={1.2}
                  step={0.05}
                  value={ttsConfig.speed}
                  onChange={(e) =>
                    onChangeTtsConfig({ speed: parseFloat(e.target.value) })
                  }
                  className="w-full accent-[#357DC7]"
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 mb-1">
                  <span>발화 간 호흡 간격</span>
                  <span className="text-[#09396A] font-extrabold">
                    {ttsConfig.pauseLine.toFixed(1)}초
                  </span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={1.2}
                  step={0.1}
                  value={ttsConfig.pauseLine}
                  onChange={(e) =>
                    onChangeTtsConfig({ pauseLine: parseFloat(e.target.value) })
                  }
                  className="w-full accent-[#357DC7]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-1 text-xs text-slate-700">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={ttsConfig.includeChime}
                  onChange={(e) =>
                    onChangeTtsConfig({ includeChime: e.target.checked })
                  }
                  className="rounded text-[#357DC7]"
                />
                <span className="font-semibold">
                  문항 시작 시 듣기평가 3화음 차임벨(딩-동-댕) 자동 삽입
                </span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={ttsConfig.includeKoreanIntro}
                  onChange={(e) =>
                    onChangeTtsConfig({ includeKoreanIntro: e.target.checked })
                  }
                  className="rounded text-[#357DC7]"
                />
                <span className="font-semibold">
                  한국어 문항 번호·발문 내레이션 포함{OFFLINE ? '' : ' (무료 한국어 TTS · Gemini 한도 소모 없음)'}
                </span>
              </label>
            </div>
          </div>
        )}
      </section>

      {/* =====================================================================
          SECTION 3: 문항별 개별 음성 생성 및 MP3 다운로드 목록
         ===================================================================== */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
            문항별 원어민 음원 제작 · 개별 다운로드 ({readyAudioCount}/{items.length})
          </h3>
          {readyAudioCount < items.length && readyAudioCount > 0 && (
            <button
              type="button"
              onClick={() => handleSynthesizeAll(true)}
              disabled={batchRunning || synthesizingId !== null}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#09396A] text-xs font-bold transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              미생성 문항만 마저 생성
            </button>
          )}
        </div>

        {items.map((item) => {
          const wc = countTranscriptWords(item.transcript);
          const actualMetrics = metricsById[item.id];
          const displaySec = actualMetrics
            ? actualMetrics.durationSec
            : estimateDurationSec(item.transcript, ttsConfig.speed);
          const speakers = detectSpeakers(item.transcript);
          const isBusy = synthesizingId === item.id;

          return (
            <div
              key={item.id}
              className={`rounded-xl border p-4 transition ${
                item.audioBlob
                  ? 'border-emerald-200 bg-emerald-50/20'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-lg bg-[#09396A] text-white text-xs font-extrabold">
                      문항 {item.itemNo}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                        item.isConstructedResponse
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-blue-100 text-blue-800'
                      }`}
                    >
                      {item.isConstructedResponse
                        ? '서답형'
                        : item.questionFormat === 'ib_mcq_3'
                        ? '5지선다 선택형'
                        : '5지선다 선택형'}
                    </span>
                    <span className="text-xs font-bold text-slate-800">
                      [{item.directive}] {item.skill}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      · 화자 {speakers.length ? speakers.join(' / ') : '미지정'} · {wc}단어 ·{' '}
                      {actualMetrics ? '실측 ' : '예상 '}
                      {formatDuration(Math.round(displaySec))}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5 flex-1 min-w-[240px]">
                      <span className="text-[11px] font-bold text-violet-700 bg-violet-50 border border-violet-200 px-2 py-1 rounded-lg shrink-0">
                        발문 안내
                      </span>
                      <input
                        type="text"
                        value={item.questionPrompt || ''}
                        onChange={(e) =>
                          onUpdateItemPrompt?.(item.id, e.target.value)
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && (item.questionPrompt || '').trim()) {
                            handleInsertIntroForItem(item);
                          }
                        }}
                        placeholder="발문을 직접 입력하면 바로 발문 음성을 생성할 수 있습니다 (비워두면 생성 안 함)"
                        className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-violet-400 focus:ring-1 focus:ring-violet-200"
                      />
                    </div>
                    {(() => {
                      const trimmedPrompt = (item.questionPrompt || '').trim();
                      const hasIntroAudio = Boolean(
                        item.audioIntroBlob && !hiddenPartIds.has(`${item.id}::intro`)
                      );
                      const lastSynthPrompt = synthesizedPromptById[item.id];
                      const isPromptModified =
                        hasIntroAudio &&
                        lastSynthPrompt !== undefined &&
                        lastSynthPrompt !== trimmedPrompt;

                      return (
                        <button
                          type="button"
                          onClick={() => handleInsertIntroForItem(item)}
                          disabled={isBusy || batchRunning || !trimmedPrompt}
                          title={
                            !trimmedPrompt
                              ? '먼저 왼쪽 입력칸에 발문을 입력해 주세요.'
                              : hasIntroAudio
                              ? '수정한 발문으로 안내 음성을 새로 생성하여 교체합니다.'
                              : '입력한 발문으로 한국어 안내 음성을 바로 생성해 삽입합니다.'
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
                            isPromptModified
                              ? 'bg-amber-500 hover:bg-amber-600 text-white border-amber-500 shadow-xs'
                              : hasIntroAudio
                              ? 'bg-violet-50 hover:bg-violet-100 text-violet-800 border-violet-300'
                              : 'bg-violet-600 hover:bg-violet-700 text-white border-violet-600'
                          }`}
                        >
                          {isBusy ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : hasIntroAudio ? (
                            <RefreshCw className="w-3 h-3" />
                          ) : (
                            <Mic2 className="w-3 h-3" />
                          )}
                          {isPromptModified
                            ? '수정됨 · 발문 음성 교체'
                            : hasIntroAudio
                            ? '발문 음성 교체'
                            : '발문 음성 바로 생성'}
                        </button>
                      );
                    })()}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {item.audioUrl && item.audioBlob ? (
                    <>
                      <audio controls src={item.audioUrl} className="h-9 w-56 sm:w-64" />
                      <button
                        type="button"
                        onClick={() => handleDownloadSingleAudio(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition"
                      >
                        <Download className="w-3.5 h-3.5" />
                        MP3 저장 (
                        {Math.max(1, Math.round((item.audioSizeBytes || 0) / 1024))}
                        KB)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSynthesizeOne(item)}
                        disabled={isBusy || batchRunning}
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 text-xs font-bold disabled:opacity-50 transition"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                        재생성
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSynthesizeOne(item)}
                      disabled={isBusy || batchRunning}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#357DC7] hover:bg-[#2868AC] disabled:opacity-50 text-white text-xs font-extrabold shadow-sm transition"
                    >
                      {isBusy ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          음성 합성 중...
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5" />
                          원어민 음성 생성
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              <details className="mt-2.5 group">
                <summary className="text-[11px] font-semibold text-slate-400 hover:text-slate-600 cursor-pointer select-none">
                  영어 듣기 대본 확인 ({wc}단어)
                </summary>
                <pre className="mt-2 p-3 rounded-lg bg-slate-50 border border-slate-200/80 text-xs text-slate-700 whitespace-pre-wrap font-sans leading-relaxed">
                  {formatTranscriptBySpeaker(item.transcript)}
                </pre>
              </details>
            </div>
          );
        })}
      </section>

      {/* 오디오 클립 우클릭 컨텍스트 메뉴 */}
      {contextMenu && (() => {
        const ctxNode = timelineLayout.nodes.find((n) => n.id === contextMenu.nodeId);
        if (!ctxNode) return null;
        return (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              left: Math.max(8, Math.min(contextMenu.x, window.innerWidth - 248)),
              top: Math.max(8, Math.min(contextMenu.y, window.innerHeight - 380)),
            }}
            className="fixed z-50 w-60 rounded-xl bg-slate-900 text-slate-100 border border-slate-700 shadow-2xl py-1.5 text-xs"
          >
            <div className="px-3 py-1.5 border-b border-slate-800 text-[10px] font-bold text-slate-400 flex items-center justify-between gap-2">
              <span className="truncate">{ctxNode.label} · {ctxNode.subLabel}</span>
              <span className="font-mono text-cyan-300 shrink-0">{ctxNode.effectiveDurationSec.toFixed(1)}s</span>
            </div>

            {ctxNode.audioBlob && (
              <button
                type="button"
                onClick={() => {
                  setContextMenu(null);
                  updatePlayhead(ctxNode.startSec);
                  void handlePlayNodes(timelineLayout.nodes, ctxNode.startSec, false);
                }}
                className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 font-semibold"
              >
                <Play className="w-3.5 h-3.5 text-emerald-400" />
                이 클립부터 재생
              </button>
            )}

            {/* 차임벨 · 안내 방송 · Pause 앞/뒤 삽입 (모든 클립 지원) */}
            <button
              type="button"
              onClick={() => {
                setContextMenu(null);
                handleInsertChimeRelative(ctxNode.id, 'before');
              }}
              className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 font-semibold"
            >
              <Bell className="w-3.5 h-3.5 text-amber-400" />
              차임벨 넣기 (앞에 삽입)
            </button>
            <button
              type="button"
              onClick={() => {
                setContextMenu(null);
                handleInsertChimeRelative(ctxNode.id, 'after');
              }}
              className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 font-semibold"
            >
              <Bell className="w-3.5 h-3.5 text-orange-400" />
              차임벨 넣기 (뒤에 삽입)
            </button>
            <button
              type="button"
              onClick={() => {
                setContextMenu(null);
                openBroadcastModal('announce', undefined, ctxNode.id, 'before');
              }}
              className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 font-semibold"
            >
              <Mic2 className="w-3.5 h-3.5 text-fuchsia-400" />
              안내 방송 넣기 (앞에 삽입)
            </button>
            <button
              type="button"
              onClick={() => {
                setContextMenu(null);
                openBroadcastModal('announce', undefined, ctxNode.id, 'after');
              }}
              className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 font-semibold"
            >
              <Mic2 className="w-3.5 h-3.5 text-pink-400" />
              안내 방송 넣기 (뒤에 삽입)
            </button>
            <button
              type="button"
              onClick={() => {
                setContextMenu(null);
                openPauseModal(ctxNode.id, 'before');
              }}
              className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 font-semibold"
            >
              <Timer className="w-3.5 h-3.5 text-sky-400" />
              Pause(무음) 넣기 (앞에 삽입)
            </button>
            <button
              type="button"
              onClick={() => {
                setContextMenu(null);
                openPauseModal(ctxNode.id, 'after');
              }}
              className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 font-semibold"
            >
              <Timer className="w-3.5 h-3.5 text-cyan-300" />
              Pause(무음) 넣기 (뒤에 삽입)
            </button>

            {/* 복사 / 붙여넣기 */}
            {(ctxNode.audioBlob || ctxNode.kind === 'pause') && (
              <button
                type="button"
                onClick={() => {
                  setContextMenu(null);
                  handleCopyClip(ctxNode.id);
                }}
                className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center justify-between gap-2 font-semibold"
              >
                <span className="inline-flex items-center gap-2">
                  <Copy className="w-3.5 h-3.5 text-cyan-400" />
                  클립 복사
                </span>
                <span className="text-[10px] font-mono text-slate-400">Ctrl+C</span>
              </button>
            )}
            {copiedClip && (
              <button
                type="button"
                onClick={() => {
                  setContextMenu(null);
                  handlePasteClip(ctxNode.id);
                }}
                className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center justify-between gap-2 font-semibold"
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <ClipboardPaste className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                  <span className="truncate">뒤에 붙여넣기 ({copiedClip.sourceLabel})</span>
                </span>
                <span className="text-[10px] font-mono text-slate-400 shrink-0">Ctrl+V</span>
              </button>
            )}

            {ctxNode.item && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    setIntroModalState({
                      itemId: ctxNode.item!.id,
                      draftPrompt: ctxNode.item!.questionPrompt || '',
                    });
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 font-semibold border-t border-slate-800/80 mt-1"
                >
                  <Mic2 className="w-3.5 h-3.5 text-violet-400" />
                  {ctxNode.item.audioIntroBlob && !hiddenPartIds.has(`${ctxNode.item.id}::intro`)
                    ? '발문 수정 · 음성 교체'
                    : '발문 직접 입력 · 안내 넣기'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    updateEditState(
                      ctxNode.id,
                      {
                        repeatCount: ctxNode.repeatCount === 2 ? 1 : 2,
                      },
                      '반복 횟수 변경'
                    );
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 font-semibold"
                >
                  <Repeat className="w-3.5 h-3.5 text-cyan-400" />
                  {ctxNode.repeatCount === 2 ? '1회 듣기로 변경 (×1)' : '2회 반복으로 변경 (×2)'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    handleSynthesizeOne(ctxNode.item!);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 font-semibold"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
                  음원 다시 생성
                </button>
              </>
            )}

            {(ctxNode.kind === 'intro' ||
              ctxNode.kind === 'outro' ||
              ctxNode.kind === 'announce') &&
              ctxNode.customClip && (
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    openBroadcastModal(
                      ctxNode.kind as 'intro' | 'outro' | 'announce',
                      ctxNode.customClip
                    );
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 font-semibold border-t border-slate-800/80 mt-1"
                >
                  <Pencil className="w-3.5 h-3.5 text-indigo-400" />
                  안내 멘트 수정 · 다시 생성
                </button>
              )}

            {ctxNode.kind === 'pause' && ctxNode.customClip && (
              <button
                type="button"
                onClick={() => {
                  setContextMenu(null);
                  openPauseModal(null, 'after', ctxNode.customClip);
                }}
                className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 font-semibold border-t border-slate-800/80 mt-1"
              >
                <Timer className="w-3.5 h-3.5 text-sky-400" />
                Pause 길이 변경 (최대 3분)
              </button>
            )}

            {ctxNode.kind === 'intro_part' && (() => {
              const partInfo = partClipMap.get(ctxNode.id);
              const parentItem = partInfo ? itemMap.get(partInfo.parentItemId) : undefined;
              if (!parentItem) return null;
              return (
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    setIntroModalState({
                      itemId: parentItem.id,
                      draftPrompt: parentItem.questionPrompt || '',
                    });
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 font-semibold"
                >
                  <Pencil className="w-3.5 h-3.5 text-violet-400" />
                  발문 수정 · 음성 교체
                </button>
              );
            })()}

            <button
              type="button"
              onClick={() => {
                setContextMenu(null);
                setSelectedClipId(ctxNode.id);
              }}
              className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 font-semibold border-t border-slate-800 mt-1"
            >
              <Scissors className="w-3.5 h-3.5 text-amber-300" />
              앞뒤 자르기 · 음량 편집
            </button>

            {ctxNode.kind !== 'item' && (
              <button
                type="button"
                onClick={() => {
                  setContextMenu(null);
                  handleRemoveCustomClip(ctxNode.id);
                }}
                className="w-full px-3 py-2 text-left hover:bg-rose-950/60 text-rose-300 flex items-center gap-2 font-semibold"
              >
                <Trash2 className="w-3.5 h-3.5" />
                타임라인에서 삭제
              </button>
            )}
          </div>
        );
      })()}

      {/* 시작 안내(Intro) / 종료 안내(Outro) / 중간 안내 방송(Announce) 커스텀 멘트 입력·수정 모달 */}
      {broadcastModalState && (() => {
        const isIntro = broadcastModalState.kind === 'intro';
        const isAnnounce = broadcastModalState.kind === 'announce';
        const isEditing = Boolean(broadcastModalState.editingClipId);
        const defaultScript = getDefaultBroadcastScript(broadcastModalState.kind);
        const titleText = spokenTitle;
        const presets = isIntro
          ? [
              `지금부터 ${titleText}를 시작합니다.`,
              `지금부터 ${titleText}를 시작합니다. 안내 방송이 끝난 후 1번 문항이 시작됩니다.`,
              `지금부터 ${titleText}를 시작하겠습니다. 모든 문제는 한 번씩만 들려드리니 잘 듣고 답하시기 바랍니다.`,
              `지금부터 ${titleText}를 시작합니다. 각 문항은 두 번씩 들려드립니다. 방송이 끝난 후 1번 문항이 시작됩니다.`,
            ]
          : isAnnounce
          ? [
              '이제 다음 문제로 넘어가겠습니다. 각 문항을 잘 듣고 답하시기 바랍니다.',
              '이어서 서답형 문항입니다. 들은 내용을 바탕으로 답안을 작성해 주세요.',
              '잠시 후 한 번 더 들려드리겠습니다.',
            ]
          : [
              `이상으로 ${titleText}를 모두 마치겠습니다. 수고하셨습니다.`,
              `이상으로 ${titleText}를 마치겠습니다. 답안지에 정답을 빠짐없이 옮겨 적었는지 다시 한 번 확인해 주세요. 수고하셨습니다.`,
              `모든 듣기 문제가 끝났습니다. 감독관 선생님의 지시에 따라 답안지를 정리해 주세요.`,
            ];
        const trimmedDraft = broadcastModalState.draftScript.trim();

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div
              className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden"
            >
              <div className="px-5 py-4 bg-indigo-50 border-b border-indigo-200/80 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Radio className="w-4 h-4 text-indigo-700" />
                  <h3 className="text-sm font-extrabold text-indigo-950">
                    {isIntro
                      ? '시험 시작 안내 방송 (Intro)'
                      : isAnnounce
                      ? '중간 자유 안내 방송 (번호 없음)'
                      : '시험 종료 안내 방송 (Outro)'}
                    {isEditing ? ' · 수정 및 재생성' : ' · 멘트 설정'}
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={broadcastModalState.busy}
                  onClick={() => setBroadcastModalState(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white/70"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="block text-xs font-bold text-slate-700">
                      안내 방송 멘트 (기본 멘트를 자유롭게 수정할 수 있습니다)
                    </label>
                    <button
                      type="button"
                      disabled={broadcastModalState.busy}
                      onClick={() =>
                        setBroadcastModalState((prev) =>
                          prev ? { ...prev, draftScript: defaultScript } : null
                        )
                      }
                      className="text-[11px] font-bold text-indigo-600 hover:underline shrink-0"
                    >
                      기본 멘트로 되돌리기
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    autoFocus
                    value={broadcastModalState.draftScript}
                    onChange={(e) =>
                      setBroadcastModalState((prev) =>
                        prev ? { ...prev, draftScript: e.target.value } : null
                      )
                    }
                    placeholder={defaultScript}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                  {!trimmedDraft && (
                    <p className="text-[11px] text-amber-700 mt-1 font-medium">
                      안내 멘트를 입력하거나 아래 [차임벨만 추가] 버튼을 이용해 주세요.
                    </p>
                  )}
                </div>

                <div>
                  <p className="text-[11px] font-bold text-slate-500 mb-1.5">
                    자주 쓰는 안내 멘트 템플릿
                  </p>
                  <div className="flex flex-col gap-1.5">
                    {presets.map((tpl) => (
                      <button
                        key={tpl}
                        type="button"
                        onClick={() =>
                          setBroadcastModalState((prev) =>
                            prev ? { ...prev, draftScript: tpl } : null
                          )
                        }
                        className="text-[11px] px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-800 text-slate-700 border border-slate-200 transition text-left leading-snug"
                      >
                        {tpl}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={broadcastModalState.includeChime}
                    onChange={(e) =>
                      setBroadcastModalState((prev) =>
                        prev ? { ...prev, includeChime: e.target.checked } : null
                      )
                    }
                    className="rounded text-indigo-600"
                  />
                  안내 방송 앞에 차임벨(딩-동-댕) 함께 포함
                </label>

                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800 font-medium leading-relaxed">
                  {OFFLINE ? (
<>한국어 안내 멘트는 <strong>내장 Supertonic 3</strong>로 생성됩니다.</>
) : (
<>한국어 안내 멘트는 <strong>무료 한국어 TTS(Supertonic)</strong>로 생성되어 Gemini API 일일 한도를 소모하지 않습니다.</>
)}
                </div>

                <div className="rounded-xl bg-indigo-50/70 border border-indigo-100 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold text-indigo-950">한국어 안내 음성 (성우·속도)</span>
                    <span className="text-[10px] text-slate-500">한국어 멘트가 포함된 경우 적용</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="block text-[11px] font-bold text-slate-600">
                      성우 (남/여)
                      <select
                        value={ttsConfig.koreanVoice}
                        disabled={broadcastModalState.busy}
                        onChange={(e) => onChangeTtsConfig({ koreanVoice: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-800 disabled:opacity-60"
                      >
                        {KOREAN_TTS_VOICES.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div>
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                        <span>속도</span>
                        <span className="text-indigo-800 font-extrabold">
                          {ttsConfig.koreanSpeed.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.8}
                        max={1.2}
                        step={0.05}
                        value={ttsConfig.koreanSpeed}
                        disabled={broadcastModalState.busy}
                        onChange={(e) =>
                          onChangeTtsConfig({ koreanSpeed: parseFloat(e.target.value) })
                        }
                        className="mt-2 w-full accent-indigo-600 disabled:opacity-60"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={broadcastModalState.busy}
                    onClick={() => void handleGenerateBroadcastFromModal(true)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold transition"
                  >
                    <Bell className="w-3.5 h-3.5 text-amber-600" />
                    차임벨만 삽입
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={broadcastModalState.busy}
                      onClick={() => setBroadcastModalState(null)}
                      className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                    >
                      취소
                    </button>
                    <button
                      type="button"
                      disabled={broadcastModalState.busy || !trimmedDraft}
                      onClick={() => void handleGenerateBroadcastFromModal(false)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 text-white text-xs font-extrabold shadow-sm transition"
                    >
                      {broadcastModalState.busy ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          안내 음성 생성 중...
                        </>
                      ) : isEditing ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5" />
                          수정 후 음성 교체
                        </>
                      ) : (
                        <>
                          <Radio className="w-3.5 h-3.5" />
                          안내 음성 생성하기
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 무음 대기(Pause) 설정 모달 (1초 ~ 최대 3분) */}
      {pauseModalState && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden"
          >
            <div className="px-5 py-4 bg-sky-50 border-b border-sky-200/80 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Timer className="w-4 h-4 text-sky-700" />
                <h3 className="text-sm font-extrabold text-sky-950">
                  {pauseModalState.editingClipId
                    ? 'Pause(무음 대기) 길이 변경'
                    : 'Pause(무음 대기) 삽입'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPauseModalState(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white/70"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="text-center py-2 px-4 rounded-xl bg-sky-50 border border-sky-200">
                <div className="text-xs font-bold text-sky-700">설정된 무음 대기 시간</div>
                <div className="text-2xl font-extrabold text-sky-950 font-mono mt-0.5">
                  {formatPauseDurationLabel(pauseModalState.durationSec)}
                </div>
                <div className="text-[11px] text-sky-600">
                  ({Math.round(pauseModalState.durationSec)}초 · 최대 3분 = 180초)
                </div>
              </div>

              <input
                type="range"
                min={1}
                max={180}
                step={1}
                value={pauseModalState.durationSec}
                onChange={(e) =>
                  setPauseModalState((prev) =>
                    prev ? { ...prev, durationSec: parseInt(e.target.value, 10) } : null
                  )
                }
                className="w-full accent-sky-600"
              />

              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-bold text-slate-600">분 (0~3)</span>
                  <input
                    type="number"
                    min={0}
                    max={3}
                    value={Math.floor(pauseModalState.durationSec / 60)}
                    onChange={(e) => {
                      const mins = Math.max(0, Math.min(3, parseInt(e.target.value || '0', 10) || 0));
                      const curSec = pauseModalState.durationSec % 60;
                      const total = Math.max(1, Math.min(180, mins * 60 + (mins === 3 ? 0 : curSec)));
                      setPauseModalState((prev) => (prev ? { ...prev, durationSec: total } : null));
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono font-bold text-slate-800"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-600">초 (0~59)</span>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={pauseModalState.durationSec % 60}
                    onChange={(e) => {
                      const secs = Math.max(0, Math.min(59, parseInt(e.target.value || '0', 10) || 0));
                      const curMin = Math.floor(pauseModalState.durationSec / 60);
                      const total = Math.max(1, Math.min(180, curMin * 60 + secs));
                      setPauseModalState((prev) => (prev ? { ...prev, durationSec: total } : null));
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono font-bold text-slate-800"
                  />
                </label>
              </div>

              <div>
                <p className="text-[11px] font-bold text-slate-500 mb-1.5">빠른 선택</p>
                <div className="flex flex-wrap gap-1.5">
                  {[5, 10, 15, 30, 60, 120, 180].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() =>
                        setPauseModalState((prev) => (prev ? { ...prev, durationSec: sec } : null))
                      }
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                        pauseModalState.durationSec === sec
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-sky-50'
                      }`}
                    >
                      {formatPauseDurationLabel(sec)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPauseModalState(null)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={handleConfirmPauseModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold shadow-sm transition"
                >
                  <Timer className="w-3.5 h-3.5" />
                  {pauseModalState.editingClipId ? '길이 적용하기' : 'Pause 삽입하기'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 발문 입력 · 수정 후 즉시 음성 생성/교체 모달 */}
      {introModalState && (() => {
        const targetItem = itemMap.get(introModalState.itemId);
        if (!targetItem) return null;
        const hasExistingIntro = Boolean(
          targetItem.audioIntroBlob && !hiddenPartIds.has(`${targetItem.id}::intro`)
        );
        const isBusyTarget = synthesizingId === targetItem.id;
        const trimmedDraft = introModalState.draftPrompt.trim();

        const QUICK_PROMPTS = [
          '다음을 듣고, 물음에 답하시오.',
          '대화를 듣고, 여자의 마지막 말에 대한 남자의 응답으로 가장 적절한 것을 고르시오.',
          '대화를 듣고, 남자의 마지막 말에 대한 여자의 응답으로 가장 적절한 것을 고르시오.',
          '다음을 듣고, 방송의 목적으로 가장 적절한 것을 고르시오.',
        ];

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div
              className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden"
            >
              <div className="px-5 py-4 bg-violet-50 border-b border-violet-200/80 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Mic2 className="w-4 h-4 text-violet-700" />
                  <h3 className="text-sm font-extrabold text-violet-950">
                    #{targetItem.itemNo}번 문항 ·{' '}
                    {hasExistingIntro ? '발문 수정 및 음성 교체' : '발문 입력 및 안내 음성 생성'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => !isBusyTarget && setIntroModalState(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white/70"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    안내 방송으로 읽을 발문 내용 ({targetItem.itemNo}번. 뒤에 이어서 읽습니다)
                  </label>
                  <textarea
                    rows={3}
                    autoFocus
                    value={introModalState.draftPrompt}
                    onChange={(e) =>
                      setIntroModalState((prev) =>
                        prev ? { ...prev, draftPrompt: e.target.value } : null
                      )
                    }
                    placeholder="예: 대화를 듣고, 두 사람이 만나기로 한 시각을 고르시오."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
                  />
                  {!trimmedDraft && (
                    <p className="text-[11px] text-amber-700 mt-1 font-medium">
                      발문을 입력해야 안내 음성을 생성할 수 있습니다.
                    </p>
                  )}
                </div>

                <div>
                  <p className="text-[11px] font-bold text-slate-500 mb-1.5">
                    자주 쓰는 발문 빠르게 넣기
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_PROMPTS.map((tpl) => (
                      <button
                        key={tpl}
                        type="button"
                        onClick={() =>
                          setIntroModalState((prev) =>
                            prev ? { ...prev, draftPrompt: tpl } : null
                          )
                        }
                        className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-violet-50 hover:text-violet-800 text-slate-600 border border-slate-200 transition text-left"
                      >
                        {tpl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800 font-medium">
                  {OFFLINE ? (
<>한국어 발문 음성은 <strong>내장 Supertonic 3</strong>로 생성됩니다.</>
) : (
<>한국어 발문 음성은 <strong>무료 한국어 TTS(Supertonic)</strong>로 생성되어 Gemini API 일일 한도를 소모하지 않습니다.</>
)}
                </div>

                <div className="rounded-xl bg-violet-50/70 border border-violet-100 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold text-violet-950">한국어 안내 음성 (성우·속도)</span>
                    <span className="text-[10px] text-slate-500">아래 설정으로 발문 안내를 생성합니다</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="block text-[11px] font-bold text-slate-600">
                      성우 (남/여)
                      <select
                        value={ttsConfig.koreanVoice}
                        disabled={isBusyTarget}
                        onChange={(e) => onChangeTtsConfig({ koreanVoice: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-800 disabled:opacity-60"
                      >
                        {KOREAN_TTS_VOICES.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div>
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                        <span>속도</span>
                        <span className="text-violet-800 font-extrabold">
                          {ttsConfig.koreanSpeed.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.8}
                        max={1.2}
                        step={0.05}
                        value={ttsConfig.koreanSpeed}
                        disabled={isBusyTarget}
                        onChange={(e) =>
                          onChangeTtsConfig({ koreanSpeed: parseFloat(e.target.value) })
                        }
                        className="mt-2 w-full accent-violet-600 disabled:opacity-60"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={isBusyTarget}
                    onClick={() => setIntroModalState(null)}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                  >
                    취소
                  </button>
                  <button
                    type="button"
                    disabled={isBusyTarget || !trimmedDraft}
                    onClick={() =>
                      handleInsertIntroForItem(targetItem, introModalState.draftPrompt)
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-45 text-white text-xs font-extrabold shadow-sm transition"
                  >
                    {isBusyTarget ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        발문 음성 생성 중...
                      </>
                    ) : hasExistingIntro ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5" />
                        수정 후 발문 음성 교체
                      </>
                    ) : (
                      <>
                        <Mic2 className="w-3.5 h-3.5" />
                        발문 음성 바로 생성
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 도우미 권유 (프로그램을 켠 뒤 처음 스튜디오에 들어왔을 때 한 번) */}
      {coachOffer && !coachOpen && items.length > 0 && (
        <div
          role="dialog"
          aria-label="도우미 안내"
          className="fixed z-[60] right-5 bottom-5 w-[min(380px,calc(100vw-32px))] bg-white rounded-2xl shadow-2xl border-2 border-amber-400 p-5"
        >
          <div className="text-base font-extrabold text-[#09396A]">도우미와 함께 만들어 볼까요?</div>
          <p className="mt-1.5 text-sm text-slate-700 leading-relaxed">
            시작 안내, 지문마다 들려줄 횟수와 문제 풀 시간, 종료 안내까지 하나씩 물어보며 함께 정합니다.
          </p>
          <div className="flex gap-2 mt-4">
            <button
              type="button"
              onClick={() => {
                closeCoachOffer();
                setCoachOpen(true);
              }}
              className="flex-1 px-4 py-2.5 rounded-xl text-sm font-extrabold text-white bg-[#09396A] hover:bg-[#0b4a8a]"
            >
              도우미 시작
            </button>
            <button
              type="button"
              onClick={closeCoachOffer}
              className="px-4 py-2.5 rounded-xl text-sm font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50"
            >
              혼자 할게요
            </button>
          </div>
        </div>
      )}

      {coachOpen && (
        <StudioCoach
          items={items.map((it) => ({
            id: it.id,
            itemNo: it.itemNo,
            hasAudio: Boolean(it.audioMainBlob ?? it.audioBlob),
            hasPrompt: Boolean(it.audioIntroBlob) && !hiddenPartIds.has(`${it.id}::intro`),
            prompt: it.questionPrompt || '',
            repeatCount: getEditState(it.id).repeatCount,
            gapAfterSec: getGapAfter(it.id),
          }))}
          busy={batchRunning || synthesizingId !== null || buildingCombined}
          progressText={progressText}
          hasIntro={customClips.some((c) => c.kind === 'intro')}
          hasOutro={customClips.some((c) => c.kind === 'outro')}
          defaultIntro={customClips.find((c) => c.kind === 'intro')?.scriptText || getDefaultBroadcastScript('intro')}
          defaultOutro={customClips.find((c) => c.kind === 'outro')?.scriptText || getDefaultBroadcastScript('outro')}
          onGenerateAll={() => void handleSynthesizeAll(false)}
          onAddIntro={(script, includeChime) =>
            handleGenerateBroadcastFromModal(false, {
              kind: 'intro',
              editingClipId: customClips.find((c) => c.kind === 'intro')?.id,
              anchorNodeId: null,
              insertPosition: 'after',
              draftScript: script,
              includeChime,
              busy: false,
            })
          }
          onAddOutro={(script) =>
            handleGenerateBroadcastFromModal(false, {
              kind: 'outro',
              editingClipId: customClips.find((c) => c.kind === 'outro')?.id,
              anchorNodeId: null,
              insertPosition: 'after',
              draftScript: script,
              includeChime: false,
              busy: false,
            })
          }
          onAddPrompt={(itemId, prompt) => {
            const target = itemMap.get(itemId);
            return target ? handleInsertIntroForItem(target, prompt) : Promise.resolve(false);
          }}
          onSetRepeat={(itemId, count) => updateEditState(itemId, { repeatCount: count }, '들려줄 횟수 변경')}
          onSetPause={(itemId, sec) => {
            pushUndoSnapshot('문제 풀 시간 변경');
            setGapByClipId((prev) => ({ ...prev, [itemId]: sec }));
            onSetCombinedAudio(null);
          }}
          onPreview={handleToggleTimelinePlayback}
          onSave={() => void handleBuildAndDownloadCombined()}
          onClose={() => setCoachOpen(false)}
        />
      )}
    </div>
  );
};
