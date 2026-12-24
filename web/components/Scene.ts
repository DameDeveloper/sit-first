import {
  AmbientLight,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
  Scene as ThreeScene,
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
import type { ItemKey, Answer, Answers } from '@/lib/types';

export interface View {
  kind: string;
  activeId: string | null;
  answers: Answers;
  /** 고치는 중이면 그 단계의 부품이 움직인다. */
  fixing: boolean;
}

type Spot = [number, number, number];

/** 몸이 닿는 자리. 좌표는 m, Y가 위. 의자는 앞이 +Z, 매트리스는 머리가 -X다. */
const SPOTS: Record<string, Spot[]> = {
  'chair.check.lumbar': [[0, 0.64, -0.16]],
  'chair.check.knee-back': [[0, 0.43, 0.27]],
  'chair.check.feet': [[0.08, 0.09, 0.22]],
  'chair.check.armrest': [
    [-0.29, 0.67, 0.01],
    [0.29, 0.67, 0.01],
  ],
  'chair.duration.stay': [[0, 0.46, 0.04]],
  'mattress.posture.usual': [[0, 0.64, 0]],
  'mattress.move.turn-side': [[-0.4, 0.76, 0]],
  'mattress.check.back-gap': [[-0.1, 0.6, 0.1]],
  'mattress.check.pressure': [
    [-0.45, 0.62, 0.15],
    [0.08, 0.62, 0.15],
  ],
  'mattress.duration.stay': [[0.45, 0.62, 0]],
};

interface Motion {
  parts: string[] | ((name: string) => boolean);
  /** 움직이는 방향과 거리(m). 모델 원본의 움직임 범위 안이다. */
  by?: Spot;
  /** 직선 이동 대신 X축 피벗을 중심으로 기울이는 부품. 피벗(m)과 끝까지의 각(rad) */
  tilt?: { pivot: Spot; angle: number };
  /** 고치는 동안 표시를 둘 곳. 지금 확인하는 자리가 움직이는 부품 밖일 때만 적는다. */
  mark?: Spot;
}

const MOTIONS: Record<string, Motion> = {
  'chair.check.lumbar': { parts: ['lumbar'], tilt: { pivot: [0, 0.612, -0.746], angle: -0.1058 } },
  'chair.check.knee-back': { parts: ['seat', 'seat_pan'], by: [0, 0, 0.05] },
  'chair.check.feet': { parts: (name) => !/^(base|gas_sleeve|caster)/.test(name), by: [0, -0.06, 0], mark: [0, 0.46, 0.14] },
  'chair.check.armrest': { parts: ['arm_pad_l', 'arm_pad_r', 'arm_post_l', 'arm_post_r'], by: [0, 0.045, 0] },
};

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<Group>>();

function fetchModel(name: string): Promise<Group> {
  let model = cache.get(name);
  if (!model) {
    model = loader.loadAsync(`/models/${name}.glb`).then((gltf) => gltf.scene);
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

async function build(item: ItemKey, view: View): Promise<Group> {
  const root = new Group();
  if (item === 'chair') {
    const chair = (await fetchModel(`chair-${view.kind}`)).clone();
    const top = chair.getObjectByName('chair') ?? chair;
    // glTF의 chair 노드가 mm, Z-up을 m, Y-up으로 바꾼다. 부품은 바깥 좌표에서 옮기도록 하나씩 감싼다.
    top.updateWorldMatrix(true, true);
    for (const node of [...top.children]) {
      const holder = new Group();
      holder.userData.part = node.name;
      holder.attach(node);
      root.add(holder);
    }
    return root;
  }
  const pose = view.activeId === 'mattress.move.turn-side' ? 'side' : 'supine';
  const [bed, body] = await Promise.all([fetchModel(`${view.kind}-bed`), fetchModel(`${view.kind}-${pose}`)]);
  const flat = bed.clone();
  const top = flat.getObjectByName('top_flat');
  // 누운 모형에는 눌린 윗면이 따로 있어 평평한 윗면은 뺀다.
  if (top) top.visible = false;
  root.add(flat, body.clone());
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
    circle(56, '#17191a');
    circle(42, answer === null ? '#ecc000' : '#ffffff');
    if (answer === null) circle(20, '#17191a');
    if (answer === 2) circle(42, '#17191a');
    if (answer === 1) circle(42, '#17191a', Math.PI / 2, (Math.PI * 3) / 2);
  });
}

export function createScene(canvas: HTMLCanvasElement, item: ItemKey) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = NeutralToneMapping;

  const scene = new ThreeScene();
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  scene.environmentIntensity = item === 'chair' ? 0.9 : 0.55;
  // 누빔과 눌림이 보이도록 낮은 옆빛을 준다.
  const side = new DirectionalLight(0xffffff, item === 'chair' ? 0.8 : 1.6);
  side.position.set(-3, 1.6, 1.5);
  // 어두운 무대에서 짙은 부품의 윤곽이 보이도록 뒤에서도 비춘다.
  const rim = new DirectionalLight(0xffffff, 1.4);
  rim.position.set(2, 2.5, -2.5);
  scene.add(side, rim, new AmbientLight(0xffffff, 0.15));

  const turntable = new Group();
  scene.add(turntable);

  const shadow = new Mesh(
    new PlaneGeometry(1, 1),
    new MeshBasicMaterial({
      map: canvasTexture(256, (context) => {
        const fade = context.createRadialGradient(128, 128, 20, 128, 128, 128);
        fade.addColorStop(0, 'rgba(23,25,26,0.34)');
        fade.addColorStop(1, 'rgba(23,25,26,0)');
        context.fillStyle = fade;
        context.fillRect(0, 0, 256, 256);
      }),
      transparent: true,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  if (item === 'chair') shadow.scale.set(1, 1, 1);
  else shadow.scale.set(2.5, 1.6, 1);
  turntable.add(shadow);

  const marks = new Group();
  turntable.add(marks);
  // 고치는 부품이 움직이는 방향. 흰 화살표에 어두운 테를 둘러 노란 부품 위에서도 보이게 한다.
  const arrows = new Group();
  turntable.add(arrows);
  const shaft = new CylinderGeometry(0.008, 0.008, 1, 8);
  const head = new ConeGeometry(0.028, 0.05, 16);
  const inks = [0x17191a, 0xffffff].map((color) => new MeshBasicMaterial({ color, depthTest: false }));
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
  const addMark = ([x, y, z]: Spot, answer: Answer | null) => {
    let map = textures.get(answer);
    if (!map) textures.set(answer, (map = markTexture(answer)));
    const sprite = new Sprite(new SpriteMaterial({ map, depthTest: false, sizeAttenuation: false }));
    sprite.position.set(x, y, z);
    sprite.userData.px = answer === null ? 30 : 20;
    sprite.renderOrder = 3;
    marks.add(sprite);
  };

  // 의자는 앞 왼쪽에서, 매트리스는 옆에서 비스듬히 내려다본다.
  const camera = new PerspectiveCamera(24, 1, 0.1, 40);
  const direction = (item === 'chair' ? new Vector3(-0.62, 0.34, 1) : new Vector3(-0.42, 0.62, 1)).normalize();
  const bounds = new Sphere(
    new Vector3(0, item === 'chair' ? 0.55 : 0.3, 0),
    item === 'chair' ? 0.72 : 1.14,
  );

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let yaw = 0;
  let swaying = true;
  let entered = -Infinity;
  let marked = -Infinity;
  let move: ((amount: number) => void) | null = null;

  /** 지금 시각의 자세를 만들어 그린다. 동작 줄이기를 켠 사람에게는 끝난 모습만 보여 준다. */
  const draw = (now: number) => {
    const eased = (since: number, length: number) =>
      still.matches ? 1 : 1 - (1 - Math.min(1, Math.max(0, (now - since) / length))) ** 3;
    const enter = eased(entered, 1100);
    const sway = still.matches || !swaying ? 0 : Math.sin(now / 2600) * 0.14;
    turntable.rotation.y = yaw + sway - (1 - enter) * 1.6;
    turntable.scale.setScalar(0.86 + 0.14 * enter);
    const half = (camera.fov * Math.PI) / 360;
    const pop = eased(marked, 420);
    const size = (2 * Math.tan(half)) / (canvas.clientHeight || 1);
    marks.children.forEach((mark) => {
      // 지금 확인하는 자리는 천천히 커졌다 작아진다.
      const pulse = mark.userData.now && !still.matches ? 1 + Math.sin(now / 260) * 0.1 : 1;
      mark.scale.setScalar(mark.userData.px * size * pop * pulse);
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
    renderer.render(scene, camera);
  };

  let loop = 0;
  let onScreen = true;
  const tick = (now: number) => {
    draw(now);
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
    camera.position.copy(direction).multiplyScalar(bounds.radius / Math.sin(fit)).add(bounds.center);
    camera.lookAt(bounds.center);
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
    const key = `${view.kind}|${item === 'chair' ? '' : view.activeId === 'mattress.move.turn-side'}`;
    if (key !== modelKey) {
      const next = await build(item, view);
      if (current !== token) return;
      if (model) turntable.remove(model);
      turntable.add((model = next));
      // 처음 나오거나 종류를 바꿀 때만 돌며 들어온다.
      if (modelKey.split('|')[0] !== view.kind) entered = performance.now();
      modelKey = key;
    }
    if (!model) return;

    move = null;
    if (item === 'chair') {
      for (const child of model.children) {
        child.position.set(0, 0, 0);
        child.rotation.set(0, 0, 0);
      }
    }
    for (const child of marks.children) (child as Sprite).material.dispose();
    marks.clear();
    arrows.clear();
    for (const [id, answer] of Object.entries(view.answers)) {
      if (id !== view.activeId) SPOTS[id]?.forEach((spot) => addMark(spot, answer));
    }
    marked = performance.now();
    const motion = view.fixing && view.activeId ? MOTIONS[view.activeId] : undefined;
    if (view.activeId && !motion) {
      SPOTS[view.activeId]?.forEach((spot) => {
        addMark(spot, null);
        marks.children.at(-1)!.userData.now = true;
      });
    }

    if (motion) {
      const parts = findParts(model, motion.parts);
      const shift = (point: Vector3, amount: number) => {
        if (!motion.tilt) return point.clone().addScaledVector(new Vector3(...motion.by!), amount);
        const pivot = new Vector3(...motion.tilt.pivot);
        return point.clone().sub(pivot).applyAxisAngle(new Vector3(1, 0, 0), motion.tilt.angle * amount).add(pivot);
      };
      const bases = (motion.mark ? [motion.mark] : (SPOTS[view.activeId!] ?? [])).map((spot) => new Vector3(...spot));
      const moving = bases.map((base) => {
        addMark([base.x, base.y, base.z], null);
        const mark = marks.children.at(-1)!;
        mark.userData.now = true;
        addArrow(base, shift(base, 1).sub(base));
        return mark;
      });
      move = (amount: number) => {
        moving.forEach((mark, index) => mark.position.copy(shift(bases[index]!, amount)));
        for (const part of parts) {
          if (motion.tilt) {
            const pivot = new Vector3(...motion.tilt.pivot);
            part.rotation.x = motion.tilt.angle * amount;
            part.position.copy(pivot).sub(pivot.clone().applyEuler(part.rotation));
          } else part.position.fromArray(motion.by!).multiplyScalar(amount);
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
    yaw = turntable.rotation.y;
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
    cancelAnimationFrame(loop);
    resized.disconnect();
    seen.disconnect();
    // 모델의 형상과 재질은 다음 화면에서 다시 쓰도록 캐시에 남기고, GPU 쪽만 비운다.
    shaft.dispose();
    head.dispose();
    for (const ink of inks) ink.dispose();
    renderer.dispose();
  }

  return { show, dispose };
}
