/**
 * 내장 AI(로컬 LLM)로 영어 듣기 대본과 우리말 해석을 작성합니다.
 * 작은 모델도 형식을 어기지 못하도록 출력 문법(GBNF)으로 화자 표기와 줄 수를 강제합니다.
 */
import type { AudioOnlyScriptParams } from '../../src/services/geminiService';
import type { ListeningItem } from '../../src/types/assessment';
import { VOCAB_LEVELS } from '../../src/data/taxonomy';
import { SPEECH_FORMS } from '../../src/data/scriptPlans';
import { DEFAULT_OPERATION_GUIDE } from '../../src/data/sampleItems';
import { countTranscriptWords } from '../../src/services/wordUtils';

const LEVEL_EN: Record<string, string> = {
  mid_basic: 'Korean middle school level (CEFR A2, within the 1,500 most common words). Short sentences of about 12 words.',
  high1_common: 'Korean first-year high school level (CEFR B1, within the 1,800 most common words).',
  high2_general: 'Korean second-year high school level (CEFR B1+ to B2, within 2,500 words).',
  high3_advanced: 'Korean college entrance exam (CSAT) listening level (CEFR B2).',
};

const FALLBACK_TOPICS = [
  'a change in the school library opening hours',
  'planning a club booth for the school festival',
  'a weekend volunteer activity at a local animal shelter',
  'returning a pair of shoes bought online',
  'a school field trip to a science museum',
  'signing up for an after-school sports program',
  'a lost item found in the school cafeteria',
  'tips for saving energy at home',
  'choosing a present for a friend’s birthday',
  'a community recycling campaign',
  'preparing a group presentation for English class',
  'a new bus route to school',
];

const TYPE_EN: Array<[RegExp, string]> = [
  [/안내 방송/, 'a public announcement'],
  [/음성 메시지/, 'a voice message left on a phone'],
  [/강연|발표/, 'a short talk or presentation'],
  [/인터뷰/, 'an interview'],
  [/토론/, 'a discussion in which two people exchange different opinions'],
];

// 줄바꿈, 마크다운, 지문(괄호) 표기를 막습니다.
// 문장 단위로 세어 분량을 지키게 합니다. 7:30, 3.50, a.m. 같은 표기는 문장 중간에 올 수 있습니다.
const SENTENCE = `sent ::= word (" " word){0,24} [.?!]{1,3} ["'\u201D\u2019]?
word ::= ch+ ("." [a-z0-9] ch*)* | ("Mr." | "Ms." | "Mrs." | "Dr.")
ch ::= [^ \\t\\r\\n*#\\[\\].?!]`;
/** 혼자 말하는 대본의 문장 수 (실제로 문장당 14단어쯤 씁니다) */
const sentenceCount = (words: number) => Math.max(4, Math.round(words / 14));

interface Draft {
  transcript: string;
  title: string;
  koreanTranslation: string;
}

function levelGuide(id: string, fallback: string): string {
  return LEVEL_EN[id] || fallback;
}

function englishPrompt(req: AudioOnlyScriptParams, dialogue: boolean, speaker: 'W' | 'M', turns: number, topic: string, avoid: string[]) {
  const kind = SPEECH_FORMS.find((f) => f.id === req.textType)?.en ?? TYPE_EN.find(([re]) => re.test(req.textType))?.[1];
  const what = dialogue
    ? `${kind || 'a conversation'} between a woman (W) and a man (M)`
    : `${kind || 'a monologue'} spoken by one ${speaker === 'W' ? 'woman (W)' : 'man (M)'}`;
  const level = VOCAB_LEVELS.find((v) => v.id === req.vocabLevelId);
  return `You write scripts for English listening tests for Korean students.
Write ONE script: ${what}.
Topic or situation: ${topic}
${avoid.length ? `It must be clearly different from these earlier scripts: ${avoid.join('; ')}\n` : ''}Rules:
- ${
    dialogue
      ? `Every line starts with "W: " or "M: " and the speakers take turns. Write about ${turns} lines. Each line has one or two short sentences.`
      : `Write one single paragraph of ${sentenceCount(req.targetWordCount)} short sentences that starts with "${speaker}: ". Each sentence has 8 to 13 words.`
  }
- About ${req.targetWordCount} words in total (between ${Math.round(req.targetWordCount * 0.85)} and ${Math.round(req.targetWordCount * 1.15)}). End with a complete sentence.
${req.questionGuide ? `- MOST IMPORTANT, even more than the topic: ${req.questionGuide}\n` : ''}- Natural spoken English with contractions (I'm, don't, it's). No stage directions, no narration, no markdown.
- The script must make sense on its own when heard once, with concrete details (times, places, reasons).
- Vocabulary: ${levelGuide(req.vocabLevelId, level?.shortLabel || 'high school level')}`;
}

