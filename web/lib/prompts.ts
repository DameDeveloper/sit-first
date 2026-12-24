import type { ChairPart } from '@/components/chair/parts';
import type { ItemKey } from './types';

export interface Point {
  x: number;
  y: number;
}

/** 맞지 않는 곳을 고치는 문구. 근거 답변은 steps.json의 fix에 있다. */
export interface FixPrompt {
  action: string;
  fit: string;
  /** 고치지 못했거나 고쳐도 불편할 때 매장에서 찾을 것 */
  need: string;
  /** 그림에서 움직이는 부품의 자리와 방향 */
  arrow: Point & { axis: 'x' | 'y' };
}

/** 화면에 띄울 문구의 틀. 어떤 단계가 나오는지는 steps.json이 정하고, 여기 문구는 그 단계를 묻는 말일 뿐이다. */
export interface Prompt {
  short: string;
  question: string;
  how: string;
  /** 답 버튼. 순서는 좋다, 애매하다, 불편하다. */
  labels: [string, string, string];
  /** 그림에서 몸이 닿는 자리 */
  points: Point[];
  /** 3D 의자에서 강조할 부위. 없으면 의자 전체를 보여 준다. */
  part?: ChairPart;
  fix?: FixPrompt;
}

export const PROMPTS: Record<string, Prompt> = {
  'chair.check.lumbar': {
    short: '허리받침',
    question: '허리받침이 허리에 닿나요?',
    how: '엉덩이를 끝까지 넣고 기대 보세요.',
    labels: ['잘 닿아요', '애매해요', '안 닿아요'],
    points: [{ x: 128, y: 164 }],
    part: 'lumbar',
    fix: {
      action: '허리받침 높이를 맞춰 보세요',
      fit: '허리에서 가장 움푹한 곳에 받침이 오면 맞는 자리예요.',
      need: '내 허리에 맞게 조절되는 허리받침',
      arrow: { x: 128, y: 164, axis: 'y' },
    },
  },
  'chair.check.knee-back': {
    short: '무릎 뒤',
    question: '무릎 뒤에 틈이 있나요?',
    how: '좌판 끝과 무릎 뒤 사이에 손가락을 넣어 보세요.',
    labels: ['틈이 있어요', '애매해요', '눌려요'],
    points: [{ x: 226, y: 214 }],
    part: 'seat',
    fix: {
      action: '좌판 깊이를 맞춰 보세요',
      fit: '등을 붙이고 앉아 무릎 뒤가 눌리지 않으면 맞는 깊이예요.',
      need: '무릎 뒤가 눌리지 않게 조절되는 좌판',
      arrow: { x: 204, y: 224, axis: 'x' },
    },
  },
  'chair.check.feet': {
    short: '발바닥',
    question: '발바닥이 바닥에 다 닿나요?',
    how: '지금 앉은 높이 그대로 봐 주세요.',
    labels: ['다 닿아요', '애매해요', '떠 있어요'],
    points: [{ x: 252, y: 284 }],
    part: 'column',
    fix: {
      action: '의자 높이나 발받침을 맞춰 보세요',
      fit: '발바닥이 바닥에 다 닿으면 맞는 높이예요. 더 낮출 수 없으면 발받침을 놓아도 됩니다.',
      need: '발이 닿을 만큼 낮은 높이',
      arrow: { x: 162, y: 252, axis: 'y' },
    },
  },
  'chair.check.armrest': {
    short: '팔걸이',
    question: '팔을 올려도 어깨가 편한가요?',
    how: '키보드를 치듯 팔걸이에 팔을 올려 보세요.',
    labels: ['편해요', '애매해요', '어깨가 들려요'],
    points: [{ x: 186, y: 158 }],
    part: 'arms',
    fix: {
      action: '팔걸이 높이를 맞춰 보세요',
      fit: '팔을 올렸을 때 어깨가 들리지 않으면 맞는 높이예요.',
      need: '어깨가 들리지 않게 조절되는 팔걸이',
      arrow: { x: 186, y: 170, axis: 'y' },
    },
  },
  'chair.duration.stay': {
    short: '오래 앉기',
    question: '{min}분 넘게 앉아도 편한가요?',
    how: '이미 그만큼 앉아 있었다면 바로 답해도 됩니다.',
    labels: ['편해요', '애매해요', '불편해요'],
    points: [{ x: 168, y: 206 }],
  },
  'mattress.posture.usual': {
    short: '평소 자세',
    question: '평소 자는 자세로 편한가요?',
    how: '걸터앉지 말고 집에서 자듯이 누워 보세요.',
    labels: ['편해요', '애매해요', '불편해요'],
    points: [{ x: 200, y: 190 }],
  },
  'mattress.move.turn-side': {
    short: '옆으로 눕기',
    question: '옆으로 누워도 편한가요?',
    how: '바로 누웠다가 옆으로 돌아누워 보세요.',
    labels: ['편해요', '애매해요', '불편해요'],
    points: [{ x: 124, y: 186 }],
  },
  'mattress.check.back-gap': {
    short: '허리',
    question: '허리가 고르게 받쳐지나요?',
    how: '허리 밑이 뜨는지, 푹 꺼지는지 느껴 보세요.',
    labels: ['받쳐져요', '애매해요', '뜨거나 꺼져요'],
    points: [{ x: 166, y: 202 }],
  },
  'mattress.check.pressure': {
    short: '어깨와 엉덩이',
    question: '어깨와 엉덩이가 편한가요?',
    how: '눌리거나 배기는 곳이 있는지 보세요.',
    labels: ['편해요', '애매해요', '눌려요'],
    points: [
      { x: 122, y: 204 },
      { x: 212, y: 206 },
    ],
  },
  'mattress.duration.stay': {
    short: '오래 눕기',
    question: '{min}분 넘게 누워도 편한가요?',
    how: '눈을 감고 그대로 있어 보세요.',
    labels: ['편해요', '애매해요', '불편해요'],
    points: [{ x: 200, y: 190 }],
  },
};

export interface ItemWords {
  /** 첫 테스트 대상 */
  mine: string;
  /** 매장에서 견줄 대상 */
  store: string;
  act: string;
  acted: string;
  placeholder: string;
}

export const WORDS: Record<ItemKey, ItemWords> = {
  chair: {
    mine: '지금 의자',
    store: '매장 의자',
    act: '앉아',
    acted: '앉아 봤어요',
    placeholder: '예: 매장 입구 검은 의자',
  },
  mattress: {
    mine: '집 매트리스',
    store: '매장 매트리스',
    act: '누워',
    acted: '누워 봤어요',
    placeholder: '예: 2층 중간 단단함',
  },
};
