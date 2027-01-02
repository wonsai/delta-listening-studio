import React, { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, Download } from 'lucide-react';
import type { LlmStatus } from '../edition';

const gb = (bytes: number) => `${(bytes / 1e9).toFixed(1)}GB`;

/**
 * 오프라인 버전 전용: 내장 AI 모델의 상태를 보여 줍니다.
 * 모델이 없으면 [AI 모델 받기]로 내려받습니다. 지정된 모델(Gemma)만 씁니다.
 */
export const LocalAiPanel: React.FC<{
  onReadyChange: (ready: boolean) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}> = ({ onReadyChange, onNotify }) => {
  const [status, setStatus] = useState<LlmStatus | null>(null);
  const [progress, setProgress] = useState<{ phase: 'download' | 'verify'; done: number; total: number } | null>(null);

  useEffect(() => window.deltaDesktop?.onLlmDownloadProgress(setProgress), []);

  const download = async () => {
    const api = window.deltaDesktop;
    if (!api || !status) return;
    const ok = window.confirm(
      `AI 모델(${gb(status.recommended.bytes)})을 인터넷에서 내려받습니다.\n\n` +
        '· 이때만 인터넷을 쓰고, 대본이나 파일 내용은 보내지 않습니다.\n' +
        '· 회선에 따라 수 분~수십 분 걸립니다. 도중에 끊겨도 이어서 받습니다.\n' +
        '· 받은 뒤에는 인터넷 없이 이 PC 안에서만 실행됩니다.\n\n계속할까요?'
    );
    if (!ok) return;
    setProgress({ phase: 'download', done: 0, total: status.recommended.bytes });
    try {
      const r = await api.llmDownload();
      if (r.status === 'error') onNotify('error', r.message);
      else if (r.status === 'ok') {
        setStatus(r);
        onReadyChange(Boolean(r.model));
        onNotify('success', 'AI 모델을 받아 검증했습니다. 이제 인터넷 없이 대본을 생성할 수 있습니다.');
      }
    } finally {
      setProgress(null);
    }
  };

  useEffect(() => {
    void window.deltaDesktop?.llmStatus().then((s) => {
      setStatus(s);
      onReadyChange(Boolean(s.model));
    });
  }, [onReadyChange]);

  if (!status) return null;
  const { model } = status;

  return (
    <div
      className={`rounded-xl border p-4 space-y-3 ${
        model ? 'border-emerald-200 bg-emerald-50/60' : 'border-amber-300 bg-amber-50'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          {model ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <Cpu className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          )}
          <div>
            <div className="text-xs font-extrabold text-slate-900">
              {model ? `내장 AI 모델: Gemma 3 (${gb(model.bytes)}) · 준비됨` : 'AI 엔진이 아직 설치되어 있지 않습니다'}
            </div>
            <div className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
              {model
                ? '이 PC 안에서만 실행되며 인터넷을 쓰지 않습니다.'
                : `[AI 모델 받기]를 누르면 AI 엔진(${gb(status.recommended.bytes)})을 한 번 내려받아 설치합니다. 받은 뒤에는 인터넷 없이 실행됩니다.`}
            </div>
          </div>
        </div>
        {!model && !progress && (
          <button
            type="button"
            onClick={download}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-extrabold bg-[#09396A] text-white hover:bg-[#0b4a8a] disabled:opacity-60 shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            AI 모델 받기
          </button>
        )}
      </div>
      {progress && (
        <div className="space-y-1.5">
          <div className="h-2 rounded-full bg-amber-200 overflow-hidden">
            <div
              className="h-full bg-[#09396A] transition-all"
              style={{ width: `${Math.min(100, (progress.done / progress.total) * 100).toFixed(1)}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-700">
            <span>
              {progress.phase === 'verify'
                ? '받은 파일을 검증하는 중...'
                : `AI 모델 받는 중 ${gb(progress.done)} / ${gb(progress.total)} (${((progress.done / progress.total) * 100).toFixed(0)}%)`}
            </span>
            <button type="button" onClick={() => void window.deltaDesktop?.llmCancelDownload()} className="font-bold underline">
              중단
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
