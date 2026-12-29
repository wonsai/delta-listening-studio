/**
 * 웹 버전용 빈 모듈. 오프라인 빌드에서는 desktop/renderer/localTts.ts로 교체됩니다.
 */
export interface LocalSynthesisRequest {
  engine: 'kokoro' | 'supertonic';
  text: string;
  voice: string;
  lang: 'en' | 'ko';
  speed: number;
}

export async function synthesizeLocal(
  _req: LocalSynthesisRequest,
  _onProgress?: (msg: string) => void
): Promise<{ pcm: Float32Array; sampleRate: number }> {
  throw new Error('내장 음성 엔진은 오프라인 프로그램에서만 사용할 수 있습니다.');
}
