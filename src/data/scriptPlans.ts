import { IB_SKILLS, STD_SKILLS, TOPICS } from './taxonomy';

/**
 * 간편 화면의 AI 대본 주문에 쓰는 선택지.
 * 문항 유형과 소재는 지원단 모드(taxonomy)의 목록을 그대로 쓰고,
 * 여기서는 "그 유형의 문제를 낼 수 있는 대본"이 되도록 내장 AI에게 줄 지침만 덧붙입니다.
 */
export type Speakers = 1 | 2;

export interface SpeechForm {
  /** '대화문'이 들어가면 2인, '담화문'이면 1인으로 처리됩니다. */
  id: string;
  label: string;
  desc: string;
  speakers: Speakers;
  en: string;
  /** 특정 문항 유형에서만 자동으로 쓰는 형식 (고르는 목록에는 나오지 않음) */
  hidden?: boolean;
}

export const SPEECH_FORMS: SpeechForm[] = [
  // 1인
  { id: '담화문(안내 방송)', label: '안내 방송·공지', desc: '교내 방송, 행사·시설 안내', speakers: 1, en: 'a public announcement' },
  { id: '담화문(음성 메시지)', label: '음성 메시지', desc: '자동응답기에 남긴 용건', speakers: 1, en: 'a voice message left on a phone, addressed to one person' },
  { id: '담화문(강연·발표)', label: '수업·강연', desc: '교사나 전문가의 설명', speakers: 1, en: 'a short talk given by a teacher or an expert' },
  { id: '담화문(학생 발표)', label: '학생 발표', desc: '조사 결과, 경험 소개', speakers: 1, en: 'a short class presentation given by a student' },
  { id: '담화문(연설·캠페인)', label: '연설·캠페인', desc: '의견을 밝히고 참여를 권함', speakers: 1, en: 'a short persuasive speech or campaign message' },
  { id: '담화문(광고·홍보)', label: '광고·홍보', desc: '상품, 행사, 프로그램 소개', speakers: 1, en: 'a radio advertisement' },
  { id: '담화문(뉴스·날씨)', label: '뉴스·날씨', desc: '지역 소식, 일기예보', speakers: 1, en: 'a short radio news report' },
  { id: '담화문(견학·관광 안내)', label: '견학·관광 안내', desc: '안내원이 방문객에게 설명', speakers: 1, en: 'a tour guide speaking to visitors' },
  { id: '담화문(상황 설명)', label: '상황 설명', desc: '', speakers: 1, en: 'a short description of a situation between two people, told by a narrator', hidden: true },
  // 2인
  { id: '대화문', label: '일상 대화', desc: '친구, 가족, 이웃 사이', speakers: 2, en: 'an everyday conversation' },
  { id: '대화문(전화 통화)', label: '전화 통화', desc: '약속, 문의, 부탁', speakers: 2, en: 'a phone call' },
  { id: '대화문(상담·조언)', label: '상담·조언', desc: '교사와 학생, 선배와 후배', speakers: 2, en: 'a conversation in which one person asks for advice, for example a student and a teacher' },
  { id: '대화문(구매·예약)', label: '구매·예약·문의', desc: '가게, 매표소, 접수처', speakers: 2, en: 'a conversation between a customer and a staff member' },
  { id: '인터뷰', label: '인터뷰·대담', desc: '진행자와 초대 손님', speakers: 2, en: 'an interview' },
  { id: '토론·의견 교환', label: '토론·의견 교환', desc: '서로 다른 두 의견', speakers: 2, en: 'a discussion in which two people exchange different opinions' },
];

export interface QuestionKind {
  /** taxonomy의 skill 값 */
  value: string;
  label: string;
  group: string;
  /** 이 유형에서 보통 쓰는 화자 수 */
  speakers: Speakers;
  /** 유형의 성격상 다른 화자 수로는 만들 수 없음 */
  fixedSpeakers?: boolean;
  /** 이 유형에서 보통 쓰는 담화 종류 */
  form?: string;
  /** 담화 종류가 정해져 있는 유형 */
  fixedForm?: string;
  /** 길이가 정해져 있는 유형 */
  fixedWords?: boolean;
  /** 권장 길이(단어 수) */
  words: number;
  /** 주고받는 횟수를 고정해야 하는 유형 */
  turns?: number;
  /** 소재를 AI에게 맡겼을 때 이 유형에 어울리는 세부 소재 */
  themes?: string[];
  /** 대본에 담겨야 할 것 (내장 AI용 영어 지침) */
  guide: string;
  /** 보통과 다른 화자 수를 골랐을 때의 지침 */
  altGuide?: string;
  /** 고른 사람에게 보여 줄 주의 사항 */
  note?: string;
}

