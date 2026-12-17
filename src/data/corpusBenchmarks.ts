/**
 * 전국 시도교육청 중1~중3(507문항) · 고1~고3(730문항) 총 1,237문항 실증 코퍼스 벤치마크
 * - 출제 엔진(geminiService), 슬롯 기획 엔진(slotPlanner), 검토 엔진(itemValidator)이
 *   추측값이 아닌 실제 기출 통계(단어 수·문장 길이 P90/P95·대화 턴 수·구어 축약률·검증 어휘)를
 *   공통 기준으로 참조하도록 자동 산출된 모듈입니다.
 */
import { SchoolLevel } from '../types/assessment';

export type GradeBenchmarkKey = '중1' | '중2' | '중3' | '고1' | '고2' | '고3';

export interface GradeCorpusProfile {
  key: GradeBenchmarkKey;
  schoolLevel: SchoolLevel;
  grade: string;
  sampleCount: number;
  recommendedWordCount: number;
  wordCountMean: number;
  wordCountP25: number;
  wordCountP75: number;
  wordCountP90: number;
  avgSentenceMean: number;
  avgSentenceP90: number;
  maxSentenceMedian: number;
  maxSentenceP90: number;
  maxSentenceP95: number;
  dialogueTurnsMin: number;
  dialogueTurnsMedian: number;
  dialogueTurnsMax: number;
  dialogueContractionPct: number;
  topSkills: string[];
}

export const GRADE_CORPUS_PROFILES: Record<GradeBenchmarkKey, GradeCorpusProfile> = {
  "중1": {
    "key": "중1",
    "schoolLevel": "중",
    "grade": "1학년",
    "sampleCount": 165,
    "recommendedWordCount": 50,
    "wordCountMean": 48.9,
    "wordCountP25": 46,
    "wordCountP75": 52,
    "wordCountP90": 54,
    "avgSentenceMean": 4.9,
    "avgSentenceP90": 6.1,
    "maxSentenceMedian": 9,
    "maxSentenceP90": 12,
    "maxSentenceP95": 13,
    "dialogueTurnsMin": 6,
    "dialogueTurnsMedian": 6,
    "dialogueTurnsMax": 7,
    "dialogueContractionPct": 97,
    "topSkills": [
      "세부 정보 파악",
      "할일",
      "짧은응답",
      "목적",
      "언급안됨",
      "심정·의도 파악",
      "요지",
      "이유",
      "긴응답",
      "내용일치"
    ]
  },
  "중2": {
    "key": "중2",
    "schoolLevel": "중",
    "grade": "2학년",
    "sampleCount": 172,
    "recommendedWordCount": 60,
    "wordCountMean": 61.6,
    "wordCountP25": 59,
    "wordCountP75": 65,
    "wordCountP90": 67,
    "avgSentenceMean": 5.4,
    "avgSentenceP90": 6.9,
    "maxSentenceMedian": 11,
    "maxSentenceP90": 14,
    "maxSentenceP95": 15,
    "dialogueTurnsMin": 7,
    "dialogueTurnsMedian": 7,
    "dialogueTurnsMax": 8,
    "dialogueContractionPct": 97,
    "topSkills": [
      "세부 정보 파악",
      "할일",
      "목적",
      "긴응답",
      "언급안됨",
      "이유",
      "심정·의도 파악",
      "내용일치",
      "숫자",
      "짧은응답"
    ]
  },
  "중3": {
    "key": "중3",
    "schoolLevel": "중",
    "grade": "3학년",
    "sampleCount": 170,
    "recommendedWordCount": 80,
    "wordCountMean": 78.8,
    "wordCountP25": 72,
    "wordCountP75": 85,
    "wordCountP90": 92,
    "avgSentenceMean": 6.4,
    "avgSentenceP90": 10.5,
    "maxSentenceMedian": 13,
    "maxSentenceP90": 17,
    "maxSentenceP95": 19,
    "dialogueTurnsMin": 7,
    "dialogueTurnsMedian": 8,
    "dialogueTurnsMax": 10,
    "dialogueContractionPct": 100,
    "topSkills": [
      "할일",
      "긴응답",
      "언급안됨",
      "목적",
      "세부 정보 파악",
      "심정·의도 파악",
      "도표",
      "숫자",
      "상황",
      "요지",
      "짧은응답",
      "이유"
    ]
  },
  "고1": {
    "key": "고1",
    "schoolLevel": "고",
    "grade": "1학년",
    "sampleCount": 234,
    "recommendedWordCount": 95,
    "wordCountMean": 93.2,
    "wordCountP25": 83,
    "wordCountP75": 101,
    "wordCountP90": 109,
    "avgSentenceMean": 6.7,
    "avgSentenceP90": 9.6,
    "maxSentenceMedian": 15,
    "maxSentenceP90": 19,
    "maxSentenceP95": 21,
    "dialogueTurnsMin": 8,
    "dialogueTurnsMedian": 9,
    "dialogueTurnsMax": 10,
    "dialogueContractionPct": 99,
    "topSkills": [
      "긴응답",
      "요지",
      "세부 정보 파악",
      "할일",
      "이유",
      "목적",
      "의견",
      "숫자",
      "도표",
      "언급안됨",
      "내용일치",
      "상황"
    ]
  },
  "고2": {
    "key": "고2",
    "schoolLevel": "고",
    "grade": "2학년",
    "sampleCount": 249,
    "recommendedWordCount": 105,
    "wordCountMean": 105.6,
    "wordCountP25": 98,
    "wordCountP75": 124,
    "wordCountP90": 137,
    "avgSentenceMean": 7.9,
    "avgSentenceP90": 12.4,
    "maxSentenceMedian": 16,
    "maxSentenceP90": 22,
    "maxSentenceP95": 24,
    "dialogueTurnsMin": 4,
    "dialogueTurnsMedian": 10,
    "dialogueTurnsMax": 12,
    "dialogueContractionPct": 97,
    "topSkills": [
      "짧은응답",
      "의견",
      "긴응답",
      "복합(주제+언급안됨)",
      "세부 정보 파악",
      "요지",
      "목적",
      "할일",
      "이유",
      "숫자",
      "언급안됨",
      "내용일치"
    ]
  },
  "고3": {
    "key": "고3",
    "schoolLevel": "고",
    "grade": "3학년",
    "sampleCount": 247,
    "recommendedWordCount": 110,
    "wordCountMean": 109.3,
    "wordCountP25": 98,
    "wordCountP75": 132,
    "wordCountP90": 145,
    "avgSentenceMean": 8.1,
    "avgSentenceP90": 12.7,
    "maxSentenceMedian": 16,
    "maxSentenceP90": 23,
    "maxSentenceP95": 24,
    "dialogueTurnsMin": 4,
    "dialogueTurnsMedian": 10,
    "dialogueTurnsMax": 12,
    "dialogueContractionPct": 98,
    "topSkills": [
      "짧은응답",
      "의견",
      "긴응답",
      "복합(주제+언급안됨)",
      "요지",
      "목적",
      "세부 정보 파악",
      "할일",
      "이유",
      "숫자",
      "언급안됨",
      "내용일치"
    ]
  }
};

