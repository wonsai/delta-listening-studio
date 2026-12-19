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
  KokoroCacheInfo,
  TimelineAudioClipEntry,
  buildTimelineExamMp3,
  clearKokoroModelCache,
  createGapCuePcm,
  createStandaloneChimeBlob,
  decodeAudioMetrics,
  getKokoroCacheInfo,
  rebuildSingleItemAudioBlob,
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
}

interface CustomStudioClip {
  id: string;
  kind: 'intro' | 'outro' | 'upload';
  title: string;
  audioBlob: Blob;
  audioUrl: string;
}

interface ClipEditState {
  trimStartSec: number;
  trimEndSec?: number;
  gain: number;
  repeatCount: 1 | 2;
  repeatGapSec: number;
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
}) => {
  const [synthesizingId, setSynthesizingId] = useState<string | null>(null);
  const [batchRunning, setBatchRunning] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [buildingCombined, setBuildingCombined] = useState(false);
  const [showVoiceSettings, setShowVoiceSettings] = useState(true);
  const [introModalState, setIntroModalState] = useState<{
    itemId: string;
    draftPrompt: string;
  } | null>(null);
  const [synthesizedPromptById, setSynthesizedPromptById] = useState<
    Record<string, string>
  >({});

  const cancelBatchRef = useRef(false);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  // 타임라인 순서, 커스텀 클립(인트로/아웃트로/외부음원), 분리 파트 숨김, 대기 간격, 편집 상태
  const [customClips, setCustomClips] = useState<CustomStudioClip[]>([]);
  const [hiddenPartIds, setHiddenPartIds] = useState<Set<string>>(() => new Set());
  const [timelineOrder, setTimelineOrder] = useState<string[]>(() =>
    items.map((it) => it.id)
  );
  const [gapByClipId, setGapByClipId] = useState<Record<string, number>>({});
  const [editByClipId, setEditByClipId] = useState<Record<string, ClipEditState>>({});
  const [gapEndCue, setGapEndCue] = useState<'none' | 'beep' | 'chime'>('none');
  const [pxPerSec, setPxPerSec] = useState<number>(8);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);

  // 드래그 앤 드롭 상태
  const [draggedClipId, setDraggedClipId] = useState<string | null>(null);
  const [dragOverClipId, setDragOverClipId] = useState<string | null>(null);

  // 디코딩된 실제 오디오 길이 및 파형 피크 캐시
  const [metricsById, setMetricsById] = useState<Record<string, DecodedAudioMetrics>>({});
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
    let cancelled = false;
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
          if (cancelled) return;
          setMetricsById((prev) => ({ ...prev, [id]: metrics }));
        })
        .catch(() => {});
    });

    return () => {
      cancelled = true;
    };
  }, [items, partClipMap, customClips]);

  // 언마운트 시 재생 및 URL 정리
  useEffect(() => {
    return () => {
      if (playbackRafRef.current) cancelAnimationFrame(playbackRafRef.current);
      if (playbackCtxRef.current) {
        playbackCtxRef.current.close().catch(() => {});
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

  const getEditState = (clipId: string): ClipEditState =>
    editByClipId[clipId] ?? DEFAULT_EDIT_STATE;

  const updateEditState = (clipId: string, patch: Partial<ClipEditState>) => {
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
    return ttsConfig.gapBetweenItemsSec;
  };

  // 타임라인 세그먼트 계산 (트리밍 + 1~2회 반복 + 대기 간격 반영)
  const timelineLayout = useMemo(() => {
    let cursorSec = 0;
    const nodes: Array<{
      id: string;
      kind: 'item' | 'intro' | 'outro' | 'upload' | 'chime' | 'intro_part';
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
      const rawDurationSec = metrics
        ? metrics.durationSec
        : item
        ? estimateDurationSec(item.transcript, ttsConfig.speed)
        : part?.kind === 'chime'
        ? 1.6
        : 4;

      const edit = getEditState(id);
      const trimStartSec = Math.max(0, Math.min(rawDurationSec - 0.3, edit.trimStartSec));
      const trimEndSec =
        edit.trimEndSec !== undefined
          ? Math.max(trimStartSec + 0.3, Math.min(rawDurationSec, edit.trimEndSec))
          : rawDurationSec;
      const trimmedDurationSec = Math.max(0.3, trimEndSec - trimStartSec);
      const effectiveDurationSec =
        edit.repeatCount === 2
          ? trimmedDurationSec * 2 + edit.repeatGapSec
          : trimmedDurationSec;

      const isLast = idx === validIds.length - 1;
      const gapAfterSec = isLast ? 0 : getGapAfter(id);
      const startSec = cursorSec;
      const endSec = startSec + effectiveDurationSec;
      const gapEndSec = endSec + gapAfterSec;
      cursorSec = gapEndSec;

      const basePeaks =
        metrics?.peaks ||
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
        edit.repeatCount === 2
          ? [...slicedPeaks, 0.05, 0.05, ...slicedPeaks]
          : slicedPeaks;

      nodes.push({
        id,
        kind: item ? 'item' : part ? part.kind : custom!.kind,
        label: item
          ? `#${item.itemNo} 지문`
          : part
          ? part.label
          : custom!.kind === 'intro'
          ? 'INTRO'
          : custom!.kind === 'outro'
          ? 'OUTRO'
          : '외부',
        subLabel: item ? item.skill : part ? part.subLabel : custom!.title,
        item,
        customClip: custom,
        audioBlob: item
          ? item.audioMainBlob ?? item.audioBlob
          : part
          ? part.audioBlob
          : custom?.audioBlob,
        rawDurationSec,
        trimmedDurationSec,
        effectiveDurationSec,
        trimStartSec,
        trimEndSec,
        gain: edit.gain,
        repeatCount: edit.repeatCount,
        repeatGapSec: edit.repeatGapSec,
        startSec,
        endSec,
        gapAfterSec,
        gapEndSec,
        isActualDuration: Boolean(metrics),
        peaks: displayPeaks,
        clipWidthPx: Math.max(
          part?.kind === 'chime' ? 124 : part?.kind === 'intro_part' ? 136 : 132,
          Math.round(effectiveDurationSec * pxPerSec)
        ),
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
  const readyTimelineCount = timelineLayout.nodes.filter((n) => Boolean(n.audioBlob)).length;
  const voiceList = ttsConfig.engine === 'gemini' ? GEMINI_VOICES : KOKORO_VOICES;
  const activeVoices =
    ttsConfig.engine === 'gemini' ? ttsConfig.geminiVoices : ttsConfig.browserVoices;

  const stopTimelinePlayback = () => {
    if (playbackRafRef.current) {
      cancelAnimationFrame(playbackRafRef.current);
      playbackRafRef.current = null;
    }
    if (playbackCtxRef.current) {
      playbackCtxRef.current.close().catch(() => {});
      playbackCtxRef.current = null;
    }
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

  // 스페이스바 재생/정지 및 컨텍스트 메뉴 닫기 단축키
  const spaceStateRef = useRef({
    isPlaying: false,
    playheadSec: 0,
    nodes: timelineLayout.nodes,
  });
  spaceStateRef.current = {
    isPlaying: isPlayingTimeline,
    playheadSec,
    nodes: timelineLayout.nodes,
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        setContextMenu(null);
        return;
      }
      if (e.code !== 'Space') return;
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
      e.preventDefault();
      if (spaceStateRef.current.isPlaying) {
        stopTimelinePlayback();
      } else {
        handlePlayNodes(spaceStateRef.current.nodes, spaceStateRef.current.playheadSec, false);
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

  // 우클릭 컨텍스트 메뉴용: 특정 문항 앞에 차임벨 즉시 삽입
  const handleInsertChimeForItem = (item: ListeningItem) => {
    const chimeBlob = createStandaloneChimeBlob();
    setHiddenPartIds((prev) => {
      const next = new Set(prev);
      next.delete(`${item.id}::chime`);
      return next;
    });
    onUpdateItemAudio(item.id, {
      audioChimeBlob: chimeBlob,
    });
    onSetCombinedAudio(null);
  };

  // 특정 문항의 문항번호·발문 안내 음성 생성 또는 교체 (발문이 비어 있으면 입력 모달을 열어 직접 입력 유도)
  const handleInsertIntroForItem = async (
    item: ListeningItem,
    promptOverride?: string
  ) => {
    const promptText = (promptOverride ?? item.questionPrompt ?? '').trim();
    if (!promptText) {
      setIntroModalState({
        itemId: item.id,
        draftPrompt: item.questionPrompt || '',
      });
      return;
    }
    if (!apiKey.trim()) {
      setErrorMessage(
        '문항번호·발문 한국어 안내 멘트를 생성하려면 상단 [API 키 설정]에 Gemini API 키를 입력해 주세요.'
      );
      return;
    }

    onUpdateItemPrompt?.(item.id, promptText);
    setErrorMessage('');
    setSynthesizingId(item.id);
    setProgressText(`${item.itemNo}번 문항 번호·발문 안내 음성 생성 중...`);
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
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : '문항 안내 음성 생성 중 오류가 발생했습니다.'
      );
    } finally {
      setSynthesizingId(null);
      setProgressText('');
    }
  };

  // 타임라인 전체 또는 특정 클립만 Web Audio API로 정밀 미리듣기 (Trim + Gain + Repeat + Cue 반영)
  const handlePlayNodes = async (
    nodesToPlay: typeof timelineLayout.nodes,
    startFromSec = 0,
    isSingleClipPreview = false
  ) => {
    if (isPlayingTimeline) {
      stopTimelinePlayback();
      return;
    }
    const readyNodes = nodesToPlay.filter((n) => n.audioBlob);
    if (readyNodes.length === 0) {
      setErrorMessage('미리 듣기 전에 먼저 음원을 생성하거나 추가해 주세요.');
      return;
    }

    setErrorMessage('');
    stopTimelinePlayback();

    const ctx = new AudioContext();
    playbackCtxRef.current = ctx;

    const totalSec = isSingleClipPreview
      ? readyNodes[0].effectiveDurationSec
      : timelineLayout.totalSec;
    playbackTotalRef.current = totalSec;

    try {
      let scheduledCount = 0;
      const baseAudioTime = ctx.currentTime + 0.08;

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

      for (let idx = 0; idx < nodesToPlay.length; idx++) {
        const node = nodesToPlay[idx];
        if (!node.audioBlob) continue;
        const relStart = isSingleClipPreview ? 0 : node.startSec - startFromSec;
        const relEnd = isSingleClipPreview
          ? node.effectiveDurationSec
          : node.endSec - startFromSec;
        if (relEnd <= 0) continue;

        const arrBuf = await node.audioBlob.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrBuf.slice(0));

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
          // 중간 지점부터 시작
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
          const cueWhen = node.gapEndSec - 1.5 - startFromSec;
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

        scheduledCount++;
      }

      if (scheduledCount === 0) {
        await ctx.close().catch(() => {});
        return;
      }

      playbackOffsetRef.current = isSingleClipPreview ? 0 : startFromSec;
      playbackStartWallRef.current = performance.now();
      setPlayheadSec(isSingleClipPreview ? nodesToPlay[0].startSec : startFromSec);
      setIsPlayingTimeline(true);

      const tick = () => {
        const elapsed = (performance.now() - playbackStartWallRef.current) / 1000;
        const pos = playbackOffsetRef.current + elapsed;
        if (pos >= playbackTotalRef.current) {
          setPlayheadSec(0);
          stopTimelinePlayback();
          return;
        }
        setPlayheadSec(isSingleClipPreview ? nodesToPlay[0].startSec + pos : pos);
        playbackRafRef.current = requestAnimationFrame(tick);
      };
      playbackRafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      stopTimelinePlayback();
      setErrorMessage(
        err instanceof Error ? err.message : '타임라인 재생 중 오류가 발생했습니다.'
      );
    }
  };

  // 시험 시작 안내(Intro) / 종료 안내(Outro) 트랙 추가
  const handleAddBroadcastClip = async (kind: 'intro' | 'outro') => {
    const existing = customClips.find((c) => c.kind === kind);
    if (existing) {
      setSelectedClipId(existing.id);
      return;
    }

    setErrorMessage('');
    let blob: Blob;
    const title = kind === 'intro' ? '시험 시작 안내 방송' : '시험 종료 안내 방송';

    if (ttsConfig.engine === 'gemini' && apiKey.trim()) {
      setProgressText(`${title} 원어민/안내 음성 생성 중...`);
      try {
        const dummyItem: ListeningItem = {
          id: `broadcast-${kind}`,
          itemNo: kind === 'intro' ? 0 : 99,
          mode: params.mode,
          questionFormat: 'mcq_5',
          includeOperationGuide: false,
          operationGuide: { method: '', benefits: '', cautions: '' },
          gradeSubject: '',
          evalMethod: '',
          achievementStandard: '',
          directive: '',
          skill: title,
          topic: '',
          subtopic: '',
          expressions: [],
          structures: [],
          vocabLevelId: params.vocabLevelId,
          vocabLevelLabel: '',
          targetWordCount: 20,
          keyVocab: '',
          difficulty: '중',
          taskDescription: '',
          materialType: '',
          source: '',
          transcript:
            kind === 'intro'
              ? `N: 지금부터 ${params.assessmentTitle || '영어듣기 평가'}를 시작합니다. 안내 방송이 끝난 후 1번 문항이 시작됩니다.`
              : `N: 이상으로 ${params.assessmentTitle || '영어듣기 평가'}를 모두 마치겠습니다. 수고하셨습니다.`,
          koreanTranslation: '',
          questionPrompt: '',
          stimulusTitle: '',
          stimulusBody: '',
          options: [],
          isConstructedResponse: false,
          correctChoice: 1,
          modelAnswer: '',
          totalMarks: 0,
          rubricRows: [],
          explanation: '',
        };
        const res = await synthesizeItemMp3(
          dummyItem,
          { ...ttsConfig, includeKoreanIntro: false, includeChime: kind === 'intro' },
          apiKey
        );
        blob = res.blob;
      } catch {
        blob = createStandaloneChimeBlob();
      } finally {
        setProgressText('');
      }
    } else {
      blob = createStandaloneChimeBlob();
    }

    const id = `custom-${kind}-${Date.now()}`;
    const url = URL.createObjectURL(blob);
    const clip: CustomStudioClip = {
      id,
      kind,
      title: kind === 'intro' ? '시작 안내(차임벨)' : '종료 안내(차임벨)',
      audioBlob: blob,
      audioUrl: url,
    };

    setCustomClips((prev) => [...prev, clip]);
    setTimelineOrder((prev) => (kind === 'intro' ? [id, ...prev] : [...prev, id]));
    setGapByClipId((prev) => ({
      ...prev,
      [id]: kind === 'intro' ? 3 : 0,
    }));
    setSelectedClipId(id);
    onSetCombinedAudio(null);
  };

  // 외부 오디오 파일(MP3/WAV) 업로드 추가
  const handleUploadCustomAudio = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const id = `custom-upload-${Date.now()}`;
    const url = URL.createObjectURL(file);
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
  };

  const handleRemoveCustomClip = (clipId: string) => {
    if (partClipMap.has(clipId)) {
      setHiddenPartIds((prev) => {
        const next = new Set(prev);
        next.add(clipId);
        return next;
      });
      setTimelineOrder((prev) => prev.filter((id) => id !== clipId));
      if (selectedClipId === clipId) setSelectedClipId(null);
      onSetCombinedAudio(null);
      return;
    }
    const target = customClips.find((c) => c.id === clipId);
    if (target) URL.revokeObjectURL(target.audioUrl);
    setCustomClips((prev) => prev.filter((c) => c.id !== clipId));
    setTimelineOrder((prev) => prev.filter((id) => id !== clipId));
    if (selectedClipId === clipId) setSelectedClipId(null);
    onSetCombinedAudio(null);
  };

  // 전체 음량 자동 평준화 (RMS 기반)
  const handleNormalizeAllVolumes = () => {
    const decodedIds = timelineLayout.nodes
      .filter((n) => n.audioBlob && metricsById[n.id]?.rms)
      .map((n) => n.id);
    if (decodedIds.length === 0) return;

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
    onChangeTtsConfig({ gapBetweenItemsSec: newGap });
    setGapByClipId({});
    onSetCombinedAudio(null);
  };

  const handleSingleGapAdjust = (clipId: string, delta: number) => {
    const current = getGapAfter(clipId);
    const next = Math.max(0, Math.min(30, current + delta));
    setGapByClipId((prev) => ({ ...prev, [clipId]: next }));
    onSetCombinedAudio(null);
  };

  const moveClipInTimeline = (clipId: string, direction: -1 | 1) => {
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
        .filter((n) => n.audioBlob)
        .map((n) => ({
          label: n.item ? `${n.item.itemNo}번 문항` : n.subLabel,
          audioBlob: n.audioBlob!,
          gapAfterSec: n.gapAfterSec,
          trimStartSec: n.trimStartSec,
          trimEndSec: n.trimEndSec,
          gain: n.gain,
          repeatCount: n.repeatCount,
          repeatGapSec: n.repeatGapSec,
        }));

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
          <button
            type="button"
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
                <p className="text-xs mt-0.5 leading-relaxed">{errorMessage}</p>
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
              onClick={() => handlePlayNodes(timelineLayout.nodes, 0, false)}
              disabled={readyTimelineCount === 0}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold transition ${
                isPlayingTimeline
                  ? 'bg-rose-600 hover:bg-rose-700 text-white'
                  : 'bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 text-slate-950'
              }`}
            >
              {isPlayingTimeline ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  재생 정지
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  전체 미리듣기
                </>
              )}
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
              onClick={() => handleAddBroadcastClip('intro')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 text-indigo-200 font-bold transition"
            >
              <Radio className="w-3 h-3" />
              + 시작 안내(Intro)
            </button>
            <button
              type="button"
              onClick={() => handleAddBroadcastClip('outro')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 text-indigo-200 font-bold transition"
            >
              <Radio className="w-3 h-3" />
              + 종료 안내(Outro)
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
                  setPlayheadSec(targetSec);
                  stopTimelinePlayback();
                  setTimeout(() => {
                    handlePlayNodes(timelineLayout.nodes, targetSec, false);
                  }, 10);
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
                  const isChimePart = node.kind === 'chime';
                  const isIntroPart = node.kind === 'intro_part';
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
                        style={{ width: `${node.clipWidthPx}px` }}
                        className={`shrink-0 rounded-xl border p-2 flex flex-col justify-between transition-all cursor-pointer ${
                          isDragging ? 'opacity-40 scale-95' : ''
                        } ${
                          isDragOver
                            ? 'ring-2 ring-cyan-400 border-cyan-400'
                            : isSelected
                            ? 'ring-2 ring-amber-400 border-amber-400 bg-gradient-to-b from-[#1D477A] to-[#112F54]'
                            : isChimePart
                            ? 'bg-gradient-to-b from-amber-950/90 to-slate-900 border-amber-500/60 hover:border-amber-400'
                            : isIntroPart
                            ? 'bg-gradient-to-b from-violet-950/90 to-slate-900 border-violet-500/60 hover:border-violet-400'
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
                            {node.effectiveDurationSec.toFixed(1)}s
                          </span>
                        </div>

                        {/* 파형 그래프 */}
                        <div className="h-12 my-1.5 flex items-center justify-between gap-[2px] px-0.5 overflow-hidden">
                          {node.peaks.map((pk, pIdx) => (
                            <div
                              key={pIdx}
                              className={`flex-1 rounded-full transition-all ${
                                isChimePart
                                  ? 'bg-amber-400/85'
                                  : isIntroPart
                                  ? 'bg-violet-400/85'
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
                                updateEditState(node.id, {
                                  repeatCount: node.repeatCount === 2 ? 1 : 2,
                                })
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
                                  handlePlayNodes(timelineLayout.nodes, node.startSec, false)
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
                  onClick={() => updateEditState(selectedNode.id, DEFAULT_EDIT_STATE)}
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
                    updateEditState(selectedNode.id, {
                      trimStartSec: parseFloat(e.target.value),
                    })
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
                    updateEditState(selectedNode.id, {
                      trimEndSec: parseFloat(e.target.value),
                    })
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
                    updateEditState(selectedNode.id, {
                      gain: parseFloat(e.target.value),
                    })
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
                      onClick={() => updateEditState(selectedNode.id, { repeatCount: 1 })}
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
                      onClick={() => updateEditState(selectedNode.id, { repeatCount: 2 })}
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
                        updateEditState(selectedNode.id, {
                          repeatGapSec: parseFloat(e.target.value),
                        })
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
                현재 엔진: {ttsConfig.engine === 'gemini' ? 'Gemini 원어민 멀티화자 TTS' : '브라우저 무료 신경망 TTS (Kokoro)'} · 속도 {ttsConfig.speed.toFixed(2)}x · 호흡 {ttsConfig.pauseLine.toFixed(1)}초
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200/80">
              <div>
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 mb-1">
                  <span>원어민 발화 속도</span>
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

              <label
                className={`inline-flex items-center gap-2 select-none ${
                  ttsConfig.engine === 'gemini'
                    ? 'cursor-pointer'
                    : 'opacity-50 cursor-not-allowed'
                }`}
              >
                <input
                  type="checkbox"
                  checked={
                    ttsConfig.engine === 'gemini' && ttsConfig.includeKoreanIntro
                  }
                  disabled={ttsConfig.engine !== 'gemini'}
                  onChange={(e) =>
                    onChangeTtsConfig({ includeKoreanIntro: e.target.checked })
                  }
                  className="rounded text-[#357DC7]"
                />
                <span className="font-semibold">
                  한국어 문항 번호·발문 내레이션 포함 (Gemini TTS 전용 · 발문이 입력된 항목만 생성)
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
              left: Math.min(contextMenu.x, window.innerWidth - 240),
              top: Math.min(contextMenu.y, window.innerHeight - 280),
            }}
            className="fixed z-50 w-56 rounded-xl bg-slate-900 text-slate-100 border border-slate-700 shadow-2xl py-1.5 text-xs"
          >
            <div className="px-3 py-1.5 border-b border-slate-800 text-[10px] font-bold text-slate-400 flex items-center justify-between">
              <span>{ctxNode.label} · {ctxNode.subLabel}</span>
              <span className="font-mono text-cyan-300">{ctxNode.effectiveDurationSec.toFixed(1)}s</span>
            </div>

            {ctxNode.audioBlob && (
              <button
                type="button"
                onClick={() => {
                  setContextMenu(null);
                  setPlayheadSec(ctxNode.startSec);
                  stopTimelinePlayback();
                  setTimeout(() => handlePlayNodes(timelineLayout.nodes, ctxNode.startSec, false), 10);
                }}
                className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 font-semibold"
              >
                <Play className="w-3.5 h-3.5 text-emerald-400" />
                이 클립부터 재생
              </button>
            )}

            {ctxNode.item && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    handleInsertChimeForItem(ctxNode.item!);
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
                    setIntroModalState({
                      itemId: ctxNode.item!.id,
                      draftPrompt: ctxNode.item!.questionPrompt || '',
                    });
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 font-semibold"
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
                    updateEditState(ctxNode.id, {
                      repeatCount: ctxNode.repeatCount === 2 ? 1 : 2,
                    });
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
            onClick={() => !isBusyTarget && setIntroModalState(null)}
          >
            <div
              className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden"
              onClick={(e) => e.stopPropagation()}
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

                {!apiKey.trim() && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800 font-medium">
                    한국어 발문 음성은 Gemini TTS를 사용합니다. 상단 [API 키 설정]에 키를 입력해 주세요.
                  </div>
                )}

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
                    disabled={isBusyTarget || !trimmedDraft || !apiKey.trim()}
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
    </div>
  );
};
