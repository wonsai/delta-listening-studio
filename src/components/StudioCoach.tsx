import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, Check, Loader2, Sparkles, X } from 'lucide-react';

/**
 * 듣기 음성 스튜디오 도우미: 한 번에 한 가지만 묻고, 지금 설명하는 곳만 밝게 보여 줍니다.
 * 시작 안내 → (지문마다) 발문 안내 · 들려줄 횟수 · 문제 풀 시간 → 종료 안내 → 저장
 *
 * 화면의 해당 부분은 data-coach 속성으로 찾습니다. 실제 작업은 스튜디오가 넘겨준 함수로 합니다.
 */
export interface CoachItem {
  id: string;
  itemNo: number;
  hasAudio: boolean;
  hasPrompt: boolean;
  prompt: string;
  repeatCount: 1 | 2;
  gapAfterSec: number;
}

interface Props {
  items: CoachItem[];
  busy: boolean;
  progressText: string;
  hasIntro: boolean;
  hasOutro: boolean;
  defaultIntro: string;
  defaultOutro: string;
  onGenerateAll: () => void;
  onAddIntro: (script: string, includeChime: boolean) => Promise<boolean>;
  onAddOutro: (script: string) => Promise<boolean>;
  onAddPrompt: (itemId: string, prompt: string) => Promise<boolean>;
  onSetRepeat: (itemId: string, count: 1 | 2) => void;
  onSetPause: (itemId: string, sec: number) => void;
  onPreview: () => void;
  onSave: () => void;
  onClose: () => void;
}

type Step =
  | { kind: 'voice' }
  | { kind: 'intro' }
  | { kind: 'prompt' | 'repeat' | 'pause'; item: CoachItem }
  | { kind: 'outro' }
  | { kind: 'done' };

const PAUSE_CHOICES = [5, 10, 15, 20, 30];
const DEFAULT_PROMPT = '다음을 듣고, 물음에 답하시오.';

