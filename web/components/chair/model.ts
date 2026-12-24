/** 코드로 만든 사무용 의자. 바닥이 y=0, 앞이 +z, 단위는 약 10cm. */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  Shape,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ChairPart, Focus } from './parts';

/** 확인하지 않는 부위의 색. 확인할 부위만 의자의 색이 남는다. */
const NEUTRAL = new Color('#959da0');
const GRAPHITE = new Color('#33383b');
const ALUMINIUM = new Color('#d3d7da');
const WHEEL_RADIUS = 0.3;

export type Weights = Record<Focus, number>;

export interface Chair {
  root: Group;
  /** 가스 기둥 위쪽. 좌판 높이를 바꾸면 함께 움직인다. */
  upper: Group;
  seat: Group;
  lumbar: Group;
  arms: Group;
  /** 바퀴가 달린 발. 구를 때 방향을 튼다. */
  casters: Group[];
  paint: (weights: Weights) => void;
  dispose: () => void;
}

const backZ = (x: number, y: number) =>
  -2.45 + 0.075 * x * x + 0.42 * Math.exp(-(((y - 6.9) / 1.25) ** 2)) - 0.1 * (y - 6);

const BACK = { centre: 8.4, half: 2.85, width: 2.2 };

/** 등받이 테두리의 반폭. 위아래 끝에서 둥글게 좁아진다. */
function backHalfWidth(y: number): number {
  const t = Math.min(1, Math.abs((y - BACK.centre) / BACK.half));
  const waist = BACK.width - 0.16 * Math.exp(-(((y - 7.5) / 1.3) ** 2));
  return waist * (1 - t ** 5) ** 0.2;
}

