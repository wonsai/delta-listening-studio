import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  ClipboardPaste,
  ExternalLink,
  FileCode2,
  Sparkles,
  X,
} from 'lucide-react';
import { GenerationParams, ListeningItem } from '../types/assessment';
import {
  buildManualWebPrompt,
  parseManualWebJsonResponse,
} from '../services/geminiService';

interface ManualWebAssistModalProps {
  isOpen: boolean;
  params: GenerationParams;
  existingItemCount: number;
  onClose: () => void;
  onImportItems: (items: ListeningItem[]) => void;
}

const FREE_WEB_AI_LINKS = [
  {
    name: 'ChatGPT (무료)',
    url: 'https://chatgpt.com',
    badge: '가장 대중적',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100',
  },
  {
    name: 'Google Gemini (무료)',
    url: 'https://gemini.google.com',
    badge: '구글 계정 바로 사용',
    className: 'bg-blue-50 text-[#09396A] border-blue-200 hover:bg-blue-100',
  },
  {
    name: 'Claude (무료)',
    url: 'https://claude.ai',
    badge: '문장 품질 우수',
    className: 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100',
  },
];

export const ManualWebAssistModal: React.FC<ManualWebAssistModalProps> = ({
  isOpen,
  params,
  existingItemCount,
  onClose,
  onImportItems,
}) => {
  const [copied, setCopied] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [rawJsonInput, setRawJsonInput] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);

  const generatedPrompt = useMemo(
    () => (isOpen ? buildManualWebPrompt(params) : ''),
    [isOpen, params]
  );

  useEffect(() => {
    if (!isOpen) return;
    setCopied(false);
    setShowPreview(false);
    setRawJsonInput('');
    setParseError(null);
    setPasteNotice(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(generatedPrompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 3000);
    } catch {
      // 클립보드 API 제한 환경 폴백
      const ta = document.createElement('textarea');
      ta.value = generatedPrompt;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 3000);
    }
  };

  const handlePasteResult = async () => {
    setPasteNotice(null);
    setParseError(null);
    try {
      if (!navigator.clipboard?.readText) {
        setPasteNotice('자동 붙여넣기가 지원되지 않습니다. 아래 칸을 클릭하고 Ctrl+V를 눌러 주세요.');
        return;
      }
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setPasteNotice('클립보드가 비어 있습니다. 무료 AI 웹에서 생성된 JSON을 먼저 복사해 주세요.');
        return;
      }
      setRawJsonInput(text);
      setPasteNotice('붙여넣기 완료! 아래 [문항 불러오기] 버튼을 눌러 주세요.');
    } catch {
      setPasteNotice('브라우저 권한으로 자동 붙여넣기가 차단되었습니다. 아래 칸에 Ctrl+V로 붙여넣어 주세요.');
    }
  };

  const handleImport = () => {
    setParseError(null);
    try {
      const parsedItems = parseManualWebJsonResponse(rawJsonInput, params);
      onImportItems(parsedItems);
      onClose();
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'JSON 결과를 해석하는 중 오류가 발생했습니다.'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
        <div className="delta-brand-band shrink-0" />

        {/* 헤더 */}
        <div className="px-5 sm:px-6 pt-5 pb-3.5 border-b border-slate-100 flex items-start justify-between gap-3 shrink-0">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-extrabold text-[#09396A] flex items-center gap-2">
                <FileCode2 className="w-5 h-5 text-[#357DC7]" />
                API 키 없이 출제하기 (무료 AI 웹 연동)
              </h2>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                100% 무료 · 키 불필요
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              현재 설정한 출제 조건을 프롬프트로 복사해 평소 쓰시는 <strong>ChatGPT · Gemini · Claude 무료 웹</strong>에 붙여넣고, 생성된 결과만 가져오면 문항·시험지·음원 제작으로 바로 이어집니다.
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

        {/* 본문 */}
        <div className="px-5 sm:px-6 py-4 overflow-y-auto flex-1 space-y-4">
          {/* 현재 출제 조건 요약 바 */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-[#09396A] bg-[#EAF2FB]/70 border border-[#357DC7]/25 rounded-xl px-3.5 py-2">
            <span>현재 설정:</span>
            <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200">
              {params.schoolLevel}등학교 {params.grade} · {params.subject}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200">
              {params.evalPurpose}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200">
              {params.itemCount}문항 · 난이도 {params.difficulty}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200">
              약 {params.targetWordCount}단어
            </span>
          </div>

          {/* 1단계: 프롬프트 복사 */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#09396A] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                  1
                </span>
                <div>
                  <div className="text-xs sm:text-sm font-extrabold text-slate-800">
                    출제 프롬프트 복사하기
                  </div>
                  <div className="text-[11px] text-slate-500">
                    성취기준·문항 형식·어휘 수준·JSON 출력 규격이 모두 포함되어 있습니다.
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCopyPrompt}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold shadow-xs transition ${
                  copied
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#09396A] hover:bg-[#0c4b8a] text-white'
                }`}
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4" />
                    복사 완료!
                  </>
                ) : (
                  <>
                    <ClipboardCopy className="w-4 h-4" />
                    프롬프트 복사하기
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-[#09396A]"
            >
              {showPreview ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
              {showPreview ? '프롬프트 미리보기 접기' : '복사될 프롬프트 내용 미리보기'}
            </button>

            {showPreview && (
              <pre className="p-3 rounded-xl bg-white border border-slate-200 text-[11px] text-slate-700 font-mono whitespace-pre-wrap max-h-44 overflow-y-auto leading-relaxed">
                {generatedPrompt}
              </pre>
            )}
          </div>

          {/* 2단계: 무료 AI 웹 열기 */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-[#09396A] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                2
              </span>
              <div>
                <div className="text-xs sm:text-sm font-extrabold text-slate-800">
                  무료 AI 웹 채팅창에 붙여넣기 (Ctrl+V) 후 전송
                </div>
                <div className="text-[11px] text-slate-500">
                  AI가 만들어 준 <code className="font-mono font-bold">json</code> 코드 상자의 <strong>복사(Copy)</strong> 버튼을 눌러 주세요.
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-0.5">
              {FREE_WEB_AI_LINKS.map((site) => (
                <a
                  key={site.name}
                  href={site.url}
                  target="_blank"
                  rel="noreferrer"
                  className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-xs font-extrabold transition ${site.className}`}
                >
                  <div className="min-w-0">
                    <div className="truncate">{site.name}</div>
                    <div className="text-[10px] font-medium opacity-80 truncate">
                      {site.badge}
                    </div>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>
              ))}
            </div>
          </div>

          {/* 3단계: JSON 결과 붙여넣기 */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#09396A] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                  3
                </span>
                <div>
                  <div className="text-xs sm:text-sm font-extrabold text-slate-800">
                    AI가 출력한 JSON 결과 붙여넣기
                  </div>
                  <div className="text-[11px] text-slate-500">
                    앞뒤 안내 문구가 섞여 있어도 자동으로 JSON 부분만 깔끔하게 추출합니다.
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handlePasteResult}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold text-[#09396A] bg-[#EAF2FB] hover:bg-blue-100 transition"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                클립보드 붙여넣기
              </button>
            </div>

            <textarea
              value={rawJsonInput}
              onChange={(e) => {
                setRawJsonInput(e.target.value);
                setParseError(null);
                setPasteNotice(null);
              }}
              rows={5}
              placeholder={'여기에 ChatGPT / Gemini / Claude가 생성한 JSON 결과를 붙여넣으세요...\n예: { "items": [ { "questionFormat": "...", "transcript": "W: ...\\nM: ...", ... } ] }'}
              className="w-full p-3 rounded-xl border border-slate-300 bg-white text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#357DC7] resize-y"
            />

            {pasteNotice && (
              <div className="text-[11px] font-semibold text-[#357DC7] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {pasteNotice}
              </div>
            )}

            {parseError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{parseError}</span>
              </div>
            )}
          </div>
        </div>

        {/* 푸터 */}
        <div className="px-5 sm:px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 transition"
          >
            취소
          </button>
          <button
            type="button"
            onClick={handleImport}
            disabled={!rawJsonInput.trim()}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs sm:text-sm font-extrabold text-white bg-gradient-to-r from-[#09396A] to-[#357DC7] hover:opacity-95 disabled:opacity-50 shadow-sm transition"
          >
            <Sparkles className="w-4 h-4" />
            {existingItemCount > 0
              ? `기존 ${existingItemCount}문항에 추가하고 편집하기`
              : '문항 불러오기 & 편집하러 가기'}
          </button>
        </div>
      </div>
    </div>
  );
};
