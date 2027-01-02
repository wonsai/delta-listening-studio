import type { LocalSynthesisRequest } from '../../src/services/localTts';
import type { WorkerReply } from './ttsWorker';
import { splitForSpeech } from './splitText';

export type { LocalSynthesisRequest };

interface Pending {
  resolve: (r: { pcm: Float32Array; sampleRate: number; ids?: number[] }) => void;
  reject: (e: Error) => void;
  onProgress?: (msg: string) => void;
}

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();

function failAll(message: string): void {
  worker?.terminate();
  worker = null;
  for (const p of pending.values()) p.reject(new Error(message));
  pending.clear();
}

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./ttsWorker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent<WorkerReply>) => {
    const msg = e.data;
    const p = pending.get(msg.id);
    if (!p) return;
    if (msg.type === 'progress') {
      p.onProgress?.(msg.message);
      return;
    }
    pending.delete(msg.id);
    if (msg.type === 'tokens') p.resolve({ pcm: new Float32Array(0), sampleRate: 0, ids: msg.ids });
    else if (msg.type === 'done') p.resolve({ pcm: msg.pcm, sampleRate: msg.sampleRate });
    else p.reject(new Error(msg.message));
  };
  worker.onerror = (e) =>
    failAll(`내장 음성 엔진을 시작하지 못했습니다. (${e.message || '메모리 부족 가능성'})`);
  return worker;
}

// ── 고품질 영어 음성(Chatterbox Turbo): 기본 음성과 같은 이름의 목소리를 더 자연스러운 엔진으로 합성합니다.
const HQ_VOICES = new Set(['af_heart', 'af_bella', 'af_sarah', 'bf_emma', 'am_michael', 'am_adam', 'am_fenrir', 'am_puck', 'bm_george']);
let hqEnabled: boolean | null = null;

/** 설정 화면에서 켜고 끌 때 호출합니다. */
export function setHqEnabled(on: boolean): void {
  hqEnabled = on;
}

async function isHqEnabled(): Promise<boolean> {
  if (hqEnabled === null) hqEnabled = (await window.deltaDesktop?.hqStatus())?.enabled === true;
  return hqEnabled;
}

function tokenize(text: string): Promise<number[]> {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve: (r) => resolve(r.ids || []), reject });
    getWorker().postMessage({ id, tokenize: text });
  });
}

let hqJob = 0;
async function synthesizeHq(
  req: LocalSynthesisRequest,
  onProgress?: (msg: string) => void
): Promise<{ pcm: Float32Array; sampleRate: number }> {
  const api = window.deltaDesktop!;
  // 한 번에 너무 길게 만들면 느려지고 흐트러지기 쉬워, 문장 단위로 나눠 합성합니다.
  const chunks = splitForSpeech(req.text, 220);
  if (chunks.length === 0) throw new Error('합성할 문장이 비어 있습니다.');
  const parts: Float32Array[] = [];
  let sampleRate = 24000;
  for (let i = 0; i < chunks.length; i++) {
    const id = `hq${++hqJob}`;
    // 영어 낭독은 1초에 15자 안팎입니다. 여유를 두고 상한을 정해, 같은 소리를 반복하는 오류가 길어지지 않게 합니다.
    const expected = chunks[i].length / 13 + 2;
    const label = `고품질 음성을 이 PC 안에서 합성 중 · 외부 전송 없음 (${i + 1}/${chunks.length})`;
    onProgress?.(`${label}...`);
    const off = api.onHqProgress((m) => {
      if (m.id !== id) return;
      if (m.type === 'stage') onProgress?.('고품질 음성 엔진을 불러오는 중...');
      else onProgress?.(`${label} · ${Math.min(99, Math.round(((m.tokens || 0) / 25 / expected) * 100))}%`);
    });
    try {
      const r = await api.hqSynthesize({ id, inputIds: await tokenize(chunks[i]), voice: req.voice, maxSeconds: expected * 1.6 + 4 });
      if (r.status === 'canceled') throw new Error('합성이 취소되었습니다.');
      if (r.status !== 'done') throw new Error(r.message);
      // 드물게 끝을 맺지 못하고 같은 소리를 반복하는 경우가 있습니다. 그 문장만 기본 음성으로 대신합니다.
      const piece = r.complete ? r : await synthesizeBase({ ...req, text: chunks[i] }, onProgress);
      sampleRate = piece.sampleRate;
      if (i > 0) parts.push(new Float32Array(Math.round(sampleRate * 0.2)));
      parts.push(piece.pcm);
    } finally {
      off();
    }
  }
  const merged = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    merged.set(p, offset);
    offset += p.length;
  }
  return { pcm: merged, sampleRate };
}

/** 별도 스레드에서 합성합니다. 결과는 메모리로만 전달되며 디스크에 쓰지 않습니다. */
export async function synthesizeLocal(
  req: LocalSynthesisRequest,
  onProgress?: (msg: string) => void
): Promise<{ pcm: Float32Array; sampleRate: number }> {
  if (req.engine === 'kokoro' && HQ_VOICES.has(req.voice) && (await isHqEnabled())) return synthesizeHq(req, onProgress);
  return synthesizeBase(req, onProgress);
}

function synthesizeBase(
  req: LocalSynthesisRequest,
  onProgress?: (msg: string) => void
): Promise<{ pcm: Float32Array; sampleRate: number }> {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject, onProgress });
    getWorker().postMessage({ id, ...req });
  });
}
