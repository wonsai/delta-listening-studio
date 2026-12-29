import React, { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, FolderOpen, Loader2 } from 'lucide-react';
import type { LlmStatus } from '../edition';

const gb = (bytes: number) => `${(bytes / 1e9).toFixed(1)}GB`;

/**
 * 오프라인 버전 전용: 내장 AI 모델의 상태를 보여 줍니다.
 * 모델은 설치할 때 함께 들어가며, 원하면 다른 모델 파일(.gguf)로 바꿀 수 있습니다.
 */
export const LocalAiPanel: React.FC<{
  onReadyChange: (ready: boolean) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}> = ({ onReadyChange, onNotify }) => {
  const [status, setStatus] = useState<LlmStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void window.deltaDesktop?.llmStatus().then((s) => {
      setStatus(s);
      onReadyChange(Boolean(s.model));
    });
  }, [onReadyChange]);

  const choose = async () => {
    const api = window.deltaDesktop;
    if (!api) return;
    setBusy(true);
    try {
      const r = await api.llmChooseModel();
      if (r.status === 'error') onNotify('error', r.message);
      else if (r.status === 'ok') {
        setStatus(r);
        onReadyChange(Boolean(r.model));
        onNotify(
          'success',
          r.model?.verified
            ? 'AI 모델을 확인했습니다. 권장 모델과 일치합니다.'
            : 'AI 모델을 지정했습니다. 권장 모델이 아니므로 결과 품질은 직접 확인해 주세요.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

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
              {model
                ? `${model.bundled ? '내장 AI 모델' : '선택한 AI 모델'}: ${model.name} (${gb(model.bytes)})`
                : '내장 AI 모델이 설치되어 있지 않습니다'}
            </div>
            <div className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
              {model
                ? `${model.verified ? '' : '권장 모델이 아니므로 결과 품질을 직접 확인해 주세요. · '}이 PC 안에서만 실행되며 인터넷을 쓰지 않습니다. 대본 1개에 1~3분쯤 걸리고, 메모리(RAM) 8GB 이상을 권장합니다.`
                : '설치 패키지의 파일을 모두 같은 폴더에 풀고 make-setup.bat로 다시 설치하면 AI 모델이 함께 설치됩니다. 가지고 있는 모델 파일(.gguf)을 직접 골라도 됩니다.'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={choose}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-extrabold bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 disabled:opacity-60 shrink-0"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FolderOpen className="w-3.5 h-3.5" />}
          {busy ? '모델 확인 중...' : model ? '모델 변경' : 'AI 모델 파일 선택'}
        </button>
      </div>

    </div>
  );
};