const primaryBtn =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-extrabold text-white bg-[#09396A] hover:bg-[#0b4a8a] disabled:opacity-50';
const ghostBtn =
  'inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-sm font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50';
const choiceBtn = (on: boolean) =>
  `px-4 py-2.5 rounded-xl text-sm font-extrabold border-2 ${
    on ? 'border-[#09396A] bg-[#EAF2FB] text-[#09396A]' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
  }`;

/** 지금 설명하는 곳만 밝게: 그 자리에 구멍을 내고 나머지를 어둡게 덮습니다. 클릭은 막지 않습니다. */
const Spotlight: React.FC<{ selector: string | null }> = ({ selector }) => {
  const [rect, setRect] = useState<{ top: number; left: number; width: number; height: number } | null>(null);

  useLayoutEffect(() => {
    if (!selector) {
      setRect(null);
      return;
    }
    let raf = 0;
    let scrolled = false;
    const tick = () => {
      // ' || '로 이은 후보 중 화면에 있는 첫 번째를 씁니다.
      const el = selector
        .split(' || ')
        .map((one) => document.querySelector<HTMLElement>(one))
        .find(Boolean);
      if (el) {
        if (!scrolled) {
          scrolled = true;
          el.scrollIntoView({ block: 'center', inline: 'center' });
        }
        const r = el.getBoundingClientRect();
        setRect((prev) =>
          prev && prev.top === r.top && prev.left === r.left && prev.width === r.width && prev.height === r.height
            ? prev
            : { top: r.top, left: r.left, width: r.width, height: r.height }
        );
      } else {
        setRect(null);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [selector]);

  if (!rect) return <div className="fixed inset-0 z-[70] bg-slate-950/45 pointer-events-none" aria-hidden />;
  const pad = 8;
  return (
    <div
      aria-hidden
      data-testid="coach-spotlight"
      className="fixed z-[70] rounded-2xl pointer-events-none"
      style={{
        top: rect.top - pad,
        left: rect.left - pad,
        width: rect.width + pad * 2,
        height: rect.height + pad * 2,
        // 안쪽 테두리(노란 띠) + 바깥 전체를 덮는 어두운 음영
        boxShadow: '0 0 0 4px #fbbf24, 0 0 0 200vmax rgba(2, 6, 23, 0.6)',
      }}
    />
  );
};

export const StudioCoach: React.FC<Props> = ({
  items,
  busy,
  progressText,
  hasIntro,
  hasOutro,
  defaultIntro,
  defaultOutro,
  onGenerateAll,
  onAddIntro,
  onAddOutro,
  onAddPrompt,
  onSetRepeat,
  onSetPause,
  onPreview,
  onSave,
  onClose,
}) => {
  const allReady = items.length > 0 && items.every((it) => it.hasAudio);
  // "남은 지문에도 똑같이"를 고르면 그 질문은 남은 지문에서 건너뜁니다.
  const [skipPrompt, setSkipPrompt] = useState(false);
  const [skipRepeat, setSkipRepeat] = useState(false);
  const [skipPause, setSkipPause] = useState(false);
  const [index, setIndex] = useState(0);
  const [working, setWorking] = useState(false);
  const [applyRest, setApplyRest] = useState(false);
  const [introText, setIntroText] = useState(defaultIntro);
  const [introChime, setIntroChime] = useState(true);
  const [outroText, setOutroText] = useState(defaultOutro);
  const [promptText, setPromptText] = useState('');
  const [pauseSec, setPauseSec] = useState(10);

  // 전체 순서. 음성이 아직 없으면 맨 앞에 "음성 만들기"가 들어갑니다.
  const [needVoice] = useState(!allReady);
  const steps = useMemo<Step[]>(() => {
    const list: Step[] = [];
    if (needVoice) list.push({ kind: 'voice' });
    list.push({ kind: 'intro' });
    for (const item of items) {
      list.push({ kind: 'prompt', item }, { kind: 'repeat', item }, { kind: 'pause', item });
    }
    list.push({ kind: 'outro' }, { kind: 'done' });
    return list;
  }, [items, needVoice]);

  const step = steps[Math.min(index, steps.length - 1)];
  const item = 'item' in step ? step.item : null;
  const itemIndex = item ? items.findIndex((it) => it.id === item.id) : -1;
  const restItems = item ? items.slice(itemIndex + 1) : [];

  const skipped = (s: Step) =>
    (s.kind === 'prompt' && skipPrompt) || (s.kind === 'repeat' && skipRepeat) || (s.kind === 'pause' && skipPause);
  const go = (dir: 1 | -1, overrides?: { prompt?: boolean; repeat?: boolean; pause?: boolean }) => {
    const isSkipped = (s: Step) =>
      (s.kind === 'prompt' && (overrides?.prompt ?? skipPrompt)) ||
      (s.kind === 'repeat' && (overrides?.repeat ?? skipRepeat)) ||
      (s.kind === 'pause' && (overrides?.pause ?? skipPause));
    let next = index + dir;
    while (next > 0 && next < steps.length - 1 && isSkipped(steps[next])) next += dir;
    setIndex(Math.max(0, Math.min(steps.length - 1, next)));
  };

  // 단계가 바뀔 때 그 단계의 입력 칸을 준비합니다.
  useEffect(() => {
    setApplyRest(false);
    if (step.kind === 'prompt') setPromptText(step.item.prompt || DEFAULT_PROMPT);
    if (step.kind === 'pause') setPauseSec(Math.round(step.item.gapAfterSec) || 10);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const selector =
    step.kind === 'voice'
      ? '[data-coach="generate-all"]'
      : step.kind === 'intro'
      ? hasIntro
        ? '[data-coach-kind="intro"]'
        : '[data-coach="intro-btn"]'
      : step.kind === 'outro'
      ? hasOutro
        ? '[data-coach-kind="outro"]'
        : '[data-coach="outro-btn"]'
      : step.kind === 'done'
      ? '[data-coach="save-mp3"]'
      : step.kind === 'prompt' && step.item.hasPrompt
      ? `[data-coach-clip="${step.item.id}::intro"]`
      : step.kind === 'pause'
      ? `[data-coach-gap="${step.item.id}"] || [data-coach-clip="${step.item.id}"]`
      : `[data-coach-clip="${item!.id}"]`;

  const run = async (job: () => Promise<boolean>) => {
    setWorking(true);
    try {
      if (await job()) go(1);
    } finally {
      setWorking(false);
    }
  };

  const locked = busy || working;
  const position = steps.filter((s) => !skipped(s)).indexOf(step) + 1;
  const total = steps.filter((s) => !skipped(s)).length;

  let title = '';
  let body: React.ReactNode = null;
  let actions: React.ReactNode = null;

  if (step.kind === 'voice') {
    title = '먼저 대본을 음성으로 바꿉니다';
    body = (
      <p>
        밝게 표시된 <b>[전체 문항 일괄 생성]</b>이 하는 일입니다. 아래 버튼을 누르면 도우미가 대신 눌러 드립니다. 대본 길이에 따라
        잠시 걸립니다.
      </p>
    );
    actions = allReady ? (
      <button type="button" className={primaryBtn} onClick={() => go(1)}>
        음성이 준비되었습니다 · 다음
        <ArrowRight className="w-4 h-4" />
      </button>
    ) : (
      <button type="button" className={primaryBtn} disabled={locked} onClick={onGenerateAll}>
        {locked ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
        {locked ? '음성을 만드는 중...' : '음성 만들기'}
      </button>
    );
  } else if (step.kind === 'intro') {
    title = '시작 안내';
    body = (
      <>
        <p>듣기 시험을 시작할 때 맨 처음에 나오는 안내 방송입니다. 아래 문장을 그대로 쓰거나 고쳐 주세요.</p>
        <textarea
          aria-label="시작 안내 문장"
          value={introText}
          onChange={(e) => setIntroText(e.target.value)}
          rows={3}
          className="w-full mt-2 px-3 py-2 rounded-xl border-2 border-slate-200 text-sm leading-relaxed focus:border-[#357DC7] outline-none"
        />
        <label className="flex items-center gap-2 mt-2 text-sm text-slate-700">
          <input type="checkbox" checked={introChime} onChange={(e) => setIntroChime(e.target.checked)} />
          안내 앞에 차임벨(딩동댕) 넣기
        </label>
        {hasIntro && <p className="mt-2 text-xs text-emerald-700 font-bold">이미 시작 안내가 있습니다. 다시 만들면 새 문장으로 바뀝니다.</p>}
      </>
    );
    actions = (
      <>
        <button
          type="button"
          className={primaryBtn}
          disabled={locked || !introText.trim()}
          onClick={() => void run(() => onAddIntro(introText.trim(), introChime))}
        >
          {locked ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          {hasIntro ? '이 문장으로 다시 만들기' : '시작 안내 넣기'}
        </button>
        <button type="button" className={ghostBtn} disabled={locked} onClick={() => go(1)}>
          {hasIntro ? '그대로 두고 다음' : '넣지 않고 다음'}
        </button>
      </>
    );
  } else if (step.kind === 'prompt') {
    title = `${step.item.itemNo}번 지문 · 발문 안내`;
    body = (
      <>
        <p>
          지문을 들려주기 전에 읽어 주는 문제 안내입니다. 앞에 <b>"{step.item.itemNo}번."</b>은 자동으로 붙습니다.
        </p>
        <textarea
          aria-label="발문 안내 문장"
          value={promptText}
          onChange={(e) => setPromptText(e.target.value)}
          rows={2}
          className="w-full mt-2 px-3 py-2 rounded-xl border-2 border-slate-200 text-sm leading-relaxed focus:border-[#357DC7] outline-none"
        />
        <p className="mt-1 text-xs text-slate-500">예: 대화를 듣고, 남자가 할 일로 가장 적절한 것을 고르시오.</p>
        {restItems.length > 0 && (
          <label className="flex items-center gap-2 mt-2 text-sm text-slate-700">
            <input type="checkbox" checked={applyRest} onChange={(e) => setApplyRest(e.target.checked)} />
            남은 지문은 발문 안내를 묻지 않기
          </label>
        )}
      </>
    );
    actions = (
      <>
        <button
          type="button"
          className={primaryBtn}
          disabled={locked || !promptText.trim()}
          onClick={() =>
            void (async () => {
              setWorking(true);
              try {
                if (!(await onAddPrompt(step.item.id, promptText.trim()))) return;
                if (applyRest) setSkipPrompt(true);
                go(1, { prompt: applyRest || skipPrompt });
              } finally {
                setWorking(false);
              }
            })()
          }
        >
          {locked ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          {step.item.hasPrompt ? '이 문장으로 다시 만들기' : '발문 안내 넣기'}
        </button>
        <button
          type="button"
          className={ghostBtn}
          disabled={locked}
          onClick={() => {
            if (applyRest) setSkipPrompt(true);
            go(1, { prompt: applyRest || skipPrompt });
          }}
        >
          {step.item.hasPrompt ? '그대로 두고 다음' : '넣지 않고 다음'}
        </button>
      </>
    );
  } else if (step.kind === 'repeat') {
    const choose = (count: 1 | 2) => {
      onSetRepeat(step.item.id, count);
      if (applyRest) {
        restItems.forEach((it) => onSetRepeat(it.id, count));
        setSkipRepeat(true);
      }
      go(1, { repeat: applyRest || skipRepeat });
    };
    title = `${step.item.itemNo}번 지문 · 몇 번 들려줄까요?`;
    body = (
      <>
        <p>밝게 표시된 것이 {step.item.itemNo}번 지문입니다. 두 번을 고르면 같은 지문을 잠깐 쉬었다가 한 번 더 들려줍니다.</p>
        <div className="flex gap-2 mt-3">
          <button type="button" className={choiceBtn(step.item.repeatCount === 1)} onClick={() => choose(1)}>
            한 번
          </button>
          <button type="button" className={choiceBtn(step.item.repeatCount === 2)} onClick={() => choose(2)}>
            두 번
          </button>
        </div>
        {restItems.length > 0 && (
          <label className="flex items-center gap-2 mt-3 text-sm text-slate-700">
            <input type="checkbox" checked={applyRest} onChange={(e) => setApplyRest(e.target.checked)} />
            남은 지문에도 똑같이 적용
          </label>
        )}
      </>
    );
  } else if (step.kind === 'pause') {
    const confirm = () => {
      const sec = Math.max(0, Math.min(180, Math.round(pauseSec || 0)));
      onSetPause(step.item.id, sec);
      if (applyRest) {
        restItems.forEach((it) => onSetPause(it.id, sec));
        setSkipPause(true);
      }
      go(1, { pause: applyRest || skipPause });
    };
    title = `${step.item.itemNo}번 지문 · 문제 풀 시간`;
    body = (
      <>
        <p>지문을 다 들려준 뒤, 학생들이 답을 고르도록 조용히 기다리는 시간입니다. 밝게 표시된 칸이 그 자리입니다.</p>
        <div className="flex flex-wrap items-center gap-2 mt-3">
          {PAUSE_CHOICES.map((sec) => (
            <button key={sec} type="button" className={choiceBtn(pauseSec === sec)} onClick={() => setPauseSec(sec)}>
              {sec}초
            </button>
          ))}
          <label className="inline-flex items-center gap-1.5 text-sm text-slate-700">
            직접 입력
            <input
              type="number"
              min={0}
              max={180}
              aria-label="문제 풀 시간(초)"
              value={pauseSec}
              onChange={(e) => setPauseSec(Number(e.target.value))}
              className="w-20 px-2 py-2 rounded-lg border-2 border-slate-200 text-sm text-center"
            />
            초
          </label>
        </div>
        {restItems.length > 0 && (
          <label className="flex items-center gap-2 mt-3 text-sm text-slate-700">
            <input type="checkbox" checked={applyRest} onChange={(e) => setApplyRest(e.target.checked)} />
            남은 지문에도 똑같이 적용
          </label>
        )}
      </>
    );
    actions = (
      <button type="button" className={primaryBtn} onClick={confirm}>
        <Check className="w-4 h-4" />
        {Math.max(0, Math.round(pauseSec || 0))}초로 정하기
      </button>
    );
  } else if (step.kind === 'outro') {
    title = '종료 안내';
    body = (
      <>
        <p>듣기 시험이 모두 끝났을 때 나오는 마지막 안내 방송입니다.</p>
        <textarea
          aria-label="종료 안내 문장"
          value={outroText}
          onChange={(e) => setOutroText(e.target.value)}
          rows={3}
          className="w-full mt-2 px-3 py-2 rounded-xl border-2 border-slate-200 text-sm leading-relaxed focus:border-[#357DC7] outline-none"
        />
        {hasOutro && <p className="mt-2 text-xs text-emerald-700 font-bold">이미 종료 안내가 있습니다. 다시 만들면 새 문장으로 바뀝니다.</p>}
      </>
    );
    actions = (
      <>
        <button
          type="button"
          className={primaryBtn}
          disabled={locked || !outroText.trim()}
          onClick={() => void run(() => onAddOutro(outroText.trim()))}
        >
          {locked ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          {hasOutro ? '이 문장으로 다시 만들기' : '종료 안내 넣기'}
        </button>
        <button type="button" className={ghostBtn} disabled={locked} onClick={() => go(1)}>
          {hasOutro ? '그대로 두고 다음' : '넣지 않고 다음'}
        </button>
      </>
    );
  } else {
    title = '다 되었습니다';
    body = (
      <p>
        처음부터 끝까지 들어 본 뒤, 밝게 표시된 <b>[타임라인 합본 MP3 저장]</b>으로 저장하세요. 고치고 싶은 곳은 도우미를 닫고 직접
        눌러 바꿀 수 있습니다.
      </p>
    );
    actions = (
      <>
        <button type="button" className={ghostBtn} onClick={onPreview}>
          전체 미리듣기
        </button>
        <button type="button" className={primaryBtn} disabled={locked} onClick={onSave}>
          MP3로 저장
        </button>
        <button type="button" className={ghostBtn} onClick={onClose}>
          도우미 닫기
        </button>
      </>
    );
  }

  // 상위 영역의 변형(transform)에 영향을 받지 않도록 화면 최상위(body)에 그립니다.
  return createPortal(
    <>
      <Spotlight selector={selector} />
      <div
        role="dialog"
        aria-label="스튜디오 도우미"
        className="fixed z-[71] left-1/2 -translate-x-1/2 bottom-5 w-[min(620px,calc(100vw-32px))] bg-white rounded-2xl shadow-2xl border-2 border-amber-400 p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-extrabold text-amber-700">
              도우미 · {position} / {total}
            </div>
            <h3 className="text-lg font-extrabold text-[#09396A] mt-0.5">{title}</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="도우미 닫기" className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="mt-2 text-sm text-slate-700 leading-relaxed">{body}</div>
        {locked && progressText && (
          <div className="mt-2 text-xs text-slate-500" aria-live="polite">
            {progressText}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 mt-4">
          {index > 0 && (
            <button type="button" className={ghostBtn} disabled={locked} onClick={() => go(-1)}>
              <ArrowLeft className="w-4 h-4" />
              이전
            </button>
          )}
          <div className="flex flex-wrap items-center gap-2 ml-auto">{actions}</div>
        </div>
      </div>
    </>,
    document.body
  );
};
