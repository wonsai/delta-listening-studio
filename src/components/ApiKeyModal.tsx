import React, { useEffect, useRef, useState } from 'react';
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
  ExternalLink,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Loader2,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  Step2GoogleStudioMockup,
  Step3CreateKeyMockup,
  Step4CopyKeyMockup,
} from './ApiKeyTutorialMockups';
import {
  GEMINI_MODEL_OPTIONS,
  getSavedModelPreference,
  saveModelPreference,
  testGeminiApiKey,
} from '../services/geminiService';
import { isFileProtocolEnv } from '../services/persistentStorage';

interface ApiKeyModalProps {
  isOpen: boolean;
  apiKey: string;
  onClose: () => void;
  onSaveApiKey: (key: string) => void;
}

type ModalTab = 'tutorial' | 'settings';
type TutorialStep = 1 | 2 | 3 | 4 | 5;

const TUTORIAL_STEPS: Array<{ step: TutorialStep; shortLabel: string; title: string }> = [
  { step: 1, shortLabel: '개념 이해', title: 'API 키가 무엇인가요?' },
  { step: 2, shortLabel: '로그인·접속', title: 'Google 로그인 및 AI Studio 접속' },
  { step: 3, shortLabel: '키 확인·발급', title: '이미 있는 키 확인 또는 새 키 발급' },
  { step: 4, shortLabel: '키 복사', title: 'API 키 복사하기' },
  { step: 5, shortLabel: '입력·연결', title: '복사한 키 붙여넣기 및 연결 확인' },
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
  const wasOpenRef = useRef(false);
  const isFileProtocol = isFileProtocolEnv();

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;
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
  const looksInvalidPrefix =
    trimmedDraft.length >= 6 &&
    !trimmedDraft.startsWith('AIza') &&
    !trimmedDraft.startsWith('AQ.');

  const handleTestKey = async () => {
    if (!trimmedDraft) return;
    setTesting(true);
    setTestResult(null);
    const res = await testGeminiApiKey(trimmedDraft, draftModel);
    if (res.ok) {
      saveModelPreference(draftModel);
      onSaveApiKey(trimmedDraft);
      setTestResult({
        ok: true,
        message: `${res.message} (브라우저에 자동 저장되었습니다)`,
      });
    } else {
      setTestResult(res);
    }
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
            placeholder="복사한 API 키(AQ... 또는 AIza...)를 붙여넣으세요 (Ctrl+V)"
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
              Google AI Studio API 키는 보통 <code className="font-mono font-bold">AQ.</code> 또는{' '}
              <code className="font-mono font-bold">AIza</code>로 시작합니다. 프로젝트 번호나 이름이 아닌{' '}
              <strong>API 키</strong>가 복사되었는지 확인해 주세요.
            </span>
          </div>
        )}

        {isFileProtocol && (
          <div className="mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-[11px] text-amber-900 flex items-start gap-2">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
            <span>
              현재 HTML 파일을 직접(<code className="font-mono font-bold">file://</code>) 열어 사용 중입니다. 브라우저 보안 정책상 창을 닫으면 저장된 API 키나 무료 TTS 모델 캐시가 초기화될 수 있습니다. 영구 저장을 원하시면{' '}
              <strong>DELTA_출제스튜디오_서버실행.bat</strong> 또는 배포된 웹 주소(<strong>https://</strong>)로 열어 주세요.
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <a
          href="https://aistudio.google.com/apikey"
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
                <li>새로 만든 인증(Auth) 키는 활성화까지 최대 1분 정도 걸릴 수 있습니다. 401 오류가 나오면 약 1분 뒤 다시 눌러 보세요.</li>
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
                  ? '처음이셔도 괜찮아요! 아래 5단계만 따라 하시면 1~2분 안에 무료 API 키를 연결할 수 있습니다.'
                  : '입력한 키는 외부 서버로 전송되지 않으며 브라우저(IndexedDB·LocalStorage)에 영구 저장되어 창을 닫아도 유지됩니다. (시크릿 모드·종료 시 사이트 데이터 자동 삭제 설정 제외)'}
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
              초보자 발급 튜토리얼 (5단계)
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
              {/* 5단계 스텝퍼 */}
              <div className="grid grid-cols-5 gap-1 sm:gap-1.5">
                {TUTORIAL_STEPS.map((item) => {
                  const isCurrent = tutorialStep === item.step;
                  const isCompleted = tutorialStep > item.step;
                  return (
                    <button
                      key={item.step}
                      type="button"
                      onClick={() => setTutorialStep(item.step)}
                      className={`flex items-center gap-1 px-1.5 sm:px-2 py-2 rounded-xl border text-left transition ${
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
                        <div className="font-extrabold text-[#09396A]">③ Gemini TTS (선택)</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Gemini 음성 합성 · API 키 없이도 무료 TTS 사용 가능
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
                        구글 로그인 후 키를 만들고, 활성화(최대 1분)를 기다리면 바로 사용할 수 있습니다.
                      </p>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#357DC7] shrink-0" />
                    <span>
                      <strong>API 키 발급이 번거로우신가요?</strong> 2단계 출제 화면의{' '}
                      <strong className="text-emerald-700">[키 없이 출제 (복사·붙여넣기)]</strong> 버튼으로 ChatGPT·Gemini 무료 웹과도 바로 연동할 수 있습니다.
                    </span>
                  </div>
                </div>
              )}

              {/* STEP 2: Google AI Studio 접속 & 로그인 */}
              {tutorialStep === 2 && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-[#EAF2FB] text-[#09396A]">
                        2단계 · 준비물: 구글(Gmail) 계정
                      </span>
                      <h3 className="text-sm sm:text-base font-extrabold text-[#09396A] mt-1">
                        Google AI Studio 사이트를 열고 로그인해 주세요
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                        아래 버튼으로 새 탭을 연 뒤 ① Google 계정 선택 → ② 첫 방문 시 약관 동의 순서로 진행하세요.
                      </p>
                    </div>

                    <a
                      href="https://aistudio.google.com/apikey"
                      target="_blank"
                      rel="noreferrer"
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#09396A] hover:bg-[#0c4b8a] text-white text-xs sm:text-sm font-extrabold shadow-sm transition shrink-0"
                    >
                      <ExternalLink className="w-4 h-4" />
                      Google AI Studio 열기
                    </a>
                  </div>

                  {/* 실제 Google AI Studio 첫 접속·약관 동의 스크린샷 예시 */}
                  <Step2GoogleStudioMockup />

                  <div className="p-3.5 rounded-xl bg-[#EAF2FB]/70 border border-[#357DC7]/25 text-xs text-[#09396A] flex items-start gap-2.5">
                    <Sparkles className="w-4 h-4 text-[#357DC7] shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <div className="font-extrabold">신규 계정은 API 키가 이미 있을 수 있어요</div>
                      <p className="text-[11px] leading-relaxed text-slate-600">
                        약관 동의 후 기본 Google Cloud 프로젝트와 API 키가 자동으로 만들어져 목록에 표시될 수 있습니다. 목록에 키가 보이면 새로 만들지 말고 4단계로 넘어가 복사하세요.
                      </p>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <div className="font-extrabold">학교·교육청 계정으로 접속이 안 되나요?</div>
                      <p className="text-[11px] leading-relaxed text-amber-800">
                        일부 학교 Google Workspace 계정은 관리자 정책으로 AI Studio 접근이 차단되어 있을 수 있습니다.
                        이 경우 <strong>개인 Gmail 계정(<code className="font-mono">@gmail.com</code>)</strong>으로 로그인하시면 바로 발급받으실 수 있습니다.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 3: 키 발급하기 */}
              {tutorialStep === 3 && (
                <div className="space-y-4">
                  <div>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-[#EAF2FB] text-[#09396A]">
                      3단계 · API 키 발급하기
                    </span>
                    <h3 className="text-sm sm:text-base font-extrabold text-[#09396A] mt-1.5">
                      키가 이미 있으면 바로 복사! 없을 때만 아래 순서로 새 키를 만드세요
                    </h3>
                  </div>

                  {/* 실제 Google AI Studio 다크 테마 목업 (키 만들기) */}
                  <Step3CreateKeyMockup />

                  {/* 단계별 요약 체크리스트 */}
                  <ol className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700">
                    <li className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="font-extrabold text-[#09396A] mb-0.5">⓪ 먼저 목록 확인</div>
                      <div className="text-[11px] text-slate-600">
                        자동 생성된 키가 이미 보이면 새로 만들지 말고 <strong>4단계에서 복사</strong>만 하세요.
                      </div>
                    </li>
                    <li className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="font-extrabold text-[#09396A] mb-0.5">① API 키 만들기</div>
                      <div className="text-[11px] text-slate-600">
                        우측 상단 <strong>[API 키 만들기]</strong> 버튼 클릭
                      </div>
                    </li>
                    <li className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="font-extrabold text-[#09396A] mb-0.5">② 이름·프로젝트 확인</div>
                      <div className="text-[11px] text-slate-600">
                        키 이름은 기본 <strong>Gemini API Key</strong> 그대로 OK ·{' '}
                        <strong>[가져온 프로젝트 선택]</strong>에서 사용할 프로젝트 선택
                      </div>
                    </li>
                    <li className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="font-extrabold text-[#09396A] mb-0.5">③ 키 만들기</div>
                      <div className="text-[11px] text-slate-600">
                        모달 하단 <strong>[키 만들기]</strong> 버튼 클릭
                      </div>
                    </li>
                  </ol>

                  <div className="space-y-2">
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-relaxed">
                      <strong>기존 Google Cloud를 쓰던 계정</strong>은 기본 프로젝트가 자동 생성되지 않습니다. <strong>[가져온 프로젝트 선택]</strong> 목록이 비어 있다면 좌측 <strong>[프로젝트]</strong> 화면에서 <strong>[프로젝트 가져오기]</strong>를 먼저 한 뒤 다시 시도하세요.
                    </div>
                    <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-[11px] text-slate-600 leading-relaxed">
                      2026년 5월 28일부터 AI Studio에서 새로 만드는 키는 자동으로 <strong>인증(Auth) 키</strong>로 생성되며 <strong>AQ.</strong>로 시작합니다. 기본적으로 Gemini API에만 사용할 수 있습니다.
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 4: 생성된 API 키 복사하기 */}
              {tutorialStep === 4 && (
                <div className="space-y-4">
                  <div>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-[#EAF2FB] text-[#09396A]">
                      4단계 · 생성된 API 키 복사하기
                    </span>
                    <h3 className="text-sm sm:text-base font-extrabold text-[#09396A] mt-1.5">
                      목록에서 방금 만든 키의 복사 아이콘을 눌러 복사하세요
                    </h3>
                  </div>

                  {/* 실제 Google AI Studio 다크 테마 목업 (키 복사) */}
                  <Step4CopyKeyMockup />

                  <ol className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700">
                    <li className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="font-extrabold text-[#09396A] mb-0.5">① 목록에서 복사 아이콘 클릭</div>
                      <div className="text-[11px] text-slate-600">
                        방금 만든 키 행 오른쪽의 <strong>복사 아이콘(두 장 겹친 모양)</strong>을 클릭하세요.
                      </div>
                    </li>
                    <li className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="font-extrabold text-[#09396A] mb-0.5">② 또는 [API 키 세부정보]에서 복사</div>
                      <div className="text-[11px] text-slate-600">
                        키 이름을 클릭해 <strong>'API 키 세부정보'</strong> 창이 열리면 우측 하단 <strong>[키 복사]</strong> 버튼을 눌러도 됩니다.
                      </div>
                    </li>
                  </ol>

                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-relaxed">
                    <strong>복사 대상 주의:</strong> '이름', '프로젝트 이름', '프로젝트 번호'가 아니라 <strong>AQ. 또는 AIza로 시작하는 API 키</strong>를 복사하세요. 붙여넣을 때 앞뒤 공백이 들어가지 않도록 확인하세요.
                  </div>

                  <div className="p-3 rounded-xl bg-slate-100 text-[11px] text-slate-600 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#09396A] shrink-0" />
                    <span>
                      <strong>보안 팁:</strong> 발급된 API 키는 비밀번호와 같습니다. 외부 메신저나 공개 문서에 공유하지 마세요.
                    </span>
                  </div>
                </div>
              )}

              {/* STEP 5: 붙여넣기 & 연결 테스트 & 저장 */}
              {tutorialStep === 5 && (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-[#EAF2FB]/70 border border-[#357DC7]/25">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-white text-[#09396A] border border-[#357DC7]/25">
                      마지막 5단계 · 거의 다 끝났어요!
                    </span>
                    <h3 className="text-sm sm:text-base font-extrabold text-[#09396A] mt-1.5">
                      복사한 API 키를 아래에 붙여넣고 저장하세요
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      <strong>[클립보드 붙여넣기]</strong> 또는 <strong>Ctrl+V</strong>로 입력한 뒤,{' '}
                      <strong>[연결 테스트]</strong>를 눌러 정상 작동하는지 확인해 보세요.
                    </p>
                  </div>

                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-relaxed flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      새로 만든 인증(Auth) 키는 활성화까지 <strong>최대 1분</strong> 정도 걸릴 수 있습니다. [연결 테스트]에서 401 오류가 나오면 약 1분 뒤 다시 시도해 주세요.
                    </span>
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
                {tutorialStep < 5 ? (
                  <button
                    type="button"
                    onClick={() => setTutorialStep((s) => (s + 1) as TutorialStep)}
                    className="inline-flex items-center gap-1 px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-extrabold text-white bg-[#09396A] hover:bg-[#0c4b8a] shadow-xs transition"
                  >
                    다음 단계 ({tutorialStep + 1}/5)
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
