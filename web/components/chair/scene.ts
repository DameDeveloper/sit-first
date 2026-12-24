import {
  Color,
  DirectionalLight,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShadowMaterial,
  Vector3,
  VSMShadowMap,
  WebGLRenderer,
} from 'three';
import { buildChair, type Weights } from './model';
import type { ChairPart, Focus, SceneView } from './parts';

interface Pose {
  /** 의자가 도는 각도와 카메라가 내려다보는 각도(도) */
  yaw: number;
  tilt: number;
  /** 화면 가운데에 올 높이와, 화면에 다 들어와야 할 높이와 폭 */
  y: number;
  height: number;
  width: number;
}

const POSES: Record<Focus, Pose> = {
  all: { yaw: 32, tilt: 11, y: 5.5, height: 12.6, width: 9.5 },
  lumbar: { yaw: 24, tilt: 9, y: 6.7, height: 6.6, width: 10.5 },
  seat: { yaw: 66, tilt: 16, y: 5, height: 6, width: 9.5 },
  column: { yaw: 40, tilt: 7, y: 2.9, height: 7.6, width: 9.5 },
  arms: { yaw: -30, tilt: 14, y: 6.2, height: 6.4, width: 9.5 },
};

/** 고칠 때 부품이 움직이는 방향과 거리 */
const TRAVEL: Record<ChairPart, { axis: 'y' | 'z'; reach: number }> = {
  lumbar: { axis: 'y', reach: 0.55 },
  seat: { axis: 'z', reach: 0.6 },
  column: { axis: 'y', reach: 0.6 },
  arms: { axis: 'y', reach: 0.6 },
};

/** 치수선의 두 끝. from은 그대로 있고 to는 부품을 따라 움직인다. 좌판 높이의 from은 바닥이다. */
const SPANS: Record<ChairPart, { from: Vector3; to: Vector3 }> = {
  lumbar: { from: new Vector3(-2.75, 5.15, -1.9), to: new Vector3(-2.75, 6.9, -1.9) },
  seat: { from: new Vector3(1.6, 4.7, 4), to: new Vector3(1.6, 4.7, 2.5) },
  column: { from: new Vector3(-3.1, 0, 1.6), to: new Vector3(-3.1, 5.1, 1.6) },
  arms: { from: new Vector3(-3.6, 5.1, 0.6), to: new Vector3(-3.6, 7.13, 0.6) },
};

const FOCUSES: Focus[] = ['all', 'lumbar', 'seat', 'column', 'arms'];
const ROLL_SECONDS = 1.5;
/** 고치는 움직임은 두 번 보여 주고 멈춘다. */
const FIX_SECONDS = 4.8;

/** 목표를 따라가는 값. 도중에 목표가 바뀌어도 끊기지 않는다. */
class Spring {
  velocity = 0;
  target: number;
  constructor(
    public value: number,
    private readonly pace: number,
    private readonly damping = 1,
  ) {
    this.target = value;
  }
  step(seconds: number) {
    const force = this.pace ** 2 * (this.target - this.value) - 2 * this.damping * this.pace * this.velocity;
    this.velocity += force * seconds;
    this.value += this.velocity * seconds;
  }
  jump() {
    this.value = this.target;
    this.velocity = 0;
  }
  get resting() {
    return Math.abs(this.target - this.value) < 0.002 && Math.abs(this.velocity) < 0.002;
  }
}

/** 촬영장처럼 위와 옆에 조명판을 세운다. 금속과 천에 비치는 빛이 여기서 나온다. */
function studio(): Scene {
  const room = new Scene();
  room.background = new Color('#8f9698');
  const panels: [x: number, y: number, z: number, width: number, height: number, light: number][] = [
    [0, 9, 1, 9, 7, 7],
    [-9, 3, 3, 4, 9, 4],
    [9, 4, 2, 2.5, 9, 5],
    [0, 3, -9, 10, 3, 2],
    [0, -6, 0, 20, 20, 0.7],
  ];
  for (const [x, y, z, width, height, light] of panels) {
    const panel = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial());
    panel.material.color.setScalar(light);
    panel.position.set(x, y, z);
    panel.lookAt(0, 0, 0);
    room.add(panel);
  }
  return room;
}

export interface ChairSceneOptions {
  host: HTMLElement;
  /** 치수선을 그릴 선과 이름표 */
  line: SVGPathElement;
  label: HTMLElement;
  color: string;
  view: SceneView;
  /** 굴러 들어오는 장면으로 시작할지 */
  enter: boolean;
}

export interface ChairScene {
  update: (view: SceneView) => void;
  dispose: () => void;
}

