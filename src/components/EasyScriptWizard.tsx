import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Loader2, Pencil, Plus, Sparkles, Square, Trash2 } from 'lucide-react';
import { ListeningItem, VocabLevelId } from '../types/assessment';
import { TEXT_TYPES, VOCAB_LEVELS } from '../data/taxonomy';
import { generateAudioScriptsOnly } from '../services/geminiService';
import {
  countTranscriptWords,
  detectSpeakers,
  estimateDurationSec,
  formatDuration,
  formatTranscriptBySpeaker,
  pasteWithReflow,
} from '../services/wordUtils';
import { LocalAiPanel } from './LocalAiPanel';

/**
 * 오프라인 버전의 간편 화면: 대본 준비를 한 번에 한 가지만 묻는 단계로 나눕니다.
 * (시작 화면에서 모드 선택) → 직접 입력 또는 AI 생성 → 확인 → 음성 만들기
 * 모든 기능을 한 화면에서 쓰려면 [고급 화면]으로 바꿀 수 있습니다.
 */
interface Props {
  /** 시작 화면에서 고른 모드: AI가 대본 작성 / 가진 대본 붙여넣기 */
  entry: 'ai' | 'paste';
  items: ListeningItem[];
  onChangeItems: (next: ListeningItem[]) => void;
  createEmptyItem: (itemNo: number) => ListeningItem;
  onNext: () => void;
  onBack: () => void;
  onAdvanced: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

type Screen = 'paste' | 'ai' | 'review';

const SAMPLE = `W: Hi, Minho. Are you ready for tomorrow's club festival?
M: Almost! I just need to print out the poster for our booth.
W: Let me help you with that after lunch.
M: Thanks, Sora. Let's meet in the art room at one.`;

const TOPIC_EXAMPLES = ['학교 축제 부스 준비', '도서관 이용 안내 방송', '주말 봉사활동 계획', '분실물을 찾는 전화', '동아리 신입 부원 모집'];

const LENGTHS = [
  { words: 80, label: '짧게', hint: '약 30초' },
  { words: 110, label: '보통', hint: '약 45초' },
  { words: 150, label: '길게', hint: '약 1분' },
];

/** AI에게 맡길 대본 하나의 주문서 */
interface ScriptPlan {
  textType: string;
  topic: string;
  words: number;
  /** 이 대본의 질문 화면을 한 번이라도 열었는지 */
  seen?: boolean;
}
const EMPTY_PLAN: ScriptPlan = { textType: '대화문', topic: '', words: 110 };
const MAX_COUNT = 20;

const hasText = (it: ListeningItem) => /[A-Za-z]/.test(it.transcript);
const renumber = (list: ListeningItem[]) => list.map((it, idx) => ({ ...it, itemNo: idx + 1 }));

const card = 'bg-white rounded-2xl border border-slate-200 shadow-xs p-6 sm:p-8';
const primaryBtn =
  'inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-base font-extrabold text-white bg-[#09396A] hover:bg-[#0b4a8a] disabled:opacity-40 disabled:cursor-not-allowed transition';
const ghostBtn =
  'inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition';
const chip = (on: boolean) =>
  `px-4 py-2.5 rounded-xl border-2 text-sm font-bold transition ${
    on ? 'border-[#09396A] bg-[#F4F8FD] text-[#09396A]' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
  }`;

export const EasyScriptWizard: React.FC<Props> = ({ entry, items, onChangeItems, createEmptyItem, onNext, onBack, onAdvanced, onNotify }) => {
  const scripts = items.filter(hasText);
  const [screen, setScreen] = useState<Screen>(entry === 'ai' ? 'ai' : scripts.length > 0 ? 'review' : 'paste');

  // 직접 입력
  const [editId, setEditId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');

  // AI 생성
  // 순서: ① 학년(수준) → ② 대본 개수 → ③ 대본마다 형식·내용·길이 → ④ 확인 후 만들기
  // aiStep 1 = 학년, 2 = 개수, 3..(2+count) = 대본별 질문, 3+count = 확인
  const [aiStep, setAiStep] = useState(1);
  const [level, setLevel] = useState<VocabLevelId>('high1_common');
  const [count, setCount] = useState(1);
  const [plans, setPlans] = useState<ScriptPlan[]>([{ ...EMPTY_PLAN }]);
  const lastStep = 3 + count;
  const planIndex = aiStep - 3;
  const plan = planIndex >= 0 && planIndex < count ? plans[planIndex] : null;
  const setPlan = (patch: Partial<ScriptPlan>) =>
    setPlans((prev) => prev.map((one, idx) => (idx === planIndex ? { ...one, ...patch } : one)));
  // 다음 대본으로 처음 넘어갈 때, 방금 고른 형식과 길이를 이어받게 합니다.
  const nextAiStep = () => {
    if (plan) {
      const current = plan;
      setPlans((prev) =>
        prev.map((one, idx) =>
          idx === planIndex
            ? { ...one, seen: true }
            : idx === planIndex + 1 && !one.seen
            ? { ...one, textType: current.textType, words: current.words }
            : one
        )
      );
    }
    setAiStep(aiStep + 1);
  };
  // 개수를 바꾸면 이미 적은 내용은 남기고, 새 칸은 앞 대본의 형식·길이를 이어받습니다.
  const changeCount = (n: number) => {
    const next = Math.max(1, Math.min(MAX_COUNT, Math.round(n) || 1));
    setCount(next);
    setPlans((prev) => {
      const list = prev.slice(0, next);
      while (list.length < next) {
        const before = list[list.length - 1] ?? EMPTY_PLAN;
        list.push({ textType: before.textType, words: before.words, topic: '' });
      }
      return list;
    });
  };
  const [aiReady, setAiReady] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const openPaste = (item?: ListeningItem) => {
    setEditId(item?.id ?? null);
    setTitle(item ? item.skill : '');
    setText(item ? item.transcript : '');
    setScreen('paste');
  };

  const savePaste = () => {
    const transcript = text.trim();
    if (!/[A-Za-z]/.test(transcript)) return;
    const patch = { transcript, targetWordCount: countTranscriptWords(transcript) };
    if (editId) {
      onChangeItems(
        items.map((it) =>
          it.id === editId
            ? // 대본이 바뀌면 이전에 만든 음성은 맞지 않으므로 지웁니다.
              {
                ...it,
                ...patch,
                skill: title.trim() || it.skill,
                taskDescription: title.trim() || it.taskDescription,
                ...(it.transcript !== transcript
                  ? { audioUrl: undefined, audioBlob: undefined, audioChimeBlob: undefined, audioIntroBlob: undefined, audioMainBlob: undefined }
                  : {}),
              }
            : it
        )
      );
    } else {
      const base = createEmptyItem(scripts.length + 1);
      const name = title.trim() || `듣기 대본 ${scripts.length + 1}`;
      onChangeItems(renumber([...scripts, { ...base, ...patch, skill: name, taskDescription: name }]));
    }
    setScreen('review');
  };

  const remove = (id: string) => {
    const target = items.find((it) => it.id === id);
    if (target?.audioUrl) URL.revokeObjectURL(target.audioUrl);
    const next = renumber(scripts.filter((it) => it.id !== id));
    onChangeItems(next);
    if (next.length === 0) setScreen(entry);
  };

  const generate = async () => {
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setGenerating(true);
    setError(null);
    setStatus('내장 AI를 준비하고 있습니다...');
    const created: ListeningItem[] = [];
    try {
      for (let i = 0; i < count; i++) {
        const one = plans[i];
        const made = await generateAudioScriptsOnly(
          '',
          {
            count: 1,
            vocabLevelId: level,
            textType: one.textType,
            targetWordCount: one.words,
            topicPrompt: one.topic.trim() ? `구체적 상황/주제: ${one.topic.trim()}` : '',
          },
          (msg) => setStatus(count > 1 ? `대본 ${i + 1} / ${count} · ${msg}` : msg),
          ctrl.signal
        );
        created.push(...made);
        // 하나가 끝날 때마다 바로 목록에 넣어, 도중에 멈춰도 만든 대본은 남습니다.
        onChangeItems(renumber([...scripts, ...created]));
      }
      onNotify('success', `영어 대본 ${created.length}개를 만들었습니다. 내용을 확인해 주세요.`);
      setAiStep(1);
      setPlans((prev) => prev.map((one) => ({ ...one, topic: '' })));
      setScreen('review');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI 대본 생성 중 오류가 발생했습니다.';
      if (!ctrl.signal.aborted) setError(created.length > 0 ? `${created.length}개까지 만들고 멈췄습니다. ${msg}` : msg);
      // 일부라도 만들었으면 확인 화면에서 볼 수 있게 합니다.
      if (created.length > 0) {
        setAiStep(1);
        setScreen('review');
        onNotify('info', `대본 ${created.length}개는 만들어졌습니다. 나머지는 [AI로 대본 추가]로 다시 만들 수 있습니다.`);
      }
    } finally {
      if (abortRef.current === ctrl) abortRef.current = null;
      setGenerating(false);
      setStatus('');
    }
  };

  const pasteWords = countTranscriptWords(text);
  const pasteSpeakers = detectSpeakers(text);
  const insert = (prefix: string) => setText((cur) => `${cur}${cur.trim().length === 0 || cur.endsWith('\n') ? '' : '\n'}${prefix}`);

  const header = (step: string, heading: string, sub?: string) => (
    <div className="mb-6">
      <div className="text-xs font-extrabold text-emerald-700 tracking-wider mb-1.5">{step}</div>
      <h1 className="text-2xl font-extrabold text-[#09396A]">{heading}</h1>
      {sub && <p className="text-sm text-slate-600 mt-1.5">{sub}</p>}
    </div>
  );

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {screen === 'paste' && (
        <div className={card}>
          {header(
            '1단계 · 대본 준비',
            editId ? '대본을 고쳐 주세요' : '영어 대본을 붙여 넣어 주세요',
            '말하는 사람이 바뀌는 줄 앞에 W:(여자), M:(남자), N:(안내)를 붙이면 목소리가 나뉩니다.'
          )}
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className="text-sm font-bold text-slate-600">줄 머리 넣기</span>
            <button type="button" onClick={() => insert('W: ')} className="px-3 py-1.5 rounded-lg text-sm font-bold border border-rose-200 bg-rose-50 text-rose-700">+ W: 여자</button>
            <button type="button" onClick={() => insert('M: ')} className="px-3 py-1.5 rounded-lg text-sm font-bold border border-blue-200 bg-blue-50 text-blue-700">+ M: 남자</button>
            <button type="button" onClick={() => insert('N: ')} className="px-3 py-1.5 rounded-lg text-sm font-bold border border-slate-200 bg-slate-50 text-slate-700">+ N: 안내</button>
            {!text.trim() && (
              <button type="button" onClick={() => setText(SAMPLE)} className="ml-auto text-sm font-bold text-[#357DC7] hover:underline">
                예시로 연습해 보기
              </button>
            )}
          </div>
          <textarea
            aria-label="영어 대본"
            rows={8}
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            onPaste={(e) => {
              if (pasteWithReflow(e, setText)) onNotify('info', '문장 중간에서 끊긴 줄을 화자별 문단으로 이어 붙였습니다.');
            }}
            placeholder={`예시:\n${SAMPLE}`}
            className="w-full p-4 rounded-xl border border-slate-300 text-base leading-relaxed font-serif text-slate-900 focus:border-[#357DC7] focus:ring-2 focus:ring-[#357DC7]/20 outline-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-sm text-slate-600">
            <span>
              {pasteWords > 0
                ? `${pasteWords}단어 · ${formatDuration(estimateDurationSec(text, 1.0))} · ${pasteSpeakers.length > 0 ? `화자 ${pasteSpeakers.join(', ')}` : '화자 표시 없음(한 목소리로 읽음)'}`
                : '대본을 넣으면 분량이 표시됩니다.'}
            </span>
            {text.trim() && (
              <button type="button" onClick={() => setText(formatTranscriptBySpeaker(text))} className="font-bold text-[#357DC7] hover:underline">
                화자별로 줄 정리
              </button>
            )}
          </div>
          <label className="block mt-5 text-sm font-bold text-slate-700">
            대본 이름 (선택)
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: 1번 축제 준비 대화"
              className="mt-1.5 w-full px-4 py-2.5 rounded-xl border border-slate-300 text-base font-normal outline-none focus:border-[#357DC7]"
            />
          </label>
          <div className="flex justify-between mt-6">
            <button type="button" onClick={() => (scripts.length > 0 ? setScreen('review') : onBack())} className={ghostBtn}>
              <ArrowLeft className="w-4 h-4" />
              이전
            </button>
            <button type="button" onClick={savePaste} disabled={!/[A-Za-z]/.test(text)} className={primaryBtn}>
              <Check className="w-5 h-5" />
              이 대본 저장
            </button>
          </div>
        </div>
      )}

      {screen === 'ai' && (
        <div className={card}>
          {generating ? (
            <div className="text-center py-8">
              <Loader2 className="w-10 h-10 text-[#09396A] animate-spin mx-auto mb-4" />
              <h1 className="text-xl font-extrabold text-[#09396A]">AI가 대본을 쓰고 있습니다</h1>
              <p className="text-sm text-slate-600 mt-2 min-h-[2.5rem]">{status}</p>
              <p className="text-sm text-slate-500 mt-1">대본 1개에 1~3분쯤 걸립니다. 인터넷은 쓰지 않습니다.</p>
              <button type="button" onClick={() => abortRef.current?.abort()} className={`${ghostBtn} mt-5`}>
                <Square className="w-4 h-4" />
                그만두기
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-1.5 mb-5" aria-label={`${lastStep}단계 중 ${aiStep}단계`}>
                {Array.from({ length: lastStep }, (_, k) => k + 1).map((n) => (
                  <div key={n} className={`h-1.5 flex-1 rounded-full ${n <= aiStep ? 'bg-[#09396A]' : 'bg-slate-200'}`} />
                ))}
              </div>

              {aiStep === 1 && (
                <>
                  {header('AI 대본 · 먼저', '몇 학년 수준으로 만들까요?', '고른 수준에 맞는 낱말과 문장으로 씁니다. 모든 대본에 똑같이 적용됩니다.')}
                  <div className="grid grid-cols-1 gap-2.5" role="radiogroup" aria-label="학생 수준">
                    {VOCAB_LEVELS.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        role="radio"
                        aria-checked={level === v.id}
                        onClick={() => setLevel(v.id)}
                        className={`${chip(level === v.id)} text-left`}
                      >
                        {v.shortLabel}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {aiStep === 2 && (
                <>
                  {header('AI 대본 · 개수', '대본을 몇 개 만들까요?', '다음 화면부터 대본마다 형식과 내용, 길이를 하나씩 정합니다.')}
                  <div className="flex flex-wrap items-center gap-2.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} type="button" onClick={() => changeCount(n)} className={`${chip(count === n)} w-14`}>
                        {n}
                      </button>
                    ))}
                    <label className="inline-flex items-center gap-2 text-sm font-bold text-slate-700 ml-2">
                      직접 입력
                      <input
                        type="number"
                        min={1}
                        max={MAX_COUNT}
                        aria-label="대본 개수"
                        value={count}
                        onChange={(e) => changeCount(Number(e.target.value))}
                        className="w-20 px-3 py-2.5 rounded-xl border-2 border-slate-200 text-base text-center font-normal outline-none focus:border-[#357DC7]"
                      />
                      개
                    </label>
                  </div>
                  <p className="text-sm text-slate-500 mt-4">
                    대본 1개에 1~3분쯤 걸립니다. {count}개면 약 {count}~{count * 3}분입니다. (최대 {MAX_COUNT}개)
                  </p>
                </>
              )}

              {plan && (
                <>
                  {header(
                    `AI 대본 · ${planIndex + 1}번째 대본 (전체 ${count}개)`,
                    `${planIndex + 1}번 대본은 어떻게 만들까요?`,
                    planIndex > 0 ? '형식과 길이는 앞 대본과 같게 채워 두었습니다. 바꿀 것만 바꾸세요.' : undefined
                  )}
                  <div className="text-sm font-bold text-slate-700 mb-2">형식</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5" role="radiogroup" aria-label="대본 형식">
                    {TEXT_TYPES.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        role="radio"
                        aria-checked={plan.textType === t.id}
                        onClick={() => setPlan({ textType: t.id })}
                        className={`${chip(plan.textType === t.id)} text-left`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <div className="text-sm font-bold text-slate-700 mt-6 mb-2">내용 (주제나 상황)</div>
                  <textarea
                    aria-label="주제 또는 상황"
                    rows={2}
                    value={plan.topic}
                    onChange={(e) => setPlan({ topic: e.target.value })}
                    placeholder="예: 학교 축제에서 떡볶이 부스를 준비하는 두 학생"
                    className="w-full p-4 rounded-xl border border-slate-300 text-base outline-none focus:border-[#357DC7] focus:ring-2 focus:ring-[#357DC7]/20"
                  />
                  <div className="flex flex-wrap gap-2 mt-2">
                    {TOPIC_EXAMPLES.map((t) => (
                      <button key={t} type="button" onClick={() => setPlan({ topic: t })} className="px-3 py-1.5 rounded-full text-sm border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100">
                        {t}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-slate-500 mt-2">비워 두면 AI가 학교생활 주제 중에서 고릅니다.</p>
                  <div className="text-sm font-bold text-slate-700 mt-6 mb-2">길이</div>
                  <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="대본 길이">
                    {LENGTHS.map((l) => (
                      <button
                        key={l.words}
                        type="button"
                        role="radio"
                        aria-checked={plan.words === l.words}
                        onClick={() => setPlan({ words: l.words })}
                        className={chip(plan.words === l.words)}
                      >
                        {l.label}
                        <span className="block text-xs font-normal text-slate-500 mt-0.5">
                          {l.words}단어 · {l.hint}
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              )}

              {aiStep === lastStep && (
                <>
                  {header('AI 대본 · 확인', `이대로 대본 ${count}개를 만들까요?`, '고칠 대본이 있으면 [고치기]를 눌러 주세요.')}
                  <div className="text-sm text-slate-700 mb-3">
                    수준: <b>{VOCAB_LEVELS.find((v) => v.id === level)?.shortLabel}</b>
                  </div>
                  <ol className="space-y-2" aria-label="만들 대본 목록">
                    {plans.slice(0, count).map((one, idx) => (
                      <li key={idx} className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/60">
                        <span className="flex-none w-7 h-7 rounded-full bg-[#09396A] text-white text-sm font-extrabold flex items-center justify-center">
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1 text-sm">
                          <div className="font-extrabold text-slate-900">
                            {TEXT_TYPES.find((t) => t.id === one.textType)?.label} · {LENGTHS.find((l) => l.words === one.words)?.label}({one.words}단어)
                          </div>
                          <div className="text-slate-600 mt-0.5 break-words">{one.topic.trim() || 'AI가 주제를 고릅니다'}</div>
                        </div>
                        <button type="button" onClick={() => setAiStep(3 + idx)} className="flex-none text-sm font-bold text-[#09396A] underline">
                          고치기
                        </button>
                      </li>
                    ))}
                  </ol>
                  <p className="text-sm text-slate-500 mt-4">예상 시간: 약 {count}~{count * 3}분 (PC 성능에 따라 다릅니다)</p>
                  <div className="mt-4">
                    <LocalAiPanel onReadyChange={setAiReady} onNotify={onNotify} />
                  </div>
                </>
              )}

              {error && <div className="mt-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">{error}</div>}

              <div className="flex justify-between mt-6">
                <button
                  type="button"
                  onClick={() => (aiStep > 1 ? setAiStep(aiStep - 1) : scripts.length > 0 ? setScreen('review') : onBack())}
                  className={ghostBtn}
                >
                  <ArrowLeft className="w-4 h-4" />
                  이전
                </button>
                {aiStep < lastStep ? (
                  <button type="button" onClick={nextAiStep} className={primaryBtn}>
                    다음
                    <ArrowRight className="w-5 h-5" />
                  </button>
                ) : (
                  <button type="button" onClick={() => void generate()} disabled={!aiReady} className={primaryBtn}>
                    <Sparkles className="w-5 h-5" />
                    대본 {count}개 만들기
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {screen === 'review' && (
        <div className={card}>
          {header('1단계 · 대본 확인', `대본 ${scripts.length}개가 준비되었습니다`, '내용을 확인하고, 괜찮으면 아래의 [다음: 음성 만들기]를 눌러 주세요.')}
          <ol className="space-y-3">
            {scripts.map((it) => (
              <li key={it.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/60">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-base font-extrabold text-slate-900 truncate">
                      {it.itemNo}. {it.skill}
                    </div>
                    <div className="text-sm text-slate-500 mt-0.5">
                      {countTranscriptWords(it.transcript)}단어 · {formatDuration(estimateDurationSec(it.transcript, 1.0))}
                    </div>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <button type="button" onClick={() => openPaste(it)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-bold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100">
                      <Pencil className="w-3.5 h-3.5" />
                      고치기
                    </button>
                    <button type="button" onClick={() => remove(it.id)} aria-label={`${it.itemNo}번 대본 삭제`} className="inline-flex items-center px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-rose-600 hover:bg-rose-50">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed font-serif text-slate-800 whitespace-pre-line line-clamp-4">{it.transcript}</p>
                {it.koreanTranslation && (
                  <details className="mt-2">
                    <summary className="text-sm font-bold text-[#357DC7] cursor-pointer">우리말 해석 보기</summary>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-700 whitespace-pre-line">{it.koreanTranslation}</p>
                  </details>
                )}
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2 mt-4">
            <button type="button" onClick={() => openPaste()} className={ghostBtn}>
              <Plus className="w-4 h-4" />
              대본 직접 추가
            </button>
            <button type="button" onClick={() => setScreen('ai')} className={ghostBtn}>
              <Sparkles className="w-4 h-4" />
              AI로 대본 추가
            </button>
          </div>
          <div className="flex justify-between mt-6 pt-5 border-t border-slate-100">
            <button type="button" onClick={onBack} className={ghostBtn}>
              <ArrowLeft className="w-4 h-4" />
              첫 화면
            </button>
            <button type="button" onClick={onNext} disabled={scripts.length === 0} className={primaryBtn}>
              다음: 음성 만들기
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {!generating && (
        <div className="text-center">
          <button type="button" onClick={onAdvanced} className="text-sm text-slate-500 hover:text-slate-700 underline">
            모든 기능을 한 화면에서 쓰기 (고급 화면)
          </button>
        </div>
      )}
    </div>
  );
};
