import { OFFLINE } from '../edition';
import { LocalAiPanel } from './LocalAiPanel';
import { EasyScriptWizard } from './EasyScriptWizard';
import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  Copy,
  Compass,
  Headphones,
  KeyRound,
  Loader2,
  PenLine,
  Plus,
  Sparkles,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { ListeningItem, VocabLevelId } from '../types/assessment';
import { TEXT_TYPES, TOPICS, VOCAB_LEVELS } from '../data/taxonomy';
import { DEFAULT_OPERATION_GUIDE } from '../data/sampleItems';
import { generateAudioScriptsOnly } from '../services/geminiService';
import {
  countTranscriptWords,
  detectSpeakers,
  estimateDurationSec,
  formatDuration,
  formatTranscriptBySpeaker,
  pasteWithReflow,
} from '../services/wordUtils';

interface AudioScriptBuilderProps {
  /** 오프라인 시작 화면에서 고른 모드 */
  entry?: 'ai' | 'paste';
  items: ListeningItem[];
  apiKey: string;
  onChangeItems: (nextItems: ListeningItem[]) => void;
  onBackToModeSelect: () => void;
  onNextToAudioStudio: () => void;
  onOpenApiKeyModal: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

function createEmptyAudioScriptItem(itemNo: number): ListeningItem {
  const now = Date.now();
  return {
    id: `audio-manual-${now}-${itemNo}-${Math.random().toString(36).slice(2, 5)}`,
    itemNo,
    mode: 'ib',
    questionFormat: 'ib_mcq_3',
    includeOperationGuide: false,
    operationGuide: { ...DEFAULT_OPERATION_GUIDE },
    gradeSubject: '음원 전용',
    evalMethod: '음원 생성 전용',
    achievementStandard: '',
    directive: '음원',
    skill: `듣기 대본 ${itemNo}`,
    topic: '',
    subtopic: '',
    expressions: [],
    structures: [],
    vocabLevelId: 'high1_common',
    vocabLevelLabel: '고1 공통·기본영어 (1,600~1,800단어)',
    targetWordCount: 0,
    keyVocab: '',
    difficulty: '중',
    taskDescription: `듣기 대본 ${itemNo}`,
    materialType: '대화문',
    source: '직접 입력',
    transcript: '',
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
}

function renumber(list: ListeningItem[]): ListeningItem[] {
  return list.map((it, idx) => ({ ...it, itemNo: idx + 1 }));
}

export const AudioScriptBuilder: React.FC<AudioScriptBuilderProps> = ({
  entry = 'paste',
  items,
  apiKey,
  onChangeItems,
  onBackToModeSelect,
  onNextToAudioStudio,
  onOpenApiKeyModal,
  onNotify,
}) => {
  // 오프라인 버전은 한 번에 한 가지만 묻는 간편 화면으로 시작합니다.
  const [easyMode, setEasyMode] = useState<boolean>(OFFLINE);
  const [inputTab, setInputTab] = useState<'manual' | 'ai'>('manual');
  const [activeIdx, setActiveIdx] = useState<number>(0);

  // AI 대본 전용 파라미터
  const [aiCount, setAiCount] = useState<number>(2);
  const [aiVocabLevel, setAiVocabLevel] = useState<VocabLevelId>('high1_common');
  const [aiTextType, setAiTextType] = useState<string>('대화문');
  const [aiWordCount, setAiWordCount] = useState<number>(110);
  const [aiSelectedTopics, setAiSelectedTopics] = useState<string[]>([]);
  const [aiSelectedSubtopic, setAiSelectedSubtopic] = useState<string>('');
  const [aiTopicPrompt, setAiTopicPrompt] = useState<string>('');

  const matchingSubtopics = TOPICS.filter((t) =>
    aiSelectedTopics.includes(t.value)
  ).flatMap((t) => t.subtopics.map((sub) => ({ ...sub, parentTopic: t.value })));

  const [generating, setGenerating] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [genError, setGenError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [localAiReady, setLocalAiReady] = useState<boolean>(false);

  // 직접 입력 탭 진입 시 비어 있으면 기본 빈 대본 1개 자동 준비
  useEffect(() => {
    if (!easyMode && inputTab === 'manual' && items.length === 0) {
      onChangeItems([createEmptyAudioScriptItem(1)]);
      setActiveIdx(0);
    }
  }, [easyMode, inputTab, items.length, onChangeItems]);

  useEffect(() => {
    if (items.length > 0 && activeIdx >= items.length) {
      setActiveIdx(items.length - 1);
    }
  }, [items.length, activeIdx]);

  useEffect(() => {
    if (!generating) {
      setElapsedSec(0);
      return;
    }
    const start = Date.now();
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - start) / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [generating]);

  const activeItem = items[activeIdx] || items[0];
  const readyScriptsCount = items.filter((it) => /[A-Za-z]/.test(it.transcript)).length;

  const handleUpdateActive = (patch: Partial<ListeningItem>) => {
    if (!activeItem) return;
    const next = items.map((it) =>
      it.id === activeItem.id ? { ...it, ...patch } : it
    );
    onChangeItems(next);
  };

  const handleAddBlank = () => {
    const nextItem = createEmptyAudioScriptItem(items.length + 1);
    const next = renumber([...items, nextItem]);
    onChangeItems(next);
    setActiveIdx(next.length - 1);
    setInputTab('manual');
  };

  const handleDuplicate = (id: string) => {
    const idx = items.findIndex((it) => it.id === id);
    if (idx < 0) return;
    const src = items[idx];
    const copy: ListeningItem = {
      ...src,
      id: `audio-dup-${Date.now()}`,
      audioUrl: undefined,
      audioBlob: undefined,
      audioChimeBlob: undefined,
      audioIntroBlob: undefined,
      audioMainBlob: undefined,
    };
    const next = renumber([
      ...items.slice(0, idx + 1),
      copy,
      ...items.slice(idx + 1),
    ]);
    onChangeItems(next);
    setActiveIdx(idx + 1);
  };

  const handleDelete = (id: string) => {
    const target = items.find((it) => it.id === id);
    if (target?.audioUrl) URL.revokeObjectURL(target.audioUrl);
    const next = renumber(items.filter((it) => it.id !== id));
    onChangeItems(next);
    setActiveIdx((prev) => Math.max(0, Math.min(prev, next.length - 1)));
  };

  const handleMove = (index: number, dir: -1 | 1) => {
    const nextIdx = index + dir;
    if (nextIdx < 0 || nextIdx >= items.length) return;
    const clone = [...items];
    const [moved] = clone.splice(index, 1);
    clone.splice(nextIdx, 0, moved);
    onChangeItems(renumber(clone));
    setActiveIdx(nextIdx);
  };

  const handleInsertLine = (prefix: 'W: ' | 'M: ' | 'N: ') => {
    if (!activeItem) return;
    const cur = activeItem.transcript;
    const sep = cur.trim().length === 0 ? '' : cur.endsWith('\n') ? '' : '\n';
    const nextText = `${cur}${sep}${prefix}`;
    handleUpdateActive({
      transcript: nextText,
      targetWordCount: countTranscriptWords(nextText),
    });
  };

  const handleFormatBySpeaker = () => {
    if (!activeItem || !activeItem.transcript.trim()) return;
    const formatted = formatTranscriptBySpeaker(activeItem.transcript);
    const formattedKo = activeItem.koreanTranslation
      ? formatTranscriptBySpeaker(activeItem.koreanTranslation)
      : activeItem.koreanTranslation;
    handleUpdateActive({
      transcript: formatted,
      koreanTranslation: formattedKo,
      targetWordCount: countTranscriptWords(formatted),
    });
  };

  const handleInsertSampleDialogue = () => {
    if (!activeItem) return;
    const sample = `W: Good morning, everyone. Welcome to our school library orientation.\nM: Thanks for having us! When is the library open during the week?\nW: We're open from 8:00 a.m. to 6:00 p.m., Monday through Friday.\nM: Great. Can we borrow up to five books at a time?\nW: Yes, and you can keep them for two weeks. Please remember to bring your student ID card.`;
    handleUpdateActive({
      skill: activeItem.skill || '학교 도서관 안내 대화',
      transcript: sample,
      targetWordCount: countTranscriptWords(sample),
    });
  };

  const handleGenerateAiScripts = async () => {
    if (OFFLINE && !localAiReady) {
      const msg = 'AI 엔진이 아직 설치되어 있지 않습니다. 위의 [AI 모델 받기]를 먼저 눌러 주세요.';
      setGenError(msg);
      onNotify('error', msg);
      return;
    }
    if (!OFFLINE && !apiKey.trim()) {
      const msg =
        'AI로 영어 대본을 생성하려면 우측 상단 [API 키 설정]에서 Gemini API 키를 먼저 입력해 주세요. (키가 없다면 [스크립트 직접 입력하기] 탭에서 바로 음원을 만들 수 있습니다)';
      setGenError(msg);
      onNotify('error', msg);
      onOpenApiKeyModal();
      return;
    }

    if (abortRef.current) abortRef.current.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    setGenerating(true);
    setGenError(null);
    setStatusMsg(
      OFFLINE
        ? '내장 AI를 준비하고 있습니다...'
        : 'AI가 원어민 구어체 영어 대본을 작성하고 있습니다...'
    );

    try {
      const topicParts: string[] = [];
      if (aiSelectedTopics.length > 0) {
        topicParts.push(`2022 개정 교육과정 [별표 1] 소재 범주: ${aiSelectedTopics.join(', ')}`);
      }
      if (aiSelectedSubtopic) {
        topicParts.push(`세부 소범주: ${aiSelectedSubtopic}`);
      }
      if (aiTopicPrompt.trim()) {
        topicParts.push(`구체적 상황/주제: ${aiTopicPrompt.trim()}`);
      }

      const created = await generateAudioScriptsOnly(
        apiKey,
        {
          count: aiCount,
          vocabLevelId: aiVocabLevel,
          textType: aiTextType,
          targetWordCount: aiWordCount,
          topicPrompt: topicParts.join(' / '),
        },
        (msg) => setStatusMsg(msg),
        ctrl.signal
      );

      // 기존에 내용이 비어 있는 초기 빈 대본만 있었다면 교체, 실제 대본/음원이 있으면 뒤에 누적
      const meaningfulExisting = items.filter(
        (it) =>
          it.transcript.trim().length > 0 ||
          Boolean(it.audioBlob) ||
          Boolean(it.audioIntroBlob) ||
          Boolean(it.audioChimeBlob)
      );
      const merged = renumber([...meaningfulExisting, ...created]);
      onChangeItems(merged);
      setActiveIdx(meaningfulExisting.length);
      setInputTab('manual');
      onNotify(
        'success',
        `영어 대본 ${created.length}개가 생성되었습니다! (총 ${merged.length}개 준비됨 · 바로 원어민 음성 생성으로 이동할 수 있습니다)`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'AI 대본 생성 중 오류가 발생했습니다.';
      setGenError(msg);
      onNotify('error', msg);
    } finally {
      if (abortRef.current === ctrl) abortRef.current = null;
      setGenerating(false);
      setStatusMsg('');
    }
  };

  const handleCancelAi = () => {
    abortRef.current?.abort();
  };

  const activeWords = activeItem ? countTranscriptWords(activeItem.transcript) : 0;
  const activeSpeakers = activeItem ? detectSpeakers(activeItem.transcript) : [];
  const activeDuration = activeItem
    ? estimateDurationSec(activeItem.transcript, 1.0)
    : 0;

  if (easyMode) {
    return (
      <EasyScriptWizard
        entry={entry}
        items={items}
        onChangeItems={onChangeItems}
        createEmptyItem={createEmptyAudioScriptItem}
        onNext={onNextToAudioStudio}
        onBack={onBackToModeSelect}
        onAdvanced={() => setEasyMode(false)}
        onNotify={onNotify}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* 상단 헤더 */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-700 uppercase tracking-wider mb-1">
              <Headphones className="w-4 h-4" />
              음원 생성 전용 · STEP 1 OF 2
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#09396A]">
              영어 듣기 대본(스크립트)을 준비하세요
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              보기·문항·채점기준 없이 <b>영어 대본만 입력하거나 AI로 생성</b>한 뒤 바로 원어민 MP3 음원을 만들 수 있습니다.
            </p>
          </div>
          {OFFLINE && (
            <button
              type="button"
              onClick={() => setEasyMode(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-[#09396A] bg-[#F4F8FD] border border-[#09396A]/20 hover:bg-[#e8f0fa] transition"
            >
              간편 화면으로
            </button>
          )}
          <button
            type="button"
            onClick={onBackToModeSelect}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            첫 선택으로
          </button>
        </div>

        {/* 2가지 방식 전환 탭: 스크립트 직접 입력 vs AI로 생성 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setInputTab('manual')}
            className={`text-left p-4 rounded-xl border-2 transition flex items-center gap-3 ${
              inputTab === 'manual'
                ? 'border-emerald-600 bg-emerald-50/50 shadow-xs'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                inputTab === 'manual'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              <PenLine className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-slate-900">
                스크립트 직접 입력하기
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                기존 영어 대본을 붙여넣고 화자(W:, M:)를 구분해 바로 음원 제작
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setInputTab('ai')}
            className={`text-left p-4 rounded-xl border-2 transition flex items-center gap-3 ${
              inputTab === 'ai'
                ? 'border-[#09396A] bg-[#F4F8FD] shadow-xs'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                inputTab === 'ai'
                  ? 'bg-[#09396A] text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-slate-900">
                AI로 대본만 생성하기
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {OFFLINE
                  ? '이 PC에 내장된 AI가 주제·분량에 맞는 영어 대본을 작성 (인터넷 사용 안 함)'
                  : '보기·문항 생성 없이 주제·분량에 맞는 원어민 영어 대본만 빠르게 작성'}
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* 탭 1: 스크립트 직접 입력 및 목록 관리 */}
      {inputTab === 'manual' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* 좌측: 준비된 대본 목록 */}
          <aside className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-800">
                대본 목록 ({items.length}개 · 음원 준비 가능 {readyScriptsCount}개)
              </span>
              <button
                type="button"
                onClick={handleAddBlank}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                대본 추가
              </button>
            </div>

            <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
              {items.map((it, idx) => {
                const isActive = idx === activeIdx;
                const wc = countTranscriptWords(it.transcript);
                const spks = detectSpeakers(it.transcript);
                return (
                  <div
                    key={it.id}
                    onClick={() => setActiveIdx(idx)}
                    className={`p-3 rounded-xl border cursor-pointer transition ${
                      isActive
                        ? 'bg-[#09396A] text-white border-[#09396A] shadow-xs'
                        : 'bg-slate-50/70 text-slate-800 border-slate-200 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold truncate">
                        {it.itemNo}번 · {it.skill || `듣기 대본 ${it.itemNo}`}
                      </span>
                      {it.audioBlob && (
                        <Volume2
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isActive ? 'text-emerald-300' : 'text-emerald-600'
                          }`}
                        />
                      )}
                    </div>
                    <div
                      className={`text-[10px] mt-1 flex items-center justify-between ${
                        isActive ? 'text-blue-200' : 'text-slate-500'
                      }`}
                    >
                      <span>
                        {wc}단어 · 화자 {spks.length ? spks.join(', ') : '미지정'}
                      </span>
                      <div
                        className="flex items-center gap-0.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMove(idx, -1)}
                          className="p-0.5 rounded hover:bg-black/10 disabled:opacity-30"
                          title="위로 이동"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === items.length - 1}
                          onClick={() => handleMove(idx, 1)}
                          className="p-0.5 rounded hover:bg-black/10 disabled:opacity-30"
                          title="아래로 이동"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(it.id)}
                          className="p-0.5 rounded hover:bg-black/10"
                          title="대본 복제"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(it.id)}
                          className="p-0.5 rounded hover:bg-rose-500/20 text-rose-400"
                          title="대본 삭제"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>

          {/* 우측: 선택된 대본 편집기 */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
            {activeItem ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                    <span className="px-2.5 py-1 rounded-lg bg-[#EAF2FB] text-[#09396A] text-xs font-extrabold shrink-0">
                      {activeItem.itemNo}번 대본
                    </span>
                    <input
                      type="text"
                      value={activeItem.skill}
                      onChange={(e) =>
                        handleUpdateActive({
                          skill: e.target.value,
                          taskDescription: e.target.value,
                        })
                      }
                      placeholder="대본 제목 (예: 학교 도서관 이용 안내)"
                      className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#357DC7]"
                    />
                  </div>
                  <div className="text-[11px] font-bold text-[#09396A]">
                    화자: {activeSpeakers.length ? activeSpeakers.join(', ') : '없음'} ·{' '}
                    {activeWords}단어 ({formatDuration(activeDuration)})
                  </div>
                </div>

                {/* 화자 빠른 삽입 바 */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-slate-500 mr-1">
                      화자 태그 삽입:
                    </span>
                    <button
                      type="button"
                      onClick={() => handleInsertLine('W: ')}
                      className="px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100 transition"
                    >
                      + W: (여자)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleInsertLine('M: ')}
                      className="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100 transition"
                    >
                      + M: (남자)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleInsertLine('N: ')}
                      className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200 transition"
                    >
                      + N: (안내)
                    </button>
                    {activeWords > 0 && (
                      <button
                        type="button"
                        onClick={handleFormatBySpeaker}
                        className="px-2.5 py-1 rounded-lg text-xs font-bold bg-[#EAF2FB] text-[#09396A] border border-[#357DC7]/30 hover:bg-blue-100 transition"
                        title="한 줄에 섞인 W:, M:, N: 대사를 성우별로 한 줄씩 자동 분리합니다"
                      >
                        성우별 줄구분 정리
                      </button>
                    )}
                  </div>

                  {activeWords === 0 && (
                    <button
                      type="button"
                      onClick={handleInsertSampleDialogue}
                      className="text-[11px] font-bold text-[#357DC7] hover:underline"
                    >
                      예시 대화 채워보기
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    영어 듣기 대본 (화자가 바뀌는 줄 앞에만 W:, M:, N:을 붙이세요 · 표기가 없는 줄은 직전 화자가 이어서 말합니다)
                  </label>
                  <textarea
                    rows={10}
                    value={activeItem.transcript}
                    onChange={(e) =>
                      handleUpdateActive({
                        transcript: e.target.value,
                        targetWordCount: countTranscriptWords(e.target.value),
                      })
                    }
                    onPaste={(e) => {
                      const merged = pasteWithReflow(e, (next) =>
                        handleUpdateActive({
                          transcript: next,
                          targetWordCount: countTranscriptWords(next),
                        })
                      );
                      if (merged) {
                        onNotify('info', '문장 중간에서 끊긴 줄을 화자별 문단으로 이어 붙였습니다.');
                      }
                    }}
                    placeholder={`예시:\nW: Hi, Minho. Are you ready for tomorrow's club festival?\nM: Almost! I just need to print out the poster for our booth.\nW: Let me help you with that after lunch.`}
                    className="w-full p-3.5 rounded-xl border border-slate-300 text-sm leading-relaxed font-serif text-slate-900 focus:border-[#357DC7] focus:ring-2 focus:ring-[#357DC7]/20 focus:outline-none resize-y"
                  />
                </div>

                {activeItem.koreanTranslation && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                    <div className="text-[11px] font-bold text-slate-600 mb-1">
                      참고용 우리말 해석 (음원 생성에는 포함되지 않음)
                    </div>
                    <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                      {activeItem.koreanTranslation}
                    </p>
                  </div>
                )}
              </>
            ) : (
              <div className="py-10 text-center space-y-3">
                <p className="text-sm font-bold text-slate-600">
                  아직 추가된 대본이 없습니다.
                </p>
                <button
                  type="button"
                  onClick={handleAddBlank}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  + 새 영어 대본 작성하기
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 탭 2: AI로 영어 대본만 빠르게 생성 */}
      {inputTab === 'ai' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#09396A] flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#357DC7]" />
                AI 영어 대본 전용 생성 (보기 · 문항 · 채점기준 생략)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                원어민 MP3 제작에 필요한 자연스러운 영어 대본과 화자(W:, M:) 구분만 빠르게 생성합니다. 생성된 대본은 기존 대본 목록에 누적됩니다.
              </p>
            </div>
          </div>

          {OFFLINE && <LocalAiPanel onReadyChange={setLocalAiReady} onNotify={onNotify} />}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 1) 대본 수 */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold text-slate-800">
                  ① 생성할 대본 개수
                </label>
                <span className="px-2.5 py-0.5 rounded-full bg-[#09396A] text-white text-xs font-extrabold">
                  {aiCount}개
                </span>
              </div>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setAiCount(n)}
                    className={`flex-1 py-2 rounded-lg text-xs font-bold border transition ${
                      aiCount === n
                        ? 'bg-[#09396A] text-white border-[#09396A]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {n}개
                  </button>
                ))}
              </div>
            </div>

            {/* 2) 목표 단어 수 */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold text-slate-800">
                  ② 대본 분량 (목표 단어 수)
                </label>
                <span className="text-xs font-bold text-[#357DC7]">
                  약 {aiWordCount}단어 (재생 약 {Math.round((aiWordCount / 140) * 60 + 5)}초)
                </span>
              </div>
              <div className="flex gap-1.5">
                {[75, 100, 120, 150].map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setAiWordCount(w)}
                    className={`flex-1 py-2 rounded-lg text-xs font-bold border transition ${
                      aiWordCount === w
                        ? 'bg-[#09396A] text-white border-[#09396A]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {w}단어
                  </button>
                ))}
              </div>
            </div>

            {/* 3) 담화/대화 유형 */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <label className="block text-xs font-extrabold text-slate-800">
                ③ 담화 / 대화 형식
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {TEXT_TYPES.map((tt) => (
                  <button
                    key={tt.id}
                    type="button"
                    onClick={() => setAiTextType(tt.id)}
                    className={`px-2.5 py-2 rounded-lg text-xs font-bold border text-left transition truncate ${
                      aiTextType === tt.id
                        ? 'bg-[#09396A] text-white border-[#09396A]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {tt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 4) 어휘·학년 수준 */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <label className="block text-xs font-extrabold text-slate-800">
                ④ 어휘 · 학년 수준
              </label>
              <div className="grid grid-cols-1 gap-1.5">
                {VOCAB_LEVELS.map((vl) => (
                  <button
                    key={vl.id}
                    type="button"
                    onClick={() => setAiVocabLevel(vl.id)}
                    className={`px-3 py-2 rounded-lg text-xs font-bold border text-left transition flex items-center justify-between ${
                      aiVocabLevel === vl.id
                        ? 'bg-[#EAF2FB] text-[#09396A] border-[#357DC7]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span className="truncate">{vl.shortLabel}</span>
                    <span className="text-[10px] opacity-75 shrink-0 ml-2">
                      {vl.cefr}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 5) 교육과정 소재([별표 1]) 선택 + 주제/상황 직접 입력 */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-extrabold text-slate-800 inline-flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-[#09396A]" />
                ⑤ 교육과정 소재 ([별표 1] 9대 범주) 및 주제·상황
              </label>
              <span className="text-[11px] text-slate-500">
                {aiSelectedTopics.length === 0
                  ? '자동 다양화 (권장)'
                  : `${aiSelectedTopics.length}개 소재 선택됨`}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setAiSelectedTopics([]);
                  setAiSelectedSubtopic('');
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                  aiSelectedTopics.length === 0
                    ? 'bg-[#09396A] text-white border-[#09396A]'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                ✨ 전체 자동 다양화
              </button>
              {TOPICS.map((tp) => {
                const selected = aiSelectedTopics.includes(tp.value);
                return (
                  <button
                    key={tp.value}
                    type="button"
                    title={tp.description}
                    onClick={() => {
                      setAiSelectedTopics((prev) => {
                        const next = prev.includes(tp.value)
                          ? prev.filter((v) => v !== tp.value)
                          : [...prev, tp.value];
                        if (next.length === 0) setAiSelectedSubtopic('');
                        return next;
                      });
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                      selected
                        ? 'bg-[#357DC7] text-white border-[#357DC7]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {tp.value}
                  </button>
                );
              })}
            </div>

            {matchingSubtopics.length > 0 && (
              <div className="pt-1 space-y-1.5">
                <span className="block text-[11px] font-bold text-slate-600">
                  세부 소범주 지정 (선택)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAiSelectedSubtopic('')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] border ${
                      !aiSelectedSubtopic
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
                      onClick={() => setAiSelectedSubtopic(sub.value)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] border ${
                        aiSelectedSubtopic === sub.value
                          ? 'bg-[#EAF2FB] text-[#09396A] border-[#357DC7] font-bold'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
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
              value={aiTopicPrompt}
              onChange={(e) => setAiTopicPrompt(e.target.value)}
              placeholder="직접 원하는 구체적 상황/주제가 있으면 입력 (예: 학교 축제 부스 안내, 도서관 이용 시간 변경 공지, 주말 봉사활동 약속)"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#357DC7]"
            />
          </div>

          {genError && !generating && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-800">
              <div className="flex items-start gap-2 flex-1">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span className="font-bold leading-relaxed">{genError}</span>
              </div>
              {!OFFLINE && /API 키|API_KEY|만료/i.test(genError) && (
                <button
                  type="button"
                  onClick={onOpenApiKeyModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-extrabold shrink-0"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  API 키 설정 열기
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="text-xs text-slate-600">
              {generating ? (
                <span className="inline-flex items-center gap-2 font-bold text-[#09396A]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#357DC7]" />
                  {statusMsg} (경과 {elapsedSec}초)
                </span>
              ) : (
                <span>
                  생성된 대본은 편집 탭에 자동 추가되며, 바로 원어민 음성(MP3)으로 합성할 수 있습니다.
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {generating && (
                <button
                  type="button"
                  onClick={handleCancelAi}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  생성 중지
                </button>
              )}
              <button
                type="button"
                disabled={generating}
                onClick={handleGenerateAiScripts}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-extrabold text-white bg-gradient-to-r from-[#09396A] to-[#357DC7] hover:opacity-95 shadow-sm transition disabled:opacity-60"
              >
                {generating ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                {generating
                  ? `AI 대본 생성 중... (${elapsedSec}초)`
                  : `✨ AI 영어 대본 ${aiCount}개 생성하기`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 하단 다음 단계(음성 스튜디오 이동) 바 */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="text-xs text-slate-600">
          <div className="font-extrabold text-slate-900">
            음원 제작 준비 완료 대본: <span className="text-emerald-700">{readyScriptsCount}개</span>{' '}
            <span className="font-normal text-slate-400">(전체 {items.length}개)</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            다음 단계에서 {OFFLINE ? '내장 음성' : 'Gemini 원어민 TTS 또는 브라우저 무료 TTS(Kokoro)'}로 개별·합본 MP3를 생성할 수 있습니다.
          </div>
        </div>

        <button
          type="button"
          disabled={readyScriptsCount === 0}
          onClick={onNextToAudioStudio}
          className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl text-sm font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 shadow-md transition disabled:opacity-45"
        >
          <Headphones className="w-4 h-4" />
          다음 단계: 원어민 음성(MP3) 생성하기 ({readyScriptsCount}개)
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
