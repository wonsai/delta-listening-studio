// 고품질 음성 실행 프로세스. Electron utilityProcess로 띄워 화면이 멈추지 않게 합니다. 네트워크를 쓰지 않습니다.
const os = require('node:os');
const ort = require('onnxruntime-node');
const { createEngine } = require('./hq-tts.cjs');

const port = process.parentPort;
let engine = null;
const cancelled = new Set();
let queue = Promise.resolve();

port.on('message', ({ data: msg }) => {
  if (msg.type === 'cancel') {
    cancelled.add(msg.id);
    return;
  }
  queue = queue.then(async () => {
    try {
      if (!engine) {
        port.postMessage({ type: 'stage', id: msg.id, stage: 'loading' });
        const threads = Math.max(2, Math.min(8, Math.ceil(os.cpus().length * 0.75)));
        engine = await createEngine(ort, msg.modelDir, msg.voiceDir, threads);
      }
      const out = await engine.synthesize({
        inputIds: msg.inputIds,
        voiceName: msg.voice,
        maxSeconds: msg.maxSeconds,
        isCancelled: () => cancelled.has(msg.id),
        onToken: (n) => n % 10 === 0 && port.postMessage({ type: 'progress', id: msg.id, tokens: n }),
      });
      port.postMessage({ type: 'done', id: msg.id, pcm: out.pcm, sampleRate: out.sampleRate, complete: out.complete });
    } catch (e) {
      port.postMessage({ type: 'error', id: msg.id, canceled: e.code === 'ECANCELED', message: String(e.message || e).slice(0, 300) });
    } finally {
      cancelled.delete(msg.id);
    }
  });
});
port.postMessage({ type: 'ready' });
