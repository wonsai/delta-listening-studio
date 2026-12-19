import { Mp3Encoder } from '@breezystack/lamejs';
import { ListeningItem, TtsConfig } from '../types/assessment';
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

export const KOKORO_VOICES: { id: string; label: string; gender: 'F' | 'M' }[] = [
  { id: 'af_heart', label: 'Heart · 미국 여성 (원어민 표준)', gender: 'F' },
  { id: 'af_bella', label: 'Bella · 미국 여성 (또렷한 발음)', gender: 'F' },
  { id: 'af_sarah', label: 'Sarah · 미국 여성 (안내·담화 추천)', gender: 'F' },
  { id: 'bf_emma', label: 'Emma · 영국 여성 (영국식 억양)', gender: 'F' },
  { id: 'am_michael', label: 'Michael · 미국 남성 (원어민 표준)', gender: 'M' },
  { id: 'am_adam', label: 'Adam · 미국 남성 (차분한 톤)', gender: 'M' },
  { id: 'am_fenrir', label: 'Fenrir · 미국 남성 (깊은 톤)', gender: 'M' },
  { id: 'bm_george', label: 'George · 영국 남성 (영국식 억양)', gender: 'M' },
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
    rawUrl.includes('cdn.jsdelivr.net/npm/kokoro-js') ||
    rawUrl.includes('esm.sh/kokoro-js') ||
    rawUrl.includes('cdn.jsdelivr.net/npm/onnxruntime-web') ||
    rawUrl.includes('cdn.jsdelivr.net/npm/@huggingface/transformers')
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
          await idbPutModelAsset({
            url: rawUrl,
            blob,
            contentType,
            size: blob.size,
            savedAt: Date.now(),
          });
          if (typeof caches !== 'undefined') {
            try {
              const cache = await caches.open(KOKORO_CACHE_NAME);
              await cache.put(
                rawUrl,
                new Response(blob, {
                  status: 200,
                  headers: {
                    'content-type': contentType,
                    'content-length': String(blob.size),
                  },
                })
              );
            } catch {
              // ignore Cache API quota / availability errors
            }
          }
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

export async function getKokoroCacheInfo(): Promise<KokoroCacheInfo> {
  const isFileProtocol = isFileProtocolEnv();
  const savedCfg = await loadSavedKokoroConfig();
  const metaList = await idbListModelAssetsMeta();
  const kokoroMeta = metaList.filter((m) => isKokoroCacheableUrl(m.url));
  const hasOnnxInIdb = kokoroMeta.some((m) => /\.onnx(\?|$)/i.test(m.url));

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
          if (!isKokoroCacheableUrl(req.url) || seenUrls.has(req.url)) continue;
          seenUrls.add(req.url);
          fileCount++;
          if (/\.onnx(\?|$)/i.test(req.url)) hasOnnxInCacheApi = true;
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

function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

async function hasWebGpuAdapter(): Promise<boolean> {
  try {
    const nav = navigator as Navigator & {
      gpu?: { requestAdapter: () => Promise<unknown | null> };
    };
    if (!nav?.gpu?.requestAdapter) return false;
    const adapter = await nav.gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

async function loadKokoroEngine(onProgress?: (msg: string) => void): Promise<KokoroInstance> {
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
  for (const url of cdnUrls) {
    try {
      mod = await import(/* @vite-ignore */ url);
      if (mod?.KokoroTTS?.from_pretrained) break;
    } catch (e) {
      importErr = e instanceof Error ? e.message : String(e);
    }
  }

  if (!mod?.KokoroTTS?.from_pretrained) {
    throw new Error(
      `브라우저 무료 TTS 모듈을 내려받지 못했습니다(${importErr || 'CDN 차단/네트워크 오류'}). 인터넷 연결이나 학교 방화벽을 확인하거나 Gemini 원어민 TTS 엔진을 선택해 주세요.`
    );
  }

  const webgpuOk = await hasWebGpuAdapter();
  const savedCfg = await loadSavedKokoroConfig();
  const defaultConfigs: KokoroEngineConfig[] = webgpuOk
    ? [
        { device: 'webgpu', dtype: 'fp32', label: 'WebGPU 고속' },
        { device: 'wasm', dtype: 'q4', label: 'WASM 경량(q4)' },
        { device: 'wasm', dtype: 'q8', label: 'WASM 표준(q8)' },
      ]
    : [
        { device: 'wasm', dtype: 'q4', label: 'WASM 경량(q4)' },
        { device: 'wasm', dtype: 'q8', label: 'WASM 표준(q8)' },
      ];

  const configs: KokoroEngineConfig[] = [];
  if (savedCfg && (savedCfg.device !== 'webgpu' || webgpuOk)) {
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

interface GeminiTtsTurn {
  text: string;
  speaker?: string;
  style?: string;
}

async function callGeminiSingleOrDualTts(
  apiKey: string,
  turns: GeminiTtsTurn[],
  speakers: { alias: string; voiceName: string }[]
): Promise<Float32Array> {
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

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    FIXED_GEMINI_TTS_MODEL
  )}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig,
      },
    }),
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
      throw new Error('Gemini TTS 응답에서 오디오 데이터를 찾지 못했습니다.');
    }
    if (audioChunks24k.length === 1) {
      return audioChunks24k[0];
    }

    const totalLen = audioChunks24k.reduce((acc, c) => acc + c.length, 0);
    const joined = new Float32Array(totalLen);
    let offset = 0;
    for (const c of audioChunks24k) {
      joined.set(c, offset);
      offset += c.length;
    }
    return joined;
  }

  const errJson = await res.json().catch(() => ({}));
  const errMsg = errJson?.error?.message || `HTTP ${res.status}`;
  if (res.status === 400 && /API key|API_KEY_INVALID/i.test(errMsg)) {
    throw new Error('유효하지 않은 Gemini API 키입니다.');
  }

  throw new Error(`Gemini 원어민 TTS 호출 실패 [${FIXED_GEMINI_TTS_MODEL}]: ${errMsg}`);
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

  if (config.engine === 'gemini') {
    if (!apiKey.trim()) {
      throw new Error(
        'Gemini 원어민 TTS를 사용하려면 상단 [API 키 설정]에서 Gemini API 키를 입력하거나, API 키 없이 작동하는 [브라우저 무료 신경망 TTS]를 선택해 주세요.'
      );
    }

    // 한국어 문항 번호 안내 멘트 옵션 (발문이 실제로 입력된 경우에만 생성)
    const trimmedPrompt = (item.questionPrompt || '').trim();
    if (config.includeKoreanIntro && trimmedPrompt.length > 0) {
      onProgress?.(`${item.itemNo}번 문항 안내 멘트 생성 중 (${FIXED_GEMINI_TTS_MODEL})...`);
      introPcm = await callGeminiSingleOrDualTts(
        apiKey,
        [
          {
            text: `${item.itemNo}번. ${trimmedPrompt}`,
            style: 'calm, clear Korean listening exam announcer tone',
          },
        ],
        [{ alias: 'Narrator', voiceName: config.geminiVoices.N || 'Kore' }]
      );
    }

    const voiceMap = assignVoices(segs, config.geminiVoices);
    const uniqueSpeakers = Array.from(new Set(segs.map((s) => s.spk)));

    if (uniqueSpeakers.length === 1) {
      onProgress?.(
        `${item.itemNo}번 문항 원어민 담화 음성 생성 중 (${FIXED_GEMINI_TTS_MODEL})...`
      );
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
        [{ alias: 'SpeakerA', voiceName: voiceMap[spk] || 'Kore' }]
      );
      mainChunks.push(pcm);
    } else if (uniqueSpeakers.length === 2) {
      onProgress?.(
        `${item.itemNo}번 문항 원어민 2인 대화 음성 생성 중 (${FIXED_GEMINI_TTS_MODEL})...`
      );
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
      const pcm = await callGeminiSingleOrDualTts(apiKey, turns, [
        { alias: 'SpeakerOne', voiceName: voiceMap[spk1] || 'Puck' },
        { alias: 'SpeakerTwo', voiceName: voiceMap[spk2] || 'Kore' },
      ]);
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
          [{ alias: 'Speaker', voiceName: voiceMap[s.spk] || 'Kore' }]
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
      ? await encodePcm48kBlob(introPcm, sr, config.speed)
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
        `${item.itemNo}번 문항 대본에 합성할 영어 문장이 없습니다. 브라우저 무료 TTS는 영어 대본만 지원하며, 한국어 안내 멘트는 Gemini 원어민 TTS 엔진을 사용해 주세요.`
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

    let fullEncoded = mainEncoded;
    if (chimePcm) {
      const chimeAtModelSr =
        modelSr === sr ? chimePcm : await resamplePcmTo48k(chimePcm, sr, 1.0);
      if (modelSr === sr) {
        fullEncoded = await encodePcm48kBlob(
          concatPcmChunks([chimeAtModelSr, mainMerged]),
          modelSr,
          1.0
        );
      } else {
        const main48 = await resamplePcmTo48k(mainMerged, modelSr, 1.0);
        const chime48 = await resamplePcmTo48k(chimePcm, sr, 1.0);
        fullEncoded = await encodePcm48kBlob(
          concatPcmChunks([chime48, main48]),
          48000,
          1.0
        );
      }
    }

    return {
      blob: fullEncoded.blob,
      ext: fullEncoded.ext,
      engineLabel:
        fullEncoded.ext === '.mp3'
          ? '브라우저 원어민 신경망 TTS'
          : '브라우저 원어민 신경망 TTS (WAV)',
      chimeBlob: chimeEncoded?.blob,
      mainBlob: mainEncoded.blob,
    };
  }
}

export interface TimelineAudioClipEntry {
  label: string;
  audioBlob: Blob;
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
  if (!apiKey.trim()) {
    throw new Error(
      '한국어 발문 안내 음성을 생성하려면 상단 [API 키 설정]에 Gemini API 키를 입력해 주세요.'
    );
  }

  onProgress?.(`${itemNo}번 문항 발문 안내 음성 생성 중 (${FIXED_GEMINI_TTS_MODEL})...`);
  const pcm = await callGeminiSingleOrDualTts(
    apiKey,
    [
      {
        text: `${itemNo}번. ${trimmed}`,
        style: 'calm, clear Korean listening exam announcer tone',
      },
    ],
    [{ alias: 'Narrator', voiceName: config.geminiVoices.N || 'Kore' }]
  );

  onProgress?.(`${itemNo}번 발문 음성 MP3 인코딩 중...`);
  return encodePcm48kBlob(pcm, 24000, config.speed);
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