export function getGradeCorpusProfile(
  schoolLevel: SchoolLevel,
  grade?: string
): GradeCorpusProfile {
  const m = (grade || '').match(/([123])/);
  const gNum = m ? m[1] : schoolLevel === '중' ? '2' : '1';
  const key = `${schoolLevel}${gNum}` as GradeBenchmarkKey;
  return GRADE_CORPUS_PROFILES[key] || GRADE_CORPUS_PROFILES['고1'];
}

export function parseGradeKeyFromLabel(
  gradeSubject?: string,
  vocabLevelId?: string
): GradeBenchmarkKey {
  const s = gradeSubject || '';
  const isMid =
    /중학교|중\s*[123]/.test(s) ||
    (!/고등학교|고\s*[123]|공통영어|영어Ⅰ|영어Ⅱ|심화|직무/.test(s) &&
      vocabLevelId === 'mid_basic');
  const m = s.match(/([123])\s*학년|중\s*([123])|고\s*([123])/);
  const num = m ? (m[1] || m[2] || m[3]) : null;
  if (isMid) {
    return (`중${num || '2'}`) as GradeBenchmarkKey;
  }
  if (num) return (`고${num}`) as GradeBenchmarkKey;
  if (vocabLevelId === 'high3_advanced') return '고3';
  if (vocabLevelId === 'high2_general') return '고2';
  return '고1';
}