function englishGrammar(req: AudioOnlyScriptParams, dialogue: boolean, speaker: 'W' | 'M', turns: number): string {
  if (!dialogue) {
    const n = sentenceCount(req.targetWordCount);
    // 상황 설명 유형은 마지막 질문이 빠지면 문제를 낼 수 없으므로 문법으로 붙입니다.
    if (req.situation) {
      const [a, b] = req.situation;
      return `root ::= "${speaker}: ${a} " ("and ${b} are " | "is ") sent (" " sent){${Math.max(2, n - 3)},${n - 2}} " In this situation, what would ${a} most likely say to ${b}?\\n"
${SENTENCE}`;
    }
    return `root ::= "${speaker}: " sent (" " sent){${Math.max(2, n - 2)},${n - 1}} "\\n"
${SENTENCE}`;
  }
  const other = speaker === 'W' ? 'M' : 'W';
  const seq = (n: number) => Array.from({ length: n }, (_, i) => (i % 2 === 0 ? 'a' : 'b'));
  // 응답을 고르는 유형: 마지막 말은 상대가 대답할 수 있는 질문으로 끝나게 합니다.
  if (req.turns) {
    const q = req.turns;
    const open = [q - 1, q, ...(q > 4 ? [q + 1] : [])].map((n) => `${seq(n - 1).join(' ')} q${(n - 1) % 2 === 0 ? 'a' : 'b'}`);
    return `root ::= ${open.join(' | ')}
a ::= "${speaker}: " sent (" " sent)? "\\n"
b ::= "${other}: " sent (" " sent)? "\\n"
qa ::= "${speaker}: " (sent " ")? ask "\\n"
qb ::= "${other}: " (sent " ")? ask "\\n"
ask ::= word (" " word){2,20} "?"
${SENTENCE}`;
  }
  // 최소 min줄, 최대 min+3줄
  const min = Math.max(4, turns - 1);
  const extra = seq(min + 3).slice(min);
  const tail = extra.reduceRight((acc, sym) => `(${sym}${acc ? ` ${acc}` : ''})?`, '');
  return `root ::= ${seq(min).join(' ')} ${tail}
a ::= "${speaker}: " sent (" " sent)? "\\n"
b ::= "${other}: " sent (" " sent)? "\\n"
${SENTENCE}`;
}

function koreanPrompt(transcript: string) {
  return `다음 영어 듣기 대본을 자연스러운 한국어로 번역하세요.
- 원문과 같은 줄 수로 번역합니다. "W:"는 "여:", "M:"은 "남:"으로 바꿉니다.
- 한국어로만 쓰고, 직역하지 말고 실제 한국 학생·교사가 말하는 것처럼 자연스럽게 옮깁니다.

${transcript}`;
}

function koreanGrammar(lines: string[]): string {
  const body = lines.map((l) => `"${l.startsWith('W') ? '여' : '남'}: " t "\\n"`).join(' ');
  // 해석은 한글과 영문 이름·숫자·문장부호만 허용해, 한자·가나·악센트 문자가 섞이지 않게 합니다.
  return `root ::= ${body}
t ::= [\\uAC00-\\uD7A3a-zA-Z0-9 .,!?'"~%:;()\\u2026\\u2018\\u2019\\u201C\\u201D-]+`;
}

function titlePrompt(transcript: string) {
  return `다음 영어 듣기 대본의 제목을 한국어 명사구로 한 줄만 쓰세요. 예: 도서관 이용 안내, 주말 봉사활동 계획

${transcript}

JSON으로만 답하세요: {"title": "제목"}`;
}

// 제목은 따옴표를 닫아 끝내게 합니다.
// 한글만 허용하고 줄바꿈으로 끝내게 했더니, 모델이 "!"나 "."로 끝내려다 막혀 "10분컷", "킥오프" 같은 군말을 이어 붙였습니다.
const TITLE_MAX = 30;
const TITLE_GRAMMAR = `root ::= "{\\"title\\": \\"" s "\\"}"
s ::= [\\uAC00-\\uD7A3a-zA-Z0-9] [\\uAC00-\\uD7A3a-zA-Z0-9 .,!?'~&()-]{1,${TITLE_MAX - 1}}`;

