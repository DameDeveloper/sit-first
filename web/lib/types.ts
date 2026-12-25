export type ItemKey = 'chair' | 'mattress';
export type StepKind = 'gear' | 'posture' | 'move' | 'check' | 'part' | 'duration';

export interface StepSource {
  questionSlug: string;
  weekStart: string;
  url: string;
  excerpt: string;
}

export interface TestStep {
  id: string;
  kind: StepKind;
  minMinutes: number | null;
  maxMinutes: number | null;
  answerCount: number;
  answerTotal: number;
  sources: StepSource[];
  /** 맞지 않을 때 고치는 법. 근거 답변이 모자라면 없다. */
  fix: { answerCount: number; sources: StepSource[] } | null;
}

export interface TryCount {
  key: string;
  name: string;
  tried: number;
  total: number;
}

export interface TestItem extends TryCount {
  key: ItemKey;
  steps: TestStep[];
  /** 일부 모델에만 있는 부분을 묻는 단계 가운데 답변에서 근거를 찾은 것 */
  parts: TestStep[];
}

/** AI에게 물은 말 하나와 그 답변을 센 결과 */
export interface AskedQuestion {
  slug: string;
  text: string;
  /** GenRank 질문 페이지 */
  url: string;
  item: ItemKey | 'laptop';
  itemName: string;
  tried: number;
  total: number;
  weeks: { weekStart: string; tried: number; total: number }[];
  steps: (Pick<TestStep, 'id' | 'minMinutes' | 'maxMinutes' | 'answerCount'> & { source: StepSource })[];
  /** 해 보라고만 하고 무엇을 확인할지는 말하지 않은 질문에 보여 줄 문장 */
  tryExcerpt: StepSource | null;
}

export interface StepsFile {
  weekFrom: string;
  weekTo: string;
  contrast: TryCount;
  items: TestItem[];
  questions: AskedQuestion[];
}

/** 매일 새 측정 주를 확인하는 작업이 남기는 상태(public/refresh.json) */
export interface RefreshStatus {
  checkedAt: string;
  /** current = 최신, held = 새 주의 답변이 평소와 달라 사람이 확인하는 중, failed = 답변을 받지 못함 */
  result: 'current' | 'held' | 'failed';
  /** 지금 배포된 화면이 쓰는 주 */
  weekStart: string;
  /** 나왔지만 아직 담지 않은 주 */
  nextWeek: string | null;
}

/** 2 = 좋다, 1 = 애매하다, 0 = 불편하다 */
export type Answer = 0 | 1 | 2;
export type Answers = Record<string, Answer>;

/** 답이 없는 까닭. absent = 그 기능이 없다, untested = 못 해 봤거나 모르겠다 */
export type Skip = 'absent' | 'untested';
export type Skips = Record<string, Skip>;

/** 의자나 매트리스의 종류와, 거기 달린 부분 */
export interface Shape {
  type: string;
  parts: string[];
}

export interface Trial {
  name: string;
  /** 종류를 고르기 전에 남긴 기록에는 없다. */
  shape?: Shape;
  answers: Answers;
  /** 고치기 전의 답. 고치고 다시 답한 곳만 들어 있다. */
  before?: Answers;
  /** 답 대신 남긴 까닭. 이 칸이 없던 때의 기록도 그대로 읽는다. */
  skipped?: Skips;
}
