/** 3D 의자에서 확인하는 부위. three.js 없이 쓸 수 있어 처음 받는 묶음에 들어가도 가볍다. */
export type ChairPart = 'lumbar' | 'seat' | 'column' | 'arms';

/** 'all'은 부위를 고르지 않고 의자 전체를 볼 때다. */
export type Focus = ChairPart | 'all';

/** 치수선에 붙는 이름 */
export const DIMENSIONS: Record<ChairPart, string> = {
  lumbar: '허리받침 높이',
  seat: '무릎 뒤 틈',
  column: '좌판 높이',
  arms: '팔걸이 높이',
};

export interface SceneView {
  focus: Focus;
  /** 고치는 법을 보는 중이면 그 부품이 움직인다. */
  fixing: boolean;
  /** 왼쪽 위에 이름이나 시간이 있으면 의자가 오른쪽으로 비켜선다. */
  aside: boolean;
}
