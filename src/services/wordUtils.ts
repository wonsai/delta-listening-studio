// 영어 대본 어휘 수 계산, 예상 재생 시간 산출, 화자별 대본 파싱 유틸리티
// 기존 DELTA 플랫폼(Js_Tts.html)의 parseScript 및 assignVoices 로직 완벽 호환 이식

export interface ScriptSegment {
  spk: string;   // 'M' | 'W' | 'N' | 'D' | 이름 화자
  text: string;  // 발화 텍스트
  pause: number; // 발화 뒤 쉼(초)
}

const MALE_SPEAKER_RE =
  /^(?:m\d*|man\d*|boy\d*|b\d*|남\d*|남자\d*|남학생\d*|소년\d*)$/i;
const FEMALE_SPEAKER_RE =
  /^(?:w\d*|woman\d*|girl\d*|g\d*|여\d*|여자\d*|여학생\d*|소녀\d*)$/i;
const NARRATOR_SPEAKER_RE =
  /^(?:n\d*|narrator\d*|announcer\d*|안내(?:방송)?\d*|해설\d*|진행자\d*)$/i;

const NAME_RE = /^\s*([A-Za-z가-힣][A-Za-z0-9가-힣 .]{0,20}?)\s*[:：]\s*(.*)$/;

const NON_SPEAKER_PRECEDING_WORDS_RE =
  /\b(?:size|type|plan|option|group|model|part|section|class|grade|room|zone|hall|line|gate|building|vitamin|exhibit|item|choice|step|figure|table)\s+$/i;

const NON_SPEAKER_LABELS = new Set([
  'note',
  'notes',
  'tip',
  'tips',
  'warning',
  'caution',
  'notice',
  'hint',
  'rule',
  'step',
  'example',
  'time',
  'date',
  'place',
  'location',
  'topic',
  'title',
  'subject',
  'price',
  'cost',
  'fee',
  'website',
  'http',
  'https',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
  '참고',
  '주의',
  '예시',
  '장소',
  '일시',
  '시간',
  '주제',
  '문의',
]);

const EXPLICIT_SPEAKER_TAG_SOURCE =
  '(?:W1|W2|M1|M2|S1|S2|W|M|N|B|G|' +
  '[Ww]oman(?:\\s*\\d+)?|[Mm]an(?:\\s*\\d+)?|[Bb]oy(?:\\s*\\d+)?|[Gg]irl(?:\\s*\\d+)?|' +
  '[Nn]arrator|[Aa]nnouncer|[Hh]ost|[Gg]uest(?:\\s*\\d+)?|[Ii]nterviewer|[Ii]nterviewee|' +
  '[Ss]peaker\\s*(?:[A-Za-z]|\\d+)|[Ss]tudent\\s*(?:[A-Za-z]|\\d+)|[Pp]erson\\s*(?:[A-Za-z]|\\d+)|' +
  '여(?:\\s*\\d+)?|남(?:\\s*\\d+)?|여자(?:\\s*\\d+)?|남자(?:\\s*\\d+)?|' +
  '소녀(?:\\s*\\d+)?|소년(?:\\s*\\d+)?|해설|안내(?:\\s*방송)?|진행자|성우|화자\\s*[A-Za-z0-9가-힣]+)';

const EXPLICIT_SPEAKER_ONLY_RE = new RegExp(`^${EXPLICIT_SPEAKER_TAG_SOURCE}$`);

function canonicalizeSpeakerLabel(rawTag: string): string {
  const trimmed = rawTag.trim().replace(/\s+/g, ' ');
  const compact = trimmed.replace(/\s+/g, '');
  if (MALE_SPEAKER_RE.test(compact)) return 'M';
  if (FEMALE_SPEAKER_RE.test(compact)) return 'W';
  if (NARRATOR_SPEAKER_RE.test(compact)) return 'N';
  return trimmed;
}

/**
 * 한 줄 안에 섞여 있는 여러 화자 발화(예: "W: Hi! M: Hello. W: How are you?")를
 * 성우(화자)별 개별 줄 배열로 안전하게 분리합니다.
 */
