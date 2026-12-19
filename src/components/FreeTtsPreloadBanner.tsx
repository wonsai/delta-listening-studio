import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, RefreshCw, X } from 'lucide-react';
import {
  getKokoroCacheInfo,
  getKoreanTtsCacheInfo,
  preloadKokoroModel,
  preloadKoreanTtsModel,
} from '../services/ttsService';
import { isFileProtocolEnv } from '../services/persistentStorage';

export interface FreeTtsPreloadBannerState {
  phase: 'loading' | 'done' | 'error';
  message: string;
  percent: number | null;
  stepLabel?: string | null;
}

function extractPercent(message: string): number | null {
  const m = message.match(/(\d{1,3})\s*%/);
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(100, n));
}

/**
 * 사이트 최초 접속 시 무료 영어(Kokoro)·한국어(Supertonic) TTS 모델을 백그라운드로
 * 미리 내려받아 IndexedDB에 저장합니다. API 키가 이미 있거나 이미 캐시가 있으면 건너뜁니다.
 */
export function useFreeTtsPreload(enabled: boolean): {
  banner: FreeTtsPreloadBannerState | null;
  dismiss: () => void;
} {
  const [banner, setBanner] = useState<FreeTtsPreloadBannerState | null>(null);
  const dismissedRef = useRef(false);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  useEffect(() => {
    let cancelled = false;
    let hideTimer: number | undefined;

    const showError = (message: string) => {
      setBanner({ phase: 'error', message, percent: null, stepLabel: null });
      hideTimer = window.setTimeout(() => {
        if (!cancelled) setBanner(null);
      }, 15000);
    };

    const start = async () => {
      if (cancelled || dismissedRef.current || !enabledRef.current) return;
      if (isFileProtocolEnv()) return;
      try {
        const conn = (navigator as unknown as { connection?: { saveData?: boolean } }).connection;
        if (conn?.saveData) return;
      } catch {
        // ignore navigator.connection errors
      }

      let kokoroCached = false;
      let koreanCached = false;
      try {
        const [kokoroInfo, koreanInfo] = await Promise.all([
          getKokoroCacheInfo().catch(() => null),
          getKoreanTtsCacheInfo().catch(() => null),
        ]);
        if (cancelled || dismissedRef.current || !enabledRef.current) return;
        kokoroCached = Boolean(kokoroInfo?.cached);
        koreanCached = Boolean(koreanInfo?.cached);
      } catch {
        // 캐시 확인 실패 시에도 사전 다운로드를 시도합니다.
      }
      if (kokoroCached && koreanCached) return;

      const updateProgress = (msg: string) => {
        if (cancelled || dismissedRef.current) return;
        setBanner((prev) => {
          if (!prev || prev.phase !== 'loading') return prev;
          return {
            ...prev,
            message: msg,
            percent: extractPercent(msg) ?? prev.percent,
          };
        });
      };

      let kokoroLabel = '';
      let koreanLabel = '';

      if (!kokoroCached) {
        setBanner({
          phase: 'loading',
          stepLabel: koreanCached ? '영어 무료 모델 (Kokoro)' : '1/2 · 영어 무료 모델 (Kokoro)',
          message: '무료 영어 음성 모델을 준비하고 있습니다...',
          percent: null,
        });
        const result = await preloadKokoroModel(updateProgress);
        if (cancelled || dismissedRef.current) return;
        if (result.status === 'error') {
          showError('무료 영어 음성 모델 자동 준비에 실패했습니다. 음원 생성 시 다시 시도됩니다.');
          return;
        }
        kokoroLabel = result.deviceLabel || '';
      }

      if (!koreanCached) {
        setBanner({
          phase: 'loading',
          stepLabel: kokoroCached
            ? '한국어 무료 모델 (Supertonic)'
            : '2/2 · 한국어 무료 모델 (Supertonic)',
          message: '무료 한국어 안내 음성 모델을 준비하고 있습니다...',
          percent: null,
        });
        const result = await preloadKoreanTtsModel(updateProgress);
        if (cancelled || dismissedRef.current) return;
        if (result.status === 'error') {
          showError('한국어 무료 음성 모델 자동 준비에 실패했습니다. 발문·안내 방송 생성 시 다시 시도됩니다.');
          return;
        }
        koreanLabel = result.deviceLabel || '';
      }

      const labelParts: string[] = [];
      if (kokoroLabel) labelParts.push(`영어: ${kokoroLabel}`);
      if (koreanLabel) labelParts.push(`한국어: ${koreanLabel}`);
      setBanner({
        phase: 'done',
        stepLabel: null,
        message: `무료 음성 모델(영어·한국어) 설치가 완료되었습니다${
          labelParts.length ? ` (${labelParts.join(' · ')})` : ''
        }. 이제 음원 생성이 빨라집니다.`,
        percent: 100,
      });
      hideTimer = window.setTimeout(() => {
        if (!cancelled) setBanner(null);
      }, 7000);
    };

    // 첫 화면 렌더링이 끝난 뒤 백그라운드로 시작합니다.
    const startTimer = window.setTimeout(() => {
      void start();
    }, 800);

    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
      if (hideTimer !== undefined) window.clearTimeout(hideTimer);
    };
  }, []);

  return {
    banner,
    dismiss: () => {
      dismissedRef.current = true;
      setBanner(null);
    },
  };
}

export const FreeTtsPreloadBanner: React.FC<{
  banner: FreeTtsPreloadBannerState | null;
  onDismiss: () => void;
}> = ({ banner, onDismiss }) => {
  if (!banner) return null;

  const isLoading = banner.phase === 'loading';
  const isError = banner.phase === 'error';
  const title = isLoading
    ? '무료 음성 모델 준비 중'
    : isError
    ? '무료 음성 모델 자동 준비 실패'
    : '무료 음성 모델 준비 완료';

  return (
    <div
      className="fixed bottom-4 right-4 z-40 w-[min(92vw,23rem)] print:hidden"
      role="status"
      aria-live="polite"
    >
      <div
        className={`rounded-xl border px-4 py-3 shadow-xl text-xs ${
          isError
            ? 'bg-red-50 border-red-300 text-red-800'
            : isLoading
            ? 'bg-white border-[#357DC7]/40 text-slate-700'
            : 'bg-emerald-50 border-emerald-300 text-emerald-800'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {isError ? (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          ) : isLoading ? (
            <RefreshCw className="w-4 h-4 text-[#357DC7] shrink-0 mt-0.5 animate-spin" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          )}
          <div className="flex-1 min-w-0">
            <div className="font-bold flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5" />
              {title}
            </div>
            {isLoading && banner.stepLabel && (
              <div className="mt-1 inline-flex items-center px-1.5 py-0.5 rounded-md bg-[#EAF2FB] text-[#09396A] text-[10px] font-extrabold">
                {banner.stepLabel}
              </div>
            )}
            <div className="mt-1 text-[11px] leading-relaxed break-words">
              {banner.message}
            </div>
            {isLoading && (
              <>
                <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#357DC7] transition-all duration-300"
                    style={{ width: `${banner.percent ?? 5}%` }}
                  />
                </div>
                <div className="mt-1 text-[10px] text-slate-500">
                  영어·한국어 모델을 최초 1회만 설치합니다(약 380~440MB). 완료될 때까지 이 창을 닫지 마세요.
                </div>
              </>
            )}
          </div>
          {!isLoading && (
            <button
              type="button"
              onClick={onDismiss}
              className="text-slate-400 hover:text-slate-600 p-0.5 shrink-0"
              aria-label="알림 닫기"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