/** 모델의 제목 답에서 제목만 꺼냅니다. 못 꺼내면 빈 문자열(호출한 쪽에서 기본 이름을 씁니다). */
export function parseTitle(raw: string): string {
  const body = raw.match(/"title":\s*"([^"]*)("?)/);
  if (!body) return '';
  let title = body[1].replace(/\s+/g, ' ').trim();
  // 길이 제한에 걸려 잘린 제목은 마지막 낱말이 온전하지 않으므로 버립니다.
  if (!body[2] || body[1].length >= TITLE_MAX) title = title.replace(/\s*\S+$/, '');
  return title.replace(/[\s.,!?~&(-]+$/, '').trim();
}

const cleanLines = (text: string) =>
  text
    .split('\n')
    .map((l) =>
      l
        .replace(/\s+/g, ' ')
        .trim()
        // 발화 전체를 따옴표로 감싼 경우 따옴표를 벗깁니다.
        .replace(/^([^:]{1,3}: )["“”]+(.*?)["“”]+$/, '$1$2')
        // 여는 따옴표 없이 끝에만 남은 따옴표를 뗍니다.
        .replace(/^([^"“]*)["”]$/, '$1')
    )
    .filter(Boolean);

export async function generateAudioScriptsLocally(
  req: AudioOnlyScriptParams,
  onStatus?: (msg: string) => void,
  signal?: AbortSignal
): Promise<ListeningItem[]> {
  const api = window.deltaDesktop;
  if (!api) throw new Error('이 기능은 설치형 프로그램에서만 사용할 수 있습니다.');
  const status = await api.llmStatus();
  if (!status.model) {
    throw new Error('AI 엔진이 아직 설치되어 있지 않습니다. 시작 화면의 [AI 모드]에서 먼저 내려받아 주세요.');
  }

  const count = Math.max(1, Math.min(5, Math.round(req.count || 1)));
  const dialogue = /(대화문|인터뷰|토론)/.test(req.textType);
  const vocabMeta = VOCAB_LEVELS.find((v) => v.id === req.vocabLevelId) || VOCAB_LEVELS[1];
  const turns = req.turns ?? Math.max(5, Math.min(14, Math.round(req.targetWordCount / 16)));
  const pool = [...FALLBACK_TOPICS].sort(() => Math.random() - 0.5);
  const startWithWoman = Math.random() < 0.5;

  let step = '';
  let jobId = '';
  // 느린 PC에서 멈춘 것처럼 보이지 않게: 경과 시간을 보여 주고, 오래 진전이 없으면 이유를 알리고 중단합니다.
  let lastProgress = Date.now();
  let started = Date.now();
  let lastMessage = '';
  let stalled = false;
  const report = (msg: string) => {
    lastMessage = msg;
    onStatus?.(msg);
  };
  const STALL_MS = 4 * 60 * 1000;
  const watchdog = window.setInterval(() => {
    if (!jobId) return;
    const idle = Date.now() - lastProgress;
    if (idle > STALL_MS) {
      stalled = true;
      void api.llmStop();
    } else if (idle > 20000 && lastMessage) {
      onStatus?.(`${lastMessage} · ${Math.round((Date.now() - started) / 1000)}초 경과 (PC 성능에 따라 몇 분 걸릴 수 있습니다)`);
    }
  }, 5000);
  const unsubscribe = api.onLlmProgress((m) => {
    if (m.id !== jobId) return;
    lastProgress = Date.now();
    if (m.type === 'stage' && m.stage === 'loading') report(`${step} · AI 모델을 메모리에 올리는 중입니다...`);
    else if (m.type === 'stage') report(`${step}...`);
    else report(`${step}... (${m.tokens}토큰 작성)`);
  });
  const onAbort = () => void api.llmCancel(jobId);
  signal?.addEventListener('abort', onAbort);

  const complete = async (label: string, prompt: string, gbnf: string, maxTokens: number, temperature: number) => {
    if (signal?.aborted) throw new Error('생성이 중지되었습니다.');
    step = label;
    jobId = `llm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    lastProgress = started = Date.now();
    report(`${label}...`);
    const r = await api.llmComplete({ id: jobId, prompt, gbnf, maxTokens, temperature });
    if (stalled) {
      throw new Error(
        '이 PC에서는 내장 AI가 4분 넘게 진전이 없어 중단했습니다. 메모리(RAM)가 8GB 미만이거나 다른 프로그램이 메모리를 많이 쓰고 있을 가능성이 큽니다. 다른 프로그램을 닫고 대본 1개, 짧은 분량으로 다시 시도해 주세요.'
      );
    }
    if (r.status === 'canceled' || signal?.aborted) throw new Error('생성이 중지되었습니다.');
    if (r.status === 'error') throw new Error(r.message);
    return r.text;
  };

  const drafts: Draft[] = [];
  try {
    for (let i = 0; i < count; i++) {
      const tag = count > 1 ? `대본 ${i + 1}/${count}` : '대본';
      const speaker: 'W' | 'M' = (i % 2 === 0) === startWithWoman ? 'W' : 'M';
      const topic = req.topicPrompt.trim()
        ? `${req.topicPrompt.trim()}${count > 1 ? ` (script ${i + 1} of ${count}: choose a different concrete situation each time)` : ''}`
        : pool[i % pool.length];

      // 대본이 중간에 끊겨 절반 남짓이면 한 번만 다시 쓰고, 둘 중 긴 쪽을 씁니다.
      let lines: string[] = [];
      for (let tries = 0; tries < 2 && countTranscriptWords(lines.join('\n')) < req.targetWordCount * 0.6; tries++) {
        const english = await complete(
          `${tag}: 영어 대본 작성 중`,
          englishPrompt(req, dialogue, speaker, turns, topic, [...(req.avoidTitles ?? []), ...drafts.map((d) => d.title)].filter(Boolean)),
          englishGrammar(req, dialogue, speaker, turns),
          Math.round(req.targetWordCount * 1.9) + 60,
          0.8
        );
        const attempt = cleanLines(english)
          .filter((l) => /^[WM]: \S/.test(l))
          // 분량 제한으로 문장 중간에서 끊겼다면 마지막 완결 문장까지만 남깁니다.
          .map((l) => (/[.?!]["'”’)]*$/.test(l) ? l : l.replace(/^(.*[.?!]["'”’)]*)\s+[^.?!]*$/, '$1')));
        if (countTranscriptWords(attempt.join('\n')) > countTranscriptWords(lines.join('\n'))) lines = attempt;
      }
      if (lines.length === 0) throw new Error('AI가 대본을 작성하지 못했습니다. 다시 시도해 주세요.');
      const transcript = lines.join('\n');

      const korean = cleanLines(
        await complete(`${tag}: 우리말 해석 작성 중`, koreanPrompt(transcript), koreanGrammar(lines), Math.round(req.targetWordCount * 4.5) + 150, 0.3)
      );
      const title = parseTitle(await complete(`${tag}: 제목 정하는 중`, titlePrompt(transcript), TITLE_GRAMMAR, 60, 0.2));
      drafts.push({ transcript, title, koreanTranslation: korean.join('\n') });
    }
  } finally {
    window.clearInterval(watchdog);
    unsubscribe();
    signal?.removeEventListener('abort', onAbort);
  }

  const now = Date.now();
  return drafts.map((d, idx) => {
    const title = d.title || `${req.textType} 대본 ${idx + 1}`;
    return {
      id: `audio-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      itemNo: idx + 1,
      mode: 'ib',
      questionFormat: 'ib_mcq_3',
      includeOperationGuide: false,
      operationGuide: { ...DEFAULT_OPERATION_GUIDE },
      gradeSubject: vocabMeta.shortLabel,
      evalMethod: '음원 생성 전용',
      achievementStandard: '',
      directive: '음원',
      skill: title,
      topic: title,
      subtopic: '',
      expressions: [],
      structures: [],
      vocabLevelId: req.vocabLevelId,
      vocabLevelLabel: vocabMeta.shortLabel,
      targetWordCount: countTranscriptWords(d.transcript) || req.targetWordCount,
      keyVocab: '',
      difficulty: '중',
      taskDescription: title,
      materialType: req.textType,
      source: '음원 전용(내장 AI 대본)',
      transcript: d.transcript,
      koreanTranslation: d.koreanTranslation,
      questionPrompt: '',
      stimulusTitle: '',
      stimulusBody: '',
      options: [],
      isConstructedResponse: false,
      correctChoice: 1,
      modelAnswer: '',
      totalMarks: 0,
      rubricRows: [],
      explanation: '',
    };
  });
}
