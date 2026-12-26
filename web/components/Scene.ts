import {
  AmbientLight,
  type BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  type MeshPhysicalMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
  Scene as ThreeScene,
  ShadowMaterial,
  Sphere,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { LEGREST_LINKS, legrestPose } from '@/lib/legrest';
import type { ItemKey, Answer, Answers } from '@/lib/types';

export interface View {
  kind: string;
  /** 종류(shapes.ts의 TYPES). 게이밍 의자와 리클라이너는 모형이 따로 있다. */
  type?: string;
  activeId: string | null;
  answers: Answers;
  /** 고치는 중이면 그 단계의 부품이 움직인다. */
  fixing: boolean;
  /** 달린 부분(shapes.ts의 PARTS) */
  parts: string[];
}

type Spot = [number, number, number];

/** 몸이 닿는 자리. 좌표는 m, Y가 위. 의자는 앞이 +Z, 매트리스는 머리가 -X다. */
const SPOTS: Record<string, Spot[]> = {
  'chair.check.lumbar': [[0, 0.64, -0.16]],
  'chair.check.knee-back': [[-0.11, 0.43, 0.27]],
  'chair.check.feet': [[0.1, 0.01, 0.42]],
  'chair.check.armrest': [
    [-0.29, 0.67, 0.01],
    [0.29, 0.67, 0.01],
  ],
  'chair.duration.stay': [[0.09, 0.48, 0]],
  'chair.part.headrest': [[0, 1.2, -0.23]],
  'chair.part.recline': [[0, 0.9, -0.24]],
  'chair.part.legrest': [[0, 0.23, 0.29]],
  'mattress.posture.usual': [[0, 0.64, 0]],
  'mattress.move.turn-side': [[-0.4, 0.76, 0]],
  'mattress.check.back-gap': [[-0.1, 0.6, 0.1]],
  'mattress.check.pressure': [
    [-0.45, 0.62, 0.15],
    [0.08, 0.62, 0.15],
  ],
  'mattress.duration.stay': [[0.45, 0.62, 0]],
  'motion.part.raise': [[-0.3, 0.68, 0]],
  'motion.part.noise': [[-0.72, 0.22, 0.47]],
  'mattress.part.seam': [
    [-0.333, 0.38, 0.4],
    [0.333, 0.38, 0.4],
  ],
  'mattress.part.floor': [[0.08, 0.32, 0.56]],
};

interface Motion {
  parts: string[] | ((name: string) => boolean);
  /** 움직이는 방향과 거리(m). 모델 원본의 움직임 범위 안이다. */
  by?: Spot;
  /** 직선 이동 대신 X축 피벗을 중심으로 기울이는 부품. 피벗(m)과 끝까지의 각(rad) */
  tilt?: { pivot: Spot; angle: number };
  /** 기울이면서 앞(+Z)으로 밀려 나오는 거리(m)와, 다 나오는 각(rad). 받침대는 밀리기만 한다. */
  slide?: { out: number; until: number; rail: string };
  /** 링크로 접고 펴는 리클라이너 발판. 부품마다 도는 각이 다르다. */
  linked?: boolean;
  /** 고치는 동안 표시를 둘 곳. 지금 확인하는 자리가 움직이는 부품 밖일 때만 적는다. */
  mark?: Spot;
  /** 정면에서는 움직임이 안 보일 때 의자를 돌릴 각(rad) */
  turn?: number;
  /** 고칠 때가 아니라 확인할 때 움직인다. 제자리에서 한쪽으로만 간다. */
  checking?: boolean;
  /** 움직이는 부품에 얹혀 같이 움직일 표시 */
  carries?: string[];
}

const rad = MathUtils.degToRad;

/** 축과 범위는 모형과 함께 받은 pivots.md의 값이다. */
const MOTIONS: Record<string, Motion> = {
  'chair.check.lumbar': { parts: ['lumbar'], tilt: { pivot: [0, 0.612, -0.746], angle: -0.1058 } },
  'chair.check.knee-back': { parts: ['seat', 'seat_pan', 'legrest', 'legrest_arm'], by: [0, 0, 0.05], turn: 0.95 },
  'chair.check.feet': { parts: (name) => !/^(base|gas_sleeve|caster)/.test(name), by: [0, -0.06, 0], mark: [0, 0.46, 0.14] },
  'chair.check.armrest': { parts: ['arm_pad_l', 'arm_pad_r', 'arm_post_l', 'arm_post_r'], by: [0, 0.045, 0] },
  'chair.part.recline': {
    parts: ['back_frame', 'back_mesh', 'back_spine', 'lumbar', 'headrest', 'headrest_mount'],
    tilt: { pivot: [0, 0.314, -0.092], angle: rad(-24) },
    turn: 0.95,
    checking: true,
    carries: ['chair.check.lumbar', 'chair.part.headrest'],
  },
  'chair.part.legrest': {
    parts: ['legrest', 'legrest_arm'],
    tilt: { pivot: [0, 0.338, 0.235], angle: rad(-72) },
    slide: { out: 0.042, until: rad(40), rail: 'legrest_arm' },
    turn: 0.95,
    checking: true,
  },
};

/** 모형이 따로 있는 종류에서 달라지는 자리와 움직임. null은 그 의자에서 조절되지 않는 부품이다. */
const VARIANTS: Record<string, { spots: Record<string, Spot[]>; motions: Record<string, Motion | null> }> = {
  gaming: {
    spots: {
      'chair.check.lumbar': [[0, 0.64, -0.18]],
      'chair.check.knee-back': [[-0.11, 0.46, 0.26]],
      'chair.check.armrest': [
        [-0.32, 0.67, 0.015],
        [0.32, 0.67, 0.015],
      ],
      'chair.part.headrest': [[0, 1.145, -0.26]],
      'chair.part.recline': [[0, 0.9, -0.23]],
    },
    motions: {
      'chair.check.lumbar': { parts: ['lumbar'], tilt: { pivot: [0, 0.613, -0.746], angle: rad(-4.4) } },
      'chair.check.knee-back': null,
      'chair.part.recline': { ...MOTIONS['chair.part.recline']!, tilt: { pivot: [0, 0.418, -0.205], angle: rad(-40) } },
      // 좌판이 더 앞으로 나와 있어 받침도 더 나와야 닿지 않는다.
      'chair.part.legrest': {
        ...MOTIONS['chair.part.legrest']!,
        slide: { out: 0.08, until: rad(40), rail: 'legrest_arm' },
      },
    },
  },
  recliner: {
    spots: {
      'chair.check.lumbar': [[0, 0.55, -0.2]],
      'chair.check.knee-back': [[-0.11, 0.44, 0.31]],
      'chair.check.feet': [[0.1, 0.01, 0.52]],
      'chair.check.armrest': [
        [-0.35, 0.615, 0.05],
        [0.35, 0.615, 0.05],
      ],
      'chair.duration.stay': [[0.09, 0.46, 0]],
      'chair.part.headrest': [[0, 0.96, -0.34]],
      'chair.part.recline': [[0, 0.78, -0.28]],
      'chair.part.legrest': [[0, 0.19, 0.33]],
    },
    motions: {
      // 앞으로만 나오는 쿠션이라 ‘높이를 맞춰 보세요’에 맞는 움직임이 없다.
      'chair.check.lumbar': null,
      'chair.check.knee-back': null,
      'chair.check.feet': null,
      'chair.check.armrest': null,
      'chair.part.recline': { ...MOTIONS['chair.part.recline']!, tilt: { pivot: [0, 0.408, -0.256], angle: rad(-34) } },
      'chair.part.legrest': { parts: LEGREST_LINKS, linked: true, turn: 0.95, checking: true },
    },
  },
};

/** 지금 확인하는 자리의 부품. 이 부품만 색을 켜고 나머지는 어둡게 낮춘다. */
const LIT: Record<string, RegExp> = {
  'chair.check.lumbar': /^lumbar$/,
  'chair.check.knee-back': /^seat$/,
  'chair.check.feet': /^gas_/,
  'chair.check.armrest': /^arm_pad/,
  'chair.duration.stay': /^(seat|lumbar|back_mesh)$/,
  'chair.part.headrest': /^headrest$/,
  'chair.part.recline': /^(back_mesh|lumbar)$/,
  'chair.part.legrest': /^legrest$/,
  'mattress.posture.usual': /^supine_/,
  'mattress.move.turn-side': /^side_(torso|pelvis)/,
  'mattress.check.back-gap': /^supine_torso/,
  'mattress.check.pressure': /^supine_(torso|pelvis)/,
  'mattress.duration.stay': /^supine_/,
  'motion.part.raise': /^supine_(head|torso)/,
  'motion.part.noise': /^adjust_motor/,
  'mattress.part.seam': /^supine_(torso|pelvis)/,
  'mattress.part.floor': /^side_(torso|pelvis)/,
};
/** 첫 화면에서 색을 입히는 부품. 몸이 직접 닿는 곳이다. */
const HERO: Record<ItemKey, RegExp> = { chair: /^(seat|lumbar)$/, mattress: /^supine_/ };
/** 한 곳이 아니라 몸 전체로 느끼는 단계라 다가가지 않는다. */
const WHOLE = /(usual|stay|noise)$/;
/** 조명을 받아 밝아진 뒤에 화면의 #ff4d00으로 보이도록 조금 노랗고 어둡게 칠한다. */
const ACCENT = new Color(0xff5f0a).multiplyScalar(0.82);

/** 상체를 올린 침대에서 달라지는 자리 */
const RAISED: Record<string, Spot[]> = {
  'mattress.posture.usual': [[0, 0.56, 0]],
  'mattress.check.back-gap': [[-0.12, 0.58, 0.1]],
  'mattress.check.pressure': [
    [-0.4, 0.74, 0.15],
    [0.03, 0.56, 0.15],
  ],
  'mattress.duration.stay': [[0.45, 0.54, 0]],
};

const spotsOf = (view: View, id: string) =>
  VARIANTS[view.type ?? '']?.spots[id] ?? (bedOf(view) === 'adjust' ? RAISED[id] : undefined) ?? SPOTS[id] ?? [];

function motionOf({ type = '' }: View, id: string): Motion | undefined {
  const own = VARIANTS[type]?.motions[id];
  return own === null ? undefined : (own ?? MOTIONS[id]);
}

/** 이만큼 기울었을 때 밀려 나온 거리(m) */
const slid = ({ slide }: Motion, angle: number) =>
  slide ? slide.out * MathUtils.smoothstep(Math.abs(angle), 0, slide.until) : 0;

/** 부품을 축에서 기울인다. 받침대는 기울지 않고 밀려 나오기만 한다. */
function lean(parts: Object3D[], motion: Motion, angle: number) {
  const pivot = new Vector3(...motion.tilt!.pivot);
  for (const part of parts) {
    part.rotation.x = part.userData.part === motion.slide?.rail ? 0 : angle;
    part.position.copy(pivot).sub(pivot.clone().applyEuler(part.rotation));
    part.position.z += slid(motion, angle);
  }
}

/** 리클라이너 발판의 부품 하나를 open(0~1)만큼 편 자리에 놓는다. */
function link(part: Object3D, name: string, open: number) {
  const { from, to, turn } = legrestPose(name, open);
  part.rotation.x = turn;
  part.position.set(0, to[1], to[0]).sub(new Vector3(0, from[1], from[0]).applyEuler(part.rotation));
}

/**
 * 받은 모형의 색을 화면 팔레트에 맞춘다. 천은 따뜻한 중간 회색으로 통일하고,
 * 인체와 베개는 흰 커버와 구분되게 낮춘다. 검은색 천은 어두운 무대에 묻힌다.
 */
const COLORS: [RegExp, number][] = [
  [/^(pu_yellow|fabric_(yellow|main|grey))$/, 0x8f887c],
  [/^(border_(yellow|main)|fabric_grey2)$/, 0x817a6f],
  [/^thread_(yellow|main|grey)$/, 0x6b655c],
  [/^(net1|knit3)$/, 0x928a7d],
  [/^binding$/, 0x4f4a43],
  [/^side_dark$/, 0x3b3834],
  [/^figure$/, 0x948e83],
  [/^pillow$/, 0xded9cd],
];

function finish(root: Group): Group {
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const { material } = node as Mesh<BufferGeometry, MeshPhysicalMaterial>;
    // 비쳐 보이는 메시는 통판 그림자를 만들어서 뺀다.
    node.castShadow = !material.transparent;
    node.receiveShadow = true;
    // 비스듬히 보는 직물의 짜임이 뭉개지지 않게 한다.
    for (const map of [material.map, material.normalMap]) if (map) map.anisotropy = 8;
    // 크롬처럼 번쩍이지 않게 브러시드 금속에 가깝게 낮춘다. 가스봉은 실제로도 광택이 있어 덜 낮춘다.
    const rough = /^alu/.test(material.name) ? 0.55 : material.name === 'chrome' ? 0.35 : undefined;
    if (rough !== undefined) {
      material.roughness = rough;
      material.color.multiplyScalar(0.8);
    }
    const color = COLORS.find(([name]) => name.test(material.name))?.[1];
    if (color === undefined) return;
    material.color.set(color);
    // 천의 결에 도는 빛도 원래 색이라 같이 바꾼다.
    material.sheenColor?.set(color);
  });
  return root;
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<Group>>();

