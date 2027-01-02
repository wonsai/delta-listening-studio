import { Mp3Encoder } from '@breezystack/lamejs';
import { OFFLINE } from '../edition';
import { ListeningItem, TtsConfig } from '../types/assessment';
import { synthesizeLocal } from './localTts';
import { assignVoices, parseScript, ScriptSegment } from './wordUtils';
import {
  idbClearModelAssets,
  idbGetModelAsset,
  idbGetSetting,
  idbListModelAssetsMeta,
  idbPutModelAsset,
  idbSetSetting,
  isFileProtocolEnv,
  requestPersistentStorage,
} from './persistentStorage';

export const GEMINI_VOICES: { id: string; label: string; gender: 'F' | 'M' }[] = [
  { id: 'Kore', label: 'Kore · 미국 여성 (명료·아나운서 톤)', gender: 'F' },
  { id: 'Aoede', label: 'Aoede · 미국 여성 (자연스러운 대화 톤)', gender: 'F' },
  { id: 'Zephyr', label: 'Zephyr · 미국 여성 (밝고 친근한 톤)', gender: 'F' },
  { id: 'Leda', label: 'Leda · 여성 (부드럽고 차분한 톤)', gender: 'F' },
  { id: 'Puck', label: 'Puck · 미국 남성 (표준 회화·학생 톤)', gender: 'M' },
  { id: 'Charon', label: 'Charon · 미국 남성 (차분·신뢰감 있는 톤)', gender: 'M' },
  { id: 'Fenrir', label: 'Fenrir · 남성 (깊고 또렷한 강연 톤)', gender: 'M' },
  { id: 'Orus', label: 'Orus · 남성 (단정한 안내 방송 톤)', gender: 'M' },
];

/** 오프라인 버전에서 Supertonic 3 영어 성우를 구분하는 접두사 */
const SUPERTONIC_ENGLISH_PREFIX = 'st3_';

export const KOKORO_VOICES: { id: string; label: string; gender: 'F' | 'M' }[] = [
  { id: 'af_heart', label: 'Heart · 미국 여성 (원어민 표준)', gender: 'F' },
  { id: 'af_bella', label: 'Bella · 미국 여성 (또렷한 발음)', gender: 'F' },
  { id: 'af_sarah', label: 'Sarah · 미국 여성 (안내·담화 추천)', gender: 'F' },
  { id: 'bf_emma', label: 'Emma · 영국 여성 (영국식 억양)', gender: 'F' },
  { id: 'am_fenrir', label: 'Fenrir · 미국 남성 (기본 · 깊은 톤)', gender: 'M' },
  ...(OFFLINE ? [{ id: 'am_puck', label: 'Puck · 미국 남성 (밝은 톤)', gender: 'M' as const }] : []),
  { id: 'am_michael', label: 'Michael · 미국 남성', gender: 'M' },
  { id: 'am_adam', label: 'Adam · 미국 남성 (차분한 톤)', gender: 'M' },
  { id: 'bm_george', label: 'George · 영국 남성 (영국식 억양)', gender: 'M' },
  ...(OFFLINE
    ? (['F1', 'F2', 'F3', 'F4', 'F5', 'M1', 'M2', 'M3', 'M4', 'M5'] as const).map((v) => ({
        id: `${SUPERTONIC_ENGLISH_PREFIX}${v}`,
        label: `Supertonic 3 ${v} · ${v[0] === 'F' ? '여성' : '남성'}`,
        gender: v[0] as 'F' | 'M',
      }))
    : []),
];

// Kokoro 브라우저 캐시 인스턴스
interface KokoroInstance {
  generate: (
    text: string,
    opts: { voice: string; speed: number }
  ) => Promise<{ audio: Float32Array; sampling_rate?: number }>;
}

let cachedKokoro: KokoroInstance | null = null;
let cachedKokoroDeviceLabel = '';

const KOKORO_CACHE_NAME = 'delta-kokoro-cache-v1';
const KOKORO_CFG_STORAGE_KEY = 'delta_kokoro_cached_cfg';

interface KokoroEngineConfig {
  device: string;
  dtype: string;
  label: string;
}

export interface KokoroCacheInfo {
  cached: boolean;
  totalBytes: number;
  fileCount: number;
  configLabel: string;
  isFileProtocol: boolean;
}

let kokoroFetchCacheInstalled = false;
const kokoroCacheHitUrls = new Set<string>();
const pendingKokoroCacheWrites = new Set<Promise<void>>();

function isKokoroCacheableUrl(rawUrl: string): boolean {
  return (
    rawUrl.includes('huggingface.co/onnx-community/Kokoro-82M') ||
    rawUrl.includes('huggingface.co/onnx-community/Supertonic-TTS') ||
    rawUrl.includes('cdn.jsdelivr.net/npm/kokoro-js') ||
    rawUrl.includes('esm.sh/kokoro-js') ||
    rawUrl.includes('cdn.jsdelivr.net/npm/onnxruntime-web') ||
    rawUrl.includes('cdn.jsdelivr.net/npm/@huggingface/transformers') ||
    rawUrl.includes('esm.sh/@huggingface/transformers')
  );
}

function isKokoroModelAssetUrl(rawUrl: string): boolean {
  return (
    rawUrl.includes('huggingface.co/onnx-community/Kokoro-82M') ||
    rawUrl.includes('cdn.jsdelivr.net/npm/kokoro-js')
  );
}

function installKokoroFetchCache(): void {
  if (kokoroFetchCacheInstalled) return;
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  kokoroFetchCacheInstalled = true;

  const origFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
        ? input.href
        : input.url;

    if (!rawUrl || !isKokoroCacheableUrl(rawUrl)) {
      return origFetch(input, init);
    }

    const method = (
      init?.method ||
      (typeof Request !== 'undefined' && input instanceof Request ? input.method : 'GET')
    ).toUpperCase();

    if (method !== 'GET' && method !== 'HEAD') {
      return origFetch(input, init);
    }

    const reqHeaders = new Headers(
      init?.headers ||
        (typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined)
    );
    if (reqHeaders.has('range')) {
      return origFetch(input, init);
    }

    try {
      const idbHit = await idbGetModelAsset(rawUrl);
      if (idbHit) {
        kokoroCacheHitUrls.add(rawUrl);
        if (method === 'HEAD') {
          return new Response(null, {
            status: 200,
            headers: {
              'content-type': idbHit.contentType || 'application/octet-stream',
              'content-length': String(idbHit.size || idbHit.blob.size),
            },
          });
        }
        return new Response(idbHit.blob, {
          status: 200,
          headers: {
            'content-type': idbHit.contentType || 'application/octet-stream',
            'content-length': String(idbHit.blob.size),
          },
        });
      }
    } catch {
      // IndexedDB lookup failed; fall through to Cache API / network
    }

    if (method === 'GET' && typeof caches !== 'undefined') {
      try {
        for (const cacheName of [KOKORO_CACHE_NAME, 'transformers-cache']) {
          const cache = await caches.open(cacheName).catch(() => null);
          const matched = cache ? await cache.match(rawUrl).catch(() => undefined) : undefined;
          if (matched && matched.ok) {
            kokoroCacheHitUrls.add(rawUrl);
            const mirrorClone = matched.clone();
            const mirrorTask = (async () => {
              const blob = await mirrorClone.blob();
              if (blob.size > 0) {
                await idbPutModelAsset({
                  url: rawUrl,
                  blob,
                  contentType: matched.headers.get('content-type') || 'application/octet-stream',
                  size: blob.size,
                  savedAt: Date.now(),
                });
              }
            })()
              .catch(() => {
                // ignore background mirror errors
              })
              .finally(() => {
                pendingKokoroCacheWrites.delete(mirrorTask);
              });
            pendingKokoroCacheWrites.add(mirrorTask);
            return matched;
          }
        }
      } catch {
        // ignore Cache API errors
      }
    }

    const res = await origFetch(input, init);
    if (method === 'GET' && res.ok && res.status === 200) {
      try {
        const clone = res.clone();
        const contentType = res.headers.get('content-type') || 'application/octet-stream';
        const writeTask = (async () => {
          const blob = await clone.blob();
          if (blob.size <= 0) return;
          // 모델 파일은 IndexedDB에만 저장합니다(Cache API 중복 저장으로 저장공간이 2배로 늘어나는 것 방지).
          await idbPutModelAsset({
            url: rawUrl,
            blob,
            contentType,
            size: blob.size,
            savedAt: Date.now(),
          });
        })()
          .catch(() => {
            // ignore cache write errors
          })
          .finally(() => {
            pendingKokoroCacheWrites.delete(writeTask);
          });
        pendingKokoroCacheWrites.add(writeTask);
      } catch {
        // clone failed; still return original response
      }
    }

    return res;
  };
}

async function loadSavedKokoroConfig(): Promise<KokoroEngineConfig | null> {
  const parseCfg = (raw: string | null): KokoroEngineConfig | null => {
    if (!raw) return null;
    try {
      const obj = JSON.parse(raw) as Partial<KokoroEngineConfig>;
      if (
        typeof obj?.device === 'string' &&
        typeof obj?.dtype === 'string' &&
        typeof obj?.label === 'string'
      ) {
        return { device: obj.device, dtype: obj.dtype, label: obj.label };
      }
    } catch {
      // ignore invalid JSON
    }
    return null;
  };

  try {
    const lsCfg = parseCfg(localStorage.getItem(KOKORO_CFG_STORAGE_KEY));
    if (lsCfg) return lsCfg;
  } catch {
    // ignore storage errors
  }
  const idbCfg = parseCfg(await idbGetSetting(KOKORO_CFG_STORAGE_KEY));
  if (idbCfg) {
    try {
      localStorage.setItem(KOKORO_CFG_STORAGE_KEY, JSON.stringify(idbCfg));
    } catch {
      // ignore storage errors
    }
  }
  return idbCfg;
}

async function saveKokoroConfig(cfg: KokoroEngineConfig): Promise<void> {
  const serialized = JSON.stringify(cfg);
  try {
    localStorage.setItem(KOKORO_CFG_STORAGE_KEY, serialized);
  } catch {
    // ignore storage errors
  }
  await idbSetSetting(KOKORO_CFG_STORAGE_KEY, serialized);
}

const SUPPORTED_KOKORO_ONNX_RE = /\/onnx\/model_(?:q4f16|fp16|quantized)\.onnx(?:\?|$)/i;