const REPLY_GUIDE =
  'The final line must be a question that clearly calls for one natural reply. Stop there and do not write the reply.';

/** 지원단 모드 유형별 대본 지침. 이름과 분류는 taxonomy에서 가져옵니다. */
const KIND_RULES: Array<Omit<QuestionKind, 'label' | 'group'> & { ib?: boolean }> = [
  { value: '목적', speakers: 1, words: 110, guide: 'The speaker has ONE clear purpose (for example to announce a change, ask for help, or invite people). Make the purpose clear in the middle of the script, not in the first sentence.', altGuide: 'One speaker contacts or visits the other for ONE clear purpose. Make the purpose clear in the middle of the conversation, not in the first line.' },
  { value: '요지', speakers: 1, words: 110, guide: 'The speaker makes ONE main point, supports it with a reason and an example, and states it again in different words near the end.', altGuide: 'Through the conversation ONE main point becomes clear. One speaker supports it with a reason and an example, and the other agrees at the end.' },
  { value: '의견', speakers: 2, words: 110, guide: 'One speaker holds ONE clear opinion, repeats it in different words and gives reasons. The other speaker asks or reacts.', altGuide: 'The speaker holds ONE clear opinion, gives two reasons for it, and states it again in different words near the end.' },
  { value: '할일', speakers: 2, words: 110, themes: ['학교 활동', '진로·진학', '여가 선용', '사회적 행사', '가정 일상', '우리 문화 소개', '언어·문학·예술'], guide: 'The speakers talk about several tasks. Most of them are already done or given to someone else. Near the end, one speaker clearly agrees to do ONE specific thing.', altGuide: 'The speaker mentions several tasks that are already done, and then clearly asks the listener to do ONE specific thing.' },
  { value: '숫자', speakers: 2, words: 110, themes: ['학교 활동', '여가 선용', '사회적 행사', '의식주'], form: '대화문(구매·예약)', guide: 'The customer buys two different items or tickets. The clerk says the first costs ${p1} each and the second costs ${p2} each. The customer buys {q1} of the first and {q2} of the second. Then the customer uses {off}. Say all of these numbers in the conversation. Never say the total.', altGuide: 'The speaker explains buying two different items or tickets: the first costs ${p1} each and the second costs ${p2} each. They need {q1} of the first and {q2} of the second, and they can use {off}. Say all of these numbers. Never say the total.', note: '금액이 맞게 계산되는지 꼭 확인해 주세요.' },
  { value: '이유', speakers: 2, words: 110, themes: ['학교 활동', '교우 관계', '여가 선용', '대인 관계', '사회적 행사', '가정 일상'], guide: 'One speaker invites the other to an event or asks why they cannot join a plan. The other cannot go. The first speaker guesses ONE wrong reason, and the answer is no. Then the other speaker gives the ONE real reason.', altGuide: 'The speaker explains that something is canceled or cannot be done, says what is NOT the reason, and then gives the ONE real reason.' },
  { value: '언급안됨', speakers: 2, words: 110, themes: ['학교 활동', '진로·진학', '여가 선용', '사회적 행사', '가정 일상', '우리 문화 소개', '언어·문학·예술'], guide: 'The speakers talk about ONE event or program and mention exactly four details about it, such as the date, place, fee and how to sign up.', altGuide: 'The speaker introduces ONE event or program and mentions exactly four details about it, such as the date, place, fee and how to sign up.' },
  { value: '내용일치', speakers: 1, words: 150, themes: ['학교 활동', '진로·진학', '여가 선용', '사회적 행사', '가정 일상', '우리 문화 소개', '언어·문학·예술'], guide: 'Introduce ONE event or program with at least five separate facts: date, place, who can join, cost, and one special rule.', altGuide: 'The speakers talk about ONE event or program and mention at least five separate facts: date, place, who can join, cost, and one special rule.' },
  { value: '도표', speakers: 2, words: 150, themes: ['여가 선용', '의식주', '학교 활동'], guide: 'The two speakers look at a list of five similar products or classes on a website and choose ONE together. They decide four things one by one: the highest price they can pay in dollars, then the size or the time, then the color or the place, and then one extra feature. For each thing, they say clearly which choice they want. At the end they decide to order it.', altGuide: 'The speaker describes the ONE product or class they want by giving four conditions one by one, such as price limit, size, color and one extra feature.', note: '표는 만들지 않습니다. 대본에 나온 조건에 맞춰 직접 만들어 주세요.' },
  { value: '짧은응답', speakers: 2, fixedSpeakers: true, fixedWords: true, words: 50, turns: 4, guide: REPLY_GUIDE, note: '마지막 말에 대한 응답은 대본에 넣지 않습니다.' },
  { value: '긴응답', speakers: 2, fixedSpeakers: true, words: 110, turns: 8, guide: REPLY_GUIDE, note: '마지막 말에 대한 응답은 대본에 넣지 않습니다.' },
  { value: '상황', speakers: 1, fixedSpeakers: true, fixedForm: '담화문(상황 설명)', words: 150, themes: ['학교 활동', '교우 관계', '여가 선용', '대인 관계', '가정 일상', '인성', '안전'], guide: 'A narrator describes, in the third person and the present tense, a situation between two people named {A} and {B}. Say who they are and what they are doing. Then {A} notices a problem that {B} has or causes, and wants to tell {B} something helpful. Use "{A}", "{B}", "he" and "she". Never use "I", "we" or "you". Do not write what {A} says and do not use quotation marks.' },
  { value: '복합(주제+언급안됨)', speakers: 1, words: 200, guide: 'Explain ONE topic and give exactly four different examples of it, each with one sentence of detail.', altGuide: 'The speakers talk about ONE topic and mention exactly four different examples of it, each with some detail.' },
  { ib: true, value: '심정·의도 파악', speakers: 2, words: 110, guide: 'One speaker has a clear feeling because of something that happened. Show it through what they say, without naming the feeling directly.', altGuide: 'The speaker has a clear feeling because of something that happened. Show it through what they say, without naming the feeling directly.' },
  { ib: true, value: '논리적 관계 파악', speakers: 1, words: 150, guide: 'Explain a cause and its results, or the steps of a process in order, with clear linking words.', altGuide: 'One speaker explains a cause and its results, or the steps of a process in order, with clear linking words, and the other asks questions.' },
  { ib: true, value: '함축적 의미 추론', speakers: 2, words: 110, guide: 'One speaker uses ONE short expression whose real meaning can only be understood from the situation. Do not explain the expression.', altGuide: 'The speaker uses ONE short expression whose real meaning can only be understood from the situation. Do not explain the expression.' },
  { ib: true, value: '핵심 내용 요약', speakers: 1, words: 150, guide: 'Present ONE main idea with two or three supporting points that are easy to note down.', altGuide: 'One speaker explains ONE main idea with two or three supporting points that are easy to note down, and the other asks questions.' },
  { ib: true, value: '정보 조직', speakers: 1, words: 150, guide: 'Give information that can be sorted into a table or steps, such as three options or stages with a time and a place for each.', altGuide: 'The speakers go through information that can be sorted into a table or steps, such as three options or stages with a time and a place for each.' },
];

