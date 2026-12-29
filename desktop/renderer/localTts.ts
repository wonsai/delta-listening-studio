import type { LocalSynthesisRequest } from '../../src/services/localTts';
import type { WorkerReply } from './ttsWorker';

export type { LocalSynthesisRequest };

interface Pending {
  resolve: (r: { pcm: Float32Array; sampleRate: number }) => void;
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
    if (msg.type === 'done') p.resolve({ pcm: msg.pcm, sampleRate: msg.sampleRate });
    else p.reject(new Error(msg.message));
  };
  worker.onerror = (e) =>
    failAll(`내장 음성 엔진을 시작하지 못했습니다. (${e.message || '메모리 부족 가능성'})`);
  return worker;
}

/** 별도 스레드에서 합성합니다. 결과는 메모리로만 전달되며 디스크에 쓰지 않습니다. */
export function synthesizeLocal(
  req: LocalSynthesisRequest,
  onProgress?: (msg: string) => void
): Promise<{ pcm: Float32Array; sampleRate: number }> {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject, onProgress });
    getWorker().postMessage({ id, ...req });
  });
}