// 중학교 시도교육청 507문항 코퍼스에서 2회 이상 실제 출제된 8글자+ 검증 어휘
export const MID_CORPUS_VERIFIED_WORDS: ReadonlySet<string> = new Set(["absolutely", "accepted", "activities", "activity", "actually", "afternoon", "airplane", "amusement", "anderson", "announce", "announced", "announcement", "annoying", "anything", "attention", "audition", "auditions", "australia", "available", "backpack", "badminton", "baseball", "basketball", "bathroom", "batteries", "beautiful", "beginners", "birthday", "blankets", "blueberries", "blueberry", "bookstore", "borrowed", "breakfast", "bringing", "building", "cafeteria", "cardigans", "carefully", "cellphone", "certainly", "changing", "cheering", "chemicals", "children", "chocolate", "christine", "classmate", "classmates", "classroom", "cleaning", "climbing", "comfortable", "community", "competition", "computer", "conditioner", "consider", "convenient", "countries", "customer", "customers", "dangerous", "daughter", "december", "decorated", "definitely", "delicious", "delivery", "designed", "designer", "desserts", "developing", "difference", "different", "difficult", "director", "discount", "discover", "displaying", "dongjoon", "drinking", "earphones", "election", "electric", "elevator", "enjoying", "entrance", "environment", "everybody", "everyone", "everything", "excellent", "exchange", "exciting", "exercise", "exercising", "exhibition", "expensive", "experience", "experiment", "fantastic", "favorite", "festival", "finished", "finishes", "finishing", "foldable", "friendly", "furniture", "goldfish", "grandfather", "guidelines", "gyeongju", "hairstyle", "hamburger", "happened", "happening", "headache", "homeroom", "homework", "hospital", "important", "included", "information", "instruments", "interested", "interesting", "interests", "internet", "interview", "introduce", "invention", "inviting", "katherine", "keyboard", "laboratory", "learning", "librarian", "listened", "listeners", "magazine", "magazines", "marathon", "material", "medicine", "membership", "michelle", "milkshake", "mistakes", "mountain", "movements", "national", "necklace", "neighbor", "newspaper", "notebook", "november", "opposite", "orchestra", "ordering", "original", "painting", "paintings", "pancakes", "participate", "participation", "passport", "peaceful", "performance", "permission", "personal", "photographer", "photography", "pictures", "planning", "playground", "possible", "practice", "practiced", "practicing", "preparing", "presentation", "presents", "president", "probably", "problems", "professor", "programs", "promised", "purifier", "question", "questions", "recently", "recommend", "recommendations", "recycled", "refreshing", "refrigerator", "regularly", "remember", "reservation", "reserved", "restaurant", "restaurants", "robotics", "sandwich", "saturday", "schedule", "scientist", "searching", "september", "shopping", "situation", "sleeping", "slippers", "slippery", "smartphone", "something", "sometime", "sometimes", "somewhere", "spaghetti", "speaking", "standard", "standing", "starting", "stomachache", "straight", "strawberries", "strawberry", "students", "studying", "suggestions", "summarizing", "sunlight", "sunshine", "supermarket", "supposed", "surprise", "surprising", "swimming", "taekwondo", "teachers", "teenagers", "terminal", "terrible", "textbook", "thinking", "thursday", "timetable", "together", "tomatoes", "tomorrow", "tourists", "traditional", "training", "umbrella", "understand", "understanding", "university", "upcoming", "uploaded", "vacation", "vegetables", "violinist", "visiting", "volunteer", "watching", "waterpark", "wednesday", "weekends", "wireless", "wonderful", "workshop", "yesterday", "yourself"]);