function isSupportedKokoroModelUrl(url: string): boolean {
  return SUPPORTED_KOKORO_ONNX_RE.test(url);
}

export async function getKokoroCacheInfo(): Promise<KokoroCacheInfo> {
  if (OFFLINE) {
    return { cached: true, totalBytes: 0, fileCount: 0, configLabel: '내장', isFileProtocol: false };
  }
  const isFileProtocol = isFileProtocolEnv();
  const savedCfg = await loadSavedKokoroConfig();
  const metaList = await idbListModelAssetsMeta();
  const kokoroMeta = metaList.filter((m) => isKokoroModelAssetUrl(m.url));
  // 구형 fp32/model.onnx·q4/model_q4.onnx 캐시는 새 기본값(q4f16·fp16·q8)으로 인정하지 않습니다.
  const hasOnnxInIdb = kokoroMeta.some((m) => isSupportedKokoroModelUrl(m.url));

  if (hasOnnxInIdb) {
    const totalBytes = kokoroMeta.reduce((acc, m) => acc + (m.size || 0), 0);
    return {
      cached: true,
      totalBytes,
      fileCount: kokoroMeta.length,
      configLabel: savedCfg?.label || '',
      isFileProtocol,
    };
  }

  // IndexedDB가 비어 있으면 Cache API(transformers-cache / delta-kokoro-cache-v1) 확인
  if (typeof caches !== 'undefined') {
    try {
      let hasOnnxInCacheApi = false;
      let totalBytes = 0;
      let fileCount = 0;
      const seenUrls = new Set<string>();
      for (const name of [KOKORO_CACHE_NAME, 'transformers-cache']) {
        const cache = await caches.open(name).catch(() => null);
        if (!cache) continue;
        const keys = await cache.keys().catch(() => [] as Request[]);
        for (const req of keys) {
          if (!isKokoroModelAssetUrl(req.url) || seenUrls.has(req.url)) continue;
          seenUrls.add(req.url);
          fileCount++;
          if (isSupportedKokoroModelUrl(req.url)) hasOnnxInCacheApi = true;
          const res = await cache.match(req).catch(() => undefined);
          const len = Number(res?.headers.get('content-length') || '0');
          if (len > 0) totalBytes += len;
        }
      }
      if (hasOnnxInCacheApi) {
        return {
          cached: true,
          totalBytes,
          fileCount,
          configLabel: savedCfg?.label || '',
          isFileProtocol,
        };
      }
    } catch {
      // ignore Cache API errors
    }
  }

  return {
    cached: false,
    totalBytes: 0,
    fileCount: 0,
    configLabel: savedCfg?.label || '',
    isFileProtocol,
  };
}

