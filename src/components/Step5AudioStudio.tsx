import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Volume2,
  Download,
  Loader2,
  Sparkles,
  RefreshCw,
  Disc3,
  CheckCircle2,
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
  buildTimelineExamMp3,
  decodeAudioMetrics,
  synthesizeItemMp3,
} from '../services/ttsService';
import { sanitizeFilename, triggerBlobDownload } from '../services/hwpxService';
import {
  countTranscriptWords,
  detectSpeakers,
  estimateDurationSec,
  formatDuration,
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
      audioUrl: string;
      audioBlob: Blob;
      audioExt: '.mp3' | '.wav';
      audioSizeBytes: number;
      audioEngineLabel: string;
    }
  ) => void;
  combinedUrl: string | null;
  combinedBlob: Blob | null;
  onSetCombinedAudio: (blob: Blob | null) => void;
  onBack: () => void;
}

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
  combinedUrl,
  combinedBlob,
  onSetCombinedAudio,
  onBack,
}) => {
  const [synthesizingId, setSynthesizingId] = useState<string | null>(null);
  const [batchRunning, setBatchRunning] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [buildingCombined, setBuildingCombined] = useState(false);
  const [showVoiceSettings, setShowVoiceSettings] = useState(true);

  const cancelBatchRef = useRef(false);

  // 타임라인 순서(문항 ID 배열) 및 문항 뒤 풀이 대기 간격(초)
  const [timelineOrder, setTimelineOrder] = useState<string[]>(() =>
    items.map((it) => it.id)
  );
  const [gapByItemId, setGapByItemId] = useState<Record<string, number>>({});
  const [pxPerSec, setPxPerSec] = useState<number>(8);

  // 드래그 앤 드롭 상태
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [dragOverItemId, setDragOverItemId] = useState<string | null>(null);

  // 디코딩된 실제 오디오 길이 및 파형 피크 캐시
  const [metricsById, setMetricsById] = useState<Record<string, DecodedAudioMetrics>>({});
  const decodedBlobRef = useRef<Record<string, Blob>>({});

  // 타임라인 실시간 재생 상태
  const [isPlayingTimeline, setIsPlayingTimeline] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(0);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const playbackRafRef = useRef<number | null>(null);
  const playbackStartWallRef = useRef<number>(0);
  const playbackOffsetRef = useRef<number>(0);
  const playbackTotalRef = useRef<number>(0);

  // 문항 목록 추가/삭제 시 타임라인 순서 동기화
  useEffect(() => {
    const existingIds = new Set(items.map((it) => it.id));
    setTimelineOrder((prev) => {
      const kept = prev.filter((id) => existingIds.has(id));
      const keptSet = new Set(kept);
      const added = items.filter((it) => !keptSet.has(it.id)).map((it) => it.id);
      return [...kept, ...added];
    });
  }, [items]);

  // 이미 생성된 audioBlob들의 실제 길이와 파형 피크 자동 추출
  useEffect(() => {
    let cancelled = false;
    items.forEach((it) => {
      if (!it.audioBlob) return;
      if (decodedBlobRef.current[it.id] === it.audioBlob) return;
      decodedBlobRef.current[it.id] = it.audioBlob;
      decodeAudioMetrics(it.audioBlob, 44)
        .then((metrics) => {
          if (cancelled) return;
          setMetricsById((prev) => ({ ...prev, [it.id]: metrics }));
        })
        .catch(() => {
          // 디코딩 실패 시 예상 시간 폴백 유지
        });
    });
    return () => {
      cancelled = true;
    };
  }, [items]);

  // 언마운트 시 재생 정리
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

  const orderedItems = useMemo(() => {
    return timelineOrder
      .map((id) => itemMap.get(id))
      .filter((it): it is ListeningItem => Boolean(it));
  }, [timelineOrder, itemMap]);

  const getGapAfter = (itemId: string) =>
    gapByItemId[itemId] ?? ttsConfig.gapBetweenItemsSec;

  // 타임라인 세그먼트 좌표 계산 (각 클립 시작/끝, 대기 간격 시작/끝, 전체 길이)
  const timelineLayout = useMemo(() => {
    let cursorSec = 0;
    const nodes: Array<{
      item: ListeningItem;
      startSec: number;
      durationSec: number;
      endSec: number;
      gapAfterSec: number;
      gapEndSec: number;
      isActualDuration: boolean;
      peaks: number[];
      clipWidthPx: number;
      gapWidthPx: number;
    }> = [];

    orderedItems.forEach((item, idx) => {
      const metrics = metricsById[item.id];
      const estSec = estimateDurationSec(item.transcript, ttsConfig.speed);
      const durationSec = metrics ? metrics.durationSec : estSec;
      const isLast = idx === orderedItems.length - 1;
      const gapAfterSec = isLast ? 0 : getGapAfter(item.id);
      const startSec = cursorSec;
      const endSec = startSec + durationSec;
      const gapEndSec = endSec + gapAfterSec;
      cursorSec = gapEndSec;

      const peaks =
        metrics?.peaks ||
        Array.from({ length: 28 }, (_, k) =>
          0.22 + 0.45 * Math.abs(Math.sin((k + item.itemNo) * 0.75))
        );

      nodes.push({
        item,
        startSec,
        durationSec,
        endSec,
        gapAfterSec,
        gapEndSec,
        isActualDuration: Boolean(metrics),
        peaks,
        clipWidthPx: Math.max(88, Math.round(durationSec * pxPerSec)),
        gapWidthPx: isLast ? 0 : Math.max(46, Math.round(gapAfterSec * pxPerSec)),
      });
    });

    return {
      nodes,
      totalSec: cursorSec,
    };
  }, [orderedItems, metricsById, ttsConfig.speed, ttsConfig.gapBetweenItemsSec, gapByItemId, pxPerSec]);

  const totalTimelineWidthPx = useMemo(() => {
    return timelineLayout.nodes.reduce(
      (sum, n) => sum + n.clipWidthPx + n.gapWidthPx,
      0
    );
  }, [timelineLayout]);

  // 현재 재생 위치(초) -> 타임라인 픽셀 X 좌표 변환
  const playheadXPx = useMemo(() => {
    let x = 0;
    for (const n of timelineLayout.nodes) {
      if (playheadSec <= n.startSec) return x;
      if (playheadSec <= n.endSec) {
        const ratio =
          n.durationSec > 0 ? (playheadSec - n.startSec) / n.durationSec : 0;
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

  const readyAudioCount = items.filter((it) => Boolean(it.audioBlob)).length;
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

  const handlePlayTimeline = async (startFromSec = 0) => {
    if (isPlayingTimeline) {
      stopTimelinePlayback();
      return;
    }
    const readyNodes = timelineLayout.nodes.filter((n) => n.item.audioBlob);
    if (readyNodes.length === 0) {
      setErrorMessage('타임라인을 미리 듣기 전에 먼저 1개 이상의 문항 음성을 생성해 주세요.');
      return;
    }

    setErrorMessage('');
    stopTimelinePlayback();

    const ctx = new AudioContext();
    playbackCtxRef.current = ctx;
    const totalSec = timelineLayout.totalSec;
    playbackTotalRef.current = totalSec;

    try {
      let scheduledCount = 0;
      const baseAudioTime = ctx.currentTime + 0.08;

      for (const node of timelineLayout.nodes) {
        if (!node.item.audioBlob) continue;
        if (node.endSec <= startFromSec) continue;

        const arrBuf = await node.item.audioBlob.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
        const source = ctx.createBufferSource();
        source.buffer = decoded;
        source.connect(ctx.destination);

        if (node.startSec >= startFromSec) {
          source.start(baseAudioTime + (node.startSec - startFromSec));
        } else {
          const offsetInClip = startFromSec - node.startSec;
          source.start(baseAudioTime, offsetInClip);
        }
        scheduledCount++;
      }

      if (scheduledCount === 0) {
        await ctx.close().catch(() => {});
        return;
      }

      playbackOffsetRef.current = startFromSec;
      playbackStartWallRef.current = performance.now();
      setPlayheadSec(startFromSec);
      setIsPlayingTimeline(true);

      const tick = () => {
        const elapsed = (performance.now() - playbackStartWallRef.current) / 1000;
        const pos = playbackOffsetRef.current + elapsed;
        if (pos >= playbackTotalRef.current) {
          setPlayheadSec(0);
          stopTimelinePlayback();
          return;
        }
        setPlayheadSec(pos);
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
    // 개별 커스텀 간격 초기화하여 전체 타임라인 간격이 슬라이더에 맞춰 실시간으로 늘고 줄도록 함
    setGapByItemId({});
    onSetCombinedAudio(null);
  };

  const handleSingleGapAdjust = (itemId: string, delta: number) => {
    const current = getGapAfter(itemId);
    const next = Math.max(0, Math.min(30, current + delta));
    setGapByItemId((prev) => ({ ...prev, [itemId]: next }));
    onSetCombinedAudio(null);
  };

  const moveClipInTimeline = (itemId: string, direction: -1 | 1) => {
    setTimelineOrder((prev) => {
      const idx = prev.indexOf(itemId);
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
    if (!draggedItemId || draggedItemId === targetId) {
      setDraggedItemId(null);
      setDragOverItemId(null);
      return;
    }
    setTimelineOrder((prev) => {
      const fromIdx = prev.indexOf(draggedItemId);
      const toIdx = prev.indexOf(targetId);
      if (fromIdx < 0 || toIdx < 0) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
    setDraggedItemId(null);
    setDragOverItemId(null);
    onSetCombinedAudio(null);
  };

  const handleResetOrder = () => {
    setTimelineOrder(items.map((it) => it.id));
    setGapByItemId({});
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
      const url = URL.createObjectURL(result.blob);
      onUpdateItemAudio(item.id, {
        audioUrl: url,
        audioBlob: result.blob,
        audioExt: result.ext,
        audioSizeBytes: result.blob.size,
        audioEngineLabel: result.engineLabel,
      });
      onSetCombinedAudio(null);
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
      ? orderedItems.filter((it) => !it.audioBlob)
      : orderedItems;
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
        const url = URL.createObjectURL(result.blob);
        onUpdateItemAudio(item.id, {
          audioUrl: url,
          audioBlob: result.blob,
          audioExt: result.ext,
          audioSizeBytes: result.blob.size,
          audioEngineLabel: result.engineLabel,
        });
      }
      onSetCombinedAudio(null);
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
    setProgressText('타임라인 순서 및 대기 간격에 따라 합본 MP3 병합 중...');
    try {
      const entries = timelineLayout.nodes.map((n) => ({
        item: n.item,
        gapAfterSec: n.gapAfterSec,
      }));
      const merged = await buildTimelineExamMp3(entries, (msg) => setProgressText(msg));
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

  // 눈금자(Ruler) 눈금 간격 계산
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
      {/* 상단 네비게이션 및 요약 배너 */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs sm:text-sm font-bold transition"
          >
            <ArrowLeft className="w-4 h-4" />
            4단계 HWPX 출력
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                AUDIO STUDIO
              </span>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                5단계 · 듣기 음성 편집 스튜디오
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              총 <strong className="text-slate-700">{items.length}문항</strong> · 음원{' '}
              <strong className="text-emerald-700">
                {readyAudioCount}/{items.length}개
              </strong>{' '}
              준비됨 · 전체 타임라인 길이{' '}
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
            disabled={buildingCombined || readyAudioCount === 0}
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

      {progressText && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 flex items-center justify-between gap-3 text-[#09396A] text-sm">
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

      {/* =====================================================================
          SECTION 1: 시각적 타임라인 오디오 편집 스튜디오 (DAW 스타일)
         ===================================================================== */}
      <section className="rounded-2xl bg-slate-950 text-slate-100 border border-slate-800 shadow-lg overflow-hidden">
        {/* 스튜디오 트랜스포트 & 줌 컨트롤 바 */}
        <div className="px-4 sm:px-5 py-3.5 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => handlePlayTimeline(0)}
              disabled={readyAudioCount === 0}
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
                  타임라인 전체 미리듣기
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

            <span className="hidden md:inline-block text-[11px] text-slate-400">
              클립을 드래그해 순서를 바꾸고, 사이의 대기 간격을 조절해 보세요
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4">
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
                className="w-24 sm:w-28 accent-cyan-400 cursor-pointer"
              />
              <span className="text-xs font-mono font-extrabold text-cyan-300 w-8 text-right">
                {ttsConfig.gapBetweenItemsSec}s
              </span>
            </div>

            {/* 타임라인 줌 조절 */}
            <div className="flex items-center gap-1.5">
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
              onClick={handleResetOrder}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-bold"
              title="문항 순서 및 개별 간격 초기화"
            >
              <RotateCcw className="w-3 h-3" />
              초기화
            </button>
          </div>
        </div>

        {/* 타임라인 캔버스 (눈금자 + 클립 트랙 + 대기 간격 블록) */}
        {orderedItems.length === 0 ? (
          <div className="p-10 text-center text-slate-400 text-sm">
            출제된 문항이 없습니다. 2~3단계에서 문항을 먼저 생성해 주세요.
          </div>
        ) : (
          <div className="overflow-x-auto px-4 sm:px-5 py-4">
            <div
              className="relative select-none"
              style={{ minWidth: `${Math.max(640, totalTimelineWidthPx + 32)}px` }}
            >
              {/* 시간 눈금자 (Time Ruler) */}
              <div className="relative h-6 border-b border-slate-800 mb-3 text-[10px] font-mono text-slate-400">
                {rulerTicks.map((t) => (
                  <div
                    key={t}
                    className="absolute top-0 flex flex-col items-start"
                    style={{ left: `${t * pxPerSec}px` }}
                  >
                    <div className="h-2 w-px bg-slate-600" />
                    <span className="mt-0.5 -translate-x-1/2 pl-2">
                      {Math.floor(t / 60)}:{String(t % 60).padStart(2, '0')}
                    </span>
                  </div>
                ))}
              </div>

              {/* 재생 헤드 (Playhead) */}
              {(isPlayingTimeline || playheadSec > 0) && (
                <div
                  className="pointer-events-none absolute top-0 bottom-0 z-20 w-0.5 bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.9)]"
                  style={{ left: `${playheadXPx}px` }}
                >
                  <div className="w-2.5 h-2.5 -ml-[4px] -mt-0.5 rotate-45 bg-rose-500" />
                </div>
              )}

              {/* 트랙 영역: 문항 클립 + 풀이 대기 간격 블록 */}
              <div className="flex items-stretch py-1">
                {timelineLayout.nodes.map((node, idx) => {
                  const { item, durationSec, gapAfterSec, isActualDuration, peaks, clipWidthPx, gapWidthPx } =
                    node;
                  const hasAudio = Boolean(item.audioBlob);
                  const isDragging = draggedItemId === item.id;
                  const isDragOver = dragOverItemId === item.id && draggedItemId !== item.id;

                  return (
                    <React.Fragment key={item.id}>
                      {/* 문항 오디오 클립 블록 */}
                      <div
                        draggable
                        onDragStart={() => setDraggedItemId(item.id)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dragOverItemId !== item.id) setDragOverItemId(item.id);
                        }}
                        onDragLeave={() => {
                          if (dragOverItemId === item.id) setDragOverItemId(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          handleDropClip(item.id);
                        }}
                        onDragEnd={() => {
                          setDraggedItemId(null);
                          setDragOverItemId(null);
                        }}
                        style={{ width: `${clipWidthPx}px` }}
                        className={`shrink-0 rounded-xl border p-2 flex flex-col justify-between transition-all cursor-grab active:cursor-grabbing ${
                          isDragging ? 'opacity-40 scale-95' : ''
                        } ${
                          isDragOver
                            ? 'ring-2 ring-cyan-400 border-cyan-400'
                            : hasAudio
                            ? 'bg-gradient-to-b from-[#153B68] to-[#0E294B] border-[#357DC7]/70 hover:border-cyan-400'
                            : 'bg-slate-900 border-dashed border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        {/* 클립 상단 헤더 */}
                        <div className="flex items-center justify-between gap-1 text-[10px]">
                          <div className="flex items-center gap-1 min-w-0">
                            <GripVertical className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="font-extrabold text-white truncate">
                              #{item.itemNo}
                            </span>
                            <span className="text-[9px] text-cyan-200/80 truncate hidden sm:inline">
                              {item.skill}
                            </span>
                          </div>
                          <span
                            className={`font-mono font-bold px-1 py-0.5 rounded text-[9px] shrink-0 ${
                              isActualDuration
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                            title={isActualDuration ? '실제 음원 길이' : '대본 기반 예상 길이'}
                          >
                            {durationSec.toFixed(1)}s
                          </span>
                        </div>

                        {/* 파형 그래프 (Waveform) */}
                        <div className="h-12 my-1.5 flex items-center justify-between gap-[2px] px-0.5 overflow-hidden">
                          {peaks.map((pk, pIdx) => (
                            <div
                              key={pIdx}
                              className={`flex-1 rounded-full transition-all ${
                                hasAudio ? 'bg-cyan-400/85' : 'bg-slate-700/60'
                              }`}
                              style={{ height: `${Math.round(pk * 100)}%` }}
                            />
                          ))}
                        </div>

                        {/* 클립 하단: 시작시간 · 순서 미세이동 · 개별 재생 */}
                        <div className="flex items-center justify-between gap-1 text-[9px] text-slate-400">
                          <span className="font-mono">
                            {formatTimePrecise(node.startSec)}
                          </span>
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => moveClipInTimeline(item.id, -1)}
                              disabled={idx === 0}
                              className="p-0.5 rounded hover:bg-slate-700 disabled:opacity-25 text-slate-300"
                              title="앞으로 이동"
                            >
                              <ChevronLeft className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveClipInTimeline(item.id, 1)}
                              disabled={idx === timelineLayout.nodes.length - 1}
                              className="p-0.5 rounded hover:bg-slate-700 disabled:opacity-25 text-slate-300"
                              title="뒤로 이동"
                            >
                              <ChevronRight className="w-3 h-3" />
                            </button>
                            {hasAudio && (
                              <button
                                type="button"
                                onClick={() => handlePlayTimeline(node.startSec)}
                                className="p-0.5 rounded bg-cyan-500/20 hover:bg-cyan-500/40 text-cyan-300 ml-0.5"
                                title="이 위치부터 타임라인 재생"
                              >
                                <Play className="w-2.5 h-2.5 fill-current" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* 문항 간 풀이 대기 간격 (실시간 너비 변화) */}
                      {idx < timelineLayout.nodes.length - 1 && (
                        <div
                          style={{ width: `${gapWidthPx}px` }}
                          className="shrink-0 flex flex-col items-center justify-center px-1 transition-[width] duration-150"
                        >
                          <div className="w-full rounded-lg border border-dashed border-slate-700 bg-slate-900/60 py-2 px-1 flex flex-col items-center justify-center gap-1">
                            <span className="text-[9px] font-mono font-bold text-amber-300 whitespace-nowrap">
                              {gapAfterSec}s
                            </span>
                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => handleSingleGapAdjust(item.id, -1)}
                                disabled={gapAfterSec <= 0}
                                className="p-0.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300"
                                title="대기 시간 1초 줄이기"
                              >
                                <Minus className="w-2.5 h-2.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSingleGapAdjust(item.id, 1)}
                                disabled={gapAfterSec >= 30}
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
              타임라인에 배열된 순서와 문항별 풀이 대기 간격이 그대로 반영된 파일입니다.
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
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4 text-emerald-600" />
                    브라우저 무료 원어민 신경망 TTS (Kokoro ONNX)
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-[#09396A]">
                    API 키 불필요 · 무제한
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  API 키 없이도 브라우저에서 직접 미국·영국 원어민 남녀 발음을 합성하여 MP3로 저장합니다.
                </p>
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
                  한국어 문항 번호·발문 내레이션 포함 (Gemini TTS 전용)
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

        {orderedItems.map((item) => {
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
                        ? 'IB 3지선다 선택형'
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
                  <p className="text-xs text-slate-600 truncate">
                    {item.questionPrompt || '(문항 발문이 아직 입력되지 않았습니다)'}
                  </p>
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
                  {item.transcript}
                </pre>
              </details>
            </div>
          );
        })}
      </section>
    </div>
  );
};