export function splitLineIntoSpeakerTurns(rawLine: string): string[] {
  const cleanedLine = String(rawLine || '')
    // **W:** 또는 **W**: 같은 마크다운 굵게 표기 제거
    .replace(/\*\*([A-Za-z가-힣][A-Za-z0-9가-힣 ]{0,16}?)\*\*\s*([:：])/g, '$1$2')
    .replace(/\*\*([A-Za-z가-힣][A-Za-z0-9가-힣 ]{0,16}?[:：])\*\*/g, '$1')
    .trim();

  if (!cleanedLine) return [''];

  // 줄 맨 앞의 소문자 w:, m:, n: 도 표준 대문자 W:, M:, N: 으로 보정
  const normalizedStart = cleanedLine.replace(
    /^([-•*]\s*)?([wmn])\s*[:：]\s*/,
    (_, _bullet, ch: string) => `${ch.toUpperCase()}: `
  );

  const candidateRe = new RegExp(
    `(${EXPLICIT_SPEAKER_TAG_SOURCE}|[A-Z][a-z]{1,14})\\s*[:：]`,
    'g'
  );

  interface TurnHit {
    startIdx: number;
    afterColonIdx: number;
    tag: string;
  }

  const hits: TurnHit[] = [];
  let match: RegExpExecArray | null;

  while ((match = candidateRe.exec(normalizedStart)) !== null) {
    const idx = match.index;
    const rawTag = match[1].trim();
    const tagLower = rawTag.toLowerCase();
    if (NON_SPEAKER_LABELS.has(tagLower)) continue;

    const afterColonIdx = idx + match[0].length;
    const rest = normalizedStart.slice(afterColonIdx);
    if (rest.startsWith('//')) continue; // http://, https:// 제외

    const before = normalizedStart.slice(0, idx);
    const isAtLineStart = idx === 0 || /^\s*[-•*]\s*$/.test(before);
    const isExplicit = EXPLICIT_SPEAKER_ONLY_RE.test(rawTag);

    if (!isAtLineStart) {
      const prevChar = normalizedStart[idx - 1];
      // 앞 글자가 영문/숫자/한글이면 단어 일부(예: AM:, PM:)이므로 제외
      if (/[A-Za-z0-9가-힣_]/.test(prevChar)) continue;
      // A.M.: / P.M.: 제외
      if (rawTag === 'M' && /\b[AP]\.$/i.test(before)) continue;
      // Size M:, Plan B:, Option B: 등 비화자 수식어 제외
      if (NON_SPEAKER_PRECEDING_WORDS_RE.test(before)) continue;

      // 단일 알파벳 B:, G: 는 문장 종결 부호 뒤에서만 화자로 인정
      if (
        (rawTag === 'B' || rawTag === 'G') &&
        !/[.?!…~—\-'"”’)\]]\s*$/.test(before)
      ) {
        continue;
      }

      // 일반 대문자 고유명사(예: Minho:, Jenny:)는 이미 줄 앞에 화자가 있고 문장 종결 부호+공백 뒤일 때만 분리
      if (!isExplicit) {
        if (hits.length === 0 || !/[.?!…'"”’)\]]\s+$/.test(before)) {
          continue;
        }
      }
    }

    hits.push({
      startIdx: idx,
      afterColonIdx,
      tag: canonicalizeSpeakerLabel(rawTag),
    });
  }

  if (hits.length === 0) {
    return [normalizedStart];
  }

  const result: string[] = [];

  // 첫 화자 기호 앞에 효과음 지시문(예: [Cellphone rings.]) 등이 있으면 별도 줄로 보존
  const leadingPrefix = normalizedStart
    .slice(0, hits[0].startIdx)
    .replace(/^\s*[-•*]\s*/, '')
    .trim();
  if (leadingPrefix) {
    result.push(leadingPrefix);
  }

  for (let i = 0; i < hits.length; i++) {
    const cur = hits[i];
    const nextStart = i + 1 < hits.length ? hits[i + 1].startIdx : normalizedStart.length;
    const utterance = normalizedStart
      .slice(cur.afterColonIdx, nextStart)
      .replace(/\s+[-•*]\s*$/, '')
      .trim();
    result.push(utterance ? `${cur.tag}: ${utterance}` : `${cur.tag}:`);
  }

  return result;
}

/**
 * AI가 생성하거나 붙여넣은 대본/우리말 해석에서 한 줄에 섞여 나온 화자(W:, M:, N:, 여:, 남: 등)를
 * 성우별로 깔끔하게 한 줄씩 줄바꿈(\n)하여 정규화합니다.
 */
function leadingSpeakerTagOf(line: string): string | null {
  const leadRe = new RegExp(
    `^\\s*(?:[-•*]\\s*)?(${EXPLICIT_SPEAKER_TAG_SOURCE}|[A-Z][a-z]{1,14})\\s*[:：]`
  );
  const m = line.match(leadRe);
  if (!m) return null;
  const rawTag = m[1].trim();
  if (NON_SPEAKER_LABELS.has(rawTag.toLowerCase())) return null;
  return rawTag;
}

const SENTENCE_END_RE = /[.?!…。？！~][\s"'”’)\]]*$/;
const STAGE_DIRECTION_RE = /^\s*[\[(（［]/;
const LABEL_LINE_RE = /^\s*(?:[-•*]\s*)?[A-Za-z가-힣][A-Za-z0-9가-힣 ]{0,15}[:：]/;
const LIST_ITEM_RE = /^\s*(?:[-•*]\s+|\d{1,2}[.)]\s|[①-⑳])/;

/**
 * 문서(PDF·한글·시험지)에서 복사해 문장 중간에서 줄이 끊긴 대본을
 * 화자별 한 문단으로 이어 붙입니다. 빈 줄(문단 구분)과 화자 표기 줄은 유지합니다.
 *
 * 문장 부호로 끝나지 않은 줄 뒤에 화자 표기 없는 줄이 이어질 때만 "줄이 끊긴 대본"으로 보고,
 * 그런 대본에서만 화자 표기 없는 줄을 앞줄에 붙입니다. 문장마다 일부러 줄을 나눈 대본은 그대로 둡니다.
 */
export function reflowHardWrappedTranscript(rawText: string): string {
  const text = String(rawText || '').replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  const isContinuation = (line: string) =>
    !!line.trim() &&
    !STAGE_DIRECTION_RE.test(line) &&
    !LABEL_LINE_RE.test(line) &&
    !LIST_ITEM_RE.test(line);

  let hardWrapped = false;
  for (let i = 1; i < lines.length; i++) {
    const prev = lines[i - 1].trim();
    if (!prev || STAGE_DIRECTION_RE.test(prev) || !isContinuation(lines[i])) continue;
    // "M:"처럼 화자 표기만 있는 줄은 다음 줄과 이어도 안전하므로 판단 근거로 쓰지 않습니다.
    if (/[:：]$/.test(prev)) continue;
    if (!SENTENCE_END_RE.test(prev)) {
      hardWrapped = true;
      break;
    }
  }
  if (!hardWrapped) return text;

  const out: string[] = [];
  for (const line of lines) {
    const prev = out.length ? out[out.length - 1] : '';
    if (prev.trim() && !STAGE_DIRECTION_RE.test(prev) && isContinuation(line)) {
      out[out.length - 1] = `${prev.replace(/\s+$/, '')} ${line.trim()}`;
    } else {
      out.push(line.replace(/\s+$/, ''));
    }
  }
  return out.join('\n');
}

export function formatTranscriptBySpeaker(rawText: string): string {
  if (!rawText) return '';

  const unescaped = reflowHardWrappedTranscript(
    String(rawText)
      .replace(/\\r\\n/g, '\n')
      .replace(/\\n/g, '\n')
  );

  const outLines: string[] = [];
  let lastTag = '';
  for (const rawLine of unescaped.split('\n')) {
    const turns = splitLineIntoSpeakerTurns(rawLine);
    for (const turn of turns) {
      const trimmed = turn.trim();
      if (!trimmed) {
        outLines.push('');
        continue;
      }
      const tag = leadingSpeakerTagOf(trimmed);
      if (tag) {
        lastTag = tag;
        outLines.push(trimmed);
      } else if (lastTag) {
        outLines.push(`${lastTag}: ${trimmed}`);
      } else {
        outLines.push(trimmed);
      }
    }
  }

  return outLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * 대본 텍스트를 화자별 발화 단위로 분리합니다.
 * 줄 안의 "W: ... M: ..." 패턴 및 빈 줄(문단 쉼)까지 정교하게 처리합니다.
 */
export function parseScript(
  text: string,
  pauseLine = 0.75,
  pausePara = 1.6
): ScriptSegment[] {
  const segs: ScriptSegment[] = [];
  const lines: string[] = [];

  reflowHardWrappedTranscript(
    String(text || '')
      .replace(/\\r\\n/g, '\n')
      .replace(/\\n/g, '\n')
  )
    .split('\n')
    .forEach((line) => {
      splitLineIntoSpeakerTurns(line).forEach((pt) => lines.push(pt));
    });

  let lastSpk = 'D';

  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) {
      if (segs.length) segs[segs.length - 1].pause += pausePara;
      return;
    }
    const m = trimmed.match(NAME_RE);
    const raw = m ? m[1].trim() : '';
    const isNonSpeakerLabel = !!raw && NON_SPEAKER_LABELS.has(raw.toLowerCase());
    if (m && !isNonSpeakerLabel) {
      lastSpk = canonicalizeSpeakerLabel(raw);
      const t = m[2].trim();
      if (t) segs.push({ spk: lastSpk, text: t, pause: pauseLine });
      return;
    }
    // 화자 표기가 없는 줄은 직전 화자의 발화가 이어지는 것으로 처리합니다.
    segs.push({ spk: lastSpk, text: trimmed, pause: pauseLine });
  });

  return segs;
}

/**
 * 화자 키(M, W, N, 이름 화자 등)에 음성을 배정합니다.
 */
export function assignVoices(
  segs: ScriptSegment[],
  voices: { M: string; W: string; N: string; D?: string }
): Record<string, string> {
  const out: Record<string, string> = {};
  let n = 0;
  segs.forEach((g) => {
    if (out[g.spk]) return;
    if (g.spk === 'M') out[g.spk] = voices.M;
    else if (g.spk === 'W') out[g.spk] = voices.W;
    else if (g.spk === 'N') out[g.spk] = voices.N;
    else if (g.spk === 'D') out[g.spk] = voices.D || voices.W;
    else {
      const canon = canonicalizeSpeakerLabel(g.spk);
      if (canon === 'M') out[g.spk] = voices.M;
      else if (canon === 'W') out[g.spk] = voices.W;
      else if (canon === 'N') out[g.spk] = voices.N;
      else out[g.spk] = [voices.W, voices.M][n++ % 2] || voices.W;
    }
  });
  return out;
}

/**
 * 화자 기호(W:, M:, N: 등)를 제외한 실제 영어/발화 단어 수를 실시간 계산합니다.
 */
export function countTranscriptWords(transcript: string): number {
  if (!transcript || !transcript.trim()) return 0;
  const segs = parseScript(transcript, 0, 0);
  const body = segs.length > 0 ? segs.map((s) => s.text).join(' ') : transcript;
  // 영어/숫자 어절 카운트 (I'd, don't 등은 1단어로 처리)
  const matches = body.match(/[A-Za-z0-9]+(?:['’`-][A-Za-z0-9]+)*/g);
  return matches ? matches.length : 0;
}

/**
 * 영어 단어 수와 발화 턴 수를 기반으로 예상 재생 시간(초)을 계산합니다.
 * 기본 중등 영어듣기 발화 속도: 약 135~145 WPM (speed=1.0 기준)
 */
export function estimateDurationSec(transcript: string, speed = 1.0): number {
  const words = countTranscriptWords(transcript);
  if (words === 0) return 0;
  const segs = parseScript(transcript, 0.75, 1.5);
  const wpm = 140 * Math.max(0.6, Math.min(1.5, speed));
  const speechSec = (words / wpm) * 60;
  const pauseSec = segs.reduce((acc, s) => acc + s.pause, 0);
  return Math.round(speechSec + pauseSec);
}

export function formatDuration(seconds: number): string {
  if (seconds <= 0) return '0초';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `약 ${m}분 ${s}초` : `약 ${s}초`;
}

/**
 * 대본 내 등장하는 고유 화자 목록 반환
 */
export function detectSpeakers(transcript: string): string[] {
  const segs = parseScript(transcript, 0, 0);
  return Array.from(new Set(segs.map((s) => s.spk)));
}

export type StimulusSegment =
  | { kind: 'text'; lines: string[] }
  | { kind: 'table'; rows: string[][] };

function isPipeRow(line: string): boolean {
  const t = line.trim();
  return t.startsWith('|') && t.endsWith('|') && t.length >= 3;
}

function isPipeSeparatorRow(line: string): boolean {
  const t = line.trim();
  if (!isPipeRow(t)) return false;
  const cells = t.slice(1, -1).split('|').map((c) => c.trim());
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parsePipeCells(line: string): string[] {
  return line
    .trim()
    .slice(1, -1)
    .split('|')
    .map((c) => c.trim());
}

/**
 * 안내문/상자 본문(stimulusBody)에서 일반 텍스트와 파이프 표(| A | B |) 블록을 분리합니다.
 */
export function parseStimulusSegments(body: string): StimulusSegment[] {
  const lines = String(body || '').split(/\r?\n/);
  const segments: StimulusSegment[] = [];
  let textBuf: string[] = [];
  let tableBuf: string[][] = [];

  const flushText = () => {
    if (textBuf.length > 0) {
      segments.push({ kind: 'text', lines: textBuf });
      textBuf = [];
    }
  };

  const flushTable = () => {
    if (tableBuf.length > 0) {
      const colCount = Math.max(...tableBuf.map((r) => r.length));
      const normalized = tableBuf.map((r) => {
        const copy = [...r];
        while (copy.length < colCount) copy.push('');
        return copy;
      });
      segments.push({ kind: 'table', rows: normalized });
      tableBuf = [];
    }
  };

  for (const line of lines) {
    if (isPipeRow(line)) {
      flushText();
      if (!isPipeSeparatorRow(line)) {
        tableBuf.push(parsePipeCells(line));
      }
    } else {
      flushTable();
      textBuf.push(line);
    }
  }
  flushText();
  flushTable();

  return segments;
}

/**
 * 2차원 셀 배열을 마크다운 파이프 표 문자열로 직렬화합니다.
 */
export function serializeTableToPipe(rows: string[][]): string {
  if (rows.length === 0) return '';
  const colCount = Math.max(1, ...rows.map((r) => r.length));
  const normalizeRow = (r: string[]) =>
    Array.from({ length: colCount }, (_, i) => (r[i] ?? '').replace(/\|/g, '/').trim());

  const header = `| ${normalizeRow(rows[0]).join(' | ')} |`;
  const sep = `| ${Array.from({ length: colCount }, () => '---').join(' | ')} |`;
  const body = rows.slice(1).map((r) => `| ${normalizeRow(r).join(' | ')} |`);
  return [header, sep, ...body].join('\n');
}

/**
 * 안내문/상자 본문에 파이프 표(| A | B |)가 포함되어 있는지 여부를 반환합니다.
 */
export function hasPipeTable(body: string): boolean {
  return parseStimulusSegments(body).some((s) => s.kind === 'table');
}

/**
 * HWPX 상자 내부 출력용으로 파이프 표를 깔끔한 격자 텍스트 줄로 변환합니다.
 */
export function formatStimulusLinesForHwpx(body: string): string[] {
  const segs = parseStimulusSegments(body);
  const out: string[] = [];
  for (const seg of segs) {
    if (seg.kind === 'text') {
      out.push(...seg.lines);
    } else if (seg.rows.length > 0) {
      const colCount = seg.rows[0].length;
      const colWidths = Array.from({ length: colCount }, (_, c) =>
        Math.max(4, ...seg.rows.map((r) => (r[c] || '').length))
      );
      seg.rows.forEach((row, rIdx) => {
        const formatted = row
          .map((cell, c) => (cell || '').padEnd(colWidths[c], ' '))
          .join('  │  ');
        out.push(formatted);
        if (rIdx === 0) {
          out.push(colWidths.map((w) => '─'.repeat(w)).join('──┼──'));
        }
      });
    }
  }
  return out;
}

/**
 * 대본 입력란 onPaste용. 줄이 끊긴 대본을 붙여 넣으면 문단으로 정리해서 넣고 true를 돌려줍니다.
 */
export function pasteWithReflow(
  e: {
    clipboardData: { getData(type: string): string };
    currentTarget: HTMLTextAreaElement;
    preventDefault(): void;
  },
  onChange: (next: string) => void
): boolean {
  const pasted = e.clipboardData.getData('text/plain');
  if (!pasted) return false;
  const reflowed = reflowHardWrappedTranscript(pasted);
  if (reflowed === pasted.replace(/\r\n?/g, '\n')) return false;
  e.preventDefault();
  const el = e.currentTarget;
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? start;
  const cleaned = reflowed.trim();
  onChange(el.value.slice(0, start) + cleaned + el.value.slice(end));
  const caret = start + cleaned.length;
  requestAnimationFrame(() => {
    try {
      el.setSelectionRange(caret, caret);
    } catch {
      /* 입력란이 사라진 경우 */
    }
  });
  return true;
}