function texture(size: number, draw: (context: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (context) draw(context);
  const map = new CanvasTexture(canvas);
  map.wrapS = RepeatWrapping;
  map.wrapT = RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

/** 직물의 결. 값이 고정된 잡음이라 새로 고쳐도 같은 무늬가 나온다. */
const weave = () =>
  texture(128, (context) => {
    let seed = 7;
    for (let x = 0; x < 128; x += 2) {
      for (let y = 0; y < 128; y += 2) {
        seed = (seed * 16807) % 2147483647;
        const tone = 90 + (seed % 140);
        context.fillStyle = `rgb(${tone},${tone},${tone})`;
        context.fillRect(x, y, 2, 2);
      }
    }
  });

/** 메시 등받이의 그물. 밝은 곳이 실이고 어두운 곳이 구멍이다. */
const netting = () =>
  texture(64, (context) => {
    context.fillStyle = '#5a5a5a';
    context.fillRect(0, 0, 64, 64);
    context.fillStyle = '#ffffff';
    for (const at of [0, 32]) {
      context.fillRect(at, 0, 13, 64);
      context.fillRect(0, at, 64, 13);
    }
  });

/** 직육면체를 모서리가 둥근 쿠션으로 다듬는다. shape로 눌림과 앞턱 같은 곡면을 더한다. */
function cushion(
  width: number,
  height: number,
  depth: number,
  radius: number,
  shape?: (point: Vector3) => void,
): BufferGeometry {
  const box = new BoxGeometry(width, height, depth, 36, 10, 36);
  const inner = new Vector3(width / 2 - radius, height / 2 - radius, depth / 2 - radius);
  const low = inner.clone().negate();
  const position = box.getAttribute('position');
  const point = new Vector3();
  const core = new Vector3();
  for (let index = 0; index < position.count; index += 1) {
    point.fromBufferAttribute(position, index);
    core.copy(point).clamp(low, inner);
    point.sub(core);
    if (point.lengthSq() > 0) point.normalize().multiplyScalar(radius);
    point.add(core);
    shape?.(point);
    position.setXYZ(index, point.x, point.y, point.z);
  }
  // 면마다 나뉜 꼭짓점을 합쳐야 모서리에 선이 생기지 않는다.
  box.deleteAttribute('normal');
  box.deleteAttribute('uv');
  const geometry = mergeVertices(box, 1e-4);
  box.dispose();
  geometry.computeVertexNormals();
  const merged = geometry.getAttribute('position');
  const uv = new Float32Array(merged.count * 2);
  for (let index = 0; index < merged.count; index += 1) {
    uv[index * 2] = merged.getX(index) + merged.getY(index);
    uv[index * 2 + 1] = merged.getZ(index) + merged.getY(index);
  }
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  return geometry;
}

/** 옆에서 본 모양을 두께만큼 밀어내고 모서리를 깎는다. */
function slab(shape: Shape, thickness: number, bevel: number): ExtrudeGeometry {
  const geometry = new ExtrudeGeometry(shape, {
    depth: thickness - bevel * 2,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: 24,
  });
  geometry.translate(0, 0, -(thickness / 2 - bevel));
  return geometry;
}

function tube(points: Vector3[], radius: number, closed = false): TubeGeometry {
  return new TubeGeometry(new CatmullRomCurve3(points, closed, 'centripetal'), closed ? 240 : 64, radius, 16, closed);
}

/** 그물 등받이. 테두리 안쪽을 곡면으로 채운다. */
function panel(): BufferGeometry {
  const rows = 64;
  const columns = 40;
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let row = 0; row <= rows; row += 1) {
    const y = BACK.centre - BACK.half + (2 * BACK.half * row) / rows;
    const half = backHalfWidth(y);
    for (let column = 0; column <= columns; column += 1) {
      const x = half * ((2 * column) / columns - 1);
      position.push(x, y, backZ(x, y));
      uv.push(x / 0.3, y / 0.3);
    }
  }
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const a = row * (columns + 1) + column;
      const b = a + columns + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geometry.computeVertexNormals();
  return geometry;
}

export function buildChair(accentColor: string): Chair {
  const accent = new Color(accentColor);
  const bump = weave();
  const net = netting();
  const disposables: { dispose: () => void }[] = [bump, net];
  const painted: ((weights: Weights) => void)[] = [];

  const keep = <T extends { dispose: () => void }>(value: T) => {
    disposables.push(value);
    return value;
  };

  /** 부위(part)를 확인할 때, 또는 의자 전체를 볼 때(all)만 의자의 색이 켜지는 재질 */
  const tint = (material: MeshStandardMaterial, part: ChairPart | null, rest: Color, whole: boolean) => {
    const shine = material.metalness;
    painted.push((weights) => {
      const amount = Math.min(1, Math.max(whole ? weights.all : 0, part ? weights[part] : 0));
      material.color.copy(rest).lerp(accent, amount);
      // 금속에 색을 입히면 금빛이 되므로 칠한 것처럼 광택을 낮춘다.
      if (shine === 1) material.metalness = 1 - 0.75 * amount;
    });
    return keep(material);
  };

  const fabric = (part: ChairPart | null) =>
    tint(
      new MeshStandardMaterial({
        roughness: 0.92,
        bumpMap: bump,
        bumpScale: 1.4,
      }),
      part,
      NEUTRAL,
      true,
    );

  const plastic = keep(new MeshStandardMaterial({ color: GRAPHITE, roughness: 0.46, metalness: 0.15 }));
  const rubber = keep(new MeshStandardMaterial({ color: '#17191a', roughness: 0.65 }));
  const metal = () =>
    tint(new MeshStandardMaterial({ metalness: 1, roughness: 0.24 }), 'column', ALUMINIUM, false);
  const aluminium = metal();

  const add = (parent: Group, geometry: BufferGeometry, material: MeshStandardMaterial, x = 0, y = 0, z = 0) => {
    const mesh = new Mesh(keep(geometry), material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  const root = new Group();
  const upper = new Group();
  const seat = new Group();
  const back = new Group();
  const lumbar = new Group();
  const arms = new Group();
  root.add(upper);
  upper.add(seat, back, arms);
  back.add(lumbar);

  // 다섯 갈래 발과 바퀴
  const leg = new Shape();
  leg.moveTo(0.3, 1.3);
  leg.quadraticCurveTo(1.8, 1.26, 3.18, 0.9);
  leg.quadraticCurveTo(3.42, 0.82, 3.3, 0.66);
  leg.lineTo(2.95, 0.64);
  leg.quadraticCurveTo(1.7, 0.86, 0.3, 0.82);
  leg.closePath();
  const legGeometry = keep(slab(leg, 0.4, 0.1));
  const wheelProfile = [
    [0, -0.09],
    [0.2, -0.09],
    [0.275, -0.07],
    [WHEEL_RADIUS, -0.025],
    [WHEEL_RADIUS, 0.025],
    [0.275, 0.07],
    [0.2, 0.09],
    [0, 0.09],
  ].map(([radius = 0, axial = 0]) => new Vector2(radius, axial));
  const wheelGeometry = keep(new LatheGeometry(wheelProfile, 32).rotateX(Math.PI / 2));
  const hoodGeometry = keep(
    new CylinderGeometry(0.34, 0.34, 0.2, 32, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2),
  );
  const casters: Group[] = [];
  for (let count = 0; count < 5; count += 1) {
    const arm = new Group();
    arm.rotation.y = (count * Math.PI * 2) / 5 + Math.PI / 10;
    root.add(arm);
    arm.add(new Mesh(legGeometry, aluminium));
    const caster = new Group();
    caster.position.set(3.12, 0, 0);
    arm.add(caster);
    casters.push(caster);
    add(caster, new CylinderGeometry(0.1, 0.1, 0.34, 16), plastic, 0, 0.62, 0);
    add(caster, hoodGeometry.clone(), plastic, -0.04, WHEEL_RADIUS, 0);
    for (const side of [-0.2, 0.2]) {
      const wheel = new Mesh(wheelGeometry, rubber);
      wheel.position.set(-0.04, WHEEL_RADIUS, side);
      caster.add(wheel);
    }
  }
  add(root, new CylinderGeometry(0.62, 0.78, 0.55, 40), aluminium, 0, 1.08, 0);
  add(root, new CylinderGeometry(0.42, 0.46, 1.5, 32), plastic, 0, 2.05, 0);
  add(upper, new CylinderGeometry(0.27, 0.27, 2.3, 32), metal(), 0, 3.0, 0);

  // 좌판 밑 장치와 조절 레버
  const mechanism = tint(new MeshStandardMaterial({ roughness: 0.46, metalness: 0.15 }), 'column', GRAPHITE, false);
  add(upper, cushion(2.1, 0.55, 2.3, 0.2), mechanism, 0, 4.05, -0.15);
  add(
    upper,
    tube([new Vector3(0.9, 4, 0.3), new Vector3(1.9, 3.92, 0.45), new Vector3(2.55, 3.72, 0.6)], 0.09),
    plastic,
  );
  add(upper, cushion(0.55, 0.22, 0.42, 0.1), plastic, 2.62, 3.7, 0.62);

  // 좌판. 확인할 때는 앞쪽에만 색이 번진다.
  const cushionGeometry = cushion(5.0, 0.88, 4.8, 0.4, (point) => {
    const u = point.x / 2.5;
    const v = point.z / 2.4;
    point.x *= 1 - 0.09 * v ** 4;
    point.z *= 1 - 0.07 * u ** 4;
    if (point.y > 0) {
      point.y -= 0.22 * Math.max(0, 1 - 1.4 * u * u) * Math.max(0, 1 - v * v);
      point.y += 0.1 * Math.abs(u) ** 3;
    }
    if (v > 0.5) point.y -= 0.44 * ((v - 0.5) / 0.5) ** 2;
  });
  const seatPosition = cushionGeometry.getAttribute('position');
  const seatColors = new BufferAttribute(new Float32Array(seatPosition.count * 3), 3);
  cushionGeometry.setAttribute('color', seatColors);
  const seatMaterial = keep(
    new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      bumpMap: bump,
      bumpScale: 1.4,
    }),
  );
  add(seat, cushionGeometry, seatMaterial, 0, 4.78, 0.15);
  const shade = new Color();
  painted.push((weights) => {
    for (let index = 0; index < seatPosition.count; index += 1) {
      const front = Math.min(1, Math.max(0, (seatPosition.getZ(index) - 0.3) / 1.1));
      const amount = Math.min(1, Math.max(weights.all, weights.seat * front * front * (3 - 2 * front)));
      shade.copy(NEUTRAL).lerp(accent, amount);
      seatColors.setXYZ(index, shade.r, shade.g, shade.b);
    }
    seatColors.needsUpdate = true;
  });
  add(seat, cushion(4.3, 0.34, 3.9, 0.16), plastic, 0, 4.3, 0.1);

  // 등받이: 테두리, 그물, 뒤를 받치는 뼈대
  const outline = Array.from({ length: 72 }, (_, step) => {
    const angle = (step / 72) * Math.PI * 2;
    const rise = Math.sign(Math.sin(angle)) * Math.abs(Math.sin(angle)) ** 0.4;
    const run = Math.sign(Math.cos(angle)) * Math.abs(Math.cos(angle)) ** 0.4;
    const y = BACK.centre + rise * BACK.half;
    const x = run * (BACK.width - 0.16 * Math.exp(-(((y - 7.5) / 1.3) ** 2)));
    return new Vector3(x, y, backZ(x, y));
  });
  add(back, tube(outline, 0.19, true), plastic);
  const meshMaterial = fabric(null);
  meshMaterial.alphaMap = net;
  meshMaterial.bumpMap = null;
  meshMaterial.transparent = true;
  meshMaterial.depthWrite = false;
  meshMaterial.side = DoubleSide;
  add(back, panel(), meshMaterial);
  const spine = tube(
    [
      new Vector3(0, 4.0, -0.7),
      new Vector3(0, 4.05, -2.3),
      new Vector3(0, 4.85, -3.0),
      new Vector3(0, 6.5, -2.75),
    ],
    0.19,
  );
  spine.scale(2.1, 1, 1);
  add(back, spine, plastic);
  add(
    back,
    tube(
      [-2.05, -1.1, 0, 1.1, 2.05].map((x) => new Vector3(x, 6.5, backZ(x, 6.5) - (x === 0 ? 0.55 : 0.15))),
      0.13,
    ),
    plastic,
  );

  // 요추 받침
  const lumbarGeometry = cushion(3.3, 1.2, 0.36, 0.17, (point) => {
    point.y *= 1 - 0.28 * Math.abs(point.x / 1.65) ** 4;
    point.z += backZ(point.x, 6.9 + point.y) - backZ(0, 6.9);
  });
  add(lumbar, lumbarGeometry, fabric('lumbar'), 0, 6.9, backZ(0, 6.9) + 0.2);

  // 팔걸이
  const post = new Shape();
  post.moveTo(-0.38, 4.3);
  post.quadraticCurveTo(0.1, 4.2, 0.42, 4.45);
  post.lineTo(0.24, 6.75);
  post.lineTo(-0.3, 6.75);
  post.closePath();
  const postGeometry = keep(slab(post, 0.34, 0.09).rotateY(-Math.PI / 2));
  const postMaterial = tint(new MeshStandardMaterial({ roughness: 0.46, metalness: 0.15 }), 'arms', GRAPHITE, false);
  const padMaterial = fabric('arms');
  const padGeometry = keep(
    cushion(0.92, 0.4, 2.7, 0.19, (point) => {
      point.x *= 1 - 0.14 * Math.abs(point.z / 1.35) ** 3;
    }),
  );
  for (const side of [-1, 1]) {
    const shaft = new Mesh(postGeometry, postMaterial);
    shaft.position.set(side * 2.82, 0, -0.35);
    arms.add(shaft);
    const pad = new Mesh(padGeometry, padMaterial);
    pad.position.set(side * 2.82, 6.93, -0.15);
    arms.add(pad);
    add(upper, cushion(0.9, 0.3, 0.75, 0.13), plastic, side * 2.4, 4.34, -0.35);
  }

  return {
    root,
    upper,
    seat,
    lumbar,
    arms,
    casters,
    paint: (weights) => painted.forEach((paintOne) => paintOne(weights)),
    dispose: () => disposables.forEach((value) => value.dispose()),
  };
}
