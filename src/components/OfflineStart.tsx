import React, { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, Download, FileText, Loader2, MessageSquareWarning, Mic2, ShieldCheck, Sparkles } from 'lucide-react';
import type { LlmStatus } from '../edition';

const gb = (bytes: number) => `${(bytes / 1e9).toFixed(1)}GB`;

/**
 * 오프라인 버전의 시작 화면: 두 가지 모드 중 하나를 고릅니다.
 * - 음원 생성 모드: 가지고 있는 대본으로 음원을 만듭니다. 설치만 하면 바로 씁니다.
 * - AI 모드: AI가 대본을 써 줍니다. 처음 한 번 AI 엔진을 내려받습니다.
 */
interface Props {
  existingItemCount: number;
  supportTeamMode: boolean;
  onSelectAudio: () => void;
  onSelectAi: () => void;
  onSelectExam: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const OfflineStart: React.FC<Props> = ({ existingItemCount, supportTeamMode, onSelectAudio, onSelectAi, onSelectExam, onNotify }) => {
  const [status, setStatus] = useState<LlmStatus | null>(null);
  const [asking, setAsking] = useState(false);
  const [progress, setProgress] = useState<{ phase: 'download' | 'verify'; done: number; total: number } | null>(null);

  useEffect(() => {
    void window.deltaDesktop?.llmStatus().then(setStatus);
    return window.deltaDesktop?.onLlmDownloadProgress(setProgress);
  }, []);

  const installed = Boolean(status?.model);
  const bytes = status?.recommended.bytes ?? 0;

  const openAi = () => {
    if (installed) onSelectAi();
    else setAsking(true);
  };

  const download = async () => {
    const api = window.deltaDesktop;
    if (!api) return;
    setProgress({ phase: 'download', done: 0, total: bytes });
    try {
      const r = await api.llmDownload();
      if (r.status === 'error') onNotify('error', r.message);
      else if (r.status === 'ok') {
        setStatus(r);
        setAsking(false);
        onNotify('success', 'AI 엔진을 설치했습니다. 이제 인터넷 없이 대본을 만들 수 있습니다.');
        onSelectAi();
      }
    } finally {
      setProgress(null);
    }
  };

  const percent = progress ? Math.min(100, (progress.done / progress.total) * 100) : 0;

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-10 shadow-xs">
        <div className="text-center">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#09396A]">어떤 방식으로 시작할까요?</h1>
          <p className="text-sm text-slate-600 mt-2">두 가지 중 하나를 눌러 주세요. 언제든 이 화면으로 돌아와 바꿀 수 있습니다.</p>
        </div>

        {existingItemCount > 0 && (
          <div className="mt-5 rounded-xl bg-blue-50/80 border border-blue-200 px-4 py-2.5 text-center text-sm font-bold text-[#09396A]">
            작업 중인 대본 {existingItemCount}개가 그대로 있습니다.
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-7">
          <button
            type="button"
            onClick={onSelectAudio}
            className="text-left p-6 rounded-2xl border-2 border-slate-200 hover:border-emerald-600 hover:bg-emerald-50/40 transition"
          >
            <Mic2 className="w-9 h-9 text-emerald-700 mb-3" />
            <div className="text-xl font-extrabold text-slate-900">음원 생성 모드</div>
            <div className="text-sm text-slate-600 mt-1.5 leading-relaxed">가지고 있는 영어 대본을 넣어 원어민 음성 MP3를 만듭니다.</div>
            <div className="mt-4 inline-flex items-center gap-1.5 text-sm font-extrabold text-emerald-700">
              바로 시작
              <ArrowRight className="w-4 h-4" />
            </div>
          </button>

          <button
            type="button"
            onClick={openAi}
            className="text-left p-6 rounded-2xl border-2 border-slate-200 hover:border-[#09396A] hover:bg-[#F4F8FD] transition"
          >
            <Sparkles className="w-9 h-9 text-[#09396A] mb-3" />
            <div className="text-xl font-extrabold text-slate-900">AI 모드</div>
            <div className="text-sm text-slate-600 mt-1.5 leading-relaxed">주제만 알려 주면 AI가 영어 대본을 쓰고, 이어서 음원까지 만듭니다.</div>
            <div className="mt-4 inline-flex items-center gap-1.5 text-sm font-extrabold text-[#09396A]">
              {installed ? '바로 시작' : `처음 한 번 AI 엔진 내려받기 (${gb(bytes)})`}
              <ArrowRight className="w-4 h-4" />
            </div>
          </button>
        </div>

        {asking && !installed && (
          <div className="mt-5 rounded-2xl border-2 border-[#09396A]/30 bg-[#F4F8FD] p-5" role="region" aria-label="AI 엔진 내려받기">
            <div className="text-base font-extrabold text-[#09396A]">AI 모드를 쓰려면 AI 엔진을 한 번 내려받아야 합니다</div>
            {!progress ? (
              <>
                <ul className="mt-2.5 space-y-1 text-sm text-slate-700 leading-relaxed list-disc pl-5">
                  <li>용량은 {gb(bytes)}이고, 인터넷 속도에 따라 수 분에서 수십 분 걸립니다.</li>
                  <li>이때만 인터넷을 씁니다. 대본이나 파일 내용은 보내지 않습니다.</li>
                  <li>받은 뒤에는 인터넷 없이 이 PC 안에서만 실행됩니다.</li>
                </ul>
                <div className="flex flex-wrap gap-2 mt-4">
                  <button type="button" onClick={() => void download()} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-extrabold text-white bg-[#09396A] hover:bg-[#0b4a8a]">
                    <Download className="w-4 h-4" />
                    AI 엔진 내려받기
                  </button>
                  <button type="button" onClick={() => setAsking(false)} className="px-4 py-2.5 rounded-xl text-sm font-bold text-slate-600 bg-white border border-slate-300 hover:bg-slate-50">
                    나중에
                  </button>
                </div>
              </>
            ) : (
              <div className="mt-3">
                <div className="h-3 rounded-full bg-slate-200 overflow-hidden">
                  <div className="h-full bg-[#09396A] transition-all" style={{ width: `${percent.toFixed(1)}%` }} />
                </div>
                <div className="flex items-center justify-between mt-2 text-sm text-slate-700">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {progress.phase === 'verify'
                      ? '받은 파일을 확인하는 중...'
                      : `AI 엔진 받는 중 ${gb(progress.done)} / ${gb(progress.total)} (${percent.toFixed(0)}%)`}
                  </span>
                  <button type="button" onClick={() => void window.deltaDesktop?.llmCancelDownload()} className="font-bold underline">
                    중단
                  </button>
                </div>
                <p className="text-xs text-slate-500 mt-1.5">중단하거나 끊겨도 다음에 이어서 받습니다. 받는 동안 음원 생성 모드는 쓸 수 있습니다.</p>
              </div>
            )}
          </div>
        )}

        {supportTeamMode && (
          <div className="mt-5 text-center">
            <button type="button" onClick={onSelectExam} className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 underline hover:text-slate-900">
              <FileText className="w-4 h-4" />
              문항 출제 모드 (지원단)
            </button>
          </div>
        )}
      </div>

      <section className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5" aria-label="정보 처리 안내">
        <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-900">
          <ShieldCheck className="w-5 h-5 text-emerald-700" />
          정보 처리 안내
        </div>
        <ul className="mt-2.5 space-y-1 text-sm text-slate-700 leading-relaxed list-disc pl-5">
          <li>대본, 음원, 프로젝트 파일은 이 PC 안에서만 처리하며 외부로 전송하지 않습니다.</li>
          <li>음성 합성과 AI 대본 작성은 모두 이 PC에 설치된 엔진이 하고, 외부 서버를 쓰지 않습니다.</li>
          <li>인터넷은 업데이트 확인·내려받기와 AI 엔진 내려받기(처음 한 번)에만 씁니다. 이때도 대본이나 파일 내용은 보내지 않습니다.</li>
          <li>작업 내용을 자동으로 저장하지 않으며, 프로그램을 닫으면 지워집니다. [암호화 저장]으로 저장한 파일은 암호화됩니다.</li>
          <li>[버그 신고 · 개선 요청]은 이 PC의 메일 프로그램을 열 뿐이며, 대본이나 파일 내용을 메일에 넣지 않습니다.</li>
          <li>내보낸 MP3 등의 파일은 암호화되지 않습니다. 시험 전까지 직접 안전하게 보관해 주세요.</li>
        </ul>
      </section>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => void window.deltaDesktop?.openManual()}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-extrabold text-[#09396A] bg-white border-2 border-slate-200 hover:border-[#09396A]"
        >
          <BookOpen className="w-4 h-4" />
          사용 설명서 보기
        </button>
        <button
          type="button"
          onClick={async () => {
            const r = await window.deltaDesktop?.feedback();
            if (r?.status === 'copied') onNotify('info', '받는 주소를 복사했습니다. 쓰시는 메일에 붙여 넣어 주세요.');
          }}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-extrabold text-slate-700 bg-white border-2 border-slate-200 hover:border-slate-500"
        >
          <MessageSquareWarning className="w-4 h-4" />
          버그 신고 · 개선 요청
        </button>
      </div>
    </div>
  );
};
