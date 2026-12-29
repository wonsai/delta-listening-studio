// 실제 프롬프트로 권장 모델의 대본 품질을 확인합니다(Electron 없이 실행).
// node test/llm-quality.mjs <gguf 경로> [유형] [단어 수] [주제]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { getLlama, LlamaChatSession, LlamaGrammar } from 'node-llama-cpp';

const [modelPath, textType = '대화문', words = '110', topic = ''] = process.argv.slice(2);
const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'delta-llmq-')), 'localScripts.mjs');
await build({ entryPoints: [path.resolve(import.meta.dirname, '../renderer/localScripts.ts')], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });

const llama = await getLlama({ build: 'never', gpu: false, logLevel: 'error' });
const model = await llama.loadModel({ modelPath });
const context = await model.createContext({ contextSize: 4096 });
const sequence = context.getSequence();
globalThis.window = {
  deltaDesktop: {
    llmStatus: async () => ({ status: 'ok', model: { name: path.basename(modelPath) } }),
    onLlmProgress: () => () => {},
    llmCancel: async () => {},
    llmComplete: async (req) => {
      const session = new LlamaChatSession({ contextSequence: sequence, systemPrompt: '' });
      const t = Date.now();
      const text = await session.prompt(req.prompt, { grammar: new LlamaGrammar(llama, { grammar: req.gbnf }), temperature: req.temperature, maxTokens: req.maxTokens });
      session.dispose();
      await sequence.clearHistory();
      console.log(`  [${((Date.now() - t) / 1000).toFixed(0)}초]`);
      return { status: 'done', text };
    },
  },
};
const { generateAudioScriptsLocally } = await import(pathToFileURL(out));
const items = await generateAudioScriptsLocally({ count: 1, vocabLevelId: 'high1_common', textType, targetWordCount: Number(words), topicPrompt: topic }, (m) => console.log(m));
for (const it of items) console.log(`\n제목: ${it.skill} (${it.targetWordCount}단어)\n${it.transcript}\n\n${it.koreanTranslation}`);
process.exit(0);