const IB_GROUP = '그 밖의 유형';
export const QUESTION_KINDS: QuestionKind[] = KIND_RULES.map(({ ib, ...rule }) => {
  const meta = (ib ? IB_SKILLS : STD_SKILLS).find((s) => s.value === rule.value);
  return { ...rule, label: meta?.label ?? rule.value, group: meta?.csatCategory ?? IB_GROUP };
});
export const QUESTION_GROUPS = ['대의 파악', '세부 정보', '간접 말하기', '복합 이해', IB_GROUP];

/** AI에게 맡길 대본 하나의 주문서 */
export interface ScriptPlan {
  /** 문항 유형. 빈 값이면 유형을 정하지 않음 */
  kind: string;
  speakers: Speakers;
  textType: string;
  /** 큰 소재 · 세부 소재. 빈 값이면 AI가 고름 */
  theme: string;
  subtheme: string;
  /** 직접 적은 상황 (선택) */
  detail: string;
  words: number;
}

export const EMPTY_PLAN: ScriptPlan = { kind: '', speakers: 2, textType: '대화문', theme: '', subtheme: '', detail: '', words: 110 };

export const LENGTHS = [
  { words: 50, label: '아주 짧게', hint: '약 20초' },
  { words: 80, label: '짧게', hint: '약 30초' },
  { words: 110, label: '보통', hint: '약 45초' },
  { words: 150, label: '길게', hint: '약 1분' },
  { words: 200, label: '아주 길게', hint: '약 1분 20초' },
];

