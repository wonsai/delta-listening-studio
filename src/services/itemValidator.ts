import {
  DifficultyLevel,
  ListeningItem,
  SchoolLevel,
  VocabLevelId,
} from '../types/assessment';
import {
  GRADE_CORPUS_PROFILES,
  GradeBenchmarkKey,
  HIGH_CORPUS_VERIFIED_WORDS,
  MID_CORPUS_VERIFIED_WORDS,
  getGradeCorpusProfile,
  parseGradeKeyFromLabel,
} from '../data/corpusBenchmarks';
import { countTranscriptWords, detectSpeakers, parseScript } from './wordUtils';

export type ValidationSeverity = 'error' | 'warning' | 'info';

export type ValidationCategory =
  | 'listening_validity' // 듣기 평가 타당도 (읽기 문형 혼입 등)
  | 'spoken_register'    // 어색한 직역 / 비구어체 표현
  | 'vocab_difficulty'   // 난이도 대비 과도한 어휘·문장 길이
  | 'structure';         // 화자 태그, 보기 누락/중복, 채점기준 일치 등

export interface ValidationIssue {
  id: string;
  severity: ValidationSeverity;
  category: ValidationCategory;
  title: string;
  detail: string;
  matchedText?: string;
  suggestion?: string;
  autoFixHint?: string;
}

export interface FlaggedVocabItem {
  word: string;
  reason: string;
  suggestion?: string;
  severity: 'warning' | 'error';
}

export interface CorpusFitSummary {
  gradeKey: GradeBenchmarkKey;
  score: number; // 0~100 기출 적합도 지수
  benchmarkSummary: string;
}

export interface ItemValidationReport {
  status: 'pass' | 'warning' | 'error';
  errorCount: number;
  warningCount: number;
  issues: ValidationIssue[];
  flaggedVocab: FlaggedVocabItem[];
  metrics: {
    wordCount: number;
    sentenceCount: number;
    avgSentenceWords: number;
    maxSentenceWords: number;
    speakerCount: number;
    turnCount: number;
  };
  corpusFit: CorpusFitSummary;
}

// 1) 듣기 평가인데 읽기 문형으로 변질된 금지 표현 패턴
const READING_LEAK_PATTERNS: Array<{
  regex: RegExp;
  label: string;
  suggestion: string;
}> = [
  {
    regex: /대본(을|을\s*보고|에서|의\s*내용을\s*참고|에\s*나온|에\s*제시된)/g,
    label: '‘대본을 보고 / 대본에서’ 표현 혼입',
    suggestion: '학생에게 대본은 제공되지 않습니다. ‘대화를 듣고 / 안내 방송을 듣고 / 들은 내용을 바탕으로’로 고치세요.',
  },
  {
    regex: /(지문을?\s*(보고|읽고|참고)|지문에서\s*(찾아|골라|옮겨|그대로))/g,
    label: '‘지문을 보고/읽고 / 지문에서 찾아’ 표현 혼입',
    suggestion: '듣기 평가에는 지문이 제시되지 않습니다. ‘대화를 듣고 / 담화를 듣고’로 수정하세요.',
  },
  {
    regex: /(윗글|위\s*글|다음\s*글을?\s*읽|본문(을|에서)|밑줄\s*친)/g,
    label: '읽기 평가 전용 표현(윗글/다음 글/본문/밑줄 친)',
    suggestion: '듣기 평가 발문(‘대화를 듣고’, ‘담화를 듣고’, ‘음성 메시지를 듣고’)으로 변경하세요.',
  },
  {
    regex: /(찾아\s*(쓰시오|적으시오|기재하시오)|그대로\s*(옮겨\s*쓰|베껴\s*쓰))/g,
    label: '‘찾아 쓰시오 / 그대로 옮겨 쓰시오’ (읽기·발췌형 지시)',
    suggestion: '학생이 귀로 듣고 핵심 정보를 작성하도록 ‘들은 내용을 바탕으로 ~을(를) 쓰시오’ 형태로 바꾸세요.',
  },
  {
    regex: /\b(read\s+the\s+(transcript|script|dialogue|passage|text)|from\s+the\s+(transcript|script|passage)|in\s+the\s+(transcript|script|passage)|above\s+passage|underlined\s+(word|phrase|sentence))\b/gi,
    label: '영문 읽기 문형 표현(Read/From the transcript·passage)',
    suggestion: 'Use listening instructions such as "Listen to the dialogue/announcement and..." instead.',
  },
];

// 2) 한국어 직역(Translationese) 및 일상 듣기 대화에 어색한 과도한 문어체/전문어 사전
interface AwkwardExpressionRule {
  regex: RegExp;
  display: string;
  replacement: string;
  reason: string;
  minAllowedLevel?: VocabLevelId; // 이 수준 이상(high3_advanced 등)의 강연이면 허용 가능
}

