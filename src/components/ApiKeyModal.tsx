import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardPaste,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Loader2,
  MousePointerClick,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  GEMINI_MODEL_OPTIONS,
  getSavedModelPreference,
  saveModelPreference,
  testGeminiApiKey,
} from '../services/geminiService';

interface ApiKeyModalProps {
  isOpen: boolean;
  apiKey: string;
  onClose: () => void;
  onSaveApiKey: (key: string) => void;
}

type ModalTab = 'tutorial' | 'settings';
type TutorialStep = 1 | 2 | 3 | 4;

const TUTORIAL_STEPS: Array<{ step: TutorialStep; shortLabel: string; title: string }> = [
  { step: 1, shortLabel: '개념 이해', title: 'API 키가 무엇인가요?' },
  { step: 2, shortLabel: '구글 접속', title: 'Google AI Studio 접속 및 로그인' },
  { step: 3, shortLabel: '키 발급·복사', title: 'API 키 만들고 복사하기' },
  { step: 4, shortLabel: '입력·연결', title: '복사한 키 붙여넣기 및 연결 확인' },
];

export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
  isOpen,
  apiKey,
  onClose,
  onSaveApiKey,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>(apiKey ? 'settings' : 'tutorial');
  const [tutorialStep, setTutorialStep] = useState<TutorialStep>(1);
  const [draftKey, setDraftKey] = useState(apiKey);
  const [draftModel, setDraftModel] = useState<string>(() => getSavedModelPreference());
  const [showKeyText, setShowKeyText] = useState(false);
  const [showAdvancedModel, setShowAdvancedModel] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDraftKey(apiKey);
    setDraftModel(getSavedModelPreference());
    setTestResult(null);
    setPasteNotice(null);
    setShowKeyText(false);
    setShowAdvancedModel(false);
    // API 키가 미설정된 사용자는 자동으로 초보자 튜토리얼 1단계부터 안내
    if (!apiKey.trim()) {
      setActiveTab('tutorial');
      setTutorialStep(1);
    } else {
      setActiveTab('settings');
    }
  }, [isOpen, apiKey]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const trimmedDraft = draftKey.trim();
  const looksInvalidPrefix = trimmedDraft.length >= 6 && !trimmedDraft.startsWith('AIza');

  const handleTestKey = async () => {
    if (!trimmedDraft) return;
    setTesting(true);
    setTestResult(null);
    const res = await testGeminiApiKey(trimmedDraft, draftModel);
    setTestResult(res);
    setTesting(false);
  };

  const handleSaveKey = () => {
    saveModelPreference(draftModel);
    onSaveApiKey(trimmedDraft);
    onClose();
  };

  const handlePasteFromClipboard = async () => {
    setPasteNotice(null);
    try {
      if (!navigator.clipboard?.readText) {
        setPasteNotice('브라우저 보안 정책으로 자동 붙여넣기가 제한됩니다. 입력칸을 클릭한 뒤 Ctrl+V로 붙여넣어 주세요.');
        return;
      }
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        setPasteNotice('클립보드가 비어 있습니다. Google AI Studio에서 키를 먼저 복사해 주세요.');
        return;
      }
      setDraftKey(text);
      setTestResult(null);
      setPasteNotice('클립보드에서 붙여넣었습니다! 아래 [연결 테스트]를 눌러 확인해 보세요.');
    } catch {
      setPasteNotice('자동 붙여넣기 권한이 거부되었습니다. 입력칸에 마우스를 두고 Ctrl+V를 눌러 주세요.');
    }
  };

  const renderKeyInputAndTestBlock = (compactModelToggle: boolean) => (
    <div className="space-y-3.5">
      <div>
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <label className="block text-xs font-bold text-slate-700">
            Google AI Studio API 키 입력
          </label>
          <button
            type="button"
            onClick={handlePasteFromClipboard}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-[#09396A] bg-[#EAF2FB] hover:bg-[#dbeafe] transition"
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
            클립보드 붙여넣기
          </button>
        </div>

        <div className="relative">
          <input
            type={showKeyText ? 'text' : 'password'}
            value={draftKey}
            onChange={(e) => {
              setDraftKey(e.target.value);
              setTestResult(null);
              setPasteNotice(null);
            }}
            placeholder="AIzaSy... 로 시작하는 API 키를 붙여넣으세요 (Ctrl+V)"
            className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#357DC7] font-mono bg-white"
          />
          <button
            type="button"
            onClick={() => setShowKeyText((prev) => !prev)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded-md"
            title={showKeyText ? '키 숨기기' : '입력한 키 확인하기'}
          >
            {showKeyText ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>

        {pasteNotice && (
          <p className="mt-1.5 text-[11px] font-semibold text-[#357DC7]">{pasteNotice}</p>
        )}

        {looksInvalidPrefix && (
          <div className="mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 flex items-start gap-2">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
            <span>
              Google AI Studio API 키는 보통 <code className="font-mono font-bold">AIza</code>로 시작합니다.
              복사 과정에서 다른 글자나 공백이 섞이지 않았는지 확인해 주세요.
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <a
          href="https://aistudio.google.com/app/apikey"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-xs text-[#357DC7] font-semibold hover:underline"
        >
          Google AI Studio 열기
          <ExternalLink className="w-3 h-3" />
        </a>

        <button
          type="button"
          onClick={handleTestKey}
          disabled={testing || !trimmedDraft}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold border border-slate-200 disabled:opacity-50 transition"
        >
          {testing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#357DC7]" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5 text-[#357DC7]" />
          )}
          {testing ? '연결 확인 중...' : '연결 테스트'}
        </button>
      </div>

      {testResult && (
        <div
          className={`p-3 rounded-xl text-xs flex items-start gap-2 ${
            testResult.ok
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-rose-50 text-rose-800 border border-rose-200'
          }`}
        >
          {testResult.ok ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          )}
          <div className="space-y-1">
            <div className="font-bold">
              {testResult.ok ? '정상적으로 연결되었습니다!' : '연결에 실패했습니다.'}
            </div>
            <div>{testResult.message}</div>
            {!testResult.ok && (
              <ul className="list-disc pl-4 pt-1 space-y-0.5 text-[11px] text-rose-700">
                <li>키 전체가 빠짐없이 복사되었는지 확인해 주세요.</li>
                <li>학교·기관 계정으로 발급이 막혀 있다면 개인 Gmail 계정으로 발급해 보세요.</li>
                <li>방금 만든 키는 적용까지 10~20초 정도 걸릴 수 있으니 잠시 후 다시 눌러 보세요.</li>
              </ul>
            )}
          </div>
        </div>
      )}

      {/* AI 출제 모델 선택 */}
      <div className="pt-3 border-t border-slate-100">
        {compactModelToggle ? (
          <div>
            <button
              type="button"
              onClick={() => setShowAdvancedModel((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-[#09396A] transition"
            >
              <Settings className="w-3.5 h-3.5" />
              고급 설정: AI 출제 모델 선택 (초보자는 기본값 권장)
              {showAdvancedModel ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
            {showAdvancedModel && (
              <div className="mt-2.5">
                <select
                  value={draftModel}
                  onChange={(e) => {
                    setDraftModel(e.target.value);
                    setTestResult(null);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#357DC7]"
                >
                  {GEMINI_MODEL_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  {GEMINI_MODEL_OPTIONS.find((o) => o.id === draftModel)?.desc ||
                    '선택한 모델 호출이 실패하면 사용 가능한 경량 모델로 자동 전환됩니다.'}
                </p>
              </div>
            )}
          </div>
        ) : (
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              AI 출제 모델 우선순위
            </label>
            <select
              value={draftModel}
              onChange={(e) => {
                setDraftModel(e.target.value);
                setTestResult(null);
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#357DC7]"
            >
              {GEMINI_MODEL_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-500 mt-1">
              {GEMINI_MODEL_OPTIONS.find((o) => o.id === draftModel)?.desc ||
                '선택한 모델 호출이 실패하면 사용 가능한 경량 모델로 자동 전환됩니다.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
        <div className="delta-brand-band shrink-0" />

        {/* 모달 상단 헤더 + 탭 전환 */}
        <div className="px-5 sm:px-6 pt-5 pb-3.5 border-b border-slate-100 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-[#09396A] flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-[#357DC7]" />
                  Gemini API 키 설정
                </h2>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                    apiKey
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  {apiKey ? (
                    <>
                      <CheckCircle2 className="w-3 h-3" /> 연결됨
                    </>
                  ) : (
                    <>
                      <HelpCircle className="w-3 h-3" /> 미설정 · 초보자 안내
                    </>
                  )}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {activeTab === 'tutorial'
                  ? '처음이셔도 괜찮아요! 아래 4단계만 따라 하시면 1~2분 안에 무료 API 키를 연결할 수 있습니다.'
                  : '입력하신 API 키는 외부 서버로 전송되지 않으며, 현재 브라우저(LocalStorage)에만 안전하게 보관됩니다.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition shrink-0"
              aria-label="닫기"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* 상단 모드 탭 */}
          <div className="mt-3.5 flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('tutorial')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                activeTab === 'tutorial'
                  ? 'bg-white text-[#09396A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 text-[#357DC7]" />
              초보자 발급 튜토리얼 (4단계)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                activeTab === 'settings'
                  ? 'bg-white text-[#09396A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Settings className="w-3.5 h-3.5 text-[#357DC7]" />
              {apiKey ? '키 관리 · 모델 설정' : '이미 키가 있어요 (바로 입력)'}
            </button>
          </div>
        </div>

        {/* 모달 본문 (스크롤 영역) */}
        <div className="px-5 sm:px-6 py-5 overflow-y-auto flex-1">
          {activeTab === 'tutorial' ? (
            <div className="space-y-5">
              {/* 4단계 스텝퍼 */}
              <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                {TUTORIAL_STEPS.map((item) => {
                  const isCurrent = tutorialStep === item.step;
                  const isCompleted = tutorialStep > item.step;
                  return (
                    <button
                      key={item.step}
                      type="button"
                      onClick={() => setTutorialStep(item.step)}
                      className={`flex items-center gap-1.5 px-2 sm:px-2.5 py-2 rounded-xl border text-left transition ${
                        isCurrent
                          ? 'bg-[#09396A] text-white border-[#09396A] shadow-xs'
                          : isCompleted
                          ? 'bg-[#EAF2FB]/70 text-[#09396A] border-[#357DC7]/30 hover:bg-[#EAF2FB]'
                          : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-extrabold shrink-0 ${
                          isCurrent
                            ? 'bg-white text-[#09396A]'
                            : isCompleted
                            ? 'bg-[#357DC7] text-white'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {isCompleted ? <Check className="w-3 h-3" /> : item.step}
                      </span>
                      <span className="text-[11px] sm:text-xs font-bold truncate">
                        {item.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* STEP 1: 개념 이해 */}
              {tutorialStep === 1 && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-gradient-to-br from-[#EAF2FB] via-white to-slate-50 border border-[#357DC7]/25">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#09396A] text-white flex items-center justify-center shrink-0">
                        <Sparkles className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-sm sm:text-base font-extrabold text-[#09396A]">
                          1단계. Gemini API 키가 무엇인가요?
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                          API 키는 구글의 AI(Gemini)를 이 스튜디오에 연결해 주는{' '}
                          <strong className="text-[#09396A]">선생님 개인 전용 열쇠</strong>입니다.
                          한 번만 등록해 두면 아래 기능을 바로 이용하실 수 있습니다.
                        </p>
                      </div>
                    </div>

                    <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="bg-white/90 rounded-xl p-2.5 border border-slate-200/80 text-xs">
                        <div className="font-extrabold text-[#09396A]">① AI 자동 출제</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          성취기준·학년 맞춤 대본 및 문항 생성
                        </div>
                      </div>
                      <div className="bg-white/90 rounded-xl p-2.5 border border-slate-200/80 text-xs">
                        <div className="font-extrabold text-[#09396A]">② 문항 다듬기·검토</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          어휘 난이도 조정 및 오답 매력도 보완
                        </div>
                      </div>
                      <div className="bg-white/90 rounded-xl p-2.5 border border-slate-200/80 text-xs">
                        <div className="font-extrabold text-[#09396A]">③ 원어민 음성 합성</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          화자별 자연스러운 영어 듣기 MP3 제작
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 초보자가 자주 궁금해하는 3가지 안심 포인트 */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-800">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        무료로 시작 가능
                      </div>
                      <p className="text-[11px] text-emerald-900/80 mt-1 leading-relaxed">
                        구글 계정만 있으면 신용카드 등록 없이 무료 등급으로 발급받아 바로 사용할 수 있어요.
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/80">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#09396A]">
                        <ShieldCheck className="w-4 h-4 text-[#357DC7] shrink-0" />
                        내 PC에만 안전 저장
                      </div>
                      <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                        외부 서버로 전송·저장되지 않고, 현재 사용 중인 브라우저에만 안전하게 보관됩니다.
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-900">
                        <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                        소요 시간 약 1~2분
                      </div>
                      <p className="text-[11px] text-amber-900/80 mt-1 leading-relaxed">
                        구글 로그인 후 버튼 두 번만 클릭하면 키가 바로 만들어집니다.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 2: Google AI Studio 접속 & 로그인 */}
              {tutorialStep === 2 && (
                <div className="space-y-4">
                  <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3.5">
                    <div>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-[#EAF2FB] text-[#09396A]">
                        2단계 · 준비물: 구글(Gmail) 계정
                      </span>
                      <h3 className="text-sm sm:text-base font-extrabold text-[#09396A] mt-1.5">
                        Google AI Studio 사이트를 열고 로그인해 주세요
                      </h3>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        아래 파란 버튼을 누르면 새 탭에서 <strong>Google AI Studio</strong>가 열립니다.
                        이 창은 그대로 두고 새 탭에서 로그인만 완료한 뒤 다시 돌아오시면 됩니다.
                      </p>
                    </div>

                    <a
                      href="https://aistudio.google.com/app/apikey"
                      target="_blank"
                      rel="noreferrer"
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#09396A] hover:bg-[#0c4b8a] text-white text-sm font-extrabold shadow-sm transition"
                    >
                      <ExternalLink className="w-4 h-4" />
                      Google AI Studio 열기 (새 창)
                    </a>

                    <div className="pt-2 space-y-2 text-xs text-slate-700">
                      <div className="flex items-start gap-2 bg-white p-3 rounded-xl border border-slate-200">
                        <span className="w-5 h-5 rounded-full bg-[#EAF2FB] text-[#09396A] font-extrabold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                          1
                        </span>
                        <div>
                          <strong className="text-slate-800">구글 계정 로그인</strong>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            평소 사용하시는 개인 Gmail 계정(<code className="font-mono">@gmail.com</code>)으로 로그인하는 것이 가장 원활합니다.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-2 bg-white p-3 rounded-xl border border-slate-200">
                        <span className="w-5 h-5 rounded-full bg-[#EAF2FB] text-[#09396A] font-extrabold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                          2
                        </span>
                        <div>
                          <strong className="text-slate-800">처음 접속 시 약관 동의 팝업이 뜨면</strong>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            동의 체크박스를 선택한 뒤 파란색 <strong>Continue(계속)</strong> 또는 <strong>I accept</strong> 버튼을 눌러 주세요.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <div className="font-extrabold">학교·교육청 계정으로 접속이 안 되나요?</div>
                      <p className="text-[11px] leading-relaxed text-amber-800">
                        일부 학교 Google Workspace 계정은 관리자 정책으로 AI Studio 접근이 차단되어 있을 수 있습니다.
                        이 경우 <strong>개인 Gmail 계정</strong>으로 전환해 로그인하시면 바로 발급받으실 수 있습니다.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 3: 키 만들기 & 복사하기 (시각적 화면 안내 포함) */}
              {tutorialStep === 3 && (
                <div className="space-y-4">
                  <div>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-[#EAF2FB] text-[#09396A]">
                      3단계 · 클릭 2번으로 발급 완료
                    </span>
                    <h3 className="text-sm sm:text-base font-extrabold text-[#09396A] mt-1.5">
                      화면에서 [Create API key]를 누르고 키를 복사하세요
                    </h3>
                  </div>

                  {/* Google AI Studio 화면 미니 미리보기 (초보자 직관용) */}
                  <div className="rounded-2xl border border-slate-200 bg-slate-900 text-white overflow-hidden shadow-xs">
                    <div className="px-3.5 py-2 bg-slate-800 border-b border-slate-700 flex items-center justify-between text-[11px]">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-rose-400/80" />
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80" />
                        <span className="ml-2 text-slate-300 font-semibold">
                          Google AI Studio 화면 예시
                        </span>
                      </div>
                      <span className="text-slate-400 font-mono text-[10px]">aistudio.google.com</span>
                    </div>

                    <div className="p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
                      {/* 좌측 메뉴 모형 */}
                      <div className="sm:col-span-4 bg-slate-800/80 rounded-xl p-2.5 space-y-1.5 border border-slate-700">
                        <div className="text-[10px] text-slate-400 font-semibold px-2">왼쪽 메뉴</div>
                        <div className="px-2.5 py-1.5 rounded-lg bg-[#357DC7] text-white font-bold flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5">
                            <KeyRound className="w-3.5 h-3.5" />
                            Get API key
                          </span>
                          <span className="text-[10px] bg-white/20 px-1.5 rounded">①</span>
                        </div>
                        <div className="px-2.5 py-1 text-[11px] text-slate-400">API keys 목록</div>
                      </div>

                      {/* 우측 본문 모형 */}
                      <div className="sm:col-span-8 bg-slate-800/60 rounded-xl p-3 space-y-2.5 border border-slate-700">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-200 text-xs">API Keys</span>
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-500 text-white text-[11px] font-extrabold ring-2 ring-amber-300">
                            <MousePointerClick className="w-3 h-3" />
                            Create API key
                            <span className="bg-white/25 px-1 rounded text-[10px]">②</span>
                          </span>
                        </div>

                        <div className="rounded-lg bg-slate-900/90 border border-slate-700 p-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[10px] text-slate-400">생성된 API 키</div>
                            <div className="font-mono text-[11px] text-emerald-300 truncate">
                              AIzaSyD9xK2m...8QpL4v
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-600 text-white text-[10px] font-extrabold shrink-0 ring-2 ring-amber-300">
                            <Copy className="w-3 h-3" />
                            복사 ③
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 단계별 상세 텍스트 설명 */}
                  <ol className="space-y-2 text-xs text-slate-700">
                    <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                      <span className="w-5 h-5 rounded-full bg-[#09396A] text-white text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                        1
                      </span>
                      <div>
                        왼쪽 메뉴에서 <strong>Get API key</strong> (한국어 화면이면 <strong>API 키 가져오기</strong>)를 클릭합니다.
                      </div>
                    </li>
                    <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                      <span className="w-5 h-5 rounded-full bg-[#09396A] text-white text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                        2
                      </span>
                      <div>
                        오른쪽 위의 파란색 <strong>Create API key</strong> (또는 <strong>API 키 만들기</strong>) 버튼을 누릅니다.
                        <span className="block text-[11px] text-slate-500 mt-0.5">
                          프로젝트 선택 창이 나오면 기본 프로젝트를 선택하거나 <strong>Create API key in new project</strong>를 클릭하세요.
                        </span>
                      </div>
                    </li>
                    <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                      <span className="w-5 h-5 rounded-full bg-[#09396A] text-white text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                        3
                      </span>
                      <div>
                        화면에 <code className="font-mono font-bold text-[#09396A]">AIzaSy...</code>로 시작하는 긴 문자열이 생기면 옆의{' '}
                        <strong>복사(Copy) 아이콘</strong>을 눌러 복사해 주세요.
                      </div>
                    </li>
                  </ol>

                  <div className="p-3 rounded-xl bg-slate-100 text-[11px] text-slate-600 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#09396A] shrink-0" />
                    <span>
                      <strong>보안 팁:</strong> 발급된 API 키는 비밀번호와 같습니다. 외부 메신저나 공개 문서에 공유하지 마세요.
                    </span>
                  </div>
                </div>
              )}

              {/* STEP 4: 붙여넣기 & 연결 테스트 & 저장 */}
              {tutorialStep === 4 && (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-[#EAF2FB]/70 border border-[#357DC7]/25">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-white text-[#09396A] border border-[#357DC7]/25">
                      마지막 4단계 · 거의 다 끝났어요!
                    </span>
                    <h3 className="text-sm sm:text-base font-extrabold text-[#09396A] mt-1.5">
                      복사한 API 키를 아래에 붙여넣고 저장하세요
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      <strong>[클립보드 붙여넣기]</strong> 또는 <strong>Ctrl+V</strong>로 입력한 뒤,{' '}
                      <strong>[연결 테스트]</strong>를 눌러 정상 작동하는지 확인해 보세요.
                    </p>
                  </div>

                  {renderKeyInputAndTestBlock(true)}
                </div>
              )}
            </div>
          ) : (
            /* 빠른 설정 / 키 관리 탭 */
            <div className="space-y-4">
              {!apiKey && (
                <div className="p-3.5 rounded-xl bg-[#EAF2FB]/70 border border-[#357DC7]/25 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-[#09396A]">
                    <strong>API 키 발급이 처음이신가요?</strong> 그림과 함께 1분 만에 따라 하실 수 있어요.
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('tutorial');
                      setTutorialStep(1);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white text-[#09396A] border border-[#357DC7]/30 hover:bg-blue-50 text-xs font-bold transition"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-[#357DC7]" />
                    발급 튜토리얼 보기
                  </button>
                </div>
              )}

              {renderKeyInputAndTestBlock(false)}
            </div>
          )}
        </div>

        {/* 모달 하단 고정 푸터 */}
        <div className="px-5 sm:px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          {activeTab === 'tutorial' ? (
            <>
              <div className="flex items-center gap-2">
                {tutorialStep > 1 ? (
                  <button
                    type="button"
                    onClick={() => setTutorialStep((s) => (s - 1) as TutorialStep)}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 transition"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    이전 단계
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveTab('settings')}
                    className="text-xs font-semibold text-slate-500 hover:text-[#09396A] underline underline-offset-2"
                  >
                    이미 키가 있어요 (건너뛰기)
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-200/70 transition"
                >
                  닫기
                </button>
                {tutorialStep < 4 ? (
                  <button
                    type="button"
                    onClick={() => setTutorialStep((s) => (s + 1) as TutorialStep)}
                    className="inline-flex items-center gap-1 px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-extrabold text-white bg-[#09396A] hover:bg-[#0c4b8a] shadow-xs transition"
                  >
                    다음 단계 ({tutorialStep + 1}/4)
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSaveKey}
                    disabled={!trimmedDraft}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs sm:text-sm font-extrabold text-white bg-[#09396A] hover:bg-[#0c4b8a] disabled:opacity-50 shadow-xs transition"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    저장하고 시작하기
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <div>
                {apiKey && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftKey('');
                      onSaveApiKey('');
                      onClose();
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    저장된 키 삭제
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 transition"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={handleSaveKey}
                  className="px-5 py-2 rounded-xl text-sm font-bold text-white bg-[#09396A] hover:bg-[#0c4b8a] shadow-xs transition"
                >
                  저장하기
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