export async function clearKokoroModelCache(): Promise<void> {
  cachedKokoro = null;
  cachedKokoroDeviceLabel = '';
  cachedSupertonic = null;
  cachedSupertonicDeviceLabel = '';
  kokoroCacheHitUrls.clear();
  await idbClearModelAssets();
  if (typeof caches !== 'undefined') {
    await Promise.allSettled([
      caches.delete(KOKORO_CACHE_NAME),
      caches.delete('transformers-cache'),
    ]);
  }
  try {
    localStorage.removeItem(KOKORO_CFG_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
  await idbSetSetting(KOKORO_CFG_STORAGE_KEY, '');
}

export interface KokoroPreloadResult {
  status: 'cached' | 'downloaded' | 'error';
  message: string;
  deviceLabel?: string;
}

export interface KoreanTtsPreloadResult {
  status: 'cached' | 'downloaded' | 'error';
  message: string;
  deviceLabel?: string;
}

const SUPERTONIC_REQUIRED_FILES = [
  '/onnx/text_encoder.onnx',
  '/onnx/text_encoder.onnx_data',
  '/onnx/latent_denoiser.onnx',
  '/onnx/latent_denoiser.onnx_data',
  '/onnx/voice_decoder.onnx',
  '/onnx/voice_decoder.onnx_data',
];

export async function getKoreanTtsCacheInfo(): Promise<{
  cached: boolean;
  totalBytes: number;
  fileCount: number;
}> {
  try {
    const metaList = await idbListModelAssetsMeta();
    const koMeta = metaList.filter((m) => m.url.includes('Supertonic-TTS-2-ONNX'));
    const hasAllRequired = SUPERTONIC_REQUIRED_FILES.every((suffix) =>
      koMeta.some((m) => m.url.includes(suffix))
    );
    return {
      cached: hasAllRequired,
      totalBytes: koMeta.reduce((acc, m) => acc + (m.size || 0), 0),
      fileCount: koMeta.length,
    };
  } catch {
    return { cached: false, totalBytes: 0, fileCount: 0 };
  }
}

/**
 * 최초 접속 시 무료 한국어 안내 TTS(Supertonic) 모델을 미리 내려받아 영구 저장합니다.
 */
export async function preloadKoreanTtsModel(
  onProgress?: (msg: string) => void
): Promise<KoreanTtsPreloadResult> {
  if (isFileProtocolEnv()) {
    return {
      status: 'error',
      message: 'file:// 환경에서는 한국어 음성 모델을 영구 저장할 수 없습니다.',
    };
  }

  const before = await getKoreanTtsCacheInfo();
  if (before.cached) {
    const message = '무료 한국어 음성 모델이 이미 설치되어 있습니다.';
    onProgress?.(message);
    return { status: 'cached', message };
  }

  onProgress?.('무료 한국어 안내 음성 모델(Supertonic)을 미리 내려받아 설치하고 있습니다...');
  try {
    await loadKoreanFreeTtsEngine(onProgress);
    const label = cachedSupertonicDeviceLabel || '';
    const message = `무료 한국어 음성 모델 설치가 완료되었습니다${label ? ` (${label})` : ''}.`;
    onProgress?.(message);
    return { status: 'downloaded', message, deviceLabel: label };
  } catch (e) {
    return {
      status: 'error',
      message: e instanceof Error ? e.message : String(e),
    };
  }
}

/**
 * 최초 접속 시 무료 Kokoro TTS 모델을 미리 내려받아 브라우저에 영구 저장합니다.
 * 이미 캐시가 있으면 다운로드하지 않고 즉시 반환합니다.
 */
export async function preloadKokoroModel(
  onProgress?: (msg: string) => void
): Promise<KokoroPreloadResult> {
  if (isFileProtocolEnv()) {
    return {
      status: 'error',
      message: 'file:// 환경에서는 무료 음성 모델을 영구 저장할 수 없습니다.',
    };
  }

  try {
    const before = await getKokoroCacheInfo();
    if (before.cached) {
      const message = `무료 음성 모델이 이미 설치되어 있습니다${
        before.configLabel ? ` (${before.configLabel})` : ''
      }.`;
      onProgress?.(message);
      return {
        status: 'cached',
        message,
        deviceLabel: before.configLabel,
      };
    }
  } catch {
    // 캐시 확인에 실패해도 사전 다운로드를 계속 진행합니다.
  }

  onProgress?.('무료 음성 모델을 미리 내려받아 설치하고 있습니다...');
  try {
    await loadKokoroEngine(onProgress);
    const after = await getKokoroCacheInfo();
    const label = cachedKokoroDeviceLabel || after.configLabel || '';
    const message = `무료 음성 모델 설치가 완료되었습니다${
      label ? ` (${label})` : ''
    }. 이제 음원 생성이 빨라집니다.`;
    onProgress?.(message);
    return { status: 'downloaded', message, deviceLabel: label };
  } catch (e) {
    return {
      status: 'error',
      message: e instanceof Error ? e.message : String(e),
    };
  }
}

function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

interface WebGpuAdapterLike {
  features?: { has?: (name: string) => boolean };
}

async function detectWebGpuCapabilities(): Promise<{ available: boolean; fp16: boolean }> {
  try {
    const nav = navigator as Navigator & {
      gpu?: { requestAdapter: () => Promise<WebGpuAdapterLike | null> };
    };
    if (!nav?.gpu?.requestAdapter) return { available: false, fp16: false };
    const adapter = await nav.gpu.requestAdapter();
    if (!adapter) return { available: false, fp16: false };
    let fp16 = false;
    try {
      fp16 = Boolean(adapter.features?.has?.('shader-f16'));
    } catch {
      fp16 = false;
    }
    return { available: true, fp16 };
  } catch {
    return { available: false, fp16: false };
  }
}

async function hasWebGpuAdapter(): Promise<boolean> {
  const caps = await detectWebGpuCapabilities();
  return caps.available;
}

let kokoroLoadPromise: Promise<KokoroInstance> | null = null;
const kokoroProgressListeners = new Set<(msg: string) => void>();

function emitKokoroProgress(msg: string): void {
  for (const listener of Array.from(kokoroProgressListeners)) {
    try {
      listener(msg);
    } catch {
      // ignore progress listener errors
    }
  }
}

type TransformersEnvLike = {
  useBrowserCache?: boolean;
  useCustomCache?: boolean;
};

async function disableTransformersBrowserCache(
  transformerModuleUrls: string[],
  modEnv?: TransformersEnvLike | null
): Promise<void> {
  const envs: TransformersEnvLike[] = [];
  if (modEnv && typeof modEnv === 'object') envs.push(modEnv);
  for (const url of transformerModuleUrls) {
    try {
      const m = (await import(/* @vite-ignore */ url)) as { env?: TransformersEnvLike };
      if (m?.env) envs.push(m.env);
    } catch {
      // ignore module env lookup errors
    }
  }
  for (const env of envs) {
    try {
      env.useBrowserCache = false;
      env.useCustomCache = false;
    } catch {
      // ignore read-only env errors
    }
  }
}

/** 오프라인 버전: 프로그램에 내장된 Kokoro / Supertonic 3로 영어를 합성합니다. */
function createLocalEnglishEngine(onProgress?: (msg: string) => void): KokoroInstance {
  return {
    generate: async (text, { voice, speed }) => {
      const isSupertonic = voice.startsWith(SUPERTONIC_ENGLISH_PREFIX);
      const out = await synthesizeLocal(
        {
          engine: isSupertonic ? 'supertonic' : 'kokoro',
          text,
          voice: isSupertonic ? voice.slice(SUPERTONIC_ENGLISH_PREFIX.length) : voice,
          lang: 'en',
          speed,
        },
        onProgress
      );
      // 한 문항에서 두 모델의 성우를 섞어 써도 되도록 출력 샘플레이트를 통일합니다.
      return { audio: await resamplePcmTo48k(out.pcm, out.sampleRate), sampling_rate: 48000 };
    },
  };
}

async function loadKokoroEngine(onProgress?: (msg: string) => void): Promise<KokoroInstance> {
  if (OFFLINE) return createLocalEnglishEngine(onProgress);
  if (cachedKokoro) return cachedKokoro;
  if (onProgress) kokoroProgressListeners.add(onProgress);
  if (!kokoroLoadPromise) {
    kokoroLoadPromise = loadKokoroEngineInternal(emitKokoroProgress).finally(() => {
      kokoroLoadPromise = null;
    });
  }
  try {
    return await kokoroLoadPromise;
  } finally {
    if (onProgress) kokoroProgressListeners.delete(onProgress);
  }
}

async function loadKokoroEngineInternal(onProgress?: (msg: string) => void): Promise<KokoroInstance> {
  if (OFFLINE) throw new Error('오프라인 버전은 내장 음성만 사용합니다.');
  if (cachedKokoro) return cachedKokoro;
  void requestPersistentStorage();
  installKokoroFetchCache();
  kokoroCacheHitUrls.clear();

  const cacheInfo = await getKokoroCacheInfo();
  onProgress?.(
    cacheInfo.cached
      ? '저장된 무료 원어민 TTS 모델과 모듈을 불러오는 중...'
      : '브라우저 무료 원어민 TTS 모듈을 불러오는 중...'
  );
  await yieldToBrowser();

  let mod: {
    KokoroTTS: {
      from_pretrained: (
        repo: string,
        opts: {
          dtype: string;
          device: string;
          progress_callback?: (p: {
            status?: string;
            file?: string;
            progress?: number;
            loaded?: number;
            total?: number;
          }) => void;
        }
      ) => Promise<KokoroInstance>;
    };
  } | null = null;

  const cdnUrls = [
    'https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm',
    'https://esm.sh/kokoro-js@1.2.1',
  ];
  let importErr = '';
  let importedUrl = '';
  for (const url of cdnUrls) {
    try {
      mod = await import(/* @vite-ignore */ url);
      if (mod?.KokoroTTS?.from_pretrained) {
        importedUrl = url;
        break;
      }
    } catch (e) {
      importErr = e instanceof Error ? e.message : String(e);
    }
  }

  if (!mod?.KokoroTTS?.from_pretrained) {
    throw new Error(
      `브라우저 무료 TTS 모듈을 내려받지 못했습니다(${importErr || 'CDN 차단/네트워크 오류'}). 인터넷 연결이나 학교 방화벽을 확인하거나 Gemini 원어민 TTS 엔진을 선택해 주세요.`
    );
  }

  // transformers.js 내부 Cache API 저장을 끄고 앱의 IndexedDB 캐시만 사용합니다(중복 저장 방지).
  await disableTransformersBrowserCache(
    importedUrl.includes('esm.sh')
      ? ['https://esm.sh/@huggingface/transformers@3.5.1']
      : ['https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1/+esm']
  );

  const webgpu = await detectWebGpuCapabilities();
  const savedCfg = await loadSavedKokoroConfig();
  const webgpuFp16Ok = webgpu.available && webgpu.fp16;
  // 대용량 fp32(약 310MB)·q4(약 291MB) 모델은 더 이상 기본값으로 사용하지 않습니다.
  // 웹GPU(shader-f16 지원)는 q4f16→fp16→WASM q8, 그 외에는 WASM q8(약 88MB)만 사용합니다.
  const defaultConfigs: KokoroEngineConfig[] = webgpuFp16Ok
    ? [
        { device: 'webgpu', dtype: 'q4f16', label: 'WebGPU 고속(q4f16)' },
        { device: 'webgpu', dtype: 'fp16', label: 'WebGPU 표준(fp16)' },
        { device: 'wasm', dtype: 'q8', label: 'WASM 표준(q8)' },
      ]
    : [{ device: 'wasm', dtype: 'q8', label: 'WASM 표준(q8)' }];

  const isSupportedSavedCfg =
    !!savedCfg &&
    ((savedCfg.device === 'wasm' && savedCfg.dtype === 'q8') ||
      (savedCfg.device === 'webgpu' &&
        webgpuFp16Ok &&
        (savedCfg.dtype === 'q4f16' || savedCfg.dtype === 'fp16')));

  const configs: KokoroEngineConfig[] = [];
  if (savedCfg && isSupportedSavedCfg) {
    configs.push(savedCfg);
  }
  for (const c of defaultConfigs) {
    if (!configs.some((x) => x.device === c.device && x.dtype === c.dtype)) {
      configs.push(c);
    }
  }

  let lastLoadErr = '';
  for (const cfg of configs) {
    let lastPct = -1;
    onProgress?.(
      cacheInfo.cached
        ? `저장된 무료 원어민 음성 모델 불러오는 중... (${cfg.label} · 재다운로드 없음)`
        : `무료 원어민 음성 모델 준비 중... (${cfg.label} · 최초 1회 다운로드 후 영구 저장)`
    );
    await yieldToBrowser();

    try {
      const instance = await mod.KokoroTTS.from_pretrained(
        'onnx-community/Kokoro-82M-v1.0-ONNX',
        {
          dtype: cfg.dtype,
          device: cfg.device,
          progress_callback: (p) => {
            if (!p) return;
            if (p.status === 'ready') {
              onProgress?.(`무료 원어민 TTS 엔진(${cfg.label}) 준비 완료! 음성 합성 시작...`);
              return;
            }
            const usingCache =
              cacheInfo.cached ||
              Array.from(kokoroCacheHitUrls).some((u) => /\.onnx(\?|$)/i.test(u));
            if (typeof p.progress === 'number') {
              const pct = Math.min(100, Math.max(0, Math.round(p.progress)));
              if (pct !== lastPct) {
                lastPct = pct;
                const mbInfo =
                  typeof p.loaded === 'number' && typeof p.total === 'number' && p.total > 0
                    ? ` · ${(p.loaded / 1048576).toFixed(1)}MB/${(p.total / 1048576).toFixed(1)}MB`
                    : '';
                onProgress?.(
                  usingCache
                    ? `저장된 무료 원어민 음성 모델 불러오는 중... ${pct}% (${cfg.label} · 재다운로드 없음)`
                    : `원어민 음성 모델 다운로드 중... ${pct}%${mbInfo} (${cfg.label} · 최초 1회 다운로드 후 영구 저장)`
                );
              }
            } else if (p.status === 'initiate' && p.file) {
              onProgress?.(
                usingCache
                  ? `저장된 음성 모델 확인 중... (${p.file})`
                  : `음성 모델 파일 연결 중... (${p.file})`
              );
            }
          },
        }
      );

      // 방금 받은 모델/음성 파일이 IndexedDB에 완전히 기록될 때까지 대기
      if (pendingKokoroCacheWrites.size > 0) {
        onProgress?.(`무료 원어민 음성 모델을 브라우저에 영구 저장 중... (${cfg.label})`);
        await Promise.allSettled(Array.from(pendingKokoroCacheWrites));
      }
      await saveKokoroConfig(cfg);

      cachedKokoro = instance;
      cachedKokoroDeviceLabel = cfg.label;
      return instance;
    } catch (e) {
      cachedKokoro = null;
      lastLoadErr = e instanceof Error ? e.message : String(e);
    }
  }

  throw new Error(
    `브라우저 무료 음성 모델(Kokoro ONNX) 초기화에 실패했습니다. 학교/기관 방화벽에서 HuggingFace(huggingface.co) 다운로드가 차단되었거나 브라우저 메모리가 부족할 수 있습니다. (${lastLoadErr || '모델 로드 실패'})`
  );
}

/**
 * 영어듣기 평가용 맑은 3화음 차임벨("딩-동-댕") PCM 생성 (sampleRate 기준)
 */
function createExamChimePcm(sampleRate: number): Float32Array {
  const notes = [
    { freq: 523.25, start: 0.0, dur: 0.42 }, // C5
    { freq: 659.25, start: 0.28, dur: 0.42 }, // E5
    { freq: 783.99, start: 0.56, dur: 0.65 }, // G5
  ];
  const totalSec = 1.55; // 벨 울림 + 짧은 여백
  const len = Math.floor(sampleRate * totalSec);
  const out = new Float32Array(len);

  for (const n of notes) {
    const startIdx = Math.floor(n.start * sampleRate);
    const durSamples = Math.floor(n.dur * sampleRate);
    for (let i = 0; i < durSamples && startIdx + i < len; i++) {
      const t = i / sampleRate;
      const attack = Math.min(1, i / (0.012 * sampleRate));
      const decay = Math.exp(-4.2 * (t / n.dur));
      const sample =
        (Math.sin(2 * Math.PI * n.freq * t) * 0.75 +
          Math.sin(2 * Math.PI * (n.freq * 2) * t) * 0.2) *
        attack *
        decay *
        0.24;
      out[startIdx + i] += sample;
    }
  }
  return out;
}

/**
 * Base64 인코딩된 오디오(WAV 컨테이너 또는 16-bit Little-Endian Raw PCM)를 Float32Array로 디코딩
 */
function decodeGeminiAudioToFloat32(
  b64: string,
  mimeType?: string
): { samples: Float32Array; sampleRate: number } {
  const binary = atob(b64);
  const byteLen = binary.length;
  const bytes = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  // RIFF/WAVE 헤더가 포함된 경우 헤더를 분리하고 실제 data 청크만 추출
  const isRiffWav =
    byteLen >= 44 &&
    bytes[0] === 0x52 && // 'R'
    bytes[1] === 0x49 && // 'I'
    bytes[2] === 0x46 && // 'F'
    bytes[3] === 0x46 && // 'F'
    bytes[8] === 0x57 && // 'W'
    bytes[9] === 0x41 && // 'A'
    bytes[10] === 0x56 && // 'V'
    bytes[11] === 0x45; // 'E'

  if (isRiffWav) {
    const headerView = new DataView(bytes.buffer, bytes.byteOffset, byteLen);
    const numChannels = Math.max(1, headerView.getUint16(22, true) || 1);
    const sampleRate = headerView.getUint32(24, true) || 24000;
    const bitsPerSample = headerView.getUint16(34, true) || 16;

    let dataOffset = 44;
    let dataSize = byteLen - 44;
    let cursor = 12;
    while (cursor + 8 <= byteLen) {
      const id = String.fromCharCode(
        bytes[cursor],
        bytes[cursor + 1],
        bytes[cursor + 2],
        bytes[cursor + 3]
      );
      const chunkSize = headerView.getUint32(cursor + 4, true);
      if (id === 'data') {
        dataOffset = cursor + 8;
        dataSize = Math.min(chunkSize, byteLen - dataOffset);
        break;
      }
      cursor += 8 + chunkSize + (chunkSize % 2);
    }

    const bytesPerSample = Math.max(2, Math.floor(bitsPerSample / 8));
    const frameSize = bytesPerSample * numChannels;
    const frameCount = Math.floor(dataSize / frameSize);
    const pcmView = new DataView(
      bytes.buffer,
      bytes.byteOffset + dataOffset,
      frameCount * frameSize
    );
    const float32 = new Float32Array(frameCount);

    for (let i = 0; i < frameCount; i++) {
      let sum = 0;
      for (let ch = 0; ch < numChannels; ch++) {
        const pos = i * frameSize + ch * bytesPerSample;
        const int16 = pcmView.getInt16(pos, true);
        sum += int16 < 0 ? int16 / 32768 : int16 / 32767;
      }
      float32[i] = sum / numChannels;
    }

    return { samples: float32, sampleRate };
  }

  // Raw 16-bit Little-Endian PCM (기본 24kHz 또는 mimeType의 rate 파라미터)
  const rateMatch = mimeType?.match(/rate=(\d+)/i);
  const sampleRate = rateMatch ? Number(rateMatch[1]) || 24000 : 24000;
  const sampleCount = Math.floor(byteLen / 2);
  const view = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    const int16 = view.getInt16(i * 2, true);
    float32[i] = int16 < 0 ? int16 / 32768 : int16 / 32767;
  }
  return { samples: float32, sampleRate };
}

/**
 * 임의 샘플레이트 PCM을 지정된 목표 샘플레이트로 변환 (배속 반영 지원)
 */
async function resamplePcm(
  pcm: Float32Array,
  sourceRate: number,
  targetRate: number,
  speedMultiplier = 1.0
): Promise<Float32Array> {
  const effectiveSpeed = Math.max(0.65, Math.min(1.45, speedMultiplier));
  if (sourceRate === targetRate && Math.abs(effectiveSpeed - 1.0) < 0.01) {
    return pcm;
  }
  try {
    const outLength = Math.max(
      1,
      Math.ceil((pcm.length * targetRate) / (sourceRate * effectiveSpeed))
    );
    const offline = new OfflineAudioContext(1, outLength, targetRate);
    const buffer = offline.createBuffer(1, pcm.length, sourceRate);
    buffer.copyToChannel(new Float32Array(pcm), 0);
    const src = offline.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = effectiveSpeed;
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    return new Float32Array(rendered.getChannelData(0));
  } catch {
    // OfflineAudioContext 미지원 환경 선형 보간 백업
    const ratio = (sourceRate * effectiveSpeed) / targetRate;
    const outLen = Math.max(1, Math.floor(pcm.length / ratio));
    const out = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const a = pcm[idx] ?? 0;
      const b = pcm[Math.min(pcm.length - 1, idx + 1)] ?? a;
      out[i] = a + (b - a) * frac;
    }
    return out;
  }
}

