// 고품질 영어 음성(Chatterbox Turbo, MIT): 언어 모델이 음성 토큰을 한 개씩 만들어 내고 디코더가 소리로 바꿉니다.
// 이 PC의 CPU에서만 실행되며 네트워크를 쓰지 않습니다. 음색은 미리 계산해 둔 목소리 프로필(voices/*.bin)에서 가져옵니다.
const fs = require('node:fs');
const path = require('node:path');

const SAMPLE_RATE = 24000;
const START = 6561n;
const STOP = 6562;
const SILENCE = 4299n;
const REPETITION_PENALTY = 1.2;
const TOKENS_PER_SECOND = 25;

function loadVoice(ort, dir, name) {
  const meta = JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), 'utf8'));
  const blob = fs.readFileSync(path.join(dir, `${name}.bin`));
  const tensor = (key) => {
    const { dtype, shape, offset } = meta[key];
    const count = shape.reduce((a, b) => a * b, 1);
    const bytes = new Uint8Array(blob.buffer, blob.byteOffset + offset, count * (dtype === 'int64' ? 8 : 4)).slice().buffer;
    return dtype === 'int64' ? new ort.Tensor('int64', new BigInt64Array(bytes), shape) : new ort.Tensor('float32', new Float32Array(bytes), shape);
  };
  return { features: tensor('audio_features'), tokens: tensor('audio_tokens'), embeddings: tensor('speaker_embeddings'), speakerFeatures: tensor('speaker_features') };
}

async function createEngine(ort, modelDir, voiceDir, threads) {
  const options = { intraOpNumThreads: threads, interOpNumThreads: 1, graphOptimizationLevel: 'all' };
  const open = (name) => ort.InferenceSession.create(path.join(modelDir, 'onnx', `${name}_q4.onnx`), options);
  const [embed, lm, decoder] = await Promise.all([open('embed_tokens'), open('language_model'), open('conditional_decoder')]);
  const pastNames = lm.inputNames.filter((n) => n.startsWith('past_key_values'));
  const presentNames = lm.outputNames.filter((n) => n !== 'logits');
  const voices = new Map();
  const voice = (name) => {
    if (!voices.has(name)) voices.set(name, loadVoice(ort, voiceDir, name));
    return voices.get(name);
  };

  /** inputIds: 토크나이저가 만든 정수 배열. 반환: 24kHz 모노 PCM. 끝까지 만들지 못하면(반복 등) complete=false */
  async function synthesize({ inputIds, voiceName, maxSeconds, onToken, isCancelled }) {
    const v = voice(voiceName);
    const maxTokens = Math.ceil(maxSeconds * TOKENS_PER_SECOND);
    const textIds = new ort.Tensor('int64', BigInt64Array.from(inputIds.map(BigInt)), [1, inputIds.length]);
    const textEmb = (await embed.run({ input_ids: textIds })).inputs_embeds;
    const dim = textEmb.dims[2];
    const first = new Float32Array(v.features.data.length + textEmb.data.length);
    first.set(v.features.data, 0);
    first.set(textEmb.data, v.features.data.length);
    let seq = v.features.dims[1] + textEmb.dims[1];
    let embeds = new ort.Tensor('float32', first, [1, seq, dim]);
    let past = Object.fromEntries(pastNames.map((n) => [n, new ort.Tensor('float32', new Float32Array(0), [1, 16, 0, 64])]));
    let positions = new ort.Tensor('int64', BigInt64Array.from({ length: seq }, (_, i) => BigInt(i)), [1, seq]);
    const generated = [];
    const seen = new Set([Number(START)]);
    let complete = false;
    for (let step = 0; step < maxTokens; step++) {
      if (isCancelled?.()) throw Object.assign(new Error('취소되었습니다.'), { code: 'ECANCELED' });
      const mask = new ort.Tensor('int64', new BigInt64Array(seq).fill(1n), [1, seq]);
      const out = await lm.run({ inputs_embeds: embeds, attention_mask: mask, position_ids: positions, ...past });
      const logits = out.logits;
      const vocab = logits.dims[2];
      const row = logits.data.subarray((logits.dims[1] - 1) * vocab, logits.dims[1] * vocab);
      for (const t of seen) row[t] = row[t] < 0 ? row[t] * REPETITION_PENALTY : row[t] / REPETITION_PENALTY;
      let best = 0;
      for (let i = 1; i < vocab; i++) if (row[i] > row[best]) best = i;
      if (best === STOP) {
        complete = true;
        break;
      }
      generated.push(best);
      seen.add(best);
      onToken?.(generated.length);
      past = Object.fromEntries(pastNames.map((n, i) => [n, out[presentNames[i]]]));
      embeds = (await embed.run({ input_ids: new ort.Tensor('int64', BigInt64Array.from([BigInt(best)]), [1, 1]) })).inputs_embeds;
      positions = new ort.Tensor('int64', BigInt64Array.from([BigInt(seq)]), [1, 1]);
      seq += 1;
    }
    const prompt = v.tokens.data;
    const speech = new BigInt64Array(prompt.length + generated.length + 3);
    speech.set(prompt, 0);
    generated.forEach((t, i) => (speech[prompt.length + i] = BigInt(t)));
    speech.fill(SILENCE, prompt.length + generated.length);
    const wav = (await decoder.run({
      speech_tokens: new ort.Tensor('int64', speech, [1, speech.length]),
      speaker_embeddings: v.embeddings,
      speaker_features: v.speakerFeatures,
    }))[decoder.outputNames[0]];
    return { pcm: Float32Array.from(wav.data), sampleRate: SAMPLE_RATE, tokens: generated.length, complete };
  }
  return { synthesize };
}

module.exports = { createEngine, SAMPLE_RATE, TOKENS_PER_SECOND };
