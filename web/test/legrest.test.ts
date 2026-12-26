import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LEGREST_LINKS, legrestPose } from '../lib/legrest.ts';

/** 접힌 자리의 점 [앞, 위]가 open만큼 폈을 때 가는 곳 */
function moved(part: string, [f, z]: [number, number], open: number): [number, number] {
  const { from, to, turn } = legrestPose(part, open);
  const [x, y] = [f - from[0], z - from[1]];
  return [to[0] + Math.cos(turn) * x + Math.sin(turn) * y, to[1] - Math.sin(turn) * x + Math.cos(turn) * y];
}

test('리클라이너 발판을 펴는 동안 관절이 벌어지지 않는다', () => {
  // 받은 pivots.md의 접은 상태 관절 위치(m)
  const joints: [string, string, [number, number]][] = [
    ['legrest_arm', 'legrest_link_rear', [0.1809, 0.1828]],
    ['legrest_link_drive', 'legrest_link_rear', [0.1197, 0.1139]],
    ['legrest_arm', 'legrest_link_front', [0.1647, 0.0866]],
    ['legrest_link_rear', 'legrest', [0.247, 0.2572]],
    ['legrest_link_front', 'legrest', [0.247, 0.1676]],
  ];
  for (let open = 0; open <= 1; open += 0.05) {
    for (const [one, other, at] of joints) {
      const [p, q] = [moved(one, at, open), moved(other, at, open)];
      assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.0003, `${one}-${other} ${open}`);
    }
  }
});

test('접으면 원래 자리이고, 다 펴면 쿠션이 80도 눕는다', () => {
  for (const part of LEGREST_LINKS) assert.equal(legrestPose(part, 0).turn, 0);
  assert.ok(Math.abs((legrestPose('legrest', 1).turn * 180) / Math.PI + 80) < 0.5);
});