function fetchModel(name: string): Promise<Group> {
  let model = cache.get(name);
  if (!model) {
    model = loader.loadAsync(`/models/${name}.glb`).then((gltf) => finish(gltf.scene));
    model.catch(() => cache.delete(name));
    cache.set(name, model);
  }
  return model;
}

/** 부품 하나를 감싸, 모델에 들어 있는 위치를 건드리지 않고 옮길 수 있게 한다. */
function findParts(root: Object3D, parts: Motion['parts']): Object3D[] {
  const found: Object3D[] = [];
  root.traverse((node) => {
    if (node.userData.part && (typeof parts === 'function' ? parts(node.userData.part) : parts.includes(node.userData.part))) {
      found.push(node);
    }
  });
  return found;
}

const poseOf = ({ activeId }: View) =>
  activeId === 'mattress.move.turn-side' || activeId === 'mattress.part.floor' ? 'side' : 'supine';

/** 접이식은 침대틀 없이 바닥에 놓인 얇은 매트리스라 윗면이 이만큼 낮다(m). */
const FOLD_DROP = 0.27;

/** 매트리스 모형의 모양. 옆으로 누울 때는 각도를 내린다. */
const bedOf = (view: View) =>
  view.parts.includes('fold') ? 'fold' : view.parts.includes('adjust') && poseOf(view) === 'supine' ? 'adjust' : null;

