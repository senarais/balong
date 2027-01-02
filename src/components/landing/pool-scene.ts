// The pool on the landing page, drawn with three.js: one body of water (the shared USDC reserve) with the
// stock tokens floating in it. Loaded only in the browser, and only when WebGL works and motion is allowed.
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  NeutralToneMapping,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  PMREMGenerator,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  type ShaderMaterial,
} from "three";
import { Reflector } from "three/addons/objects/Reflector.js";

export type PoolCoin = { symbol: string; color: string };

export type PoolSceneOptions = {
  coins: PoolCoin[];
  water: string;
  /** One finished picture instead of a running scene: no falling coins, no loop. */
  still?: boolean;
  /** Called when the device can't keep up, so the page can show the picture instead. */
  onTooSlow?: () => void;
  /** The first frame is on screen. */
  onReady?: () => void;
};

export type PoolSceneHandle = { dispose: () => void };

/** How many rings the water can carry at once. */
const RINGS = 16;
const COIN_HALF = 0.13;

// ---- where each coin rests: x, z, size, how much of it is under water, and its tilt (x, y, z) ----
type Spot = { x: number; z: number; size: number; dip: number; tilt: [number, number, number] };

const WIDE: Spot[] = [
  { x: 3.35, z: 1.5, size: 1.42, dip: 0.12, tilt: [0.98, 0.16, -0.24] },
  { x: -0.35, z: 2.9, size: 1.02, dip: 0.1, tilt: [0.72, -0.1, 0.16] },
  { x: -3.75, z: 1.3, size: 1.26, dip: 0.14, tilt: [0.9, 0.08, 0.26] },
  { x: 1.2, z: -1.9, size: 1.1, dip: 0.16, tilt: [1.1, -0.25, 0.14] },
  { x: 6.4, z: -2.8, size: 1.25, dip: 0.14, tilt: [0.95, -0.25, 0.22] },
  { x: -2.4, z: -3.4, size: 0.95, dip: 0.24, tilt: [1.15, 0.3, -0.18] },
];

const TALL: Spot[] = [
  { x: 1.05, z: 1.2, size: 1.14, dip: 0.12, tilt: [1.0, 0.12, -0.22] },
  { x: -0.95, z: 2.9, size: 0.84, dip: 0.1, tilt: [0.8, -0.1, 0.2] },
  { x: -1.45, z: -0.3, size: 0.98, dip: 0.14, tilt: [0.84, 0.05, 0.22] },
  { x: 0.35, z: -3.2, size: 0.95, dip: 0.16, tilt: [1.1, -0.25, 0.14] },
  { x: 2.9, z: -3.2, size: 1, dip: 0.14, tilt: [0.95, -0.25, 0.24] },
  { x: -2.3, z: -5.4, size: 0.95, dip: 0.2, tilt: [1.15, 0.3, -0.18] },
];

// ---- calm swell, the same formula in the shader and for the coins ----
const SWELL: [number, number, number, number][] = [
  // direction x, direction z, frequency, height
  [0.9, 0.42, 0.85, 0.034],
  [-0.5, 0.87, 1.35, 0.02],
  [0.25, -0.97, 2.3, 0.009],
  [-0.94, -0.34, 3.6, 0.0042],
  [0.66, 0.75, 6.1, 0.0016],
];

function swellAt(x: number, z: number, t: number) {
  let y = 0;
  let dx = 0;
  let dz = 0;
  for (const [ax, az, f, a] of SWELL) {
    const p = (x * ax + z * az) * f + t * Math.sqrt(f) * 0.9;
    y += Math.sin(p) * a;
    dx += Math.cos(p) * a * f * ax;
    dz += Math.cos(p) * a * f * az;
  }
  return { y, dx, dz };
}

const swellGlsl = SWELL.map(
  ([ax, az, f, a]) => `
    p = dot(xz, vec2(${ax.toFixed(3)}, ${az.toFixed(3)})) * ${f.toFixed(3)} + uTime * ${(Math.sqrt(f) * 0.9).toFixed(4)};
    g += cos(p) * ${(a * f).toFixed(5)} * vec2(${ax.toFixed(3)}, ${az.toFixed(3)});`,
).join("");

