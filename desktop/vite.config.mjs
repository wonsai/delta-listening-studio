import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, normalizePath } from 'vite';
import react from '@vitejs/plugin-react';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const at = (...p) => path.join(here, 'renderer', ...p);

// 웹 전용 모듈 → 오프라인 모듈
const swaps = new Map(
  [
    ['src/services/geminiService.ts', 'geminiService.ts'],
    ['src/services/localTts.ts', 'localTts.ts'],
    ['src/components/ApiKeyModal.tsx', 'emptyModals.ts'],
    ['src/components/ManualWebAssistModal.tsx', 'emptyModals.ts'],
  // Vite는 Windows에서도 경로를 '/'로 다루므로 같은 표기로 맞춥니다.
  ].map(([from, to]) => [normalizePath(path.join(root, from)), normalizePath(at(to))])
);

const offline = () => ({
  name: 'delta-offline',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    if (!importer || !source.startsWith('.')) return null;
    const r = await this.resolve(source, importer, { ...options, skipSelf: true });
    const id = r && normalizePath(r.id.split('?')[0]);
    return id && swaps.has(id) ? swaps.get(id) : null;
  },
  // 외부 라이브러리에 들어 있는 원격 기본 주소도 내장 경로로 바꿉니다.
  transform(code, id) {
    if (!/kokoro-js|@huggingface[\\/]transformers/.test(id)) return null;
    return {
      code: code
        .replaceAll('https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/voices/', '/models/kokoro/voices/')
        .replaceAll('https://huggingface.co/', '/models/')
        .replaceAll('https://cdn.jsdelivr.net/npm/', '/ort/')
        .replace(/(['"])huggingface\.co\1/g, '""'),
      map: null,
    };
  },
  transformIndexHtml: {
    order: 'pre',
    handler: (html) =>
      html
        .replace(/^\s*<link\b[^>]*>\s*$/gm, '')
        .replace('/src/main.tsx', '/desktop/renderer/main.ts'),
  },
  closeBundle() {
    // 프로그램에 넣는 사용 설명서(정적 페이지)
    if (fs.existsSync(path.join(here, 'app'))) fs.cpSync(path.join(here, 'manual'), path.join(here, 'app/manual'), { recursive: true });
    // wasmPaths로 /ort/ 를 지정하므로 Vite가 복사한 중복 wasm은 지웁니다.
    const assets = path.join(here, 'app/assets');
    // 워커 번들이 먼저 끝날 때는 아직 폴더가 없습니다.
    if (!fs.existsSync(assets)) return;
    for (const f of fs.readdirSync(assets)) if (/^ort-wasm.*\.wasm$/.test(f)) fs.rmSync(path.join(assets, f));
    const src = path.join(here, 'node_modules/onnxruntime-web/dist');
    const dest = path.join(here, 'app/ort');
    fs.mkdirSync(dest, { recursive: true });
    for (const f of ['ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm']) {
      fs.copyFileSync(path.join(src, f), path.join(dest, f));
    }
  },
});

export default defineConfig({
  root,
  base: '/',
  assetsInclude: ['**/*.hwpx'],
  define: { 'import.meta.env.VITE_EDITION': JSON.stringify('offline') },
  plugins: [offline(), react()],
  worker: { format: 'es', plugins: () => [offline()] },
  build: { outDir: path.join(here, 'app'), emptyOutDir: true, target: 'esnext', chunkSizeWarningLimit: 6000 },
});
