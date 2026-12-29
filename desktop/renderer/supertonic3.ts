/**
 * Supertonic 3 온디바이스 추론.
 * supertone-oss-archive/supertonic의 web/helper.js(MIT, Copyright (c) 2025 Supertone Inc.)를
 * TypeScript와 형식화 배열로 옮긴 것입니다.
 */
import * as ort from 'onnxruntime-web';

interface TtsJson {
  ae: { sample_rate: number; base_chunk_size: number };
  ttl: { latent_dim: number; chunk_compress_factor: number };
}

interface VoiceStyle {
  ttl: ort.Tensor;
  dp: ort.Tensor;
}

const REPLACEMENTS: Array<[string, string]> = [
  ['–', '-'], ['‑', '-'], ['—', '-'], ['_', ' '],
  ['\u201C', '"'], ['\u201D', '"'], ['\u2018', "'"], ['\u2019', "'"], ['´', "'"], ['`', "'"],
  ['[', ' '], [']', ' '], ['|', ' '], ['/', ' '], ['#', ' '], ['→', ' '], ['←', ' '],
  ['@', ' at '], ['e.g.,', 'for example, '], ['i.e.,', 'that is, '],
];

function preprocess(raw: string, lang: string): string {
  let text = raw.normalize('NFKD');
  text = text.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]+/gu, '');
  for (const [from, to] of REPLACEMENTS) text = text.split(from).join(to);
  text = text
    .replace(/[♥☆♡©\\]/g, '')
    .replace(/ ([,.!?;:'])/g, '$1')
    .replace(/"{2,}/g, '"')
    .replace(/'{2,}/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  if (!/[.!?;:,'")\]}…。」』】〉》›»]$/.test(text)) text += '.';
  return `<${lang}>${text}</${lang}>`;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`모델 파일을 읽지 못했습니다: ${url}`);
  return (await res.json()) as T;
}

export class Supertonic3 {
  private styles = new Map<string, VoiceStyle>();

  private constructor(
    private base: string,
    private cfg: TtsJson,
    private indexer: number[],
    private duration: ort.InferenceSession,
    private textEncoder: ort.InferenceSession,
    private estimator: ort.InferenceSession,
    private vocoder: ort.InferenceSession
  ) {}

  static async load(base: string, onPart: (done: number, total: number) => void) {
    const cfg = await getJson<TtsJson>(`${base}/onnx/tts.json`);
    const indexer = await getJson<number[]>(`${base}/onnx/unicode_indexer.json`);
    const sessions: ort.InferenceSession[] = [];
    const names = ['duration_predictor', 'text_encoder', 'vector_estimator', 'vocoder'];
    for (const name of names) {
      onPart(sessions.length, names.length);
      sessions.push(
        await ort.InferenceSession.create(`${base}/onnx/${name}.onnx`, {
          executionProviders: ['wasm'],
          graphOptimizationLevel: 'all',
        })
      );
    }
    const [dp, te, ve, vo] = sessions;
    return new Supertonic3(base, cfg, indexer, dp, te, ve, vo);
  }

  private async style(voice: string): Promise<VoiceStyle> {
    const hit = this.styles.get(voice);
    if (hit) return hit;
    type Part = { dims: number[]; data: unknown[] };
    const json = await getJson<{ style_ttl: Part; style_dp: Part }>(
      `${this.base}/voice_styles/${voice}.json`
    );
    const toTensor = (p: Part) =>
      new ort.Tensor('float32', Float32Array.from(p.data.flat(Infinity) as number[]), p.dims);
    const style = { ttl: toTensor(json.style_ttl), dp: toTensor(json.style_dp) };
    this.styles.set(voice, style);
    return style;
  }

  async synthesize(
    text: string,
    lang: string,
    voice: string,
    speed: number,
    steps = 8
  ): Promise<{ pcm: Float32Array; sampleRate: number }> {
    const style = await this.style(voice);
    const input = preprocess(text, lang);
    const ids = new BigInt64Array(input.length);
    for (let i = 0; i < input.length; i++) {
      ids[i] = BigInt(this.indexer[input.charCodeAt(i)] ?? -1);
    }
    const textIds = new ort.Tensor('int64', ids, [1, ids.length]);
    const textMask = new ort.Tensor('float32', new Float32Array(ids.length).fill(1), [
      1, 1, ids.length,
    ]);

    const dpOut = await this.duration.run({
      text_ids: textIds,
      style_dp: style.dp,
      text_mask: textMask,
    });
    const seconds = Number((dpOut.duration.data as Float32Array)[0]) / speed;
    const { text_emb: textEmb } = await this.textEncoder.run({
      text_ids: textIds,
      style_ttl: style.ttl,
      text_mask: textMask,
    });

    const sampleRate = this.cfg.ae.sample_rate;
    const samples = Math.floor(seconds * sampleRate);
    const chunk = this.cfg.ae.base_chunk_size * this.cfg.ttl.chunk_compress_factor;
    const len = Math.max(1, Math.ceil(samples / chunk));
    const dim = this.cfg.ttl.latent_dim * this.cfg.ttl.chunk_compress_factor;

    const noise = new Float32Array(dim * len);
    for (let i = 0; i < noise.length; i++) {
      const u1 = Math.max(0.0001, Math.random());
      noise[i] = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * Math.random());
    }
    let latent: ort.Tensor = new ort.Tensor('float32', noise, [1, dim, len]);
    const latentMask = new ort.Tensor('float32', new Float32Array(len).fill(1), [1, 1, len]);
    const totalStep = new ort.Tensor('float32', new Float32Array([steps]), [1]);
    for (let step = 0; step < steps; step++) {
      const out = await this.estimator.run({
        noisy_latent: latent,
        text_emb: textEmb,
        style_ttl: style.ttl,
        latent_mask: latentMask,
        text_mask: textMask,
        current_step: new ort.Tensor('float32', new Float32Array([step]), [1]),
        total_step: totalStep,
      });
      latent = out.denoised_latent;
    }
    const wav = (await this.vocoder.run({ latent })).wav_tts.data as Float32Array;
    return { pcm: wav.slice(0, Math.min(wav.length, samples)), sampleRate };
  }
}
