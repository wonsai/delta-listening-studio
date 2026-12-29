const ABBREVIATION = /(?:\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|No)|\b[A-Z]|\b[ap]\.m)\.$/;

/** 문장 단위로 묶되 한 덩어리가 maxLen을 넘지 않게 나눕니다. (모델 입력 길이 초과로 끝이 잘리는 것 방지) */
export function splitForSpeech(text: string, maxLen: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const sentences: string[] = [];
  let cur = '';
  for (const w of words) {
    if (cur && cur.length + 1 + w.length > maxLen) {
      sentences.push(cur);
      cur = '';
    }
    cur = cur ? `${cur} ${w}` : w;
    if (/[.!?…]["'”’)]*$/.test(w) && !ABBREVIATION.test(cur)) {
      sentences.push(cur);
      cur = '';
    }
  }
  if (cur) sentences.push(cur);

  const out: string[] = [];
  for (const s of sentences) {
    const last = out[out.length - 1];
    if (last && last.length + 1 + s.length <= maxLen) out[out.length - 1] = `${last} ${s}`;
    else out.push(s);
  }
  return out;
}