const AWKWARD_SPOKEN_RULES: AwkwardExpressionRule[] = [
  {
    regex: /\bmeteorological\s+(center|agency|administration|office|station|service)\b/gi,
    display: 'meteorological center/agency',
    replacement: 'weather forecast / weather service',
    reason: '‘기상청’의 부자연스러운 직역입니다. 일상 영어 대화에서는 weather forecast/service를 씁니다.',
  },
  {
    regex: /\bmeteorological\b/gi,
    display: 'meteorological',
    replacement: 'weather',
    reason: '일상 듣기 대화에 과도하게 전문적인 학술어입니다.',
  },
  {
    regex: /\becological\s+transition\b/gi,
    display: 'ecological transition',
    replacement: 'going green / eco-friendly change',
    reason: '교육과정 용어 ‘생태전환’의 직역입니다. 구어체에서는 eco-friendly habits/change가 자연스럽습니다.',
  },
  {
    regex: /\bdemocratic\s+citizenship\b/gi,
    display: 'democratic citizenship',
    replacement: 'being a responsible citizen',
    reason: '교육과정 영역명 ‘민주시민’의 직역입니다.',
  },
  {
    regex: /\binclement\s+weather\b/gi,
    display: 'inclement weather',
    replacement: 'bad weather / heavy rain',
    reason: '격식체 공문서 표현으로 중·고등 듣기 대화에 부적합합니다.',
  },
  {
    regex: /\bprecipitation\b/gi,
    display: 'precipitation',
    replacement: 'rain / snow',
    reason: '일상 구어에서는 rain/snow로 말하는 것이 자연스럽습니다.',
  },
  {
    regex: /\butilize\b/gi,
    display: 'utilize',
    replacement: 'use',
    reason: '구어체 대화에서는 use가 훨씬 자연스럽습니다.',
  },
  {
    regex: /\bcommence\b/gi,
    display: 'commence',
    replacement: 'start / begin',
    reason: '격식 문어체 표현입니다. 구어에서는 start/begin을 사용하세요.',
  },
  {
    regex: /\brectify\b/gi,
    display: 'rectify',
    replacement: 'fix / correct',
    reason: '저빈도 격식어입니다. fix 또는 correct로 바꾸세요.',
  },
  {
    regex: /\bameliorate\b/gi,
    display: 'ameliorate',
    replacement: 'improve / make better',
    reason: '대학원/학술 수준의 문어 어휘입니다.',
  },
  {
    regex: /\balleviate\b/gi,
    display: 'alleviate',
    replacement: 'reduce / ease',
    reason: '듣기 난이도 대비 과도한 격식어입니다.',
    minAllowedLevel: 'high3_advanced',
  },
  {
    regex: /\bdisseminate\b/gi,
    display: 'disseminate',
    replacement: 'share / spread',
    reason: '학술·행정 문어체 단어입니다.',
  },
  {
    regex: /\bendeavor\b/gi,
    display: 'endeavor',
    replacement: 'try / effort',
    reason: '구어체에는 어색한 문어체 어휘입니다.',
  },
  {
    regex: /\bsubsequently\b/gi,
    display: 'subsequently',
    replacement: 'then / later / after that',
    reason: '구어체 연결어로 부자연스럽습니다.',
  },
  {
    regex: /\bfurthermore\b/gi,
    display: 'furthermore',
    replacement: 'also / plus / besides',
    reason: '에세이 문어체 접속부사입니다. 대화·안내문에서는 also/plus가 자연스럽습니다.',
    minAllowedLevel: 'high3_advanced',
  },
  {
    regex: /\bmoreover\b/gi,
    display: 'moreover',
    replacement: 'also / besides / what’s more',
    reason: '에세이 문어체 접속부사입니다.',
    minAllowedLevel: 'high3_advanced',
  },
  {
    regex: /\bnevertheless\b/gi,
    display: 'nevertheless',
    replacement: 'still / even so',
    reason: '문어체 접속부사입니다.',
    minAllowedLevel: 'high3_advanced',
  },
  {
    regex: /\bconsequently\b/gi,
    display: 'consequently',
    replacement: 'so / as a result',
    reason: '문어체 접속부사입니다.',
    minAllowedLevel: 'high3_advanced',
  },
  {
    regex: /\bnotwithstanding\b/gi,
    display: 'notwithstanding',
    replacement: 'despite / even with',
    reason: '법률·공문서 수준의 어휘입니다.',
  },
  {
    regex: /\bexacerbate\b/gi,
    display: 'exacerbate',
    replacement: 'make worse',
    reason: '듣기 평가에 과도하게 어려운 저빈도 어휘입니다.',
  },
  {
    regex: /\bdeteriorate\b/gi,
    display: 'deteriorate',
    replacement: 'get worse',
    reason: '구어에서는 get worse가 자연스럽습니다.',
    minAllowedLevel: 'high3_advanced',
  },
  {
    regex: /\bdetrimental\b/gi,
    display: 'detrimental',
    replacement: 'harmful / bad for',
    reason: '학술 문어체 형용사입니다.',
    minAllowedLevel: 'high3_advanced',
  },
  {
    regex: /\bindispensable\b/gi,
    display: 'indispensable',
    replacement: 'essential / really needed',
    reason: '듣기 청취 부담이 큰 고난도 어휘입니다.',
    minAllowedLevel: 'high3_advanced',
  },
  {
    regex: /\bunprecedented\b/gi,
    display: 'unprecedented',
    replacement: 'never seen before / record-breaking',
    reason: '뉴스·학술 문어체 어휘입니다.',
    minAllowedLevel: 'high3_advanced',
  },
  {
    regex: /\bmitigate\b/gi,
    display: 'mitigate',
    replacement: 'reduce / lower',
    reason: '정책 보고서용 문어체 동사입니다.',
  },
  {
    regex: /\bproliferate\b/gi,
    display: 'proliferate',
    replacement: 'grow quickly / spread',
    reason: '저빈도 학술어입니다.',
  },
  {
    regex: /\bubiquitous\b/gi,
    display: 'ubiquitous',
    replacement: 'everywhere / very common',
    reason: '저빈도 학술어입니다.',
  },
  {
    regex: /\bpredominantly\b/gi,
    display: 'predominantly',
    replacement: 'mostly / mainly',
    reason: '구어체에서는 mostly/mainly가 자연스럽습니다.',
  },
  {
    regex: /\bsimultaneously\b/gi,
    display: 'simultaneously',
    replacement: 'at the same time',
    reason: '귀로 들을 때 at the same time이 훨씬 자연스럽습니다.',
    minAllowedLevel: 'high3_advanced',
  },
  {
    regex: /\brefrain\s+from\b/gi,
    display: 'refrain from',
    replacement: 'avoid / please do not',
    reason: '공문서 투의 격식 표현입니다.',
    minAllowedLevel: 'high2_general',
  },
  {
    regex: /\bprior\s+to\b/gi,
    display: 'prior to',
    replacement: 'before',
    reason: '구어에서는 before가 훨씬 자연스럽습니다.',
    minAllowedLevel: 'high2_general',
  },
  {
    regex: /\brelocate\b/gi,
    display: 'relocate',
    replacement: 'move',
    reason: '일상 대화/학교 안내에서는 move가 자연스럽습니다.',
    minAllowedLevel: 'high2_general',
  },
  {
    regex: /\bfacilitate\b/gi,
    display: 'facilitate',
    replacement: 'help / support / make easier',
    reason: '행정·학술 문어체 동사입니다.',
    minAllowedLevel: 'high3_advanced',
  },
  {
    regex: /\bcomprehensive\b/gi,
    display: 'comprehensive',
    replacement: 'complete / full / detailed',
    reason: '구어체에서는 complete/detailed가 더 자연스럽습니다.',
    minAllowedLevel: 'high3_advanced',
  },
  {
    regex: /\bsubstantial\b/gi,
    display: 'substantial',
    replacement: 'large / big / major',
    reason: '구어체에서는 big/major가 자연스럽습니다.',
    minAllowedLevel: 'high3_advanced',
  },
  {
    regex: /\bapproximate(ly)?\b/gi,
    display: 'approximately',
    replacement: 'about / around',
    reason: '일상 대화에서는 about/around가 자연스럽습니다.',
    minAllowedLevel: 'high2_general',
  },
];

// 일상·학교 듣기에서 자주 쓰이는 4음절+ 안전 어휘 화이트리스트 (오탐 방지)
const SAFE_COMMON_LONG_WORDS = new Set([
  'information', 'university', 'environment', 'community', 'auditorium',
  'registration', 'presentation', 'temperature', 'opportunity', 'activity',
  'activities', 'technology', 'photography', 'competition', 'celebration',
  'documentary', 'electricity', 'experience', 'experiences', 'immediately',
  'especially', 'actually', 'originally', 'definitely', 'naturally',
  'generally', 'usually', 'probably', 'personally', 'unfortunately',
  'international', 'traditional', 'educational', 'professional', 'environmental',
  'comfortable', 'understandable', 'unbelievable', 'reasonable', 'available',
  'advertisement', 'recommendation', 'communication', 'transportation',
  'reservation', 'destination', 'imagination', 'conversation', 'explanation',
  'preparation', 'organization', 'participation', 'responsibility', 'personality',
  'cafeteria', 'gymnasium', 'graduation', 'exhibition', 'ceremony',
  'elementary', 'secondary', 'secretary', 'anniversary', 'dictionary',
  'documentaries', 'refrigerator', 'neighborhood', 'everybody', 'everything',
  'supermarket', 'congratulations', 'appreciate', 'participate', 'communicate',
  'investigate', 'certificate', 'alternative', 'cooperative', 'interesting',
  'wonderfully', 'successfully', 'convenient', 'convenience', 'necessarily',
  'automatically', 'occasionally', 'regularly', 'seriously', 'carefully',
  'absolutely', 'completely', 'effectively', 'specifically', 'independently',
  'application', 'association', 'celebrating', 'volunteering', 'encouraging',
  'storytelling', 'mentoring', 'recycling', 'reusable', 'overestimate',
  'psychological', 'economics', 'behavioral', 'sustainability', 'sustainable',
  'vegetarian', 'material', 'materials', 'electronic', 'electronics',
  'delivery', 'category', 'memory', 'history', 'library', 'january',
  'february', 'november', 'december', 'saturday', 'wednesday', 'thursday',
  'tomorrow', 'yesterday', 'afternoon', 'basketball', 'volleyball',
  'photograph', 'photographs', 'headphones', 'microphone', 'smartphone',
  'newsletter', 'membership', 'scholarship', 'internship', 'leadership',
  'friendship', 'workshop', 'workshops', 'assignment', 'assignments',
  'appointment', 'department', 'apartment', 'government', 'management',
  'improvement', 'development', 'equipment', 'entertainment', 'tournament',
  'performance', 'attendance', 'conference', 'difference', 'preference',
  'reference', 'audience', 'accident', 'incident', 'president', 'resident',
  'student', 'students', 'counselor', 'volunteer', 'volunteers', 'customer',
  'customers', 'passenger', 'passengers', 'character', 'characters',
  'schedule', 'scheduled', 'calendar', 'computer', 'internet', 'website',
  'online', 'digital', 'hospital', 'festival', 'principal', 'musical',
  'personal', 'national', 'regional', 'original', 'physical', 'cultural',
  'practical', 'typical', 'local', 'global', 'social', 'special',
  'official', 'essential', 'potential', 'financial', 'commercial', 'industrial',
]);

function estimateSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (clean.length <= 3) return 1;
  const trimmed = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const vowelGroups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, vowelGroups ? vowelGroups.length : 1);
}

function vocabLevelRank(id: VocabLevelId): number {
  switch (id) {
    case 'mid_basic':
      return 1;
    case 'high1_common':
      return 2;
    case 'high2_general':
      return 3;
    case 'high3_advanced':
      return 4;
    default:
      return 2;
  }
}

function hasKorean(text: string): boolean {
  return /[가-힣]/.test(text);
}

function hasEnglishLetters(text: string): boolean {
  return /[A-Za-z]{2,}/.test(text);
}

export interface ValidationContext {
  schoolLevel?: SchoolLevel;
  grade?: string;
}

const CONTRACTION_PATTERN =
  /\b(?:i'm|i've|i'll|i'd|you're|you've|you'll|you'd|he's|she's|it's|we're|we've|we'll|they're|they've|they'll|that's|there's|here's|what's|who's|let's|don't|doesn't|didn't|won't|wouldn't|can't|couldn't|shouldn't|isn't|aren't|wasn't|weren't|haven't|hasn't)\b/i;

const UNCONTRACTED_STIFF_PATTERN =
  /\b(?:I am|do not|does not|did not|will not|cannot|it is|that is|we are|you are|they are|I will|I have)\b/;

/**
 * 단일 문항에 대해 즉시(0ms, API 호출 없음) 듣기 타당도·구어체·학년별 실기출 어휘/문장 길이·유형별 구조 무결성을 검증합니다.
 */
export function validateListeningItem(
  item: ListeningItem,
  expectedWordCount?: number,
  context?: ValidationContext
): ItemValidationReport {
  const issues: ValidationIssue[] = [];
  const flaggedVocab: FlaggedVocabItem[] = [];
  const seenFlagged = new Set<string>();

  const gradeProfile = context?.schoolLevel
    ? getGradeCorpusProfile(context.schoolLevel, context.grade)
    : GRADE_CORPUS_PROFILES[
        parseGradeKeyFromLabel(item.gradeSubject, item.vocabLevelId)
      ];
  const isMidGrade = gradeProfile.schoolLevel === '중';
  const gradeNum = Number(gradeProfile.key.slice(1)) || 2;

  const segs = parseScript(item.transcript, 0, 0);
  const bodyText = segs.map((s) => s.text).join(' ').trim();
  const wordCount = countTranscriptWords(item.transcript);
  const speakers = detectSpeakers(item.transcript);
  const turnCount = segs.filter((s) => s.spk !== 'D').length;

  const sentences = bodyText
    ? bodyText
        .split(/[.!?]+/)
        .map((s) => s.trim())
        .filter((s) => /[A-Za-z0-9]/.test(s))
    : [];
  const sentenceWordCounts = sentences.map(
    (s) => (s.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) || []).length
  );
  const sentenceCount = sentenceWordCounts.length;
  const avgSentenceWords =
    sentenceCount > 0
      ? Math.round(
          (sentenceWordCounts.reduce((a, b) => a + b, 0) / sentenceCount) * 10
        ) / 10
      : 0;
  const maxSentenceWords =
    sentenceWordCounts.length > 0 ? Math.max(...sentenceWordCounts) : 0;

  // -------------------------------------------------------------------------
  // 1. 듣기 타당도 검사 (읽기 문형 혼입 치명 오류)
  // -------------------------------------------------------------------------
  const studentVisibleFields = [
    { name: '발문', text: item.questionPrompt || '' },
    { name: '안내문/상자 제목', text: item.stimulusTitle || '' },
    { name: '안내문/상자 본문', text: item.stimulusBody || '' },
    ...(!item.isConstructedResponse
      ? (item.options || []).map((opt, idx) => ({
          name: `선택지 ${idx + 1}번`,
          text: opt || '',
        }))
      : []),
  ];

  for (const field of studentVisibleFields) {
    if (!field.text.trim()) continue;
    for (const rule of READING_LEAK_PATTERNS) {
      rule.regex.lastIndex = 0;
      const match = rule.regex.exec(field.text);
      if (match) {
        issues.push({
          id: `read-leak-${field.name}-${match[0]}`,
          severity: 'error',
          category: 'listening_validity',
          title: `[듣기 타당도 오류] ${field.name}에 ${rule.label}`,
          detail: `감지된 문구: "${match[0]}" — ${rule.suggestion}`,
          matchedText: match[0],
          suggestion: rule.suggestion,
          autoFixHint: `${field.name}에서 읽기 평가 표현("${match[0]}")을 완전히 제거하고, 대본 없이 음성만 듣고 풀 수 있는 듣기 평가 표현으로 수정해 주세요.`,
        });
      }
    }
  }

  // 발문에 듣기 지시어가 전혀 없는 경우 경고
  const promptText = (item.questionPrompt || '').trim();
  if (
    promptText &&
    !/(듣고|들려|방송|대화|담화|메시지|안내|강연|인터뷰|listen|hear|recording|audio|announcement|dialogue|conversation|message)/i.test(
      promptText
    )
  ) {
    issues.push({
      id: 'missing-listening-cue',
      severity: 'warning',
      category: 'listening_validity',
      title: '발문에 듣기 평가 지시 표현 누락',
      detail: '발문에 "대화를 듣고", "안내 방송을 듣고", "Listen to..." 등 청취 지시어가 보이지 않습니다.',
      suggestion: '학생용 시험지에서 듣기 문항임이 분명히 드러나도록 "대화를 듣고, ..." 형태로 시작하세요.',
      autoFixHint: '발문을 듣기 평가 표준 표현("대화를 듣고, ..." 또는 "다음 안내 방송을 듣고, ...")으로 다듬어 주세요.',
    });
  }

  // -------------------------------------------------------------------------
  // 2. 어색한 직역 / 비구어체 표현 감지
  // -------------------------------------------------------------------------
  const currentRank = vocabLevelRank(item.vocabLevelId);
  if (bodyText) {
    for (const rule of AWKWARD_SPOKEN_RULES) {
      if (
        rule.minAllowedLevel &&
        currentRank >= vocabLevelRank(rule.minAllowedLevel) &&
        item.difficulty === '상'
      ) {
        continue;
      }
      rule.regex.lastIndex = 0;
      const m = rule.regex.exec(bodyText);
      if (m) {
        const matched = m[0];
        const key = matched.toLowerCase();
        if (!seenFlagged.has(key)) {
          seenFlagged.add(key);
          flaggedVocab.push({
            word: matched,
            reason: rule.reason,
            suggestion: rule.replacement,
            severity: 'error',
          });
        }
        issues.push({
          id: `awkward-${key}`,
          severity: 'warning',
          category: 'spoken_register',
          title: `비구어체/직역 의심 표현: "${matched}"`,
          detail: `${rule.reason} (추천 대체: ${rule.replacement})`,
          matchedText: matched,
          suggestion: rule.replacement,
          autoFixHint: `대본의 부자연스러운 표현 "${matched}"을(를) 원어민 일상 구어 표현("${rule.replacement}")으로 자연스럽게 교체하고 해석·해설도 맞춰 주세요.`,
        });
      }
    }
  }

  // -------------------------------------------------------------------------
  // 3. 학년별 실기출 코퍼스 기반 어휘 난이도 & 문장 길이·구어체 감지
  // -------------------------------------------------------------------------
  if (bodyText) {
    const hardWordLimitRank =
      item.difficulty === '하'
        ? Math.max(1, currentRank - 1)
        : item.difficulty === '상'
        ? currentRank + 1
        : currentRank;

    // 1,237문항 실기출 검증 어휘 사전(MID 277 + HIGH 774) + 공통 안전 화이트리스트로 오탐 방지
    const rawTokens = bodyText.match(/\b[A-Za-z]{9,}\b/g) || [];
    const hardCandidates: string[] = [];

    for (const tok of rawTokens) {
      const lower = tok.toLowerCase();
      if (SAFE_COMMON_LONG_WORDS.has(lower)) continue;
      if (MID_CORPUS_VERIFIED_WORDS.has(lower)) continue;
      if (!isMidGrade && HIGH_CORPUS_VERIFIED_WORDS.has(lower)) continue;
      if (seenFlagged.has(lower)) continue;

      const syl = estimateSyllables(lower);
      // 중1·중2는 실기출 미출현 4음절/11글자+부터 엄격 점검, 중3·고1은 4음절/12글자+, 고2·고3은 5음절/14글자+
      const isHard =
        isMidGrade && gradeNum <= 2
          ? syl >= 4 || lower.length >= 11
          : hardWordLimitRank <= 2
          ? syl >= 4 || lower.length >= 12
          : syl >= 5 || lower.length >= 14;
      if (isHard) {
        seenFlagged.add(lower);
        hardCandidates.push(tok);
        flaggedVocab.push({
          word: tok,
          reason: `${gradeProfile.key} 실기출 코퍼스 미출현 장음절/저빈도 어휘 (${syl}음절)`,
          suggestion: `${gradeProfile.key} 수준 일상 구어 어휘로 교체 검토`,
          severity: 'warning',
        });
      }
    }

    if (hardCandidates.length > 0) {
      issues.push({
        id: 'hard-vocab-cluster',
        severity: 'warning',
        category: 'vocab_difficulty',
        title: `${gradeProfile.key} 기출 수준 초과 의심 어휘 ${hardCandidates.length}개 감지`,
        detail: `감지 어휘: ${hardCandidates.slice(0, 6).join(', ')} — ${gradeProfile.key} 실기출(${gradeProfile.sampleCount}문항) 코퍼스에 없는 저빈도·장음절 어휘로 귀로 듣고 바로 이해하기 어려울 수 있습니다.`,
        matchedText: hardCandidates.slice(0, 6).join(', '),
        suggestion: `${gradeProfile.key} 학습자가 친숙한 구어체 기본 어휘로 풀어서 표현하는 것을 권장합니다.`,
        autoFixHint: `대본에서 ${gradeProfile.key} 수준에 다소 어려운 어휘(${hardCandidates.slice(0, 6).join(', ')})를 ${gradeProfile.key} 기출 수준의 자연스러운 일상 구어 어휘로 쉽게 바꿔 주세요.`,
      });
    }

    // 학년별 실기출 P90/P95 기준 한 문장 최대 길이 검증
    const maxAllowedSentenceLen =
      item.difficulty === '하'
        ? gradeProfile.maxSentenceP90 + 1
        : item.difficulty === '중'
        ? gradeProfile.maxSentenceP95 + 2
        : gradeProfile.maxSentenceP95 + 5;
    if (maxSentenceWords > maxAllowedSentenceLen) {
      issues.push({
        id: 'long-sentence',
        severity: 'warning',
        category: 'vocab_difficulty',
        title: `${gradeProfile.key} 기출 대비 호흡이 긴 문장 포함 (최대 ${maxSentenceWords}단어 / 기준 ${maxAllowedSentenceLen}단어 이하)`,
        detail: `${gradeProfile.key} 실제 기출(${gradeProfile.sampleCount}문항)의 95%는 최장 문장이 ${gradeProfile.maxSentenceP95}단어 이하(평균 ${gradeProfile.avgSentenceMean}단어)입니다. 긴 문장을 두 개로 나누면 청취 자연스러움이 크게 높아집니다.`,
        suggestion: '긴 복문을 2개의 짧은 구어체 문장으로 분리하세요.',
        autoFixHint: `대본에서 ${maxAllowedSentenceLen}단어를 넘는 긴 문장을 ${gradeProfile.key} 실기출 호흡(평균 ${gradeProfile.avgSentenceMean}단어, 최대 ${maxAllowedSentenceLen}단어 이하)에 맞게 짧은 두 문장으로 나누어 주세요.`,
      });
    }

    // 학년별 평균 문장 길이 과다 경고 (전반적으로 문어체 밀도가 지나치게 높은 경우)
    const maxAvgSentenceLen =
      Math.round(
        (gradeProfile.avgSentenceP90 + (item.difficulty === '상' ? 4.5 : 3.0)) *
          10
      ) / 10;
    if (sentenceCount >= 4 && avgSentenceWords > maxAvgSentenceLen) {
      issues.push({
        id: 'dense-avg-sentence',
        severity: 'warning',
        category: 'vocab_difficulty',
        title: `${gradeProfile.key} 기출 대비 평균 문장 길이 과다 (평균 ${avgSentenceWords}단어 / 기준 ${maxAvgSentenceLen}단어 이하)`,
        detail: `${gradeProfile.key} 실제 기출 평균 문장 길이는 ${gradeProfile.avgSentenceMean}단어(상위 10% 기준 ${gradeProfile.avgSentenceP90}단어)입니다.`,
        suggestion: '문장 호흡을 전반적으로 더 간결한 구어체 단문으로 나누어 주세요.',
        autoFixHint: `대본의 평균 문장 길이(${avgSentenceWords}단어)를 ${gradeProfile.key} 실기출 기준(${gradeProfile.avgSentenceMean}~${gradeProfile.avgSentenceP90}단어)에 맞춰 더 간결한 구어체 문장으로 다듬어 주세요.`,
      });
    }

    // 구어체 축약형 사용 검증 (실제 시도교육청 대화문의 97~100%가 축약형 사용)
    const activeSpeakerCount = speakers.filter((s) => s !== 'D').length;
    if (
      activeSpeakerCount >= 2 &&
      wordCount >= 45 &&
      !CONTRACTION_PATTERN.test(bodyText.replace(/’/g, "'")) &&
      UNCONTRACTED_STIFF_PATTERN.test(bodyText)
    ) {
      issues.push({
        id: 'dialogue-no-contractions',
        severity: 'warning',
        category: 'spoken_register',
        title: '대화문에 원어민 구어 축약형(I’m, don’t, it’s 등)이 전혀 없음',
        detail: `${gradeProfile.key} 실제 기출 대화문의 ${gradeProfile.dialogueContractionPct}%가 자연스러운 구어 축약형을 사용합니다. 축약형 없는 대화는 문어체처럼 딱딱하게 들립니다.`,
        suggestion: 'I am → I’m, do not → don’t, will not → won’t, it is → it’s 등 자연스러운 구어 축약형을 반영하세요.',
        autoFixHint: '대화문 전체를 원어민 실제 회화처럼 자연스러운 구어 축약형(I’m, don’t, it’s, I’ll, that’s 등)을 사용해 다듬어 주세요.',
      });
    }
  }

  // -------------------------------------------------------------------------
  // 4. 구조 및 무결성 검사
  // -------------------------------------------------------------------------
  if (!item.transcript.trim()) {
    issues.push({
      id: 'empty-transcript',
      severity: 'error',
      category: 'structure',
      title: '영어 듣기 대본이 비어 있습니다',
      detail: '음원 생성과 문항 구성을 위해 화자 표기(W:, M:)를 포함한 영어 대본을 입력해 주세요.',
    });
  } else {
    // 화자 표기 누락 검사
    if (speakers.includes('D')) {
      issues.push({
        id: 'missing-speaker-tag',
        severity: 'warning',
        category: 'structure',
        title: '화자 기호(W:, M:)가 누락된 발화 줄이 있습니다',
        detail: '대본의 모든 발화 줄은 "W: " 또는 "M: "로 시작해야 TTS 음성이 정확히 화자별로 분리됩니다.',
        autoFixHint: '대본의 모든 발화 줄 앞에 정확한 화자 기호(W: 또는 M:)를 붙여 주세요.',
      });
    }

    // 대화문인데 화자가 1명뿐인 경우
    if (
      /(대화문|인터뷰|토론)/.test(item.materialType || '') &&
      speakers.filter((s) => s !== 'D').length < 2
    ) {
      issues.push({
        id: 'dialogue-single-speaker',
        severity: 'error',
        category: 'structure',
        title: '대화형 자료인데 화자가 1명만 감지되었습니다',
        detail: `듣기 자료 유형이 "${item.materialType}"이지만 감지된 화자가 [${speakers.join(', ') || '없음'}]뿐입니다. W:와 M: 두 화자가 번갈아 말하도록 구성하세요.`,
        autoFixHint: '두 화자(W:와 M:)가 자연스럽게 대화를 주고받는 형식으로 대본을 수정해 주세요.',
      });
    }

    // 목표 단어 수 큰 이탈 (±25%)
    const targetRef = expectedWordCount || item.targetWordCount;
    if (targetRef >= 50 && Math.abs(wordCount - targetRef) > Math.max(25, targetRef * 0.25)) {
      issues.push({
        id: 'word-count-drift',
        severity: 'warning',
        category: 'structure',
        title: `목표 어휘 수와 차이 큼 (현재 ${wordCount}단어 / 목표 약 ${targetRef}단어)`,
        detail: '지문 길이가 너무 짧거나 길면 시험 시간 배분과 난이도가 달라집니다.',
        autoFixHint: `대본 분량을 약 ${targetRef}단어 내외(±10%)로 조절해 주세요.`,
      });
    }
  }

  if (!promptText) {
    issues.push({
      id: 'empty-prompt',
      severity: 'error',
      category: 'structure',
      title: '문항 발문이 비어 있습니다',
      detail: '학생에게 제시할 발문을 입력해 주세요.',
    });
  }

  if (!item.isConstructedResponse) {
    const isIb3 = item.questionFormat === 'ib_mcq_3';
    const expectedCount = isIb3 ? 3 : 5;
    const labelName = isIb3 ? 'IB 3지선다' : '5지선다';
    const rangeText = isIb3 ? 'A~C' : '①~⑤';
    const opts = (item.options || []).slice(0, expectedCount).map((o) => (o || '').trim());
    const filledCount = opts.filter(Boolean).length;
    if (filledCount < expectedCount) {
      issues.push({
        id: 'mcq-missing-options',
        severity: 'error',
        category: 'structure',
        title: `${labelName} 선택지 부족 (${filledCount}/${expectedCount}개 입력됨)`,
        detail: `${rangeText} ${expectedCount}개 선택지가 모두 채워져 있어야 합니다.`,
        autoFixHint: `비어 있는 선택지를 채워 ${expectedCount}개 선택지 모두 완성해 주세요.`,
      });
    } else {
      // 중복 선택지 검사
      const normalizedOpts = opts.map((o) => o.toLowerCase().replace(/\s+/g, ' '));
      if (new Set(normalizedOpts).size < expectedCount) {
        issues.push({
          id: 'mcq-duplicate-options',
          severity: 'error',
          category: 'structure',
          title: '중복된 선택지가 있습니다',
          detail: `${expectedCount}개 선택지는 서로 명확히 구별되는 내용이어야 합니다.`,
          autoFixHint: '중복된 선택지를 서로 구별되는 매력적인 오답으로 수정해 주세요.',
        });
      }

      // 선택지 언어 혼용 검사 (한국어 보기와 영어 보기가 섞인 경우)
      const koCount = opts.filter((o) => hasKorean(o)).length;
      const enOnlyCount = opts.filter((o) => !hasKorean(o) && hasEnglishLetters(o)).length;
      if (koCount > 0 && enOnlyCount > 0) {
        issues.push({
          id: 'mcq-mixed-language',
          severity: 'warning',
          category: 'structure',
          title: '선택지 언어 혼용 감지 (한국어·영어 섞임)',
          detail: `한국어 선택지 ${koCount}개와 영어 선택지 ${enOnlyCount}개가 섞여 있습니다. ${expectedCount}개 선택지의 언어와 문장 구조를 통일하세요.`,
          autoFixHint: `${expectedCount}개 선택지 전체를 하나의 언어(기출 기준 영어 또는 한국어)와 병렬 구조로 통일해 주세요.`,
        });
      }

      // ---------------------------------------------------------------------
      // 4-B. 유형별 기출 구조 무결성 검사 (1,292문항 실기출 패턴 기반)
      // ---------------------------------------------------------------------
      if (!isIb3) {
        const sk = (item.skill || '').trim();

        // (1) 숫자/금액 유형: 5개 선택지 오름차순 배열 검증
        if (sk === '숫자') {
          const parsedNums = opts.map((o) => {
            const m = o.replace(/,/g, '').match(/\d+(?:\.\d+)?/);
            return m ? Number(m[0]) : NaN;
          });
          if (parsedNums.every((n) => !Number.isNaN(n))) {
            let ascending = true;
            for (let i = 1; i < parsedNums.length; i++) {
              if (parsedNums[i] < parsedNums[i - 1]) {
                ascending = false;
                break;
              }
            }
            if (!ascending) {
              issues.push({
                id: 'mcq-number-not-ascending',
                severity: 'warning',
                category: 'structure',
                title: '금액/숫자 선택지가 오름차순으로 정렬되지 않음',
                detail: `현재 배열: ${opts.join(', ')} — 기출 표준에서는 금액·숫자 보기를 작은 값부터 오름차순으로 배열합니다.`,
                suggestion: '5개 금액/숫자 선지를 오름차순으로 정렬하고 정답 번호(correctChoice)도 함께 맞추세요.',
                autoFixHint: '5개 금액/숫자 선택지를 작은 값부터 오름차순으로 정렬하고, 변경된 위치에 맞게 정답 번호(correctChoice)와 해설을 함께 업데이트해 주세요.',
              });
            }
          }
        }

        // (2) 도표 유형: stimulusBody 조건표 필수 확인
        if (sk === '도표' && (item.stimulusBody || '').trim().length < 20) {
          issues.push({
            id: 'chart-missing-table',
            severity: 'error',
            category: 'structure',
            title: '도표 선택 문항인데 조건 비교표(stimulusBody)가 누락되었습니다',
            detail: '도표 문항은 학생이 보면서 조건을 소거할 수 있는 5개 후보((A)~(E)) 비교표가 반드시 제시되어야 합니다.',
            autoFixHint: 'stimulusTitle과 stimulusBody에 (A)~(E) 5개 후보 모델과 3~4개 조건 열을 갖춘 영문 비교표를 작성하고 대본의 소거 조건과 100% 일치시켜 주세요.',
          });
        }

        // (3) 상황 유형: 마지막 질문 문장("In this situation, what would ... say to ...?") 확인
        if (
          sk === '상황' &&
          bodyText &&
          !/what\s+would\s+.+\s+say\s+to/i.test(bodyText)
        ) {
          issues.push({
            id: 'situation-missing-stem',
            severity: 'warning',
            category: 'structure',
            title: '상황 설명 문항의 표준 마무리 질문 누락',
            detail: '수능·시도교육청 상황 설명 기출은 반드시 "In this situation, what would [인물 A] most likely say to [인물 B]?"로 대본을 끝맺습니다.',
            autoFixHint: '대본 마지막 문장을 "In this situation, what would [인물 A] most likely say to [인물 B]?" 형태로 마무리하고 해석도 맞춰 주세요.',
          });
        }

        // (4) 짧은응답 / 긴응답: 대본 마지막에 정답 응답이 미리 노출되었는지 + 턴 수 점검
        if (sk === '짧은응답' || sk === '긴응답' || sk === '듣고 응답하기') {
          const correctOpt = (opts[(item.correctChoice || 1) - 1] || '').trim();
          const lastSegText = segs.length > 0 ? segs[segs.length - 1].text.trim() : '';
          if (correctOpt.length >= 12 && lastSegText.length >= 12) {
            const normOpt = correctOpt.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
            const normLast = lastSegText.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
            if (normOpt && normLast && (normLast.includes(normOpt) || normOpt.includes(normLast))) {
              issues.push({
                id: 'response-leaked-in-transcript',
                severity: 'error',
                category: 'listening_validity',
                title: '[응답 문항 오류] 정답 응답이 대본 마지막 발화에 이미 포함되어 있습니다',
                detail: '응답 문항 대본은 반드시 정답 직전 상대방의 말에서 끝나야 합니다.',
                autoFixHint: '대본 마지막 줄에 노출된 정답 응답을 제거하여, 응답 직전 상대방의 마지막 발화에서 대본이 자연스럽게 끝나도록 수정해 주세요.',
              });
            }
          }
          if (sk === '짧은응답' && turnCount > 6) {
            issues.push({
              id: 'short-response-too-many-turns',
              severity: 'warning',
              category: 'structure',
              title: `짧은 응답 문항인데 대화 턴이 다소 많음 (${turnCount}턴 / 권장 3~5턴)`,
              detail: '수능·시도교육청 짧은 응답 기출은 보통 3~5턴의 간결한 대화로 구성됩니다.',
              autoFixHint: '짧은 응답 유형 규격에 맞게 대화를 3~5턴으로 간결하게 압축해 주세요.',
            });
          } else if (sk === '긴응답' && turnCount > 0 && turnCount < 6) {
            issues.push({
              id: 'long-response-too-few-turns',
              severity: 'warning',
              category: 'structure',
              title: `긴 응답 문항인데 대화 턴이 다소 적음 (${turnCount}턴 / 권장 7~10턴)`,
              detail: '수능·시도교육청 긴 응답 기출은 보통 7~10턴의 충분한 맥락 전개로 구성됩니다.',
              autoFixHint: '긴 응답 유형 규격에 맞게 두 화자가 7~10턴 대화를 주고받도록 맥락을 보강해 주세요.',
            });
          }
        }

        // (5) 목적 / 할일 한국어 보기 어미 병렬성 검사
        if (koCount === 5 && sk === '목적') {
          const aimEndingCount = opts.filter((o) => /(?:려고|위해|위하여)\.?$/.test(o)).length;
          if (aimEndingCount >= 3 && aimEndingCount < 5) {
            issues.push({
              id: 'mcq-purpose-parallelism',
              severity: 'warning',
              category: 'structure',
              title: '목적 문항 한국어 선지 어미("~하려고") 병렬성 불일치',
              detail: `5개 선지 중 ${aimEndingCount}개만 "~하려고" 형태로 끝납니다. 모든 선지 어미를 통일하면 기출 완성도가 높아집니다.`,
              autoFixHint: '목적 문항의 5개 한국어 선택지 어미를 모두 "~하려고" 형태로 통일해 주세요.',
            });
          }
        } else if (koCount === 5 && sk === '할일') {
          const todoEndingCount = opts.filter((o) => /하기\.?$/.test(o)).length;
          if (todoEndingCount >= 3 && todoEndingCount < 5) {
            issues.push({
              id: 'mcq-todo-parallelism',
              severity: 'warning',
              category: 'structure',
              title: '할 일 문항 한국어 선지 어미("~하기") 병렬성 불일치',
              detail: `5개 선지 중 ${todoEndingCount}개만 "~하기" 명사형으로 끝납니다.`,
              autoFixHint: '할 일 문항의 5개 한국어 선택지 어미를 모두 "~하기" 명사형으로 통일해 주세요.',
            });
          }
        }
      }
    }

    if (
      item.correctChoice < 1 ||
      item.correctChoice > expectedCount ||
      !opts[item.correctChoice - 1]
    ) {
      issues.push({
        id: 'mcq-invalid-answer',
        severity: 'error',
        category: 'structure',
        title: '선택형 정답 번호가 유효하지 않습니다',
        detail: isIb3
          ? 'A~C 중 내용이 채워진 선택지를 정답으로 지정해 주세요.'
          : '1~5번 중 내용이 채워진 선택지를 정답으로 지정해 주세요.',
      });
    }
  } else {
    // 서답형 검사
    if (!item.modelAnswer.trim()) {
      issues.push({
        id: 'cr-empty-model-answer',
        severity: 'error',
        category: 'structure',
        title: '서답형 모범답안이 비어 있습니다',
        detail: '채점 기준표의 모범답안을 입력해 주세요.',
      });
    }

    if (
      item.questionFormat === 'gap_poster' &&
      !/(?:\(\s*[1-3]\s*\)|\[\s*[-–—]?\s*[1-3]\s*[-–—]?\s*\]|_{3,})/.test(item.stimulusBody || '')
    ) {
      issues.push({
        id: 'gap-poster-no-blanks',
        severity: 'warning',
        category: 'structure',
        title: '노트·포스터 빈칸 완성형인데 안내문 상자에 빈칸 표기가 없습니다',
        detail: '안내문 본문에 [–1–], [–2–] 또는 (   1   ), (   2   ) 형태의 빈칸을 넣어 주세요.',
        autoFixHint: '안내문/노트 상자(stimulusBody)에 [–1–], [–2–] 형태의 명확한 빈칸을 구성해 주세요.',
      });
    }

    // -----------------------------------------------------------------------
    // 4-C. IB Paper 2 Listening 유형별 구조·Markscheme 정밀 검증
    // -----------------------------------------------------------------------
    const stimBody = (item.stimulusBody || '').trim();
    const modelAns = (item.modelAnswer || '').trim();

    if (item.questionFormat === 'gap_poster') {
      // (1) IB 3단어 제한 안내 문구 확인 (10/10 IB 기출 공통 규격)
      if (!/(?:3\s*단어|세\s*단어|three\s+words|3\s*words|no\s+more\s+than\s+three)/i.test(promptText + ' ' + stimBody)) {
        issues.push({
          id: 'ib-gap-word-limit-prompt',
          severity: 'warning',
          category: 'structure',
          title: 'IB 빈칸 완성형 발문에 3단어 제한(≤3 words) 안내 누락',
          detail: 'IB Paper 2 빈칸 완성 문항은 각 빈칸당 최대 3단어 이내 작성 규칙을 학생에게 명시합니다.',
          suggestion: '발문에 "각 빈칸당 영어 3단어 이내로 완성하시오(Use no more than three words for each gap)."를 추가하세요.',
          autoFixHint: '발문에 IB 표준 3단어 제한 안내("각 빈칸당 영어 3단어 이내로 작성하시오 / Use no more than three words for each gap.")를 명시해 주세요.',
        });
      }

      // (2) 모범답안 각 빈칸 핵심 정답이 3단어를 초과하는지 검사 (괄호 선택어 제외, 슬래시 대체어 개별 검사)
      if (modelAns) {
        const subAnswers = modelAns
          .split(/\r?\n|(?=\(\d+\))/)
          .map((s) => s.replace(/^\s*(?:\(\d+\)|\d+[.)]|\[\s*[-–—]?\d+[-–—]?\s*\])\s*/, '').trim())
          .filter(Boolean);
        const overLimitAnswers: string[] = [];
        for (const sub of subAnswers) {
          const alts = sub.split('/').map((a) => a.trim()).filter(Boolean);
          for (const alt of alts) {
            // 괄호 안 선택어 제거 후 순수 영어 단어 수 계산
            const core = alt.replace(/\([^)]*\)/g, ' ').replace(/\[[^\]]*\]/g, ' ').trim();
            if (!/[A-Za-z]/.test(core) || /[가-힣]/.test(core)) continue;
            const enWords = core.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) || [];
            if (enWords.length > 3) {
              overLimitAnswers.push(`"${core}" (${enWords.length}단어)`);
            }
          }
        }
        if (overLimitAnswers.length > 0) {
          issues.push({
            id: 'ib-gap-answer-over-3words',
            severity: 'warning',
            category: 'structure',
            title: `IB 빈칸 모범답안 3단어 제한 초과 (${overLimitAnswers.length}건)`,
            detail: `초과 답안: ${overLimitAnswers.slice(0, 4).join(', ')} — IB Paper 2 빈칸 정답은 각 빈칸당 1~3단어 이내로 설계해야 합니다.`,
            autoFixHint: `빈칸 모범답안(${overLimitAnswers.slice(0, 4).join(', ')})이 각 1~3단어 이내로 떨어지도록 빈칸 주변 문맥과 모범답안을 조정해 주세요.`,
          });
        }
      }
    }

    if (item.questionFormat === 'ib_multi_true') {
      const stmtLetters = Array.from(
        new Set((stimBody.match(/(?:^|\n|\])\s*([A-J])\.\s/g) || []).map((m) => m.replace(/[^A-J]/g, '')))
      );
      if (stmtLetters.length < 4) {
        issues.push({
          id: 'ib-multi-true-few-statements',
          severity: 'error',
          category: 'structure',
          title: `IB 참인 진술 복수 선택형 보기 진술문 부족 (${stmtLetters.length}개 감지)`,
          detail: '안내 상자(stimulusBody)에 최소 A.~E.(5개, 참 2개) 또는 A.~H.(8개, 참 4개)의 진술문 목록을 제시해야 합니다.',
          autoFixHint: 'stimulusBody에 "[  ] A. ..." ~ "[  ] E." (또는 H.) 형태의 영문 진술문 목록을 IB 공식 비율(약 40~50% 참)에 맞춰 구성해 주세요.',
        });
      } else if (modelAns) {
        const ansLetters = Array.from(new Set(modelAns.match(/\b[A-J]\b/g) || []));
        if (ansLetters.length === 0 || ansLetters.length >= stmtLetters.length) {
          issues.push({
            id: 'ib-multi-true-invalid-answer-count',
            severity: 'error',
            category: 'structure',
            title: 'IB 참인 진술 모범답안 알파벳 개수가 부적절합니다',
            detail: `전체 진술 ${stmtLetters.length}개 중 정답 알파벳이 ${ansLetters.length}개로 감지되었습니다.`,
            autoFixHint: '모범답안에 참인 진술 알파벳만 명확히 기재하고(예: "B, D") 전체 진술 대비 약 40~50%가 참이 되도록 맞춰 주세요.',
          });
        } else if (ansLetters.length / stmtLetters.length > 0.65 || ansLetters.length / stmtLetters.length < 0.25) {
          issues.push({
            id: 'ib-multi-true-ratio',
            severity: 'warning',
            category: 'structure',
            title: `IB 참인 진술 정답 비율 이탈 (${stmtLetters.length}개 중 ${ansLetters.length}개 참)`,
            detail: 'IB Paper 2 기출 표준은 참인 진술 비율이 약 40~50%(예: 5중 2, 6중 3, 8중 4, 10중 5)입니다.',
            autoFixHint: '참인 진술과 거짓 진술 비율을 IB 표준(약 40~50% 참, 예: 5개 중 2개 또는 8개 중 4개)에 맞게 조정해 주세요.',
          });
        }
      }
    }

    if (item.questionFormat === 'ib_speaker_match') {
      const activeSpkCount = speakers.filter((s) => s !== 'D').length;
      if (activeSpkCount < 2) {
        issues.push({
          id: 'ib-speaker-match-single-speaker',
          severity: 'error',
          category: 'structure',
          title: 'IB 화자·관점 매칭형인데 화자가 2명 미만입니다',
          detail: '화자 매칭 문항은 반드시 M과 W 두 화자가 의견·관점을 나누는 인터뷰·토론 대화로 작성해야 합니다.',
          autoFixHint: 'M과 W 두 화자가 서로 다른 관점과 공통 의견을 나누는 자연스러운 인터뷰/토론 대본으로 수정해 주세요.',
        });
      }
      if (stimBody.length < 20) {
        issues.push({
          id: 'ib-speaker-match-missing-table',
          severity: 'error',
          category: 'structure',
          title: 'IB 화자·관점 매칭 체크표(stimulusBody) 누락',
          detail: '진술문 3~4개와 화자 열(Speaker A / Speaker B / Both) 체크표가 stimulusBody에 포함되어야 합니다.',
          autoFixHint: 'stimulusBody에 3~4개 진술문과 "Statement | Speaker A (M) | Speaker B (W) | Both" 형식의 체크표를 작성해 주세요.',
        });
      }
    }

    if (item.questionFormat === 'ib_match_info') {
      const stemNums = new Set((stimBody.match(/(?:^|\n)\s*(?:\(\d\)|\d\.)\s/g) || []).map((m) => m.replace(/\D/g, '')));
      const optLetters = new Set((stimBody.match(/(?:^|\n)\s*([A-H])[.)]\s/g) || []).map((m) => m.replace(/[^A-H]/g, '')));
      if (stemNums.size < 3 || optLetters.size < 4) {
        issues.push({
          id: 'ib-match-info-incomplete',
          severity: 'warning',
          category: 'structure',
          title: `IB 매칭형 항목/보기 구조 미비 (항목 ${stemNums.size}개 · 보기 ${optLetters.size}개)`,
          detail: 'IB 매칭형은 좌측 항목 (1)~(4)와 우측 보기 A.~F.(정답 + 여분 오답 2개)가 명확히 구분되어야 합니다.',
          autoFixHint: 'stimulusBody에 (1)~(4) 항목과 여분 오답 2개를 포함한 A.~F. 보기를 깔끔하게 구성해 주세요.',
        });
      } else if (optLetters.size <= stemNums.size) {
        issues.push({
          id: 'ib-match-info-no-extra-distractors',
          severity: 'warning',
          category: 'structure',
          title: `IB 매칭형 여분 오답(Extra distractors) 누락 (항목 ${stemNums.size}개 = 보기 ${optLetters.size}개)`,
          detail: '소거법 찍기를 막기 위해 IB 매칭형은 우측 보기를 좌측 항목보다 2개 더 많게(예: 4항목 vs 6보기 A~F) 설계합니다.',
          autoFixHint: '우측 보기에 사용되지 않는 매력적인 여분 오답 2개를 추가하고 발문에 여분 보기 존재를 안내해 주세요.',
        });
      }
    }

    if (item.questionFormat === 'short_en' && !/\?/.test(stimBody + ' ' + promptText)) {
      issues.push({
        id: 'ib-short-en-no-question-mark',
        severity: 'warning',
        category: 'structure',
        title: 'IB 영어 단답형인데 구체적인 Wh-질문(?)이 감지되지 않음',
        detail: 'stimulusBody에 (1) ...? (2) ...? 형태의 명확한 영어 질문을 제시해야 합니다.',
        autoFixHint: 'stimulusBody에 2~3개의 구체적 Wh-질문("(1) ...?\\n(2) ...?")을 구성해 주세요.',
      });
    }

    if (item.questionFormat === 'ib_order') {
      const orderLetters = new Set((stimBody.match(/\(([A-E])\)/g) || []).map((m) => m.replace(/[^A-E]/g, '')));
      if (orderLetters.size < 3) {
        issues.push({
          id: 'ib-order-missing-items',
          severity: 'warning',
          category: 'structure',
          title: `IB 순서 배열형 항목 부족 (${orderLetters.size}개 감지)`,
          detail: 'stimulusBody에 무작위 순서로 섞인 (A)~(D) 이상의 사건/절차 항목이 필요합니다.',
          autoFixHint: 'stimulusBody에 (A)~(D) 4개 이상의 사건/절차를 무작위 순서로 제시하고 모범답안에 "→" 순서로 정답을 기재해 주세요.',
        });
      }
    }

    // IB Markscheme 채점 기준 엄밀성 점검 (Accept / Do not accept / 철자 관용 원칙)
    if (
      item.mode === 'ib' &&
      (item.questionFormat === 'gap_poster' ||
        item.questionFormat === 'short_en' ||
        item.questionFormat === 'tf_justify') &&
      item.rubricRows.length > 0
    ) {
      const rubricAllText = item.rubricRows.map((r) => `${r.scoreLabel} ${r.criteria}`).join(' ');
      const hasAcceptReject =
        /(?:accept|do\s+not\s+accept|허용|인정|불인정|감점|철자|초과|동등|동의어)/i.test(
          rubricAllText
        );
      if (!hasAcceptReject) {
        issues.push({
          id: 'ib-markscheme-rigor',
          severity: 'warning',
          category: 'structure',
          title: 'IB Markscheme 채점 기준(허용/불인정 사례·철자 관용) 보강 권장',
          detail: 'IB 공식 채점기준표는 동등 표현·경미한 철자 오류 허용(Accept)과 불완전/초점 이탈 불인정(Do not accept) 사례를 함께 명시합니다.',
          autoFixHint: 'rubricRows에 IB Markscheme 표준에 따라 ① 허용 범위(Accept: 의미 동등 표현, 의미 훼손 없는 경미한 철자 오류 허용)와 ② 불인정 사례(Do not accept: 핵심 수식어 누락, 함정 오답)를 구체적으로 추가해 주세요.',
        });
      }
    }

    if (item.rubricRows.length === 0) {
      issues.push({
        id: 'cr-empty-rubric',
        severity: 'warning',
        category: 'structure',
        title: '서답형 세부 채점 기준표가 비어 있습니다',
        detail: '부분점수 기준을 포함한 채점 기준 행을 추가해 주세요.',
      });
    } else {
      const numericScores = item.rubricRows
        .map((r) => {
          const m = String(r.scoreLabel || '').match(/\d+/);
          return m ? Number(m[0]) : NaN;
        })
        .filter((n) => !Number.isNaN(n));
      if (numericScores.length > 0) {
        const maxRubric = Math.max(...numericScores);
        if (maxRubric !== item.totalMarks) {
          issues.push({
            id: 'rubric-score-mismatch',
            severity: 'warning',
            category: 'structure',
            title: `배점(${item.totalMarks}점)과 채점 기준 최고점(${maxRubric}점) 불일치`,
            detail: '문항 배점과 채점 기준표 최고 점수가 일치하도록 맞춰 주세요.',
            autoFixHint: `채점 기준표의 최고 배점을 문항 총 배점(${item.totalMarks}점)과 일치하도록 조정해 주세요.`,
          });
        }
      }
    }
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const status: 'pass' | 'warning' | 'error' =
    errorCount > 0 ? 'error' : warningCount > 0 ? 'warning' : 'pass';

  // 학년별 실기출 적합도 점수 산출 (0~100)
  let fitScore = 100 - errorCount * 22 - warningCount * 8;
  if (
    wordCount > 0 &&
    Math.abs(wordCount - gradeProfile.wordCountMean) >
      Math.max(35, gradeProfile.wordCountMean * 0.45)
  ) {
    fitScore -= 4;
  }
  fitScore = Math.max(0, Math.min(100, fitScore));

  const benchmarkSummary = `${gradeProfile.key} 실기출(${gradeProfile.sampleCount}문항) 평균 ${gradeProfile.wordCountMean}단어 · 문장 평균 ${gradeProfile.avgSentenceMean}단어(상한 ${gradeProfile.maxSentenceP95}단어)`;

  return {
    status,
    errorCount,
    warningCount,
    issues,
    flaggedVocab,
    metrics: {
      wordCount,
      sentenceCount,
      avgSentenceWords,
      maxSentenceWords,
      speakerCount: speakers.filter((s) => s !== 'D').length,
      turnCount,
    },
    corpusFit: {
      gradeKey: gradeProfile.key,
      score: fitScore,
      benchmarkSummary,
    },
  };
}

