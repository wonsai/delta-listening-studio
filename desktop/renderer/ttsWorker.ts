/// <reference lib="webworker" />
import { AutoTokenizer, env } from '@huggingface/transformers';
import { KokoroTTS } from 'kokoro-js';
import * as ort from 'onnxruntime-web';
import type { LocalSynthesisRequest } from '../../src/services/localTts';
import { Supertonic3 } from './supertonic3';
import { splitForSpeech } from './splitText';

export type WorkerReply =
  | { id: number; type: 'progress'; message: string }
  | { id: number; type: 'done'; pcm: Float32Array; sampleRate: number }
  | { id: number; type: 'tokens'; ids: number[] }
  | { id: number; type: 'error'; message: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;

// 모든 모델과 실행 파일은 프로그램 안에서만 읽습니다.
const wasm = {
  mjs: new URL('/ort/ort-wasm-simd-threaded.jsep.mjs', scope.location.href).href,
  wasm: new URL('/ort/ort-wasm-simd-threaded.jsep.wasm', scope.location.href).href,
};
const threads = scope.crossOriginIsolated
  ? Math.max(1, Math.min(8, Math.ceil((navigator.hardwareConcurrency || 2) * 0.75)))
  : 1;
env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = '/models/';
env.useBrowserCache = false;
for (const w of [ort.env.wasm, env.backends.onnx.wasm!]) {
  w.wasmPaths = wasm;
  w.numThreads = threads;
}

let kokoro: Promise<KokoroTTS> | null = null;
let supertonic: Promise<Supertonic3> | null = null;

function loadKokoro(progress: (m: string) => void): Promise<KokoroTTS> {
  if (!kokoro) {
    progress('내장 영어 음성 모델을 불러오는 중...');
    // 압축판(q8)보다 음질이 좋고 CPU에서 더 빠른 원본 정밀도(fp32) 모델을 씁니다.
    kokoro = KokoroTTS.from_pretrained('kokoro', { dtype: 'fp32', device: 'wasm' });
    kokoro.catch(() => (kokoro = null));
  }
  return kokoro;
}

function loadSupertonic(progress: (m: string) => void): Promise<Supertonic3> {
  if (!supertonic) {
    supertonic = Supertonic3.load('/models/supertonic-3', (done, total) =>
      progress(`내장 Supertonic 3 음성 모델을 불러오는 중... (${done + 1}/${total})`)
    );
    supertonic.catch(() => (supertonic = null));
  }
  return supertonic;
}

async function synthesize(req: LocalSynthesisRequest, progress: (m: string) => void) {
  const chunks = splitForSpeech(req.text, req.lang === 'ko' ? 110 : 280);
  if (chunks.length === 0) throw new Error('합성할 문장이 비어 있습니다.');
  const parts: Float32Array[] = [];
  let sampleRate = 24000;
  for (let i = 0; i < chunks.length; i++) {
    let pcm: Float32Array;
    if (req.engine === 'kokoro') {
      const tts = await loadKokoro(progress);
      const out = await tts.generate(chunks[i], {
        voice: req.voice as 'af_heart',
        speed: req.speed,
      });
      pcm = out.audio as Float32Array;
      sampleRate = out.sampling_rate;
    } else {
      const tts = await loadSupertonic(progress);
      ({ pcm, sampleRate } = await tts.synthesize(chunks[i], req.lang, req.voice, req.speed));
    }
    if (i > 0) parts.push(new Float32Array(Math.round(sampleRate * (req.lang === 'ko' ? 0.35 : 0.2))));
    parts.push(pcm);
  }
  const merged = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    merged.set(p, offset);
    offset += p.length;
  }
  return { pcm: merged, sampleRate };
}

// onnxruntime 세션은 동시에 실행할 수 없으므로 요청을 순서대로 처리합니다.
let queue: Promise<void> = Promise.resolve();
// 고품질 음성(Chatterbox)용 토크나이저. 합성 자체는 메인 프로세스의 네이티브 엔진이 합니다.
let hqTokenizer: ReturnType<typeof AutoTokenizer.from_pretrained> | null = null;
async function tokenizeForHq(text: string): Promise<number[]> {
  hqTokenizer ??= AutoTokenizer.from_pretrained('chatterbox');
  const tok = await hqTokenizer;
  const ids = (await tok(text)).input_ids.data as BigInt64Array;
  return Array.from(ids, Number);
}

scope.onmessage = (e: MessageEvent<(LocalSynthesisRequest | { tokenize: string }) & { id: number }>) => {
  const { id, ...req } = e.data;
  const reply = (m: WorkerReply, transfer: Transferable[] = []) => scope.postMessage(m, transfer);
  queue = queue.then(async () => {
    try {
      if ('tokenize' in req) {
        reply({ id, type: 'tokens', ids: await tokenizeForHq(req.tokenize) });
        return;
      }
      const out = await synthesize(req, (message) => reply({ id, type: 'progress', message }));
      reply({ id, type: 'done', ...out }, [out.pcm.buffer]);
    } catch (err) {
      reply({ id, type: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  });
};
