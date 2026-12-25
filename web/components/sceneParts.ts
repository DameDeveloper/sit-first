import { BufferAttribute, BufferGeometry, Group, Mesh, Object3D, Vector3 } from 'three';
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js';

/** 여기서 만든 형상만 비운다. 받은 모형의 형상은 캐시에 남아 다시 쓰인다. */
export function disposeOwn(root: Object3D) {
  root.traverse((node) => {
    if (node instanceof Mesh && node.geometry.userData.own) node.geometry.dispose();
  });
}

type Bend = (point: Vector3, normal?: Vector3) => void;

const HINGE = { x: -0.02, y: 0.22, angle: 0.62, length: 0.4 };
const UP = new Vector3(0, 0, 1);

/** 머리 쪽(-X)을 둥글게 들어 올린다. */
export const raise: Bend = (point, normal) => {
  const { x, y, angle, length } = HINGE;
  const along = x - point.x;
  if (along <= 0) return;
  const turn = (angle * Math.min(along, length)) / length;
  const radius = length / angle;
  const beyond = Math.max(0, along - length);
  const height = point.y - y;
  point.x = x - radius * Math.sin(turn) - beyond * Math.cos(turn) + height * Math.sin(turn);
  point.y = y + radius * (1 - Math.cos(turn)) + beyond * Math.sin(turn) + height * Math.cos(turn);
  normal?.applyAxisAngle(UP, -turn);
};

// 삼각형이 크면 휜 자리에서 겉면 사이로 속이 비친다. 먼저 잘게 나눈다.
const finer = new TessellateModifier(0.05, 6);

/** 압축된 정수 좌표를 실수로 풀고 놓인 자리까지 반영한다. 옮기거나 나누려면 실제 길이가 필요하다. */
function plain(mesh: Mesh): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setIndex(mesh.geometry.index);
  for (const name of ['position', 'normal', 'uv']) {
    const from = mesh.geometry.getAttribute(name);
    if (!from) continue;
    const size = from.itemSize;
    const values = new Float32Array(from.count * size);
    for (let i = 0; i < from.count; i++) for (let j = 0; j < size; j++) values[i * size + j] = from.getComponent(i, j);
    geometry.setAttribute(name, new BufferAttribute(values, size));
  }
  return geometry.applyMatrix4(mesh.matrixWorld);
}

/** 머리 쪽을 들어 올린 새 매트리스 모형을 만든다. 침대틀은 그대로 둔다. */
export function raiseBed(source: Group): Group {
  const root = new Group();
  source.updateWorldMatrix(true, true);
  source.traverseVisible((node: Object3D) => {
    if (!(node instanceof Mesh)) return;
    // 재질이 여럿인 부품은 이름이 부모에 있다.
    const name = `${node.parent?.name} ${node.name}`;
    const frame = /bed_(frame|legs)/.test(name);
    // 속을 막는 면은 겉에서 안 보이고, 휘면 겉면을 뚫고 나오므로 뺀다.
    if (node.material.name === 'inner') return;
    let geometry = plain(node);
    if (/mattress_body|piping|top_/.test(name) && !/thread|zip/.test(node.material.name)) geometry = finer.modify(geometry);
    const { position, normal } = geometry.attributes as Record<string, BufferAttribute>;
    const point = new Vector3();
    const facing = new Vector3();
    for (let i = 0; !frame && i < position!.count; i++) {
      raise(point.fromBufferAttribute(position!, i), facing.fromBufferAttribute(normal!, i));
      position!.setXYZ(i, point.x, point.y, point.z);
      normal!.setXYZ(i, facing.x, facing.y, facing.z);
    }
    geometry.computeBoundingSphere();
    geometry.userData.own = true;
    root.add(new Mesh(geometry, node.material));
  });
  return root;
}