export function createChairScene({ host, line, label, color, view: firstView, enter }: ChairSceneOptions): ChairScene {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  const canvas = renderer.domElement;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = VSMShadowMap;
  // 셰이더 오류를 확인하면 준비가 끝날 때까지 화면 전체가 멈춘다.
  renderer.debug.checkShaderErrors = false;

  const scene = new Scene();
  const room = studio();
  const generator = new PMREMGenerator(renderer);
  const environment = generator.fromScene(room);
  room.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    object.material.dispose();
  });
  generator.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.6;

  const sun = new DirectionalLight('#ffffff', 2.2);
  sun.position.set(3, 16, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 9;
  sun.shadow.blurSamples = 16;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 8, bottom: -8, near: 2, far: 30 });

  const floor = new Mesh(new PlaneGeometry(80, 40), new ShadowMaterial({ opacity: 0.2 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;

  const chair = buildChair(color);
  chair.root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.castShadow = true;
    object.receiveShadow = true;
  });
  // 그림자를 만드는 빛이 의자를 따라가야 굴러오는 동안에도 그림자가 잘리지 않는다.
  chair.root.add(sun, sun.target);
  scene.add(floor, chair.root);

  const camera = new PerspectiveCamera(24, 1, 0.5, 200);
  const slope = Math.tan(MathUtils.degToRad(camera.fov / 2));

  const start = POSES.all;
  const yaw = new Spring(enter ? -90 : start.yaw, 4.2, 0.72);
  const tilt = new Spring(start.tilt, 4);
  const lift = new Spring(start.y, 4);
  const height = new Spring(start.height, 4);
  const width = new Spring(start.width, 4);
  const aside = new Spring(0, 4);
  const weights = Object.fromEntries(FOCUSES.map((focus) => [focus, new Spring(focus === 'all' ? 1 : 0, 6)])) as Record<
    Focus,
    Spring
  >;
  const springs = [yaw, tilt, lift, height, width, aside, ...Object.values(weights)];

  let view = firstView;
  /** 굴러 들어온 시간(초). 다 들어왔으면 null */
  let rolling: number | null = enter && !calm.matches ? 0 : null;
  /** 고치는 움직임을 보인 시간(초) */
  let fixing: number | null = null;
  let frame = 0;
  let last = 0;
  let onScreen = true;
  /** 셰이더가 준비되기 전에 그리면 그동안 답을 누를 수 없다. */
  let ready = false;
  let disposed = false;
  let size = { width: 0, height: 0 };

  const aim = () => {
    // 들어오는 동안은 전체를 보고, 거의 멈추면 확인할 부위로 다가간다.
    const arriving = rolling !== null && rolling < ROLL_SECONDS * 0.72;
    const focus = arriving ? 'all' : view.focus;
    const pose = POSES[focus];
    yaw.target = arriving ? -90 : pose.yaw;
    tilt.target = pose.tilt;
    lift.target = pose.y;
    height.target = pose.height;
    width.target = pose.width;
    aside.target = view.aside ? 1 : 0;
    for (const key of FOCUSES) weights[key].target = key === focus ? 1 : 0;
  };

  const point = new Vector3();
  const project = (from: Vector3, shift: { axis: 'y' | 'z'; by: number }) => {
    point.copy(from);
    point[shift.axis] += shift.by;
    // 치수선은 의자와 함께 돌지만, 바닥은 좌판을 올려도 그대로다.
    point.applyAxisAngle(chair.upper.up, chair.upper.rotation.y).project(camera);
    return { x: ((point.x + 1) / 2) * size.width, y: ((1 - point.y) / 2) * size.height };
  };

  const drawDimension = (offset: number) => {
    const part = view.focus;
    const settled = Math.abs(yaw.target - yaw.value) < 6 && Math.abs(height.target - height.value) < 0.4;
    const shown = part !== 'all' && rolling === null && settled;
    line.style.opacity = label.style.opacity = shown ? '1' : '0';
    if (part === 'all') return;
    const { axis } = TRAVEL[part];
    const a = project(SPANS[part].from, { axis, by: 0 });
    const b = project(SPANS[part].to, { axis, by: offset });
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const tick = { x: ((b.y - a.y) / length) * 5, y: ((a.x - b.x) / length) * 5 };
    const end = ({ x, y }: { x: number; y: number }) => `M${x - tick.x} ${y - tick.y}L${x + tick.x} ${y + tick.y}`;
    line.setAttribute('d', `M${a.x} ${a.y}L${b.x} ${b.y}${end(a)}${end(b)}`);
    // 누운 치수선은 이름을 선 위에, 선 치수선은 왼쪽에 놓는다.
    label.classList.toggle('level', Math.abs(b.x - a.x) > Math.abs(b.y - a.y));
    label.style.transform = `translate(${(a.x + b.x) / 2}px, ${(a.y + b.y) / 2}px)`;
  };

  const draw = () => {
    const part = view.focus;
    const travel = part === 'all' ? null : TRAVEL[part];
    const offset =
      travel && fixing !== null ? travel.reach * Math.sin((fixing / FIX_SECONDS) * Math.PI * 4) : 0;
    chair.lumbar.position.y = part === 'lumbar' ? offset : 0;
    chair.seat.position.z = part === 'seat' ? offset : 0;
    chair.upper.position.y = part === 'column' ? offset : 0;
    chair.arms.position.y = part === 'arms' ? offset : 0;
    chair.upper.rotation.y = MathUtils.degToRad(yaw.value);

    const aspect = size.width / size.height;
    // 옆에 글이 있으면 남은 폭에 맞추고 그 가운데로 옮긴다.
    const free = 1 - 0.3 * aside.value * MathUtils.clamp((900 - size.width) / 300, 0, 1);
    const distance = Math.max(height.value, width.value / (aspect * free)) / (2 * slope) + 2;
    const pitch = MathUtils.degToRad(tilt.value);
    camera.position.set(0, lift.value + Math.sin(pitch) * distance, Math.cos(pitch) * distance);
    camera.lookAt(0, lift.value, 0);
    camera.aspect = aspect;
    camera.setViewOffset(
      size.width,
      size.height,
      (-(1 - free) / 2) * size.width,
      0,
      size.width,
      size.height,
    );
    camera.updateMatrixWorld();

    if (rolling !== null) {
      const remaining = (1 - Math.min(1, rolling / ROLL_SECONDS)) ** 3;
      chair.root.position.x = remaining * (slope * distance * aspect + 5);
    } else {
      chair.root.position.x = 0;
    }
    chair.paint(Object.fromEntries(FOCUSES.map((key) => [key, weights[key].value])) as Weights);
    renderer.render(scene, camera);
    drawDimension(offset);
  };

  const tick = (now: number) => {
    frame = 0;
    const seconds = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (rolling !== null) {
      rolling += seconds;
      if (rolling >= ROLL_SECONDS) rolling = null;
    }
    if (fixing !== null) {
      fixing += seconds;
      if (fixing >= FIX_SECONDS) fixing = null;
    }
    aim();
    for (let step = 0; step < 4; step += 1) springs.forEach((spring) => spring.step(seconds / 4));
    draw();
    if (rolling !== null || fixing !== null || springs.some((spring) => !spring.resting)) wake();
  };

  /** 바뀌는 것이 있을 때만 그린다. */
  const wake = () => {
    if (!ready || frame || !onScreen || document.hidden || !size.width || !size.height) return;
    if (calm.matches) {
      rolling = null;
      fixing = null;
      aim();
      springs.forEach((spring) => spring.jump());
      draw();
      return;
    }
    frame = requestAnimationFrame(tick);
  };
  const resume = () => {
    last = performance.now();
    wake();
  };

  const resizer = new ResizeObserver(([entry]) => {
    if (!entry) return;
    size = { width: entry.contentRect.width, height: entry.contentRect.height };
    if (!size.width || !size.height) return;
    renderer.setSize(size.width, size.height);
    if (!ready) return;
    // 크기를 바꾸면 캔버스가 지워지므로 멈춰 있을 때도 바로 다시 그린다.
    draw();
    resume();
  });
  const watcher = new IntersectionObserver(([entry]) => {
    onScreen = entry?.isIntersecting ?? true;
    if (onScreen) {
      resume();
    } else {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  });

  for (const caster of chair.casters) caster.rotation.y = -(caster.parent?.rotation.y ?? 0);
  aim();
  if (rolling === null) springs.forEach((spring) => spring.jump());
  host.prepend(canvas);
  resizer.observe(host);
  watcher.observe(host);
  document.addEventListener('visibilitychange', resume);
  canvas.addEventListener('webglcontextrestored', resume);
  void renderer.compileAsync(scene, camera).then(() => {
    if (disposed) return;
    ready = true;
    resume();
  });

  return {
    update: (next) => {
      const moved = next.focus !== view.focus || next.fixing !== view.fixing;
      view = next;
      if (moved) fixing = next.fixing ? 0 : null;
      resume();
    },
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(frame);
      resizer.disconnect();
      watcher.disconnect();
      document.removeEventListener('visibilitychange', resume);
      canvas.removeEventListener('webglcontextrestored', resume);
      chair.dispose();
      floor.geometry.dispose();
      floor.material.dispose();
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