/**
 * DELTA 원본 검증 로직: 24kHz PCM을 48kHz로 고품질 리샘플링 (MPEG-1 MP3 안정 인코딩용)
 * playbackSpeed가 1.0이 아닌 경우 발화 속도 배율도 함께 반영
 */
async function resamplePcmTo48k(
  pcm: Float32Array,
  sourceRate: number,
  speedMultiplier = 1.0
): Promise<Float32Array> {
  return resamplePcm(pcm, sourceRate, 48000, speedMultiplier);
}

/**
 * 48kHz Mono Float32Array → 64kbps MP3 Blob (@breezystack/lamejs)
 */
function encodeMp3From48k(pcm48k: Float32Array, kbps = 64): Blob {
  const encoder = new Mp3Encoder(1, 48000, kbps);
  const samples = new Int16Array(pcm48k.length);
  for (let i = 0; i < pcm48k.length; i++) {
    const s = Math.max(-1, Math.min(1, pcm48k[i]));
    samples[i] = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
  }

  const blockSize = 1152;
  const mp3Chunks: BlobPart[] = [];
  for (let i = 0; i < samples.length; i += blockSize) {
    const sub = samples.subarray(i, i + blockSize);
    const buf = encoder.encodeBuffer(sub);
    if (buf.length > 0) mp3Chunks.push(new Uint8Array(buf) as unknown as BlobPart);
  }
  const endBuf = encoder.flush();
  if (endBuf.length > 0) mp3Chunks.push(new Uint8Array(endBuf) as unknown as BlobPart);

  return new Blob(mp3Chunks, { type: 'audio/mpeg' });
}

