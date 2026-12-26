/**
 * 리클라이너 발판의 링크 다섯 개. 모형과 함께 받은 chair-pose.js의 legrestLinkage를 옮긴 것이다.
 * 링크 각도는 서로 비례하지 않아, 직접 보간하면 관절이 벌어진다.
 * 점은 옆에서 본 [앞, 위] 위치(m)다.
 */
type Joint = [number, number];

const FOLDED = -1.73711;
const OPENED = -0.409582;
/** 바닥 프레임에 고정된 관절 */
const A: Joint = [0.2017776, 0.3073836];
const B: Joint = [0.1077927, 0.2734209];

const angle = (p: Joint, q: Joint) => Math.atan2(q[1] - p[1], q[0] - p[0]);
const along = (p: Joint, turn: number, length: number): Joint => [p[0] + Math.cos(turn) * length, p[1] + Math.sin(turn) * length];

/** p에서 a, q에서 b만큼 떨어진 두 점 가운데 발판이 접히는 쪽 */
function meet(p: Joint, a: number, q: Joint, b: number): Joint {
  const [x, y] = [q[0] - p[0], q[1] - p[1]];
  const d = Math.hypot(x, y);
  const c = (a * a - b * b + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(a * a - c * c, 0));
  return [p[0] + (x * c + h * y) / d, p[1] + (y * c - h * x) / d];
}

/** 부품마다 양 끝 관절. open은 0(접힘)에서 1(펼침) */
function links(open: number): Record<string, [Joint, Joint]> {
  const turn = FOLDED + (OPENED - FOLDED) * open;
  const cross = along(A, turn, 0.126345);
  const front = along(A, turn, 0.2238565);
  const drive = meet(B, 0.1599416, cross, 0.0921089);
  const top = along(drive, angle(drive, cross), 0.1916912);
  const bottom = meet(front, 0.1154287, top, 0.0896587);
  return {
    legrest_arm: [A, cross],
    legrest_link_drive: [B, drive],
    legrest_link_rear: [drive, top],
    legrest_link_front: [front, bottom],
    legrest: [top, bottom],
  };
}

const REST = links(0);
export const LEGREST_LINKS = Object.keys(REST);

/** 접힌 자리의 관절 from을 to로 옮기고 그 점에서 X축으로 turn(rad)만큼 돌린다. */
export function legrestPose(part: string, open: number): { from: Joint; to: Joint; turn: number } {
  const [from, end] = REST[part]!;
  const [to, tip] = links(open)[part]!;
  return { from, to, turn: angle(from, end) - angle(to, tip) };
}
