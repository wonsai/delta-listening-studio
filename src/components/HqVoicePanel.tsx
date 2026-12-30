import React, { useEffect, useState } from 'react';
import { AudioLines, Download, Loader2 } from 'lucide-react';
import type { HqStatus } from '../edition';
import { setHqEnabled } from '../services/localTts';

const gb = (bytes: number) => `${(bytes / 1e9).toFixed(1)}GB`;

/**
 * 오프라인 버전 전용: 고품질 영어 음성(더 자연스럽지만 느린 엔진)을 받고 켜고 끕니다.
 * 목소리 선택은 그대로 두고, 같은 목소리를 다른 엔진으로 합성합니다.
 */
export const HqVoicePanel: React.FC<{ onNotify: (message: string) => void }> = ({ onNotify }) => {
  const [status, setStatus] = useState<HqStatus | null>(null);
  const [progress, setProgress] = useState<{ phase: 'download' | 'verify'; done: number; total: number } | null>(null);

  useEffect(() => {
    void window.deltaDesktop?.hqStatus().then((s) => {
      setStatus(s);
      setHqEnabled(s.enabled);
    });
    return window.deltaDesktop?.onHqDownloadProgress(setProgress);
  }, []);

  const apply = (s: HqStatus) => {
    setStatus(s);
    setHqEnabled(s.enabled);
  };

  const download = async () => {
    const api = window.deltaDesktop;
    if (!api || !status) return;
    const ok = window.confirm(
      `고품질 영어 음성(${gb(status.bytes)})을 인터넷에서 내려받습니다.\n\n` +
        '· 이때만 인터넷을 쓰고, 대본이나 파일 내용은 보내지 않습니다.\n' +
        '· 받은 뒤에는 인터넷 없이 이 PC 안에서만 합성합니다.\n' +
        '· 기본 음성보다 자연스럽지만 5배쯤 느립니다(10초 분량에 15~30초).\n\n계속할까요?'
    );
    if (!ok) return;
    setProgress({ phase: 'download', done: 0, total: status.bytes });
    try {
      const r = await api.hqDownload();
      if (r.status === 'error') onNotify(r.message);
      else if (r.status === 'ok') {
        apply(r);
        onNotify('고품질 음성을 받아 켰습니다. 이제 영어 음성은 고품질 엔진으로 합성합니다.');
      }
    } finally {
      setProgress(null);
    }
  };

  const toggle = async () => {
    const api = window.deltaDesktop;
    if (!api || !status) return;
    apply(await api.hqSetEnabled(!status.enabled));
  };

  if (!status) return null;

  return (
    <section className="bg-white rounded-2xl border border-slate-200 shadow-sm px-5 sm:px-6 py-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <AudioLines className="w-4 h-4 text-[#357DC7] shrink-0 mt-1" />
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
              고품질 영어 음성 {status.enabled ? '· 켜짐' : status.installed ? '· 꺼짐' : ''}
            </h3>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              {status.installed
                ? '억양과 호흡이 더 자연스러운 엔진으로 영어 대본을 합성합니다. 기본 음성보다 5배쯤 느리고(10초 분량에 15~30초), 발화 속도 설정은 적용되지 않습니다. 대본을 고치는 동안은 꺼 두고, 최종 음원을 만들 때 켜는 것을 권합니다.'
                : `억양과 호흡이 더 자연스러운 영어 음성 엔진입니다. 한 번 내려받으면(${gb(status.bytes)}) 인터넷 없이 이 PC 안에서만 합성합니다.`}
            </p>
          </div>
        </div>
        {status.installed ? (
          <button
            type="button"
            role="switch"
            aria-checked={status.enabled}
            aria-label="고품질 영어 음성 사용"
            onClick={() => void toggle()}
            className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${status.enabled ? 'bg-emerald-500' : 'bg-slate-300'}`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform ${status.enabled ? 'translate-x-5' : ''}`}
            />
          </button>
        ) : (
          !progress && (
            <button
              type="button"
              onClick={() => void download()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-extrabold bg-[#09396A] text-white hover:bg-[#0b4a8a] shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              고품질 음성 받기
            </button>
          )
        )}
      </div>
      {progress && (
        <div className="space-y-1.5">
          <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
            <div className="h-full bg-[#09396A] transition-all" style={{ width: `${Math.min(100, (progress.done / progress.total) * 100).toFixed(1)}%` }} />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-700">
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="w-3 h-3 animate-spin" />
              고품질 음성 받는 중 {gb(progress.done)} / {gb(progress.total)} ({((progress.done / progress.total) * 100).toFixed(0)}%)
            </span>
            <button type="button" onClick={() => void window.deltaDesktop?.hqCancelDownload()} className="font-bold underline">
              중단
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