const modelOf = ({ type = '', kind }: View) => (type in VARIANTS ? type : kind);

/** 일부 의자에만 달린 부분. 이름 앞부분이 shapes.ts의 PARTS와 같다. */
const optional = (name: string) => /^(headrest|legrest)/.exec(name)?.[0];

async function buildChair(view: View): Promise<Group> {
  const root = new Group();
  const model = modelOf(view);
  const files = [`chair-${model}`];
  // 게이밍 의자에는 다리 받침이 없어 메시 의자의 것을 빌린다. 리클라이너에는 둘 다 있다.
  if (model === 'gaming' ? view.parts.includes('legrest') : model !== 'recliner' && view.parts.some(optional)) {
    files.push(`chair-${model === 'gaming' ? 'mesh' : model}-parts`);
  }
  const have = new Set<string>();
  for (const source of await Promise.all(files.map(fetchModel))) {
    const chair = source.clone();
    const top = chair.getObjectByName('chair') ?? chair;
    // glTF의 chair 노드가 mm, Z-up을 m, Y-up으로 바꾼다. 부품은 바깥 좌표에서 옮기도록 하나씩 감싼다.
    top.updateWorldMatrix(true, true);
    const nodes = top.children.filter(({ name }) => {
      const part = optional(name);
      // 리클라이너의 머리 쿠션은 등받이의 맨 윗장이라, 빼면 뒤판이 드러난다.
      const fixed = model === 'recliner' && part === 'headrest';
      return !part || fixed || (view.parts.includes(part) && !have.has(part));
    });
    for (const node of nodes) {
      const holder = new Group();
      holder.userData.part = node.name;
      holder.attach(node);
      root.add(holder);
      have.add(node.name);
    }
  }
  return root;
}