export const findForm = (id: string) => SPEECH_FORMS.find((f) => f.id === id);
export const findKind = (value: string) => QUESTION_KINDS.find((k) => k.value === value);
export const formsFor = (speakers: Speakers) => SPEECH_FORMS.filter((f) => f.speakers === speakers && !f.hidden);

/** 화자 수를 바꾸면 담화 종류도 그 화자 수에 맞는 것으로 맞춥니다. */
export const withSpeakers = (plan: ScriptPlan, speakers: Speakers): ScriptPlan => ({
  ...plan,
  speakers,
  textType: formsFor(speakers).some((f) => f.id === plan.textType) ? plan.textType : formsFor(speakers)[0].id,
});

/** 문항 유형을 고르면 그 유형에 맞는 화자 수와 길이를 채웁니다. */
export const withKind = (plan: ScriptPlan, value: string): ScriptPlan => {
  const kind = findKind(value);
  // 유형이 정해 둔 형식(상황 설명 등)은 유형을 바꾸면 풀어 줍니다.
  const base = withSpeakers(plan, kind?.speakers ?? plan.speakers);
  if (!kind) return { ...base, kind: '', words: findKind(plan.kind)?.fixedWords ? 110 : plan.words };
  return { ...base, kind: value, words: kind.words, textType: kind.fixedForm ?? kind.form ?? base.textType };
};

const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

/** 고른 유형과 화자 수에 맞는 대본 지침 */
export function guideOf(plan: ScriptPlan): { questionGuide?: string; turns?: number; situation?: [string, string] } {
  const kind = findKind(plan.kind);
  if (!kind) return {};
  // 작은 모델은 숫자를 스스로 정하면 계산이 안 맞거나 빠뜨리므로, 가격·수량·등장인물은 여기서 정해 줍니다.
  const [p1, p2] = pick([[20, 5], [30, 10], [15, 10], [40, 20], [25, 10], [50, 10]]);
  const [A, B] = pick([['Amy', 'Tom'], ['Brian', 'Kate'], ['Lisa', 'Kevin'], ['David', 'Emma']]);
  const fill: Record<string, string> = {
    p1: String(p1),
    p2: String(p2),
    q1: pick(['one', 'two', 'three']),
    q2: pick(['two', 'three', 'four']),
    off: pick(['a 10% discount coupon', 'a $5 discount coupon', 'a 20% student discount']),
    A,
    B,
  };
  const guide = plan.speakers === kind.speakers ? kind.guide : kind.altGuide ?? kind.guide;
  return {
    questionGuide: guide.replace(/\{(\w+)\}/g, (all, key: string) => fill[key] ?? all),
    turns: kind.turns,
    situation: kind.value === '상황' ? [A, B] : undefined,
  };
}

/**
 * 주문서의 소재를 AI에게 줄 문장으로 바꿉니다.
 * 직접 적은 상황이 없으면 세부 소재를 하나 골라, 같은 큰 소재를 여러 번 골라도 내용이 겹치지 않게 합니다.
 * used에는 이미 쓴 세부 소재가 쌓입니다.
 */
export function topicPromptOf(plan: ScriptPlan, used: Set<string>): string {
  const detail = plan.detail.trim();
  if (!plan.theme && detail) return `구체적 상황/주제: ${detail}`;
  let pool = TOPICS.flatMap((t) => t.subtopics.map((s) => ({ theme: t.value, ...s }))).filter(
    (s) => (!plan.theme || s.theme === plan.theme) && (!plan.subtheme || s.value === plan.subtheme)
  );
  const suited = plan.theme ? undefined : findKind(plan.kind)?.themes;
  if (suited) pool = pool.filter((s) => suited.includes(s.value));
  const fresh = pool.filter((s) => !used.has(`${s.theme}/${s.value}`));
  const chosen = pick(fresh.length > 0 ? fresh : pool);
  if (!chosen) return detail ? `구체적 상황/주제: ${detail}` : '';
  used.add(`${chosen.theme}/${chosen.value}`);
  const area = `소재: ${chosen.theme} - ${chosen.value} (${chosen.description})`;
  return detail ? `${area}. 구체적 상황: ${detail}` : `${area}. Choose ONE specific, realistic situation within this area.`;
}