function encodeWavFallback(pcm: Float32Array, sampleRate = 48000): Blob {
  const buffer = new ArrayBuffer(44 + pcm.length * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcm.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) {
    const s = Math.max(-1, Math.min(1, pcm[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 32768 : s * 32767, true);
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

export const FIXED_GEMINI_TTS_MODEL = 'gemini-3.8-flash-tts';

const SUPERTONIC_MODEL_ID = 'onnx-community/Supertonic-TTS-2-ONNX';
const SUPERTONIC_VOICE_BASE_URL =
  'https://huggingface.co/onnx-community/Supertonic-TTS-2-ONNX/resolve/main/voices';

export const KOREAN_TTS_VOICES: { id: string; label: string; gender: 'F' | 'M' }[] = [
  { id: 'F1', label: '한국어 여성 1 (F1 · 기본 안내)', gender: 'F' },
  { id: 'F2', label: '한국어 여성 2 (F2)', gender: 'F' },
  { id: 'F3', label: '한국어 여성 3 (F3)', gender: 'F' },
  { id: 'F4', label: '한국어 여성 4 (F4)', gender: 'F' },
  { id: 'F5', label: '한국어 여성 5 (F5)', gender: 'F' },
  { id: 'M1', label: '한국어 남성 1 (M1)', gender: 'M' },
  { id: 'M2', label: '한국어 남성 2 (M2)', gender: 'M' },
  { id: 'M3', label: '한국어 남성 3 (M3)', gender: 'M' },
  { id: 'M4', label: '한국어 남성 4 (M4)', gender: 'M' },
  { id: 'M5', label: '한국어 남성 5 (M5)', gender: 'M' },
];

export function normalizeKoreanVoiceId(voiceId?: string): string {
  const normalized = String(voiceId || '').trim().toUpperCase();
  return KOREAN_TTS_VOICES.some((v) => v.id === normalized) ? normalized : 'F1';
}

export function getSupertonicKoreanVoiceUrl(voiceId?: string): string {
  return `${SUPERTONIC_VOICE_BASE_URL}/${normalizeKoreanVoiceId(voiceId)}.bin`;
}

function getGeminiKoreanFallbackVoice(config: TtsConfig): string {
  const voiceId = normalizeKoreanVoiceId(config.koreanVoice);
  if (voiceId.startsWith('M')) {
    return config.geminiVoices.M || 'Puck';
  }
  return config.geminiVoices.W || 'Kore';
}

type SupertonicPipelineFn = (
  text: string,
  opts?: Record<string, unknown>
) => Promise<{ audio: Float32Array | number[]; sampling_rate?: number }>;

let cachedSupertonic: SupertonicPipelineFn | null = null;
let cachedSupertonicDeviceLabel = '';

const GEMINI_TTS_MODEL_PRIORITY = [
  'gemini-3.8-flash-tts',
  'gemini-2.5-flash-preview-tts',
  'gemini-2.5-pro-preview-tts',
];

const discoveredTtsModelsByKey = new Map<string, string[]>();
const exhaustedDailyTtsModelsByKey = new Map<string, Set<string>>();

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryInfo(errMsg: string): {
  isDailyLimit: boolean;
  retrySec: number;
  humanWait: string;
} {
  const retryMatch = errMsg.match(
    /retry in\s*(?:(\d+)h)?(?:(\d+)m)?(?:([\d.]+)s)?/i
  );
  const hours = retryMatch?.[1] ? parseInt(retryMatch[1], 10) : 0;
  const mins = retryMatch?.[2] ? parseInt(retryMatch[2], 10) : 0;
  const secs = retryMatch?.[3] ? parseFloat(retryMatch[3]) : 0;
  const retrySec = hours * 3600 + mins * 60 + secs;

  const isDailyLimit =
    /per day|free_tier_requests|limit:\s*10|daily/i.test(errMsg) ||
    hours > 0 ||
    retrySec > 60;

  let humanWait = '';
  if (hours > 0 && mins > 0) {
    humanWait = `약 ${hours}시간 ${mins}분`;
  } else if (hours > 0) {
    humanWait = `약 ${hours}시간`;
  } else if (mins > 0) {
    humanWait = `약 ${mins}분`;
  } else if (secs > 0) {
    humanWait = `약 ${Math.ceil(secs)}초`;
  }

  return { isDailyLimit, retrySec, humanWait };
}

async function getGeminiTtsModelCandidates(apiKey: string): Promise<string[]> {
  if (OFFLINE) return [];
  const key = apiKey.trim();
  let discovered = discoveredTtsModelsByKey.get(key);
  if (!discovered) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=${encodeURIComponent(
          key
        )}`,
        { signal: controller.signal }
      );
      clearTimeout(timer);
      if (res.ok) {
        const json = (await res.json()) as {
          models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
        };
        const rawList = Array.isArray(json?.models) ? json.models : [];
        const usableTts = rawList
          .filter((m) => {
            const methods = m.supportedGenerationMethods || [];
            if (!methods.includes('generateContent')) return false;
            const id = String(m.name || '').replace(/^models\//, '');
            return /^gemini-.*tts/i.test(id);
          })
          .map((m) => String(m.name || '').replace(/^models\//, ''));

        if (usableTts.length > 0) {
          const usableSet = new Set(usableTts);
          const ordered: string[] = [];
          for (const pref of GEMINI_TTS_MODEL_PRIORITY) {
            if (usableSet.has(pref)) {
              ordered.push(pref);
              usableSet.delete(pref);
            }
          }
          for (const rest of usableSet) {
            ordered.push(rest);
          }
          discovered = ordered;
        }
      }
    } catch {
      // 모델 목록 조회 실패 시 기본 우선순위 사용
    }
    if (!discovered || discovered.length === 0) {
      discovered = [...GEMINI_TTS_MODEL_PRIORITY];
    }
    discoveredTtsModelsByKey.set(key, discovered);
  }

  const exhausted = exhaustedDailyTtsModelsByKey.get(key);
  if (!exhausted || exhausted.size === 0) {
    return discovered;
  }
  const remaining = discovered.filter((m) => !exhausted.has(m));
  if (remaining.length > 0) {
    return remaining;
  }
  // 모두 일일 한도 소진으로 표시되어 있으면 초기화 여부 확인을 위해 전체 목록 반환
  return discovered;
}

let koreanTtsLoadPromise: Promise<SupertonicPipelineFn> | null = null;
const koreanTtsProgressListeners = new Set<(msg: string) => void>();

function emitKoreanTtsProgress(msg: string): void {
  for (const listener of Array.from(koreanTtsProgressListeners)) {
    try {
      listener(msg);
    } catch {
      // ignore progress listener errors
    }
  }
}

async function loadKoreanFreeTtsEngine(
  onProgress?: (msg: string) => void
): Promise<SupertonicPipelineFn> {
  if (cachedSupertonic) return cachedSupertonic;
  if (onProgress) koreanTtsProgressListeners.add(onProgress);
  if (!koreanTtsLoadPromise) {
    koreanTtsLoadPromise = loadKoreanFreeTtsEngineInternal(emitKoreanTtsProgress).finally(() => {
      koreanTtsLoadPromise = null;
    });
  }
  try {
    return await koreanTtsLoadPromise;
  } finally {
    if (onProgress) koreanTtsProgressListeners.delete(onProgress);
  }
}

async function loadKoreanFreeTtsEngineInternal(
  onProgress?: (msg: string) => void
): Promise<SupertonicPipelineFn> {
  if (OFFLINE) throw new Error('오프라인 버전은 내장 음성만 사용합니다.');
  if (cachedSupertonic) return cachedSupertonic;
  void requestPersistentStorage();
  installKokoroFetchCache();

  onProgress?.('무료 한국어 원어민 TTS 모듈(Supertonic)을 불러오는 중...');
  await yieldToBrowser();

  let mod: {
    pipeline?: (
      task: string,
      model: string,
      opts?: Record<string, unknown>
    ) => Promise<SupertonicPipelineFn>;
    env?: TransformersEnvLike;
  } | null = null;

  const cdnUrls = [
    'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/+esm',
    'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3/+esm',
    'https://esm.sh/@huggingface/transformers@3',
  ];
  let importErr = '';
  for (const url of cdnUrls) {
    try {
      mod = await import(/* @vite-ignore */ url);
      if (typeof mod?.pipeline === 'function') break;
    } catch (e) {
      importErr = e instanceof Error ? e.message : String(e);
    }
  }

  if (!mod || typeof mod.pipeline !== 'function') {
    throw new Error(
      `무료 한국어 TTS 모듈을 불러오지 못했습니다 (${importErr || 'CDN 차단/네트워크 오류'}).`
    );
  }

  // transformers.js 내부 Cache API 저장을 끄고 앱의 IndexedDB 캐시만 사용합니다(중복 저장 방지).
  await disableTransformersBrowserCache([], mod.env);

  const webgpuOk = await hasWebGpuAdapter();
  const deviceList: Array<{ device: 'webgpu' | 'wasm'; label: string }> = webgpuOk
    ? [
        { device: 'webgpu', label: 'WebGPU 고속' },
        { device: 'wasm', label: 'WASM 표준' },
      ]
    : [{ device: 'wasm', label: 'WASM 표준' }];

  const metaList = await idbListModelAssetsMeta();
  const hasCachedKo = metaList.some(
    (m) =>
      m.url.includes('Supertonic-TTS') && /\.onnx(\?|$)/i.test(m.url)
  );

  let lastErr = '';
  for (const cfg of deviceList) {
    let lastPct = -1;
    onProgress?.(
      hasCachedKo
        ? `저장된 무료 한국어 TTS 모델 불러오는 중... (${cfg.label} · 재다운로드 없음)`
        : `무료 한국어 TTS 모델 준비 중... (${cfg.label} · 최초 1회 다운로드 후 영구 저장)`
    );
    await yieldToBrowser();

    try {
      const tts = await mod.pipeline('text-to-speech', SUPERTONIC_MODEL_ID, {
        device: cfg.device,
        progress_callback: (p: {
          status?: string;
          file?: string;
          progress?: number;
          loaded?: number;
          total?: number;
        }) => {
          if (!p) return;
          if (p.status === 'ready') {
            onProgress?.(`무료 한국어 TTS(${cfg.label}) 준비 완료!`);
            return;
          }
          if (typeof p.progress === 'number') {
            const pct = Math.min(100, Math.max(0, Math.round(p.progress)));
            if (pct !== lastPct) {
              lastPct = pct;
              const mbInfo =
                typeof p.loaded === 'number' && typeof p.total === 'number' && p.total > 0
                  ? ` · ${(p.loaded / 1048576).toFixed(1)}MB/${(p.total / 1048576).toFixed(1)}MB`
                  : '';
              onProgress?.(
                hasCachedKo
                  ? `저장된 한국어 TTS 모델 불러오는 중... ${pct}% (${cfg.label})`
                  : `무료 한국어 TTS 모델 다운로드 중... ${pct}%${mbInfo} (${cfg.label} · 최초 1회)`
              );
            }
          }
        },
      });

      if (pendingKokoroCacheWrites.size > 0) {
        onProgress?.('무료 한국어 TTS 모델을 브라우저에 영구 저장 중...');
        await Promise.allSettled(Array.from(pendingKokoroCacheWrites));
      }

      cachedSupertonic = tts;
      cachedSupertonicDeviceLabel = cfg.label;
      return tts;
    } catch (e) {
      cachedSupertonic = null;
      lastErr = e instanceof Error ? e.message : String(e);
    }
  }

  throw new Error(
    `무료 한국어 TTS 모델 초기화에 실패했습니다 (${lastErr || '모델 로드 실패'}).`
  );
}

function splitKoreanSentences(text: string, maxLen = 110): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const rawParts = cleaned
    .split(/(?<=[.?!])\s+|\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const part of rawParts) {
    if (part.length <= maxLen) {
      chunks.push(part);
      continue;
    }
    let buf = '';
    for (const token of part.split(/\s+/)) {
      if (buf && buf.length + 1 + token.length > maxLen) {
        chunks.push(buf);
        buf = token;
      } else {
        buf = buf ? `${buf} ${token}` : token;
      }
    }
    if (buf) chunks.push(buf);
  }
  return chunks;
}

export async function synthesizeFreeKoreanPcm(
  text: string,
  speed = 1.0,
  onProgress?: (msg: string) => void,
  options?: { voice?: string }
): Promise<{ pcm: Float32Array; sampleRate: number }> {
  if (OFFLINE) {
    onProgress?.('내장 한국어 음성 합성 중...');
    return synthesizeLocal(
      {
        engine: 'supertonic',
        text,
        voice: normalizeKoreanVoiceId(options?.voice),
        lang: 'ko',
        speed: Math.max(0.8, Math.min(1.2, Number.isFinite(speed) ? speed : 1.0)),
      },
      onProgress
    );
  }
  const tts = await loadKoreanFreeTtsEngine(onProgress);
  const chunks = splitKoreanSentences(text);
  if (chunks.length === 0) {
    throw new Error('합성할 한국어 텍스트가 비어 있습니다.');
  }

  const clampedSpeed = Math.max(0.8, Math.min(1.2, Number.isFinite(speed) ? speed : 1.0));
  const voiceId = normalizeKoreanVoiceId(options?.voice);
  const voiceUrl = getSupertonicKoreanVoiceUrl(voiceId);
  const pcmParts: Float32Array[] = [];
  let sampleRate = 24000;

  for (let i = 0; i < chunks.length; i++) {
    onProgress?.(
      `무료 한국어 음성 합성 중 (${i + 1}/${chunks.length} · ${voiceId} · ${clampedSpeed.toFixed(
        2
      )}x${cachedSupertonicDeviceLabel ? ` · ${cachedSupertonicDeviceLabel}` : ''})...`
    );
    await yieldToBrowser();
    const out = await tts(`<ko>${chunks[i]}</ko>`, {
      speaker_embeddings: voiceUrl,
      num_inference_steps: 5,
      speed: clampedSpeed,
    });
    sampleRate = out.sampling_rate || sampleRate;
    const arr =
      out.audio instanceof Float32Array ? out.audio : Float32Array.from(out.audio);
    pcmParts.push(arr);
    if (i < chunks.length - 1) {
      pcmParts.push(new Float32Array(Math.round(sampleRate * 0.35)));
    }
  }

  return { pcm: concatPcmChunks(pcmParts), sampleRate };
}

interface GeminiTtsTurn {
  text: string;
  speaker?: string;
  style?: string;
}

async function callGeminiSingleOrDualTts(
  apiKey: string,
  turns: GeminiTtsTurn[],
  speakers: { alias: string; voiceName: string }[],
  onProgress?: (msg: string) => void
): Promise<Float32Array> {
  if (OFFLINE) throw new Error('오프라인 버전에는 Gemini 음성 기능이 없습니다.');
  const key = apiKey.trim();
  const speechConfig =
    speakers.length <= 1
      ? {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: speakers[0]?.voiceName || 'Kore',
            },
          },
        }
      : {
          multiSpeakerVoiceConfig: {
            speakerVoiceConfigs: speakers.slice(0, 2).map((s) => ({
              speaker: s.alias,
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: s.voiceName,
                },
              },
            })),
          },
        };

  const parts = turns.map((t) => {
    const speechMetadata: Record<string, string> = {};
    if (t.speaker) speechMetadata.speaker = t.speaker;
    if (t.style) speechMetadata.style = t.style;
    return Object.keys(speechMetadata).length > 0
      ? { text: t.text, speechMetadata }
      : { text: t.text };
  });

  const payload = JSON.stringify({
    contents: [{ role: 'user', parts }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig,
    },
  });

  const candidates = await getGeminiTtsModelCandidates(key);
  let lastErrorMsg = '';
  let dailyLimitCount = 0;
  let lastDailyWaitLabel = '';
  let attemptedCount = 0;

  for (const model of candidates) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(key)}`;

    for (let attempt = 0; attempt < 3; attempt++) {
      attemptedCount++;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      });

      if (res.ok) {
        const json = await res.json();
        const resParts: Array<{
          inlineData?: { data?: string; mimeType?: string };
          inline_data?: { data?: string; mime_type?: string };
        }> = json?.candidates?.[0]?.content?.parts || [];

        const audioChunks24k: Float32Array[] = [];
        for (const part of resParts) {
          const b64 = part?.inlineData?.data || part?.inline_data?.data;
          const mimeType = part?.inlineData?.mimeType || part?.inline_data?.mime_type;
          if (!b64) continue;
          const decoded = decodeGeminiAudioToFloat32(b64, mimeType);
          const pcm24k =
            decoded.sampleRate === 24000
              ? decoded.samples
              : await resamplePcm(decoded.samples, decoded.sampleRate, 24000, 1.0);
          audioChunks24k.push(pcm24k);
        }

        if (audioChunks24k.length === 0) {
          lastErrorMsg = `[${model}] 응답에서 오디오 데이터를 찾지 못했습니다.`;
          break;
        }
        return audioChunks24k.length === 1
          ? audioChunks24k[0]
          : concatPcmChunks(audioChunks24k);
      }

      const errJson = await res.json().catch(() => ({}));
      const errMsg = errJson?.error?.message || `HTTP ${res.status}`;
      if (res.status === 400 && /API key|API_KEY_INVALID/i.test(errMsg)) {
        throw new Error('유효하지 않은 Gemini API 키입니다.');
      }

      if (res.status === 404) {
        lastErrorMsg = `[${model}] 지원되지 않는 모델입니다.`;
        break;
      }

      if (res.status === 429) {
        const retryInfo = parseRetryInfo(errMsg);
        if (retryInfo.isDailyLimit) {
          let set = exhaustedDailyTtsModelsByKey.get(key);
          if (!set) {
            set = new Set<string>();
            exhaustedDailyTtsModelsByKey.set(key, set);
          }
          set.add(model);
          dailyLimitCount++;
          if (retryInfo.humanWait) lastDailyWaitLabel = retryInfo.humanWait;
          lastErrorMsg = `[${model}] 무료 일일 한도 초과${
            retryInfo.humanWait ? ` (${retryInfo.humanWait} 후 초기화)` : ''
          }`;
          onProgress?.(
            `${model} 무료 일일 한도 초과 — 대체 Gemini TTS 모델로 자동 전환합니다...`
          );
          break;
        }

        // 일시적 분당 호출 한도(RPM) — 대기 후 재시도
        if (attempt < 2) {
          const waitSec = Math.min(12, Math.max(3, Math.ceil(retryInfo.retrySec || 4)));
          onProgress?.(
            `요청 집중으로 ${waitSec}초 대기 후 자동 재시도 중... (${model}, ${attempt + 1}/2)`
          );
          await sleepMs(waitSec * 1000);
          continue;
        }
        lastErrorMsg = `[${model}] 분당 호출 한도(429) 초과`;
        break;
      }

      if ((res.status === 503 || res.status === 500) && attempt < 2) {
        const waitSec = (attempt + 1) * 2;
        onProgress?.(
          `Google TTS 서버 혼잡 — ${waitSec}초 후 자동 재시도 중... (${model}, ${attempt + 1}/2)`
        );
        await sleepMs(waitSec * 1000);
        continue;
      }

      lastErrorMsg = `[${model}] ${errMsg}`;
      break;
    }
  }

  if (dailyLimitCount > 0 && dailyLimitCount >= candidates.length) {
    throw new Error(
      `Gemini 무료 TTS 일일 한도를 모두 사용했습니다${
        lastDailyWaitLabel ? ` (${lastDailyWaitLabel} 후 초기화)` : ''
      }. 같은 프로젝트·공유 키를 여러 명이 함께 쓰면 하루 한도가 빠르게 소진됩니다. 아래 [무료 브라우저 TTS로 바로 전환] 버튼을 누르시거나, 각자 개인 계정 API 키를 입력해 주세요.`
    );
  }

  if (attemptedCount > 0 && lastErrorMsg) {
    throw new Error(`Gemini 원어민 TTS 호출 실패: ${lastErrorMsg}`);
  }
  throw new Error('사용 가능한 Gemini TTS 모델을 찾지 못했습니다.');
}

function concatPcmChunks(chunks: Float32Array[]): Float32Array {
  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Float32Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

async function encodePcm48kBlob(
  pcm: Float32Array,
  sourceSr: number,
  speed: number
): Promise<{ blob: Blob; ext: '.mp3' | '.wav' }> {
  const pcm48k = await resamplePcmTo48k(pcm, sourceSr, speed);
  try {
    return { blob: encodeMp3From48k(pcm48k, 64), ext: '.mp3' };
  } catch {
    return { blob: encodeWavFallback(pcm48k, 48000), ext: '.wav' };
  }
}

export interface SynthesizedItemResult {
  blob: Blob;
  ext: '.mp3' | '.wav';
  engineLabel: string;
  chimeBlob?: Blob;
  introBlob?: Blob;
  mainBlob: Blob;
}

/**
 * 단일 문항의 대본을 원어민 음성 MP3 Blob으로 합성합니다.
 * 차임벨(chimeBlob) · 문항번호 안내(introBlob) · 순수 지문(mainBlob)을 분리하여 함께 반환합니다.
 */
export async function synthesizeItemMp3(
  item: ListeningItem,
  config: TtsConfig,
  apiKey: string,
  onProgress?: (msg: string) => void
): Promise<SynthesizedItemResult> {
  const segs: ScriptSegment[] = parseScript(
    item.transcript,
    config.pauseLine,
    config.pausePara
  );

  if (segs.length === 0) {
    throw new Error(`${item.itemNo}번 문항의 듣기 대본이 비어 있습니다.`);
  }

  const sr = 24000;
  const chimePcm: Float32Array | null = config.includeChime
    ? createExamChimePcm(sr)
    : null;
  let introPcm: Float32Array | null = null;
  const mainChunks: Float32Array[] = [];

  // 한국어 문항 번호·발문 안내 멘트 (무료 한국어 TTS 우선 → 실패 시에만 Gemini 폴백)
  const trimmedPrompt = (item.questionPrompt || '').trim();
  if (config.includeKoreanIntro && trimmedPrompt.length > 0) {
    const introText = `${item.itemNo}번. ${trimmedPrompt}`;
    try {
      onProgress?.(`${item.itemNo}번 문항 발문 무료 한국어 TTS 생성 중...`);
      const ko = await synthesizeFreeKoreanPcm(introText, config.koreanSpeed, onProgress, {
        voice: config.koreanVoice,
      });
      introPcm =
        ko.sampleRate === sr
          ? ko.pcm
          : await resamplePcm(ko.pcm, ko.sampleRate, sr, 1.0);
    } catch (koErr) {
      if (apiKey.trim()) {
        onProgress?.(
          `${item.itemNo}번 무료 한국어 TTS 실패 — Gemini TTS로 대체 생성 중...`
        );
        introPcm = await callGeminiSingleOrDualTts(
          apiKey,
          [
            {
              text: introText,
              style: 'calm, clear Korean listening exam announcer tone',
            },
          ],
          [{ alias: 'Narrator', voiceName: getGeminiKoreanFallbackVoice(config) }],
          onProgress
        );
      } else {
        throw koErr;
      }
    }
  }

  if (config.engine === 'gemini') {
    if (!apiKey.trim()) {
      throw new Error(
        'Gemini 원어민 TTS를 사용하려면 상단 [API 키 설정]에서 Gemini API 키를 입력하거나, API 키 없이 작동하는 [브라우저 무료 신경망 TTS]를 선택해 주세요.'
      );
    }

    const voiceMap = assignVoices(segs, config.geminiVoices);
    const uniqueSpeakers = Array.from(new Set(segs.map((s) => s.spk)));

    if (uniqueSpeakers.length === 1) {
      onProgress?.(`${item.itemNo}번 문항 원어민 담화 음성 생성 중...`);
      const spk = uniqueSpeakers[0];
      const fullScript = segs.map((s) => s.text).join(' ');
      const pcm = await callGeminiSingleOrDualTts(
        apiKey,
        [
          {
            text: fullScript,
            style:
              'clear, natural, and steady educational pace for secondary school English listening assessment',
          },
        ],
        [{ alias: 'SpeakerA', voiceName: voiceMap[spk] || 'Kore' }],
        onProgress
      );
      mainChunks.push(pcm);
    } else if (uniqueSpeakers.length === 2) {
      onProgress?.(`${item.itemNo}번 문항 원어민 2인 대화 음성 생성 중...`);
      const [spk1, spk2] = uniqueSpeakers;
      const aliasMap: Record<string, string> = {
        [spk1]: 'SpeakerOne',
        [spk2]: 'SpeakerTwo',
      };
      const turns: GeminiTtsTurn[] = segs.map((s) => ({
        text: s.text,
        speaker: aliasMap[s.spk],
        style: 'clear, natural conversational pace for English listening assessment',
      }));
      const pcm = await callGeminiSingleOrDualTts(
        apiKey,
        turns,
        [
          { alias: 'SpeakerOne', voiceName: voiceMap[spk1] || 'Puck' },
          { alias: 'SpeakerTwo', voiceName: voiceMap[spk2] || 'Kore' },
        ],
        onProgress
      );
      mainChunks.push(pcm);
    } else {
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        onProgress?.(`${item.itemNo}번 문항 발화 생성 중 (${i + 1}/${segs.length})...`);
        const pcm = await callGeminiSingleOrDualTts(
          apiKey,
          [
            {
              text: s.text,
              style: 'clear, natural educational pace for English listening assessment',
            },
          ],
          [{ alias: 'Speaker', voiceName: voiceMap[s.spk] || 'Kore' }],
          onProgress
        );
        mainChunks.push(pcm);
        if (s.pause > 0) {
          mainChunks.push(new Float32Array(Math.round(sr * s.pause)));
        }
      }
    }

    mainChunks.push(new Float32Array(Math.round(sr * 0.6)));
    const mainMerged = concatPcmChunks(mainChunks);

    onProgress?.('48kHz 마스터링 및 파트별 MP3 인코딩 중...');
    const mainEncoded = await encodePcm48kBlob(mainMerged, sr, config.speed);
    const chimeEncoded = chimePcm ? await encodePcm48kBlob(chimePcm, sr, 1.0) : undefined;
    const introEncoded = introPcm
      ? await encodePcm48kBlob(introPcm, sr, 1.0)
      : undefined;

    const allChunks: Float32Array[] = [];
    if (chimePcm) allChunks.push(chimePcm);
    if (introPcm) {
      allChunks.push(introPcm);
      allChunks.push(new Float32Array(Math.round(sr * 1.4)));
    }
    allChunks.push(mainMerged);
    const fullEncoded =
      chimePcm || introPcm
        ? await encodePcm48kBlob(concatPcmChunks(allChunks), sr, config.speed)
        : mainEncoded;

    return {
      blob: fullEncoded.blob,
      ext: fullEncoded.ext,
      engineLabel:
        fullEncoded.ext === '.mp3' ? 'Gemini 원어민 TTS' : 'Gemini 원어민 TTS (WAV)',
      chimeBlob: chimeEncoded?.blob,
      introBlob: introEncoded?.blob,
      mainBlob: mainEncoded.blob,
    };
  } else {
    // 브라우저 무료 신경망 TTS (Kokoro-82M ONNX)
    const englishSegs = segs.filter((s) => /[A-Za-z]/.test(s.text));
    if (englishSegs.length === 0) {
      throw new Error(
        `${item.itemNo}번 문항 대본에 합성할 영어 문장이 없습니다. 브라우저 무료 TTS(Kokoro)는 영어 대본 전용이며, 한국어 안내 멘트는 상단 [+ 안내 방송]을 이용해 주세요.`
      );
    }

    const tts = await loadKokoroEngine(onProgress);
    const voiceMap = assignVoices(segs, config.browserVoices);
    let modelSr = 24000;

    for (let i = 0; i < englishSegs.length; i++) {
      const s = englishSegs[i];
      onProgress?.(
        `${item.itemNo}번 문항 무료 원어민 음성 합성 중 (${i + 1}/${englishSegs.length}${
          cachedKokoroDeviceLabel ? ` · ${cachedKokoroDeviceLabel}` : ''
        })...`
      );
      await yieldToBrowser();
      const out = await tts.generate(s.text, {
        voice: voiceMap[s.spk] || 'af_heart',
        speed: config.speed,
      });
      modelSr = out.sampling_rate || modelSr;
      const audioArr =
        out.audio instanceof Float32Array ? out.audio : Float32Array.from(out.audio);
      mainChunks.push(audioArr);
      if (s.pause > 0) {
        mainChunks.push(new Float32Array(Math.round(modelSr * s.pause)));
      }
    }

    const mainMerged = concatPcmChunks(mainChunks);
    onProgress?.('48kHz 변환 및 MP3 인코딩 중...');
    await yieldToBrowser();
    const mainEncoded = await encodePcm48kBlob(mainMerged, modelSr, 1.0);
    const chimeEncoded = chimePcm
      ? await encodePcm48kBlob(chimePcm, sr, 1.0)
      : undefined;
    const introEncoded = introPcm
      ? await encodePcm48kBlob(introPcm, sr, 1.0)
      : undefined;

    let fullEncoded = mainEncoded;
    if (chimePcm || introPcm) {
      const parts48: Float32Array[] = [];
      if (chimePcm) {
        parts48.push(await resamplePcmTo48k(chimePcm, sr, 1.0));
      }
      if (introPcm) {
        parts48.push(await resamplePcmTo48k(introPcm, sr, 1.0));
        parts48.push(new Float32Array(Math.round(48000 * 1.4)));
      }
      parts48.push(
        modelSr === 48000 ? mainMerged : await resamplePcmTo48k(mainMerged, modelSr, 1.0)
      );
      fullEncoded = await encodePcm48kBlob(concatPcmChunks(parts48), 48000, 1.0);
    }

    return {
      blob: fullEncoded.blob,
      ext: fullEncoded.ext,
      engineLabel:
        fullEncoded.ext === '.mp3'
          ? OFFLINE
            ? '내장 원어민 음성'
            : '브라우저 원어민 신경망 TTS'
          : '브라우저 원어민 신경망 TTS (WAV)',
      chimeBlob: chimeEncoded?.blob,
      introBlob: introEncoded?.blob,
      mainBlob: mainEncoded.blob,
    };
  }
}

export interface TimelineAudioClipEntry {
  label: string;
  audioBlob?: Blob;
  silenceDurationSec?: number;
  gapAfterSec: number;
  trimStartSec?: number;
  trimEndSec?: number;
  gain?: number;
  repeatCount?: 1 | 2;
  repeatGapSec?: number;
}

export interface DecodedAudioMetrics {
  durationSec: number;
  peaks: number[];
  rms: number;
}

/**
 * 대기 시간 종료 알림음(Beep 또는 짧은 차임벨) PCM을 생성합니다.
 */
export function createGapCuePcm(
  sampleRate: number,
  cueType: 'beep' | 'chime'
): Float32Array {
  if (cueType === 'chime') {
    const notes = [
      { freq: 659.25, start: 0.0, dur: 0.25 },
      { freq: 783.99, start: 0.16, dur: 0.35 },
    ];
    const len = Math.floor(sampleRate * 0.65);
    const out = new Float32Array(len);
    for (const n of notes) {
      const startIdx = Math.floor(n.start * sampleRate);
      const durSamples = Math.floor(n.dur * sampleRate);
      for (let i = 0; i < durSamples && startIdx + i < len; i++) {
        const t = i / sampleRate;
        const attack = Math.min(1, i / (0.01 * sampleRate));
        const decay = Math.exp(-5.0 * (t / n.dur));
        out[startIdx + i] += Math.sin(2 * Math.PI * n.freq * t) * attack * decay * 0.22;
      }
    }
    return out;
  }

  // 깔끔한 880Hz 비프음 (0.28초)
  const dur = 0.28;
  const len = Math.floor(sampleRate * dur);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const attack = Math.min(1, i / (0.012 * sampleRate));
    const release = Math.min(1, (len - i) / (0.025 * sampleRate));
    out[i] = Math.sin(2 * Math.PI * 880 * t) * attack * release * 0.2;
  }
  return out;
}

