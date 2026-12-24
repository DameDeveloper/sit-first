export type ItemKey = 'chair' | 'mattress';
export type StepKind = 'gear' | 'posture' | 'move' | 'check' | 'duration';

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
  questions: { slug: string; text: string; url: string }[];
  steps: TestStep[];
}

export interface StepsFile {
  weekFrom: string;
  weekTo: string;
  contrast: TryCount;
  items: TestItem[];
}

/** 2 = 좋다, 1 = 애매하다, 0 = 불편하다 */
export type Answer = 0 | 1 | 2;
export type Answers = Record<string, Answer>;

export interface Trial {
  name: string;
  answers: Answers;
  /** 고치기 전의 답. 고치고 다시 답한 곳만 들어 있다. */
  before?: Answers;
}