const waterShader = {
  name: "PoolWater",
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    uTime: { value: 0 },
    uFade: { value: 1 },
    uWater: { value: new Color() },
    uDeep: { value: new Color() },
    uRings: { value: [] as Vector4[] },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vMirror;
    varying vec3 vWorld;
    void main() {
      vMirror = textureMatrix * vec4(position, 1.0);
      vec4 world = modelMatrix * vec4(position, 1.0);
      vWorld = world.xyz;
      gl_Position = projectionMatrix * viewMatrix * world;
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uFade;
    uniform vec3 uWater;
    uniform vec3 uDeep;
    uniform vec4 uRings[${RINGS}]; // x, z, age, strength
    varying vec4 vMirror;
    varying vec3 vWorld;

    vec2 slope(vec2 xz) {
      vec2 g = vec2(0.0);
      float p;
      ${swellGlsl}
      for (int i = 0; i < ${RINGS}; i++) {
        vec4 r = uRings[i];
        if (r.w < 0.0005) continue;
        vec2 away = xz - r.xy;
        float d = length(away) + 0.0001;
        float front = r.z * 1.55;
        float band = (d - front) * 2.6;
        float env = exp(-band * band) * r.w / (1.0 + d * 0.55);
        g += (away / d) * cos((d - front) * 9.0) * env;
      }
      return g;
    }

    // A long studio light in the sky, seen in the water as a soft streak.
    float lamp(vec3 r, vec3 dir, vec3 side, float wide, float high) {
      float a = dot(r, side);
      float b = dot(r, cross(dir, side));
      float inFront = step(0.0, dot(r, dir));
      return inFront * smoothstep(wide, wide * 0.72, abs(a)) * smoothstep(high, high * 0.45, abs(b));
    }

    void main() {
      vec3 toEye = cameraPosition - vWorld;
      float far = length(toEye);
      vec3 v = toEye / far;
      vec2 g = slope(vWorld.xz) * mix(1.0, 0.35, smoothstep(6.0, 26.0, far));
      vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
      float facing = max(dot(n, v), 0.0);
      float fres = 0.03 + 0.97 * pow(1.0 - facing, 4.2);

      vec4 uv = vMirror;
      uv.xy += n.xz * 0.34 * uv.w * smoothstep(40.0, 4.0, far);
      vec3 mirror = texture2DProj(tDiffuse, uv).rgb;

      vec3 r = reflect(-v, n);
      float light = 0.0;
      light += lamp(r, normalize(vec3(-0.35, 0.62, -0.7)), normalize(vec3(0.9, 0.0, -0.45)), 0.62, 0.055) * 1.5;
      light += lamp(r, normalize(vec3(0.55, 0.9, -0.35)), normalize(vec3(0.3, 0.0, 0.95)), 0.5, 0.07) * 0.9;

      // Looking straight down you see the water itself; its slopes catch light and lose it.
      float catchLight = clamp(0.5 + (g.x * 0.9 - g.y * 1.6) * 2.4, 0.0, 1.0);
      vec3 body = mix(uDeep, uWater, catchLight);
      vec3 col = mix(body, mirror, clamp(fres + 0.06, 0.0, 1.0)) + vec3(0.93, 0.95, 1.0) * light;

      float haze = smoothstep(9.0, 21.0, far);
      col *= (1.0 - haze) * uFade;
      float seeThrough = mix(0.86, 1.0, smoothstep(0.05, 0.5, fres));
      gl_FragColor = vec4(col, max(seeThrough, haze));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

// ---- coin: one turned profile with a raised rim and a milled edge ----
function coinGeometry(): BufferGeometry {
  const around = 288;
  // radius, height; from the middle of the top face, over the rim, to the middle of the bottom face
  const top: [number, number][] = [
    [0, COIN_HALF - 0.035],
    [0.8, COIN_HALF - 0.035],
    [0.815, COIN_HALF - 0.028],
    [0.835, COIN_HALF - 0.005],
    [0.85, COIN_HALF],
    [0.945, COIN_HALF],
    [0.975, COIN_HALF - 0.01],
    [0.992, COIN_HALF - 0.032],
    [1, COIN_HALF - 0.05],
  ];
  const profile = [...top, ...top.map(([r, y]) => [r, -y] as [number, number]).reverse()];
  const position: number[] = [];
  const index: number[] = [];
  profile.forEach(([r, y]) => {
    const milled = r >= 0.999 ? 0.01 : 0;
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * Math.PI * 2;
      const radius = r - milled * (0.5 + 0.5 * Math.cos(a * 72));
      position.push(Math.cos(a) * radius, y, Math.sin(a) * radius);
    }
  });
  for (let ring = 0; ring < profile.length - 1; ring++) {
    for (let i = 0; i < around; i++) {
      const a = ring * (around + 1) + i;
      const b = a + around + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** The tone mapper takes a little off the darker channels; give it back so the water keeps its hue. */
function waterColor(color: string, amount: number): Color {
  const c = new Color(color).multiplyScalar(amount);
  return c.setRGB(c.r + 0.04, c.g + 0.04, c.b + 0.04);
}

/** A dark studio with a few long lights: sharp streaks on the coins, no grey wash over their colour. */
function studioLights() {
  const scene = new Scene();
  scene.background = new Color(0x2b2d33);
  const shape = new PlaneGeometry(1, 1);
  const materials: MeshBasicMaterial[] = [];
  const lamp = (x: number, y: number, z: number, w: number, h: number, power: number) => {
    const material = new MeshBasicMaterial({ color: new Color(power, power, power), side: DoubleSide });
    materials.push(material);
    const mesh = new Mesh(shape, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, 1);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  };
  lamp(-9, 3, -2.5, 1.6, 9, 9);
  lamp(8, 5, -1, 1.2, 9, 7);
  lamp(0, 9, -5, 12, 1.4, 8);
  lamp(2, 11, 3, 9, 0.7, 5);
  return {
    scene,
    dispose: () => {
      shape.dispose();
      for (const material of materials) material.dispose();
    },
  };
}

function faceTextures(symbol: string, color: string, font: string) {
  const size = 1024;
  const draw = (ink: string, ground: string, soft: string) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const c = canvas.getContext("2d");
    if (!c) return canvas;
    c.fillStyle = ground;
    c.fillRect(0, 0, size, size);
    c.textAlign = "center";
    c.textBaseline = "middle";
    // The stock's letters large, the issuer's ending smaller right behind them.
    const split = symbol.match(/^([A-Z]+)(.*)$/);
    const main = split ? split[1] : symbol;
    const end = split ? split[2] : "";
    let px = 330;
    c.font = `600 ${px}px ${font}`;
    const fit = (size * 0.74) / c.measureText(main + end).width;
    px = Math.min(px, px * fit);
    c.font = `600 ${px}px ${font}`;
    c.letterSpacing = `${-px * 0.035}px`;
    const total = c.measureText(main + end).width;
    const mainWidth = c.measureText(main).width;
    c.textAlign = "left";
    c.fillStyle = ink;
    c.fillText(main, (size - total) / 2, size / 2 + px * 0.03);
    c.fillStyle = soft;
    c.fillText(end, (size - total) / 2 + mainWidth, size / 2 + px * 0.03);
    return canvas;
  };
  const light = new Color(color).lerp(new Color("#ffffff"), 0.55).getStyle();
  const map = new CanvasTexture(draw("#ffffff", color, light));
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const bump = new CanvasTexture(draw("#ffffff", "#000000", "#ffffff"));
  bump.anisotropy = 4;
  return { map, bump };
}

type Floating = {
  group: Group;
  spot: Spot;
  phase: number;
  /** Height above its resting place, and its speed; starts high for the drop. */
  lift: number;
  speed: number;
  waitUntil: number;
  wet: boolean;
  lean: Vector2;
  leanSpeed: Vector2;
};

/** Throws when WebGL can't start; the caller keeps the picture then. */
export function createPoolScene(canvas: HTMLCanvasElement, options: PoolSceneOptions): PoolSceneHandle {
  const still = options.still ?? false;
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.setClearColor(0x000000, 1);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const studio = studioLights();
  const environment = pmrem.fromScene(studio.scene, 0.02).texture;
  studio.dispose();
  scene.environment = environment;
  const key = new DirectionalLight(0xffffff, 2.5);
  key.position.set(-5, 8, 7);
  scene.add(key);

  const camera = new PerspectiveCamera(30, 1, 0.1, 80);

  const water = new Reflector(new PlaneGeometry(70, 46, 28, 18), {
    shader: waterShader,
    textureWidth: 1024,
    textureHeight: 640,
    multisample: 4,
  });
  water.rotation.x = -Math.PI / 2;
  water.position.z = -12;
  const waterMaterial = water.material as ShaderMaterial;
  waterMaterial.transparent = true;
  const rings = Array.from({ length: RINGS }, () => new Vector4(0, 0, 99, 0));
  waterMaterial.uniforms.uRings.value = rings;
  waterMaterial.uniforms.uWater.value = waterColor(options.water, 1.75);
  waterMaterial.uniforms.uDeep.value = waterColor(options.water, 0.62);
  scene.add(water);

  // ---- coins ----
  const body = coinGeometry();
  const faceShape = new CircleGeometry(0.802, 96);
  const font = getComputedStyle(canvas).fontFamily || "sans-serif";
  const trash: { dispose: () => void }[] = [body, faceShape, environment, pmrem, water, renderer];
  const coins: Floating[] = options.coins.slice(0, WIDE.length).map((coin, i) => {
    const look = { roughness: 0.3, metalness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08 };
    const metal = new MeshPhysicalMaterial({ color: coin.color, ...look });
    const { map, bump } = faceTextures(coin.symbol, coin.color, font);
    const face = new MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 1.1, ...look });
    trash.push(metal, face, map, bump);
    const group = new Group();
    group.add(new Mesh(body, metal));
    const top = new Mesh(faceShape, face);
    top.rotation.x = -Math.PI / 2;
    top.position.y = COIN_HALF - 0.034;
    group.add(top);
    scene.add(group);
    return {
      group,
      spot: WIDE[i],
      phase: i * 1.7,
      lift: still ? 0 : 7.5 + i * 0.4,
      speed: 0,
      waitUntil: still ? 0 : 0.25 + [0, 2, 1, 3, 4, 5][i % 6] * 0.24,
      wet: still,
      lean: new Vector2(),
      leanSpeed: new Vector2(),
    };
  });

  // ---- rings ----
  let nextRing = 0;
  const ring = (x: number, z: number, strength: number) => {
    rings[nextRing].set(x, z, 0, strength);
    nextRing = (nextRing + 1) % RINGS;
  };
  if (still) {
    // A few rings already on their way, so the picture isn't flat water.
    coins.forEach((coin, i) => {
      ring(coin.spot.x, coin.spot.z, 0.22);
      rings[i].z = 0.9 + i * 0.22;
    });
  }

  // ---- size ----
  let scroll = 0;
  let width = 0;
  let height = 0;
  const eye = new Vector2();
  const eyeTarget = new Vector2();
  const place = () => {
    const tall = width / height < 0.95;
    const z = tall ? 11.5 : 10.4;
    const y = tall ? 4.3 : 3.5;
    camera.fov = tall ? 38 : 30;
    camera.position.set(eye.x * 0.5, y + scroll * 2.6 + eye.y * 0.18, z - scroll * 1.2);
    camera.lookAt(eye.x * 0.18, tall ? 1.75 : 1.62, -0.6);
    camera.updateProjectionMatrix();
  };
  const resize = () => {
    const box = canvas.parentElement?.getBoundingClientRect();
    if (!box || box.width < 2 || box.height < 2) return;
    width = box.width;
    height = box.height;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width < 700 ? 2 : 1.75));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const spots = width / height < 0.95 ? TALL : WIDE;
    coins.forEach((coin, i) => {
      coin.spot = spots[i];
    });
    place();
  };
  resize();

  // ---- pointer: it draws rings, and coins near it lean away ----
  const ray = new Raycaster();
  const surface = new Plane(new Vector3(0, 1, 0), 0);
  const hit = new Vector3();
  const last = new Vector2(99, 99);
  const touchWater = (event: PointerEvent, strength: number, always: boolean) => {
    const box = canvas.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * 2 - 1;
    const py = -(((event.clientY - box.top) / box.height) * 2 - 1);
    eyeTarget.set(px, py);
    ray.setFromCamera(new Vector2(px, py), camera);
    if (!ray.ray.intersectPlane(surface, hit) || hit.z < -9) return;
    const moved = Math.hypot(hit.x - last.x, hit.z - last.y);
    if (!always && moved < 0.55) return;
    last.set(hit.x, hit.z);
    ring(hit.x, hit.z, strength);
    for (const coin of coins) {
      const ax = coin.group.position.x - hit.x;
      const az = coin.group.position.z - hit.z;
      const d = Math.hypot(ax, az);
      if (d > 2.6) continue;
      const push = ((2.6 - d) / 2.6) * strength * 5;
      coin.leanSpeed.x += (az / (d + 0.3)) * push;
      coin.leanSpeed.y -= (ax / (d + 0.3)) * push;
      if (always && d < coin.spot.size) coin.speed -= 2.2;
    }
  };
  const onMove = (event: PointerEvent) => touchWater(event, 0.13, false);
  const onDown = (event: PointerEvent) => touchWater(event, 0.42, true);
  const onScroll = () => {
    const box = canvas.getBoundingClientRect();
    scroll = Math.min(1, Math.max(0, -box.top / Math.max(1, box.height)));
  };

  // ---- one step ----
  const place3 = (coin: Floating, t: number) => {
    const { spot } = coin;
    const wave = swellAt(spot.x, spot.z, t);
    const calm = coin.wet ? 1 : 0;
    const rest = spot.size * Math.sin(spot.tilt[0]) * (1 - 2 * spot.dip);
    coin.group.position.set(spot.x, wave.y * 2.2 * calm + rest + coin.lift, spot.z);
    coin.group.scale.setScalar(spot.size);
    const sway = Math.sin(t * 0.55 + coin.phase) * 0.045 * calm;
    coin.group.rotation.set(
      spot.tilt[0] + wave.dz * 2 * calm + coin.lean.x + coin.lift * 0.16,
      spot.tilt[1] + Math.sin(t * 0.31 + coin.phase) * 0.06 * calm,
      spot.tilt[2] - wave.dx * 2 * calm + sway + coin.lean.y - coin.lift * 0.1,
      "ZXY",
    );
  };
  const step = (t: number, dt: number) => {
    waterMaterial.uniforms.uTime.value = t;
    waterMaterial.uniforms.uFade.value = still ? 1 : Math.min(1, t / 0.9);
    for (const r of rings) {
      if (r.w <= 0) continue;
      r.z += dt;
      r.w *= Math.exp(-dt * 0.85);
      if (r.w < 0.001) r.w = 0;
    }
    for (const coin of coins) {
      if (t >= coin.waitUntil) {
        if (!coin.wet) {
          coin.speed -= 19 * dt;
          coin.lift += coin.speed * dt;
          if (coin.lift <= 0) {
            coin.wet = true;
            ring(coin.spot.x, coin.spot.z, 0.95);
            coin.speed = -3.4;
            coin.leanSpeed.set(1.3 * Math.sin(coin.phase + 1), 1.3 * Math.cos(coin.phase));
          }
        } else {
          coin.speed += (-coin.lift * 26 - coin.speed * 3.1) * dt;
          coin.lift += coin.speed * dt;
        }
      }
      coin.leanSpeed.x += (-coin.lean.x * 16 - coin.leanSpeed.x * 2.1) * dt;
      coin.leanSpeed.y += (-coin.lean.y * 16 - coin.leanSpeed.y * 2.1) * dt;
      coin.lean.x += coin.leanSpeed.x * dt;
      coin.lean.y += coin.leanSpeed.y * dt;
      place3(coin, t);
    }
    eye.lerp(eyeTarget, 1 - Math.exp(-dt * 2.2));
    place();
  };

  const dispose = () => {
    for (const item of trash) item.dispose();
  };

  if (still) {
    step(4.2, 0);
    renderer.render(scene, camera);
    options.onReady?.();
    const onResize = () => {
      resize();
      step(4.2, 0);
      renderer.render(scene, camera);
    };
    window.addEventListener("resize", onResize);
    return {
      dispose: () => {
        window.removeEventListener("resize", onResize);
        dispose();
      },
    };
  }

  // ---- loop, only while the pool is on screen ----
  let frame = 0;
  let time = 0;
  let before = 0;
  let onScreen = true;
  let ready = false;
  let measured = 0;
  let slowMs = 0;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    const raw = before ? now - before : 16;
    before = now;
    // Long gaps (a hidden tab, a busy page) don't count and don't make the coins jump.
    const dt = Math.min(raw, 40) / 1000;
    time += dt;
    step(time, dt);
    renderer.render(scene, camera);
    if (!ready) {
      ready = true;
      options.onReady?.();
    }
    if (raw < 1000) {
      measured += 1;
      slowMs += raw;
      if (measured === 45) {
        if (slowMs / measured > 90) options.onTooSlow?.();
        measured = 0;
        slowMs = 0;
      }
    }
  };
  const start = () => {
    if (!frame && onScreen && !document.hidden) {
      before = 0;
      frame = requestAnimationFrame(loop);
    }
  };
  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };
  const seen = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen) start();
    else stop();
  });
  seen.observe(canvas);
  const onVisibility = () => (document.hidden ? stop() : start());
  const sizes = new ResizeObserver(() => {
    resize();
    renderer.render(scene, camera);
  });
  if (canvas.parentElement) sizes.observe(canvas.parentElement);
  const area = canvas.parentElement ?? canvas;
  area.addEventListener("pointermove", onMove);
  area.addEventListener("pointerdown", onDown);
  window.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("visibilitychange", onVisibility);
  start();

  return {
    dispose: () => {
      stop();
      seen.disconnect();
      sizes.disconnect();
      area.removeEventListener("pointermove", onMove);
      area.removeEventListener("pointerdown", onDown);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVisibility);
      dispose();
    },
  };
}