/**
 * API 호출 없이 즉시 사용할 수 있는 듣기평가 차임벨 MP3 Blob을 생성합니다.
 */
export function createStandaloneChimeBlob(): Blob {
  const sr = 48000;
  const chime = createExamChimePcm(sr);
  try {
    return encodeMp3From48k(chime, 64);
  } catch {
    return encodeWavFallback(chime, sr);
  }
}

/**
 * 오디오 Blob을 디코딩하여 재생 시간(초), 파형 피크 배열, RMS 음량을 반환합니다.
 */
export async function decodeAudioMetrics(
  blob: Blob,
  barCount = 64
): Promise<DecodedAudioMetrics> {
  const audioCtx = new AudioContext();
  try {
    const arrBuf = await blob.arrayBuffer();
    const decoded = await audioCtx.decodeAudioData(arrBuf.slice(0));
    const ch0 = decoded.getChannelData(0);
    const totalSamples = ch0.length;
    const blockSize = Math.max(1, Math.floor(totalSamples / barCount));
    const rawPeaks: number[] = [];
    let globalMax = 0.001;
    let sumSq = 0;
    let rmsCount = 0;

    for (let b = 0; b < barCount; b++) {
      const start = b * blockSize;
      const end = b === barCount - 1 ? totalSamples : Math.min(totalSamples, start + blockSize);
      let maxVal = 0;
      const stride = Math.max(1, Math.floor((end - start) / 64));
      for (let i = start; i < end; i += stride) {
        const s = ch0[i];
        const v = Math.abs(s);
        if (v > maxVal) maxVal = v;
        sumSq += s * s;
        rmsCount++;
      }
      if (maxVal > globalMax) globalMax = maxVal;
      rawPeaks.push(maxVal);
    }

    const peaks = rawPeaks.map((v) => Math.max(0.08, Math.min(1, v / globalMax)));
    const rms = rmsCount > 0 ? Math.sqrt(sumSq / rmsCount) : 0.1;
    return {
      durationSec: decoded.duration,
      peaks,
      rms,
    };
  } finally {
    await audioCtx.close().catch(() => {});
  }
}

