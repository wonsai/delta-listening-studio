import '@fontsource/nanum-gothic/400.css';
import '@fontsource/nanum-gothic/700.css';
import '@fontsource/nanum-gothic/800.css';
import '../../src/main';
import { synthesizeLocal } from './localTts';

// `--self-test`(설치 점검)에서 메인 프로세스가 호출합니다. 고정된 문장만 합성합니다.
(window as unknown as Record<string, unknown>).__deltaSelfTest = async () => {
  const run = async (engine: 'kokoro' | 'supertonic', lang: 'en' | 'ko', voice: string, text: string) => {
    const t0 = performance.now();
    const { pcm, sampleRate } = await synthesizeLocal({ engine, lang, voice, text, speed: 1 });
    let peak = 0;
    for (const v of pcm) peak = Math.max(peak, Math.abs(v));
    return { seconds: pcm.length / sampleRate, peak, ms: Math.round(performance.now() - t0) };
  };
  const blocked = async (url: string) => fetch(url).then(() => false, () => true);
  return {
    isolated: window.crossOriginIsolated,
    english: await run('kokoro', 'en', 'af_heart', 'Good morning, everyone. This is a sound check.'),
    korean: await run('supertonic', 'ko', 'F1', '지금부터 영어 듣기 평가를 시작하겠습니다.'),
    networkBlocked: (await blocked('https://example.com/')) && (await blocked('http://1.1.1.1/')),
  };
};
