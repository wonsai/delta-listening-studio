// 내장 AI(로컬 LLM) 실행 프로세스. Electron utilityProcess로 띄워 화면이 멈추지 않게 합니다.
// 네트워크를 쓰지 않으며, 모델 파일(.gguf)은 사용자가 고른 로컬 파일만 읽습니다.
import { getLlama, LlamaChatSession, LlamaGrammar } from 'node-llama-cpp';

const port = process.parentPort;
let llama = null;
let loaded = null; // { path, model, context, sequence }
let current = null; // { id, abort }

async function ensureModel(modelPath, id) {
  if (loaded?.path === modelPath) return loaded;
  port.postMessage({ type: 'stage', id, stage: 'loading' });
  if (loaded) {
    await loaded.context.dispose();
    await loaded.model.dispose();
    loaded = null;
  }
  // Linux(개발·점검용)에서는 라이브러리가 실행 파일을 별도 프로세스로 먼저 시험합니다.
  // Windows의 CPU 전용 실행 파일은 이 시험을 건너뛰므로 영향을 받지 않습니다.
  if (process.platform === 'linux') process.env.ELECTRON_RUN_AS_NODE = '1';
  // build: 'never' → 내장된 실행 파일만 사용하고, 내려받기나 컴파일을 시도하지 않습니다.
  llama ??= await getLlama({ build: 'never', gpu: false, logLevel: 'error', skipDownload: true });
  const model = await llama.loadModel({ modelPath });
  const context = await model.createContext({ contextSize: 4096 });
  loaded = { path: modelPath, model, context, sequence: context.getSequence() };
  return loaded;
}

async function run(msg) {
  const abort = new AbortController();
  current = { id: msg.id, abort };
  try {
    const { sequence } = await ensureModel(msg.modelPath, msg.id);
    if (abort.signal.aborted) throw new Error('aborted');
    port.postMessage({ type: 'stage', id: msg.id, stage: 'generating' });
    const session = new LlamaChatSession({ contextSequence: sequence, systemPrompt: '' });
    let tokens = 0;
    try {
      const text = await session.prompt(msg.prompt, {
        grammar: msg.gbnf ? new LlamaGrammar(llama, { grammar: msg.gbnf }) : undefined,
        temperature: msg.temperature ?? 0.8,
        maxTokens: msg.maxTokens ?? 600,
        signal: abort.signal,
        stopOnAbortSignal: false,
        onTextChunk: () => {
          tokens += 1;
          if (tokens % 8 === 0) port.postMessage({ type: 'progress', id: msg.id, tokens });
        },
      });
      port.postMessage({ type: 'done', id: msg.id, text });
    } finally {
      session.dispose();
      await sequence.clearHistory(); // 다음 요청이 앞 대본의 영향을 받지 않게 합니다.
    }
  } catch (e) {
    port.postMessage({
      type: 'error',
      id: msg.id,
      aborted: abort.signal.aborted,
      message: String((e && e.message) || e),
    });
  } finally {
    current = null;
  }
}

let queue = Promise.resolve();
port.on('message', ({ data }) => {
  if (data.type === 'abort') {
    if (current?.id === data.id) current.abort.abort();
  } else if (data.type === 'run') {
    queue = queue.then(() => run(data));
  }
});
port.postMessage({ type: 'ready' });