/**
 * 타임라인 순서, 클립별 트리밍·음량·반복(1~2회), 대기 종료 알림음 설정에 따라 합본 MP3를 생성합니다.
 */
export async function buildTimelineExamMp3(
  entries: TimelineAudioClipEntry[],
  onProgress?: (msg: string) => void,
  options?: { gapEndCue?: 'none' | 'beep' | 'chime' }
): Promise<Blob> {
  if (entries.length === 0) {
    throw new Error('먼저 타임라인에 음원을 1개 이상 추가해 주세요.');
  }

  const audioCtx = new AudioContext({ sampleRate: 48000 });
  const segments48k: Float32Array[] = [];
  const gapEndCue = options?.gapEndCue ?? 'none';

  try {
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];

      // 순수 무음 대기(Pause) 클립 처리 (최대 3분 = 180초)
      if (entry.silenceDurationSec && entry.silenceDurationSec > 0 && !entry.audioBlob) {
        const dur = Math.max(0.5, Math.min(180, entry.silenceDurationSec));
        segments48k.push(new Float32Array(Math.round(dur * 48000)));
        const gapSec = entry.gapAfterSec;
        if (i < entries.length - 1 && gapSec > 0) {
          if (gapEndCue !== 'none' && gapSec >= 2.5) {
            const cuePcm = createGapCuePcm(48000, gapEndCue);
            const leadSamples = Math.max(0, Math.round(48000 * (gapSec - 1.5)) - cuePcm.length);
            const tailSamples = Math.max(0, Math.round(48000 * gapSec) - leadSamples - cuePcm.length);
            if (leadSamples > 0) segments48k.push(new Float32Array(leadSamples));
            segments48k.push(cuePcm);
            if (tailSamples > 0) segments48k.push(new Float32Array(tailSamples));
          } else {
            segments48k.push(new Float32Array(Math.round(48000 * gapSec)));
          }
        }
        continue;
      }

      if (!entry.audioBlob) continue;
      onProgress?.(`${entry.label} 디코딩 및 편집 반영 중 (${i + 1}/${entries.length})...`);
      const arrBuf = await entry.audioBlob.arrayBuffer();
      const decoded = await audioCtx.decodeAudioData(arrBuf.slice(0));
      const ch0 = decoded.getChannelData(0);
      let mono: Float32Array;
      if (decoded.numberOfChannels > 1) {
        const ch1 = decoded.getChannelData(1);
        mono = new Float32Array(decoded.length);
        for (let k = 0; k < decoded.length; k++) {
          mono[k] = (ch0[k] + ch1[k]) * 0.5;
        }
      } else {
        mono = new Float32Array(ch0);
      }

      const pcm48Full =
        decoded.sampleRate === 48000
          ? mono
          : await resamplePcmTo48k(mono, decoded.sampleRate, 1.0);

      // 앞/뒤 트리밍 적용
      const startSample = Math.max(
        0,
        Math.min(pcm48Full.length - 1, Math.round((entry.trimStartSec ?? 0) * 48000))
      );
      const endSample =
        entry.trimEndSec !== undefined
          ? Math.max(startSample + 1, Math.min(pcm48Full.length, Math.round(entry.trimEndSec * 48000)))
          : pcm48Full.length;

      const sliced = pcm48Full.slice(startSample, endSample);

      // 볼륨 게인 및 소프트 리미팅 적용
      const gain = entry.gain ?? 1.0;
      if (Math.abs(gain - 1.0) > 0.01) {
        for (let s = 0; s < sliced.length; s++) {
          const val = sliced[s] * gain;
          sliced[s] = val > 0.98 ? 0.98 : val < -0.98 ? -0.98 : val;
        }
      }

      // 1회 또는 2회 반복 삽입
      const repeatCount = entry.repeatCount ?? 1;
      const repeatGapSec = entry.repeatGapSec ?? 2.0;
      segments48k.push(sliced);
      if (repeatCount === 2) {
        if (repeatGapSec > 0) {
          segments48k.push(new Float32Array(Math.round(48000 * repeatGapSec)));
        }
        segments48k.push(sliced);
      }

      // 문항 간 풀이 대기 간격 + 대기 종료 알림음 (다음 클립 시작 1.5초 전)
      const gapSec = entry.gapAfterSec;
      if (i < entries.length - 1 && gapSec > 0) {
        if (gapEndCue !== 'none' && gapSec >= 2.5) {
          const cuePcm = createGapCuePcm(48000, gapEndCue);
          const leadSamples = Math.max(0, Math.round(48000 * (gapSec - 1.5)) - cuePcm.length);
          const tailSamples = Math.max(0, Math.round(48000 * gapSec) - leadSamples - cuePcm.length);
          if (leadSamples > 0) segments48k.push(new Float32Array(leadSamples));
          segments48k.push(cuePcm);
          if (tailSamples > 0) segments48k.push(new Float32Array(tailSamples));
        } else {
          segments48k.push(new Float32Array(Math.round(48000 * gapSec)));
        }
      }
    }
  } finally {
    await audioCtx.close().catch(() => {});
  }

  onProgress?.('전체 합본 MP3 파일 인코딩 중...');
  const totalLen = segments48k.reduce((acc, s) => acc + s.length, 0);
  const fullPcm = new Float32Array(totalLen);
  let off = 0;
  for (const s of segments48k) {
    fullPcm.set(s, off);
    off += s.length;
  }

  return encodeMp3From48k(fullPcm, 64);
}

