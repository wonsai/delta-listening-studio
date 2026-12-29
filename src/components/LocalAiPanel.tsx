import React, { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, FolderOpen, Loader2 } from 'lucide-react';
import type { LlmStatus } from '../edition';

const gb = (bytes: number) => `${(bytes / 1e9).toFixed(1)}GB`;

/**
 * 오프라인 버전 전용: 내장 AI가 쓸 모델 파일(.gguf)을 지정합니다.
 * 모델은 용량이 커서 설치 파일에 넣지 않고, 사용자가 한 번 내려받아 지정합니다.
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
  const { model, recommended } = status;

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
              {model ? `내장 AI 모델: ${model.name} (${gb(model.bytes)})` : '내장 AI 모델 파일이 필요합니다'}
            </div>
            <div className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
              {model
                ? `${model.verified ? '권장 모델 확인됨 · ' : ''}이 PC 안에서만 실행되며 인터넷을 쓰지 않습니다. 대본 1개에 1~3분쯤 걸리고, 메모리(RAM) 8GB 이상을 권장합니다.`
                : 'AI 모델은 용량이 커서 설치 파일에 들어 있지 않습니다. 한 번만 내려받아 지정하면 이후에는 인터넷 없이 대본을 생성합니다.'}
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

      {!model && (
        <ol className="text-[11px] text-slate-700 leading-relaxed list-decimal pl-5 space-y-1">
          <li>
            인터넷이 되는 PC의 웹 브라우저에서 아래 주소를 열고 <b>{recommended.name}</b> 파일(약{' '}
            {gb(recommended.bytes)})을 내려받습니다.
            <input
              readOnly
              value={recommended.url}
              onFocus={(e) => e.currentTarget.select()}
              className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-[11px] text-slate-800"
            />
          </li>
          <li>내려받은 파일을 이 PC의 원하는 폴더에 두고, [AI 모델 파일 선택]으로 고릅니다.</li>
          <li>파일을 옮기거나 지우면 다시 지정해야 합니다.</li>
        </ol>
      )}
    </div>
  );
};