async function build(item: ItemKey, view: View): Promise<Group> {
  if (item === 'chair') return buildChair(view);
  const root = new Group();
  // 각도 조절 침대를 내리면 매트리스는 메모리폼과 같아 침대틀만 바꾼다.
  const lowered = view.parts.includes('adjust') && !bedOf(view);
  const kind = lowered ? 'foam' : (bedOf(view) ?? view.kind);
  const files = [`${kind}-bed`, `${kind}-${poseOf(view)}`, ...(lowered ? ['adjust-frame-flat'] : [])];
  const [bed, ...others] = await Promise.all(files.map(fetchModel));
  const flat = bed!.clone();
  const top = flat.getObjectByName('top_flat');
  // 누운 모형에는 눌린 윗면이 따로 있어 평평한 윗면은 뺀다.
  if (top) top.visible = false;
  if (lowered) for (const name of ['bed_frame', 'bed_legs']) flat.getObjectByName(name)!.visible = false;
  root.add(flat, ...others.map((model) => model.clone()));
  return root;
}

function canvasTexture(size: number, draw: (context: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d')!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Mark와 같은 규칙. 꽉 참 = 좋다, 반 = 애매하다, 빔 = 불편하다. null은 지금 확인하는 자리. */
function markTexture(answer: Answer | null): CanvasTexture {
  return canvasTexture(128, (context) => {
    const circle = (radius: number, color: string, from = 0, to = Math.PI * 2) => {
      context.beginPath();
      context.arc(64, 64, radius, from, to);
      context.fillStyle = color;
      context.fill();
    };
    circle(64, '#ffffff');
    circle(56, '#111111');
    circle(42, answer === null ? '#ff4d00' : '#ffffff');
    if (answer === null) circle(20, '#111111');
    if (answer === 2) circle(42, '#111111');
    if (answer === 1) circle(42, '#111111', Math.PI / 2, (Math.PI * 3) / 2);
  });
}

/** light = 밝은 바탕에 놓인 장면. 어두운 무대에 맞춘 바닥빛과 짙은 그림자를 덜어 낸다. */
export function createScene(canvas: HTMLCanvasElement, item: ItemKey, light = false) {
  const lit = light ? HERO[item] : undefined;
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // 그림자는 모형이 바뀌거나 움직일 때만 다시 그린다. 멈춘 화면에서 휴대폰이 두 번 그리지 않게 한다.
  renderer.shadowMap.autoUpdate = false;

  const scene = new ThreeScene();
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  scene.environmentIntensity = light && item === 'chair' ? 0.6 : item === 'chair' ? 0.45 : 0.4;
  // 누빔과 눌림이 보이도록 낮은 옆빛을 준다.
  const side = new DirectionalLight(0xfff6e8, light && item === 'chair' ? 2 : item === 'chair' ? 1.6 : 1.35);
  side.position.set(-3, item === 'chair' ? 3.4 : 1.6, 1.5);
  // 바퀴와 침대 다리가 떠 보이지 않게 바닥에 그림자를 떨어뜨린다.
  side.castShadow = true;
  side.shadow.mapSize.setScalar(light ? 2048 : 1024);
  side.shadow.normalBias = 0.01;
  side.shadow.radius = 4;
  Object.assign(side.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.5, far: 10 });
  // 어두운 무대에서 짙은 부품의 윤곽이 보이도록 뒤에서도 비춘다.
  const rim = new DirectionalLight(0xffffff, 1.0);
  rim.position.set(2, 2.5, -2.5);
  scene.add(side, rim, new AmbientLight(0xffffff, 0.15));

  const turntable = new Group();
  scene.add(turntable);

  // 발밑의 밝은 바닥이 있어야 그림자가 보이고 모형이 공간에 선 것처럼 보인다.
  const floor = new Mesh(
    new PlaneGeometry(1, 1),
    new MeshBasicMaterial({
      map: canvasTexture(256, (context) => {
        const glow = context.createRadialGradient(128, 128, 0, 128, 128, 128);
        glow.addColorStop(0, 'rgba(255,250,235,0.14)');
        glow.addColorStop(0.55, 'rgba(255,250,235,0.04)');
        glow.addColorStop(1, 'rgba(255,250,235,0)');
        context.fillStyle = glow;
        context.fillRect(0, 0, 256, 256);
      }),
      transparent: true,
      depthWrite: false,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.003;
  floor.renderOrder = -1;
  // 캔버스 끝에서 잘리지 않을 만큼만 편다.
  floor.scale.set(item === 'chair' ? 1.25 : 2.6, item === 'chair' ? 1.25 : 1.8, 1);
  if (!light) turntable.add(floor);

  const shadow = new Mesh(
    new PlaneGeometry(1, 1),
    new MeshBasicMaterial({
      map: canvasTexture(256, (context) => {
        const fade = context.createRadialGradient(128, 128, 20, 128, 128, 128);
        fade.addColorStop(0, 'rgba(10,10,8,0.7)');
        fade.addColorStop(1, 'rgba(10,10,8,0)');
        context.fillStyle = fade;
        context.fillRect(0, 0, 256, 256);
      }),
      transparent: true,
      opacity: light ? 0.4 : 1,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  if (item === 'chair') shadow.scale.set(1, 1, 1);
  else shadow.scale.set(2.5, 1.6, 1);
  turntable.add(shadow);
  // 모형을 받는 동안 그림자만 떠 있지 않게 한다.
  turntable.visible = false;

  const ground = new Mesh(new PlaneGeometry(6, 6), new ShadowMaterial({ opacity: light ? 0.2 : 0.45 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.001;
  ground.receiveShadow = true;
  scene.add(ground);

  // 의자 모형에는 사람이 없어, 발이 닿는 바닥을 발자국 두 개로 보여 준다.
  const soles = new Group();
  const sole = new Mesh(new CircleGeometry(1, 32), new MeshBasicMaterial({ color: 0xff4d00, toneMapped: false }));
  sole.rotation.x = -Math.PI / 2;
  sole.scale.set(0.045, 0.12, 1);
  for (const x of [-0.1, 0.1]) {
    const foot = sole.clone();
    foot.position.x = x;
    soles.add(foot);
  }
  // 바닥 그림자와 겹쳐 얼룩지지 않게 살짝 띄운다.
  soles.position.y = 0.01;
  soles.visible = false;
  turntable.add(soles);

  const marks = new Group();
  turntable.add(marks);
  // 고치는 부품이 움직이는 방향. 흰 화살표에 어두운 테를 둘러 밝은 부품 위에서도 보이게 한다.
  const arrows = new Group();
  turntable.add(arrows);
  const shaft = new CylinderGeometry(0.008, 0.008, 1, 8);
  const head = new ConeGeometry(0.028, 0.05, 16);
  const inks = [0x111111, 0xffffff].map((color) => new MeshBasicMaterial({ color, depthTest: false }));
  const addArrow = (at: Vector3, towards: Vector3) => {
    const arrow = new Group();
    inks.forEach((ink, layer) => {
      const fat = layer === 0 ? 1.6 : 1;
      const line = new Mesh(shaft, ink);
      line.scale.set(fat, 0.26, fat);
      const up = new Mesh(head, ink);
      up.position.y = 0.15;
      up.scale.setScalar(layer === 0 ? 1.3 : 1);
      const down = up.clone();
      down.position.y = -0.15;
      down.rotation.x = Math.PI;
      for (const mesh of [line, up, down]) mesh.renderOrder = 1 + layer;
      arrow.add(line, up, down);
    });
    arrow.position.copy(at);
    arrow.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), towards.clone().normalize());
    arrows.add(arrow);
  };

  const textures = new Map<Answer | null, CanvasTexture>();
  /** 바닥에 놓인 접이식 매트리스에 표시를 맞춘다. */
  const place = ([x, y, z]: Spot, view: View): Spot => [x, bedOf(view) === 'fold' ? y - FOLD_DROP : y, z];
  const addMark = ([x, y, z]: Spot, answer: Answer | null) => {
    let map = textures.get(answer);
    if (!map) textures.set(answer, (map = markTexture(answer)));
    const sprite = new Sprite(new SpriteMaterial({ map, depthTest: false, sizeAttenuation: false }));
    sprite.position.set(x, y, z);
    sprite.userData.px = answer === null ? 30 : 20;
    sprite.renderOrder = 3;
    marks.add(sprite);
  };

  // 의자는 정면에서, 매트리스는 옆에서 비스듬히 내려다본다.
  const camera = new PerspectiveCamera(24, 1, 0.1, 40);
  const direction = (item === 'chair' ? new Vector3(0, light ? 0.24 : 0.34, 1) : new Vector3(-0.42, 0.62, 1)).normalize();
  const bounds = new Sphere(
    new Vector3(0, item === 'chair' ? 0.55 : 0.3, 0),
    item === 'chair' ? 0.72 : 1.14,
  );
  // 확인하는 자리로 다가간 정도(0~1)와 그 자리. 단계가 바뀌면 다음 자리로 이어서 옮겨 간다.
  let last = 0;
  let near = 0;
  let nearing = 0;
  const look = new Vector3();
  const looking = new Vector3();
  let reach = 1;

  /** 부품마다 따로 물들이려고 복사한 재질. 원래 재질은 다른 장면과 같이 쓴다. */
  let tints: { material: MeshPhysicalMaterial; part: string; own: Color; goal: Color }[] = [];
  const paint = (root: Group) => {
    for (const { material } of tints) material.dispose();
    tints = [];
    root.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      const material = (node.material as MeshPhysicalMaterial).clone();
      node.material = material;
      let named: Object3D | null = node;
      // 재질이 여럿인 부품은 이름이 한 단계 위에 있다.
      if (node.parent && !node.parent.userData.part && node.parent.name && node.name.startsWith(node.parent.name)) named = node.parent;
      tints.push({ material, part: named.name, own: material.color.clone(), goal: material.color.clone() });
    });
  };
  const colour = (on: RegExp | undefined, dim: number) => {
    for (const { material, part, own, goal } of tints) {
      if (on?.test(part)) goal.copy(ACCENT).multiplyScalar(/^(thread|border)/.test(material.name) ? 0.7 : 1);
      else goal.copy(own).multiplyScalar(on ? dim : 1);
    }
  };
  // 첫 화면의 모형은 마우스를 따라 조금 돌고, 화면을 내리면 함께 돈다.
  let followed = 0;
  let following = 0;
  const follow = (event: PointerEvent) => {
    if (event.pointerType === 'mouse') following = (event.clientX / innerWidth - 0.5) * 0.5;
  };
  if (light) addEventListener('pointermove', follow, { passive: true });

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  // 의자는 비스듬히 서야 등판 두께와 팔걸이 연결이 보인다(rad).
  const home = item === 'chair' ? 0.5 : 0;
  let yaw = home;
  // 의자는 돌며 들어온 뒤 정면에 멈춘다. 매트리스만 천천히 흔들린다.
  let swaying = item === 'mattress';
  let turn = 0;
  let turned = 0;
  let entered = -Infinity;
  let marked = -Infinity;
  let move: ((amount: number) => void) | null = null;
  let cast = '';

  /** 모형 전체가 보이는 자리에서, 확인하는 자리 쪽으로 다가간 만큼 카메라를 옮긴다. */
  const aim = () => {
    const center = look.clone().applyAxisAngle(new Vector3(0, 1, 0), turntable.rotation.y);
    center.lerpVectors(bounds.center, center, near * 0.8);
    camera.position.copy(direction).multiplyScalar((bounds.radius * (1 - 0.42 * near)) / reach).add(center);
    camera.lookAt(center);
    camera.updateMatrixWorld();
  };

  /** 지금 시각의 자세를 만들어 그린다. 동작 줄이기를 켠 사람에게는 끝난 모습만 보여 준다. */
  const draw = (now: number) => {
    const eased = (since: number, length: number, power = 3) =>
      still.matches ? 1 : 1 - (1 - Math.min(1, Math.max(0, (now - since) / length))) ** power;
    const chair = item === 'chair';
    const enter = eased(entered, chair ? 1600 : 1100, chair ? 4 : 3);
    const sway = still.matches || !swaying ? 0 : Math.sin(now / 2600) * 0.14;
    // 화면 주사율이 달라도 같은 빠르기로 옮겨 간다.
    const rate = still.matches ? 1 : 1 - Math.exp((last - now) / 170);
    last = now;
    turned += (turn - turned) * rate;
    near += (nearing - near) * rate;
    look.lerp(looking, rate);
    followed += ((still.matches ? 0 : following) - followed) * rate * 0.6;
    const scrolled = light && !still.matches ? (scrollY / innerHeight) * 1.1 : 0;
    for (const { material, goal } of tints) {
      material.color.lerp(goal, rate);
      material.sheenColor?.lerp(goal, rate);
    }
    turntable.rotation.y = yaw + turned + sway + followed + scrolled - (1 - enter) * (chair ? 4.4 : 1.6);
    turntable.scale.setScalar(chair ? 0.72 + 0.28 * enter : 0.86 + 0.14 * enter);
    aim();
    const half = (camera.fov * Math.PI) / 360;
    const pop = eased(marked, 420);
    const size = (2 * Math.tan(half)) / (canvas.clientHeight || 1);
    marks.children.forEach((mark) => {
      // 지금 확인하는 자리는 천천히 커졌다 작아진다.
      const pulse = mark.userData.now && !still.matches ? 1 + Math.sin(now / 260) * 0.1 : 1;
      // 낮은 그림에서는 표시가 부품을 가리지 않게 줄인다.
      const fit = canvas.clientHeight < 300 ? 0.72 : 1;
      mark.scale.setScalar(mark.userData.px * size * pop * pulse * fit);
    });
    move?.(still.matches ? 1 : Math.sin(now / 450));
    // 화살표는 표시 밖으로 보이도록 화면에서 약 70px 길이를 지킨다.
    for (const arrow of arrows.children) {
      const towards = camera.position.clone().sub(arrow.getWorldPosition(new Vector3()));
      const along = new Vector3(0, 1, 0).applyQuaternion(arrow.getWorldQuaternion(new Quaternion()));
      const scale = size * towards.length() * 200;
      // 보는 쪽으로 누운 화살표는 짧아 보이므로 그만큼 길게 그린다.
      const seen = Math.max(0.4, along.cross(towards.normalize()).length());
      arrow.scale.set(scale, scale / seen, scale);
    }
    const pose = `${turntable.rotation.y.toFixed(4)} ${turntable.scale.x.toFixed(4)}`;
    if (move || pose !== cast) renderer.shadowMap.needsUpdate = true;
    cast = pose;
    renderer.render(scene, camera);
  };

  let loop = 0;
  let onScreen = true;
  const tick = (now: number) => {
    // 테스트 화면에 가려진 모형은 그리지 않는다.
    if (canvas.closest('dialog') || !document.querySelector('dialog[open]')) draw(now);
    loop = requestAnimationFrame(tick);
  };
  const run = () => {
    cancelAnimationFrame(loop);
    if (onScreen && !still.matches) loop = requestAnimationFrame(tick);
    else draw(performance.now());
  };
  // 화면 밖에서는 그리지 않는다.
  const seen = new IntersectionObserver(([entry]) => {
    onScreen = entry?.isIntersecting ?? true;
    run();
  });
  seen.observe(canvas);

  const frame = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // 매트리스는 가로로 길어 좁은 화면에서는 폭에 맞춘다.
    const half = (camera.fov * Math.PI) / 360;
    const fit = item === 'chair' ? Math.min(half, Math.atan(Math.tan(half) * camera.aspect)) : Math.atan(Math.tan(half) * Math.min(camera.aspect, 1.4));
    reach = Math.sin(fit);
    camera.updateProjectionMatrix();
    draw(performance.now());
  };
  const resized = new ResizeObserver(frame);
  resized.observe(canvas);

  let model: Group | null = null;
  let modelKey = '';
  let token = 0;

  async function show(view: View) {
    const current = ++token;
    const key = `${modelOf(view)}|${item === 'chair' ? view.parts.join() : `${poseOf(view)} ${bedOf(view)}`}`;
    if (key !== modelKey) {
      const next = await build(item, view);
      if (current !== token) return;
      if (model) turntable.remove(model);
      turntable.add((model = next));
      turntable.visible = true;
      paint(model);
      // 처음 나오거나 종류를 바꿀 때만 돌며 들어온다.
      if (modelKey.split('|')[0] !== modelOf(view)) {
        entered = performance.now();
        yaw = home;
        swaying = item === 'mattress';
      }
      modelKey = key;
    }
    if (!model) return;

    // 부품을 바꾸거나 제자리로 돌렸을 수 있다.
    cast = '';
    move = null;
    const known = view.activeId ? motionOf(view, view.activeId) : undefined;
    const motion = known && (view.fixing || known.checking) ? known : undefined;
    // motion.turn은 정면에서 잰 각이라, 이미 돌려 둔 만큼 뺀다.
    turn = motion?.turn ? motion.turn - home : 0;
    const on = view.activeId ? LIT[view.activeId] : lit;
    colour(on, light ? 1 : 0.5);
    soles.visible = view.activeId === 'chair.check.feet';
    if (soles.visible) soles.position.z = spotsOf(view, 'chair.check.feet')[0]![2];
    const spots = view.activeId && !WHOLE.test(view.activeId) ? spotsOf(view, view.activeId) : [];
    // 잘리지 않게 전체를 보여 준다. 그림이 아주 낮은 휴대폰에서만 알아볼 수 있게 다가간다.
    nearing = spots.length > 0 && canvas.clientHeight < 200 ? 1 : 0;
    if (spots.length > 0) {
      looking.set(0, 0, 0);
      for (const spot of spots) looking.add(new Vector3(...place(spot, view)).divideScalar(spots.length));
      // 멀리서 처음 다가갈 때는 엉뚱한 곳을 거치지 않고 바로 그쪽으로 간다.
      if (near < 0.05) look.copy(looking);
    }
    if (item === 'chair') {
      // 목받침이 있거나 등판이 높으면 그만큼 물러나서 본다.
      const tall = view.type === 'gaming' || (view.type !== 'recliner' && view.parts.includes('headrest'));
      bounds.set(new Vector3(0, tall ? 0.61 : light ? 0.52 : 0.55, 0), tall ? 0.76 : light ? 0.62 : 0.72);
      // 테스트에서는 의자 앞 발자국까지 들어오게 조금 더 물러난다.
      if (view.activeId) {
        bounds.center.y -= 0.05;
        bounds.radius += 0.08;
      }
      for (const child of model.children) {
        child.position.set(0, 0, 0);
        child.rotation.set(0, 0, 0);
      }
    } else {
      bounds.center.y = bedOf(view) === 'fold' ? 0.15 : 0.3;
      // 테스트에서는 침대 끝이 화면 가장자리에 붙지 않게 조금 물러난다.
      bounds.radius = view.activeId ? 1.24 : 1.14;
    }
    for (const child of marks.children) (child as Sprite).material.dispose();
    marks.clear();
    arrows.clear();
    for (const [id, answer] of Object.entries(view.answers)) {
      if (id !== view.activeId) spotsOf(view, id).forEach((spot) => {
        addMark(place(spot, view), answer);
        marks.children.at(-1)!.userData.id = id;
      });
    }
    marked = performance.now();
    if (view.activeId && !motion) {
      spotsOf(view, view.activeId).forEach((spot) => {
        addMark(place(spot, view), null);
        marks.children.at(-1)!.userData.now = true;
      });
    }

    if (motion) {
      const parts = findParts(model, motion.parts);
      const legrest = motionOf(view, 'chair.part.legrest')!;
      const legs = findParts(model, legrest.parts);
      const shift = (point: Vector3, amount: number) => {
        if (motion.linked) {
          const pad = new Object3D();
          link(pad, 'legrest', amount);
          return point.clone().applyEuler(pad.rotation).add(pad.position);
        }
        if (!motion.tilt) return point.clone().addScaledVector(new Vector3(...motion.by!), amount);
        const pivot = new Vector3(...motion.tilt.pivot);
        const angle = motion.tilt.angle * amount;
        const at = point.clone().sub(pivot).applyAxisAngle(new Vector3(1, 0, 0), angle).add(pivot);
        at.z += slid(motion, angle);
        return at;
      };
      const bases = (motion.mark ? [motion.mark] : spotsOf(view, view.activeId!)).map((spot) => new Vector3(...spot));
      const carried = marks.children.filter((mark) => motion.carries?.includes(mark.userData.id));
      const rests = carried.map((mark) => mark.position.clone());
      const moving = bases.map((base) => {
        addMark([base.x, base.y, base.z], null);
        const mark = marks.children.at(-1)!;
        mark.userData.now = true;
        addArrow(base, shift(base, 1).sub(base));
        return mark;
      });
      move = (swing: number) => {
        const amount = motion.checking ? (still.matches ? 1 : (1 - swing) / 2) : swing;
        moving.forEach((mark, index) => mark.position.copy(shift(bases[index]!, amount)));
        carried.forEach((mark, index) => mark.position.copy(shift(rests[index]!, amount)));
        if (motion.linked) for (const part of parts) link(part, part.userData.part, amount);
        else if (motion.tilt) lean(parts, motion, motion.tilt.angle * amount);
        else for (const part of parts) part.position.fromArray(motion.by!).multiplyScalar(amount);
        if (view.activeId === 'chair.check.feet' && legs.length > 0) {
          // 접은 다리 받침이 의자 다리에 닿지 않게, 낮춘 만큼(mm) 조금 편다.
          const down = Math.max(0, amount * 60);
          lean(legs, legrest, -rad(Math.min(down * 2.4, 8 + down / 3)));
          for (const part of legs) part.position.y += motion.by![1] * amount;
        }
      };
    }
    frame();
    run();
  }

  // 좌우로 끌면 돌려 볼 수 있다. 세로 끌기는 화면 스크롤에 남긴다(CSS touch-action: pan-y).
  let from: number | null = null;
  canvas.onpointerdown = (event) => {
    from = event.clientX;
    canvas.setPointerCapture(event.pointerId);
    // 직접 돌려 보면 그 각도에 멈춰 있는다.
    // 들어오는 중에 잡으면 그 각도에서 바로 멈춘다.
    yaw = turntable.rotation.y;
    entered = -Infinity;
    turn = turned = 0;
    swaying = false;
  };
  canvas.onpointermove = (event) => {
    if (from === null) return;
    yaw += (event.clientX - from) * 0.008;
    from = event.clientX;
    draw(performance.now());
  };
  canvas.onpointerup = canvas.onpointercancel = () => {
    from = null;
  };

  function dispose() {
    token++;
    removeEventListener('pointermove', follow);
    for (const { material } of tints) material.dispose();
    cancelAnimationFrame(loop);
    resized.disconnect();
    seen.disconnect();
    // 모델의 형상과 재질은 다음 화면에서 다시 쓰도록 캐시에 남기고, GPU 쪽만 비운다.
    sole.geometry.dispose();
    sole.material.dispose();
    shaft.dispose();
    head.dispose();
    for (const ink of inks) ink.dispose();
    side.dispose();
    renderer.dispose();
  }

  return { show, dispose };
}