/**
 * 검수 리포트에서 감지된 문제점들을 AI 원클릭 교정 지시문으로 변환합니다.
 */
export function buildAutoFixPromptFromReport(
  report: ItemValidationReport,
  difficulty: DifficultyLevel,
  vocabLevelLabel: string
): string {
  const hints = report.issues
    .map((i) => i.autoFixHint || `${i.title}: ${i.detail}`)
    .filter(Boolean);

  const corpusNote = `[${report.corpusFit.gradeKey} 실기출 기준: ${report.corpusFit.benchmarkSummary} / 현재 기출 적합도 ${report.corpusFit.score}점]`;

  if (hints.length === 0) {
    return `${corpusNote}\n현재 문항의 대본을 원어민이 일상에서 실제 말하듯 더욱 자연스러운 구어체로 다듬고(${vocabLevelLabel}, 난이도 ${difficulty}), 학생이 대본 없이 음성만 듣고 풀기에 논리적 모순이나 부자연스러운 어휘가 없는지 정밀 검수하여 완성도를 높여 주세요.`;
  }

  return `${corpusNote}\n다음 자동 검수에서 발견된 문제점들을 모두 정확히 교정하고, 전체 대본·발문·보기/모범답안·해설·우리말 해석의 일관성을 맞춰 주세요:\n${hints
    .map((h, idx) => `${idx + 1}. ${h}`)
    .join('\n')}`;
}