/**
 * 이미 생성된 각 문항의 오디오 Blob들을 문항 간 풀이 대기 시간(무음)과 함께 하나의 합본 MP3로 병합합니다.
 */
export async function buildCombinedExamMp3(
  items: ListeningItem[],
  gapSeconds = 8,
  onProgress?: (msg: string) => void
): Promise<Blob> {
  const ready = items.filter((it) => it.audioBlob);
  if (ready.length === 0) {
    throw new Error('먼저 문항별 음원을 1개 이상 생성해 주세요.');
  }
  return buildTimelineExamMp3(
    ready.map((item) => ({
      label: `${item.itemNo}번 문항`,
      audioBlob: item.audioBlob!,
      gapAfterSec: gapSeconds,
    })),
    onProgress
  );
}

/**
 * 단일 문항의 한국어 문항 번호·발문 안내 음성만 독립적으로 합성합니다.
 * 발문이 비어 있으면 합성하지 않고 오류를 반환합니다.
 */
export async function synthesizeKoreanIntroMp3(
  itemNo: number,
  promptText: string,
  config: TtsConfig,
  apiKey: string,
  onProgress?: (msg: string) => void
): Promise<{ blob: Blob; ext: '.mp3' | '.wav' }> {
  const trimmed = promptText.trim();
  if (!trimmed) {
    throw new Error('발문 내용이 비어 있습니다. 발문을 입력한 뒤 음성을 생성해 주세요.');
  }

  const fullText = `${itemNo}번. ${trimmed}`;
  let pcm: Float32Array;
  let sampleRate = 24000;

  try {
    onProgress?.(`${itemNo}번 문항 발문 무료 한국어 TTS 생성 중...`);
    const ko = await synthesizeFreeKoreanPcm(fullText, config.koreanSpeed, onProgress, {
      voice: config.koreanVoice,
    });
    pcm = ko.pcm;
    sampleRate = ko.sampleRate;
  } catch (koErr) {
    if (!apiKey.trim()) {
      throw new Error(
        koErr instanceof Error
          ? koErr.message
          : '무료 한국어 TTS 생성에 실패했습니다. 잠시 후 다시 시도하거나 API 키를 설정해 주세요.'
      );
    }
    onProgress?.(`${itemNo}번 무료 한국어 TTS 실패 — Gemini TTS로 대체 생성 중...`);
    pcm = await callGeminiSingleOrDualTts(
      apiKey,
      [
        {
          text: fullText,
          style: 'calm, clear Korean listening exam announcer tone',
        },
      ],
      [{ alias: 'Narrator', voiceName: getGeminiKoreanFallbackVoice(config) }],
      onProgress
    );
    sampleRate = 24000;
  }

  onProgress?.(`${itemNo}번 발문 음성 MP3 인코딩 중...`);
  return encodePcm48kBlob(pcm, sampleRate, 1.0);
}

/**
 * 시작/종료/중간 자유 안내 방송 음성을 생성합니다 (문항 번호를 강제로 붙이지 않음).
 * - 한국어 포함 시 무료 한국어 TTS(Supertonic)를 우선 사용하여 API 한도를 소모하지 않습니다.
 * - 영어 전용일 때는 선택 엔진(Kokoro/Gemini)을 사용하며 Gemini 한도 초과 시 Kokoro로 폴백합니다.
 */
export async function synthesizeAnnouncementMp3(
  scriptText: string,
  config: TtsConfig,
  apiKey: string,
  options?: { includeChime?: boolean },
  onProgress?: (msg: string) => void
): Promise<{ blob: Blob; ext: '.mp3' | '.wav' }> {
  const trimmed = scriptText.trim();
  if (!trimmed) {
    throw new Error('안내 방송 멘트를 입력해 주세요.');
  }

  const hasKorean = /[가-힣]/.test(trimmed);
  let speechPcm: Float32Array;
  let speechSr = 24000;

  if (hasKorean) {
    try {
      const ko = await synthesizeFreeKoreanPcm(trimmed, config.koreanSpeed, onProgress, {
        voice: config.koreanVoice,
      });
      speechPcm = ko.pcm;
      speechSr = ko.sampleRate;
    } catch (koErr) {
      if (!apiKey.trim()) {
        throw koErr;
      }
      onProgress?.('무료 한국어 TTS 실패 — Gemini TTS로 안내 멘트 대체 생성 중...');
      speechPcm = await callGeminiSingleOrDualTts(
        apiKey,
        [
          {
            text: trimmed,
            style: 'calm, clear Korean listening exam announcer tone',
          },
        ],
        [{ alias: 'Narrator', voiceName: getGeminiKoreanFallbackVoice(config) }],
        onProgress
      );
      speechSr = 24000;
    }
  } else if (config.engine === 'gemini' && apiKey.trim()) {
    try {
      onProgress?.('안내 방송 음성 생성 중 (Gemini TTS)...');
      speechPcm = await callGeminiSingleOrDualTts(
        apiKey,
        [
          {
            text: trimmed,
            style: 'calm, clear educational exam announcer tone',
          },
        ],
        [{ alias: 'Narrator', voiceName: config.geminiVoices.N || 'Kore' }],
        onProgress
      );
      speechSr = 24000;
    } catch {
      onProgress?.('Gemini TTS 실패 — 무료 원어민 TTS(Kokoro)로 자동 전환 중...');
      const tts = await loadKokoroEngine(onProgress);
      const out = await tts.generate(trimmed, {
        voice: config.browserVoices.N || 'af_sarah',
        speed: config.speed,
      });
      speechSr = out.sampling_rate || 24000;
      speechPcm = out.audio instanceof Float32Array ? out.audio : Float32Array.from(out.audio);
    }
  } else {
    const tts = await loadKokoroEngine(onProgress);
    onProgress?.('안내 방송 무료 원어민 음성 합성 중...');
    const out = await tts.generate(trimmed, {
      voice: config.browserVoices.N || 'af_sarah',
      speed: config.speed,
    });
    speechSr = out.sampling_rate || 24000;
    speechPcm = out.audio instanceof Float32Array ? out.audio : Float32Array.from(out.audio);
  }

  const parts48: Float32Array[] = [];
  if (options?.includeChime) {
    parts48.push(await resamplePcmTo48k(createExamChimePcm(24000), 24000, 1.0));
  }
  parts48.push(
    speechSr === 48000 ? speechPcm : await resamplePcmTo48k(speechPcm, speechSr, 1.0)
  );
  onProgress?.('안내 방송 MP3 인코딩 중...');
  return encodePcm48kBlob(concatPcmChunks(parts48), 48000, 1.0);
}

/**
 * 단일 문항의 차임벨·발문·본문 파트를 하나의 개별 MP3 Blob으로 재병합합니다.
 */
export async function rebuildSingleItemAudioBlob(parts: {
  chimeBlob?: Blob;
  introBlob?: Blob;
  mainBlob: Blob;
}): Promise<Blob> {
  const entries: TimelineAudioClipEntry[] = [];
  if (parts.chimeBlob) {
    entries.push({ label: '차임벨', audioBlob: parts.chimeBlob, gapAfterSec: 0 });
  }
  if (parts.introBlob) {
    entries.push({ label: '발문 안내', audioBlob: parts.introBlob, gapAfterSec: 1.2 });
  }
  entries.push({ label: '지문 본문', audioBlob: parts.mainBlob, gapAfterSec: 0 });

  if (entries.length === 1) {
    return parts.mainBlob;
  }
  return buildTimelineExamMp3(entries);
}