// 고등학교 시도교육청 730문항 코퍼스에서 2회 이상 실제 출제된 추가 8글자+ 검증 어휘
export const HIGH_CORPUS_VERIFIED_WORDS: ReadonlySet<string> = new Set(["abandoned", "abilities", "abundant", "accessible", "accident", "accidentally", "according", "actively", "addition", "additional", "additionally", "admission", "admissions", "adopting", "advantages", "adventure", "advertising", "affected", "affection", "affordable", "aircraft", "allergic", "allergies", "allowance", "allowing", "alternative", "although", "aluminium", "anniversary", "announcements", "answering", "apartment", "apartments", "apologize", "appeared", "appetite", "applicants", "application", "appointment", "appreciate", "approach", "approaching", "appropriate", "architecture", "argument", "armchair", "arranged", "arrangement", "articles", "artistic", "artworks", "assemble", "assignment", "asteroids", "astronauts", "atmosphere", "attaching", "attending", "attractions", "attracts", "audience", "auditorium", "aviation", "avoiding", "background", "backwards", "backyard", "bacteria", "barbecue", "barefoot", "basement", "becoming", "beginner", "beginning", "behavior", "behaviors", "believes", "belongings", "beneficial", "benefits", "beverages", "bloomingdale", "bluetooth", "boarding", "bookcase", "boutique", "bracelet", "brainers", "breaking", "breathtaking", "brightness", "broadcasting", "brochure", "brochures", "buildings", "bulletin", "business", "businesses", "caffeine", "campaign", "canceled", "candidate", "candidates", "capacity", "carbohydrates", "carpenters", "carrying", "catching", "celebrate", "centuries", "ceremony", "challenge", "challenged", "challenging", "championship", "channels", "character", "charging", "charities", "chatting", "checking", "checklist", "chemical", "chemistry", "childhood", "chocolates", "choosing", "citizens", "classical", "cleaners", "clothing", "collaborative", "colleagues", "collected", "colorful", "combination", "comments", "commercial", "commonly", "communicate", "communication", "companies", "compared", "complains", "complaint", "complete", "completely", "complicated", "computers", "concentrate", "concentrating", "concentration", "concerned", "concerns", "condition", "conditions", "conference", "confidence", "conflicts", "confused", "congratulations", "connected", "connection", "considered", "considering", "constant", "constantly", "construction", "consumer", "consumers", "consuming", "consumption", "container", "contains", "continue", "contribute", "controlling", "convenience", "conveniently", "convention", "conversation", "cooperate", "cooperation", "correctly", "cosmetics", "costumes", "crashing", "creative", "creativity", "creatures", "critical", "cucumbers", "cultures", "curiosity", "currently", "curtains", "damaging", "deadline", "deciding", "decision", "decisions", "decorate", "decorations", "decorative", "delighted", "delivered", "department", "depending", "depressed", "describe", "describing", "deserves", "detailed", "detectors", "developed", "development", "difficulty", "digestion", "dinosaur", "dinosaurs", "direction", "directly", "disadvantages", "disappointed", "disappointing", "discomfort", "discouraged", "discovered", "discussed", "dishwasher", "displayed", "disposable", "disposal", "distance", "documentary", "documents", "donating", "donation", "download", "downloaded", "downtown", "dragonflies", "drawings", "dwelling", "economics", "education", "educational", "effective", "effectively", "efficiently", "eggplants", "electrical", "electricity", "electronics", "elementary", "elephants", "emergency", "emotions", "emphasize", "employee", "employees", "encourage", "encourages", "encouraging", "endangered", "energetic", "energies", "engineering", "enhanced", "enjoyable", "entering", "environmental", "environments", "equality", "equipment", "escalator", "especially", "essential", "evenings", "everyday", "everywhere", "examples", "excessive", "excitement", "exercises", "exhausted", "expected", "expenses", "experiences", "experiencing", "experiments", "explained", "explaining", "explains", "exploration", "explored", "exploring", "expressions", "extinguisher", "extinguishers", "extraordinary", "extremely", "eyeglasses", "eyesight", "facilities", "factories", "familiar", "families", "fascinating", "fashioned", "feasting", "features", "feedback", "feelings", "festivals", "financial", "flammable", "flavored", "flexibility", "flexible", "focusing", "following", "forecast", "fortunately", "freezing", "frequently", "freshmen", "friendship", "frustrated", "frustrating", "function", "gardening", "gasoline", "generate", "generations", "geothermal", "government", "graduate", "graduation", "grandmother", "grateful", "greendale", "greenville", "guidebook", "halloween", "hamburgers", "hamilton", "handling", "handmade", "harmonica", "headlamp", "headphones", "healthier", "heavenly", "heritage", "historical", "holidays", "honestly", "hopefully", "hormones", "hydropower", "identifying", "immediately", "importance", "impressive", "improved", "improving", "incident", "includes", "including", "inconvenience", "inconvenient", "increase", "increases", "increasing", "incredibly", "individual", "individuals", "ingredients", "initially", "innovative", "inspired", "inspiring", "instance", "instantly", "institute", "instructions", "instrument", "insurance", "interest", "interestingly", "interior", "intermediate", "internal", "international", "internship", "introduction", "invented", "inventions", "involved", "japanese", "jegichagi", "jellyfish", "jennifer", "kilograms", "kilometers", "kindergarten", "kingston", "knowledge", "ladybugs", "language", "laughing", "lavender", "lifelong", "lifestyle", "lighting", "lightweight", "limitations", "listening", "location", "locations", "lunchtime", "machines", "magnesium", "magnetic", "magnificent", "maintain", "maintaining", "maintenance", "marketing", "mastered", "materials", "mattress", "meaningful", "medications", "megabytes", "melodies", "memorable", "memories", "memorize", "memorized", "mentioned", "messages", "michelangelo", "microphone", "microplastics", "microwave", "milliampere", "minerals", "misunderstanding", "moderate", "moisture", "monitors", "moreover", "mosquitoes", "mountains", "movement", "musicals", "musicians", "mysteries", "nationwide", "naturally", "navigation", "necessarily", "necessary", "negative", "neighborhood", "neighborhoods", "normally", "northern", "nowadays", "nutrients", "nutritious", "oakville", "offering", "official", "officials", "operating", "operators", "opinions", "opportunities", "opportunity", "organize", "organized", "organizer", "organizing", "originally", "ourselves", "outdoors", "outstanding", "overcome", "oversleep", "paradise", "parkinson", "participant", "participants", "participating", "particles", "particular", "patients", "perfectly", "performances", "performed", "performing", "personally", "perspective", "perspectives", "pharmacy", "phenomenon", "philippines", "physical", "physically", "platforms", "playgrounds", "pleasure", "poisonous", "polaroid", "pollination", "pollution", "popsicle", "portable", "positioning", "positive", "positively", "postcards", "potatoes", "practical", "precious", "preference", "preferences", "preparation", "preparations", "prepared", "preserve", "preserving", "pressure", "preventing", "prevents", "previous", "principal", "principles", "printers", "printing", "products", "professional", "programming", "progress", "projects", "promotion", "promotional", "pronunciation", "properly", "property", "proposal", "protected", "protecting", "protection", "protective", "protects", "provided", "provides", "providing", "psychology", "publishing", "purchase", "purchases", "purchasing", "qualified", "quitting", "radishes", "rainwater", "reaction", "realized", "realizes", "reasonable", "received", "receiver", "receiving", "reception", "recharge", "recognition", "recommendation", "recommended", "recycling", "refreshed", "regarding", "register", "registered", "registration", "relaxing", "released", "reliable", "religious", "remodeled", "remodeling", "renovated", "renovating", "repaired", "represent", "representative", "representing", "reputation", "required", "research", "resident", "residential", "residents", "resistant", "responding", "responsibilities", "responsibility", "responsible", "retirement", "returned", "returning", "reusable", "revealed", "rewarded", "richards", "richmond", "riverside", "robinson", "samantha", "sandwiches", "sanitizer", "satisfied", "scheduled", "scholarship", "schwartz", "scientific", "scientists", "seagulls", "secondhand", "security", "selected", "semester", "separate", "separately", "shoeboxes", "shooting", "shortened", "shoulders", "showcase", "signature", "significantly", "silently", "simulation", "situations", "skipping", "slightly", "smartphones", "smartwatch", "smoothly", "sneakers", "socialization", "solution", "somebody", "somewhat", "southeast", "souvenir", "speakers", "specific", "speeches", "spending", "spreading", "springwood", "stainless", "starring", "starving", "stimulates", "stomachaches", "storyline", "strategically", "streamed", "streaming", "strength", "stressed", "stretching", "strongly", "struggled", "struggling", "submitted", "subscribe", "substances", "substitute", "subtitles", "successful", "suddenly", "suffered", "suggested", "suggestion", "suitable", "suitcase", "sunglasses", "sunnyvale", "supplies", "supporting", "surprised", "surrounding", "survival", "sweatshirt", "symbolize", "symbolizes", "symbolizing", "symptoms", "syndrome", "teaching", "teammates", "techniques", "technologies", "technology", "temperature", "temperatures", "terribly", "thailand", "themselves", "therefore", "thompson", "thoughtful", "thoughts", "thousand", "thousands", "threatened", "thrilled", "throughout", "thursdays", "touching", "trackers", "trainers", "transfer", "transportation", "traveling", "treatment", "triangle", "tuesdays", "tumblers", "turbines", "typically", "umbrellas", "unbelievable", "uncomfortable", "uncommon", "understands", "understood", "underwater", "unexpected", "unfamiliar", "unforgettable", "unfortunate", "unfortunately", "unpleasant", "upcycling", "upgrades", "upgrading", "uploading", "urbanvale", "valuable", "varieties", "vegetarian", "vehicles", "visitors", "vitamins", "vocabulary", "volunteering", "volunteers", "watering", "watermelons", "webtoonist", "whenever", "wildlife", "williams", "wondering", "woodworking", "worrying"]);
