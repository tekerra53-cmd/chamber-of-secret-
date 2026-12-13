import * as THREE from "three";
import {
  DEATH_BY_SPEED_TICK_MS,
  type DeathBySpeedHazard,
  type DeathBySpeedPickup,
  type DeathBySpeedState,
} from "@/lib/death-by-speed-engine";

const LANE_SPACING = 2.45;
const PLAYER_Z = 0;
const PLAYER_COLLISION_Y = 390;
const WORLD_UNITS_PER_GAME_PIXEL = 0.1;
const SEGMENT_LENGTH = 24;
const SEGMENT_COUNT = 8;
const TRACK_LENGTH = SEGMENT_LENGTH * SEGMENT_COUNT;

export const RUNNER_CHARACTERS = [
  {
    id: "scout",
    name: "Asha",
    title: "Jungle Scout",
    outfit: "#9a4033",
    cloak: "#702f29",
    leather: "#493126",
    skin: "#bd805b",
    hair: "#211815",
    accent: "#d6ad61",
    headwear: "band",
    build: 0.94,
  },
  {
    id: "guardian",
    name: "Koa",
    title: "Temple Guardian",
    outfit: "#315762",
    cloak: "#263f49",
    leather: "#34302a",
    skin: "#8d5d42",
    hair: "#191716",
    accent: "#d3ad69",
    headwear: "helmet",
    build: 1.08,
  },
  {
    id: "wayfinder",
    name: "Nima",
    title: "Sun Wayfinder",
    outfit: "#697640",
    cloak: "#4b5a31",
    leather: "#49372b",
    skin: "#d29a70",
    hair: "#38231d",
    accent: "#d59b49",
    headwear: "hood",
    build: 0.98,
  },
] as const;
export type RunnerCharacterId = (typeof RUNNER_CHARACTERS)[number]["id"];

export const RUNNER_BOARDS = [
  { id: "sunfire", name: "Sunfire", color: "#c94732", accent: "#f2c56b" },
  { id: "jade", name: "Jade Fang", color: "#2c756b", accent: "#d6c06c" },
  { id: "moonstone", name: "Moonstone", color: "#415c91", accent: "#c4d8ec" },
] as const;
export type RunnerBoardId = (typeof RUNNER_BOARDS)[number]["id"];

type RunnerVisual = {
  root: THREE.Group;
  body: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  tunic: THREE.MeshStandardMaterial;
  board: THREE.Group;
  boardMaterial: THREE.MeshStandardMaterial;
  boardAccentMaterial: THREE.MeshStandardMaterial;
};

function box(
  parent: THREE.Object3D,
  geometry: THREE.BoxGeometry,
  material: THREE.Material,
  position: [number, number, number],
) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  parent.add(mesh);
  return mesh;
}

function cylinder(
  parent: THREE.Object3D,
  geometry: THREE.CylinderGeometry,
  material: THREE.Material,
  position: [number, number, number],
) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  parent.add(mesh);
  return mesh;
}

function createRoadTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not create the temple track texture.");

  context.fillStyle = "#665b46";
  context.fillRect(0, 0, canvas.width, canvas.height);
  let noiseState = 9137;
  const random = () => {
    noiseState = (Math.imul(noiseState, 1664525) + 1013904223) >>> 0;
    return noiseState / 0x100000000;
  };
  const tileSize = 128;
  for (let row = 0; row < 4; row += 1) {
    for (let column = 0; column < 4; column += 1) {
      const shade = Math.floor(72 + random() * 38);
      const left = column * tileSize + 3;
      const top = row * tileSize + 3;
      context.fillStyle = `rgb(${shade},${shade - 6},${shade - 18})`;
      context.fillRect(left, top, tileSize - 6, tileSize - 6);
      context.fillStyle = "rgba(228,202,150,.12)";
      context.fillRect(left + 8, top + 8, tileSize - 22, 3);
      context.fillStyle = "rgba(10,9,7,.2)";
      context.fillRect(left, top + tileSize - 12, tileSize - 6, 8);
      for (let speck = 0; speck < 18; speck += 1) {
        context.fillStyle = random() > 0.5 ? "rgba(225,204,165,.13)" : "rgba(14,12,9,.16)";
        context.fillRect(left + random() * (tileSize - 12), top + random() * (tileSize - 12), 2, 2);
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 70);
  texture.anisotropy = 4;
  return texture;
}

function createSkyTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not create the jungle sky texture.");

  const sky = context.createLinearGradient(0, 0, 0, canvas.height);
  sky.addColorStop(0, "#07120f");
  sky.addColorStop(0.52, "#1c2a20");
  sky.addColorStop(0.76, "#81603c");
  sky.addColorStop(1, "#1b251c");
  context.fillStyle = sky;
  context.fillRect(0, 0, canvas.width, canvas.height);

  const glow = context.createRadialGradient(512, 350, 8, 512, 350, 230);
  glow.addColorStop(0, "rgba(255,195,112,.82)");
  glow.addColorStop(0.22, "rgba(226,151,73,.34)");
  glow.addColorStop(1, "rgba(226,151,73,0)");
  context.fillStyle = glow;
  context.fillRect(260, 100, 504, 412);

  context.fillStyle = "rgba(8,18,13,.64)";
  context.beginPath();
  context.moveTo(0, 326);
  for (let x = 0; x <= canvas.width; x += 64) {
    const height = 276 + Math.sin(x * 0.018) * 28 + Math.cos(x * 0.041) * 13;
    context.lineTo(x, height);
  }
  context.lineTo(canvas.width, canvas.height);
  context.lineTo(0, canvas.height);
  context.closePath();
  context.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createRunner(
  scene: THREE.Scene,
  character: (typeof RUNNER_CHARACTERS)[number],
): RunnerVisual {
  const materials = {
    outfit: new THREE.MeshStandardMaterial({ color: character.outfit, roughness: 0.82 }),
    cloak: new THREE.MeshStandardMaterial({ color: character.cloak, roughness: 0.9 }),
    leather: new THREE.MeshStandardMaterial({ color: character.leather, roughness: 0.9 }),
    skin: new THREE.MeshStandardMaterial({ color: character.skin, roughness: 0.86 }),
    hair: new THREE.MeshStandardMaterial({ color: character.hair, roughness: 0.96 }),
    accent: new THREE.MeshStandardMaterial({
      color: character.accent,
      metalness: 0.34,
      roughness: 0.52,
    }),
  };
  const root = new THREE.Group();
  scene.add(root);
  const body = new THREE.Group();
  body.scale.x = character.build;
  root.add(body);

  cylinder(
    body,
    new THREE.CylinderGeometry(0.24, 0.36, 0.82, 8),
    materials.outfit,
    [0, 1.2, 0],
  );
  box(body, new THREE.BoxGeometry(0.72, 0.12, 0.4), materials.accent, [0, 0.94, 0]);
  const sash = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.78, 0.055), materials.accent);
  sash.position.set(0.11, 1.25, -0.22);
  sash.rotation.z = 0.34;
  body.add(sash);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), materials.skin);
  head.position.set(0, 1.84, 0);
  body.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.235, 10, 8), materials.hair);
  hair.scale.set(1, 0.72, 1.12);
  hair.position.set(0, 1.95, 0.025);
  body.add(hair);
  const hairTail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.36, 6), materials.hair);
  hairTail.rotation.x = Math.PI / 2;
  hairTail.position.set(0, 1.76, 0.26);
  body.add(hairTail);

  if (character.headwear === "band") {
    const headband = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 6, 12), materials.accent);
    headband.rotation.x = Math.PI / 2;
    headband.position.y = 1.91;
    body.add(headband);
  } else if (character.headwear === "helmet") {
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), materials.accent);
    helmet.scale.set(1, 0.55, 1.08);
    helmet.position.set(0, 2.01, 0.015);
    body.add(helmet);
    box(body, new THREE.BoxGeometry(0.52, 0.09, 0.32), materials.accent, [0, 1.91, -0.02]);
  } else {
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.29, 10, 8), materials.cloak);
    hood.scale.set(1, 1.12, 1.16);
    hood.position.set(0, 1.94, 0.035);
    body.add(hood);
    const faceOpening = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 10, 8),
      materials.skin,
    );
    faceOpening.scale.set(0.82, 0.84, 0.55);
    faceOpening.position.set(0, 1.83, -0.11);
    body.add(faceOpening);
  }

  const cape = new THREE.Mesh(
    new THREE.ConeGeometry(0.4, 0.78, 4, 1, true),
    materials.cloak,
  );
  cape.rotation.z = Math.PI;
  cape.position.set(0, 0.92, 0.2);
  body.add(cape);

  const makeLimb = (x: number, y: number, length: number, radius: number, material: THREE.Material) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const segment = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.75, radius, length, 7),
      material,
    );
    segment.position.y = -length / 2;
    pivot.add(segment);
    const joint = new THREE.Mesh(new THREE.SphereGeometry(radius, 8, 6), material);
    joint.position.y = -length;
    pivot.add(joint);
    body.add(pivot);
    return pivot;
  };

  const leftArm = makeLimb(-0.38, 1.48, 0.52, 0.105, materials.outfit);
  const rightArm = makeLimb(0.38, 1.48, 0.52, 0.105, materials.outfit);
  const leftLeg = makeLimb(-0.17, 0.78, 0.54, 0.13, materials.leather);
  const rightLeg = makeLimb(0.17, 0.78, 0.54, 0.13, materials.leather);

  for (const x of [-0.17, 0.17]) {
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.16, 0.42), materials.hair);
    boot.position.set(x, 0.25, -0.08);
    body.add(boot);
    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.27), materials.accent);
    cuff.position.set(x, 0.65, 0);
    body.add(cuff);
  }

  const board = new THREE.Group();
  const boardMaterial = new THREE.MeshStandardMaterial({
    color: RUNNER_BOARDS[0].color,
    roughness: 0.45,
    metalness: 0.16,
  });
  const boardAccentMaterial = new THREE.MeshStandardMaterial({
    color: RUNNER_BOARDS[0].accent,
    emissive: RUNNER_BOARDS[0].accent,
    emissiveIntensity: 0.18,
    roughness: 0.42,
  });
  const deck = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.14, 1.48, 5, 10),
    boardMaterial,
  );
  deck.rotation.z = -Math.PI / 2;
  deck.position.y = 0.13;
  board.add(deck);
  box(board, new THREE.BoxGeometry(1.2, 0.035, 0.05), boardAccentMaterial, [0, 0.27, 0]);
  for (const x of [-0.35, 0.35]) {
    box(board, new THREE.BoxGeometry(0.22, 0.12, 0.3), materials.leather, [x, 0.27, 0]);
    box(board, new THREE.BoxGeometry(0.24, 0.025, 0.31), boardAccentMaterial, [x, 0.34, 0]);
  }
  root.add(board);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.8, 24),
    new THREE.MeshBasicMaterial({ color: 0x050605, transparent: true, opacity: 0.38, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  scene.add(shadow);
  root.userData.shadow = shadow;
  return {
    root,
    body,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    tunic: materials.outfit,
    board,
    boardMaterial,
    boardAccentMaterial,
  };
}

function addTempleColumn(parent: THREE.Object3D, x: number, materials: Record<string, THREE.Material>) {
  const column = new THREE.Group();
  column.position.x = x;
  cylinder(
    column,
    new THREE.CylinderGeometry(0.38, 0.53, 4.7, 8),
    materials.stone,
    [0, 2.45, 0],
  );
  box(column, new THREE.BoxGeometry(1.25, 0.42, 1.2), materials.stoneLight, [0, 0.22, 0]);
  box(column, new THREE.BoxGeometry(1.15, 0.38, 1.12), materials.stone, [0, 4.78, 0]);
  box(column, new THREE.BoxGeometry(1.42, 0.2, 1.35), materials.stoneLight, [0, 5.02, 0]);
  box(column, new THREE.BoxGeometry(0.1, 2.5, 0.035), materials.goldDark, [0, 2.5, 0.53]);
  parent.add(column);
}

function addTorch(parent: THREE.Object3D, x: number, materials: Record<string, THREE.Material>) {
  const torch = new THREE.Group();
  torch.position.set(x, 2.9, 0);
  cylinder(
    torch,
    new THREE.CylinderGeometry(0.08, 0.12, 0.9, 7),
    materials.wood,
    [0, 0, 0],
  );
  box(torch, new THREE.BoxGeometry(0.36, 0.1, 0.28), materials.goldDark, [0, 0.44, 0]);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.58, 7), materials.flame);
  flame.position.y = 0.82;
  torch.add(flame);
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 8, 6),
    materials.glow,
  );
  glow.scale.set(1, 1.6, 0.7);
  glow.position.y = 0.82;
  torch.add(glow);
  parent.add(torch);
  return { flame, glow };
}

function addJungleTree(parent: THREE.Object3D, x: number, materials: Record<string, THREE.Material>, seed: number) {
  const tree = new THREE.Group();
  tree.position.x = x;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 6.4, 7), materials.bark);
  trunk.position.y = 3.2;
  trunk.rotation.z = (seed % 5 - 2) * 0.035;
  tree.add(trunk);
  const crownY = 6.1;
  for (let leaf = 0; leaf < 5; leaf += 1) {
    const frond = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 3.8, 5),
      leaf % 2 === 0 ? materials.leaf : materials.leafLight,
    );
    frond.position.set(0, crownY + 0.5, 0);
    frond.rotation.z = Math.PI + leaf * (Math.PI * 2 / 5);
    frond.rotation.x = Math.sin(leaf * 1.7 + seed) * 0.28;
    tree.add(frond);
  }
  parent.add(tree);
}

function createTempleSegment(materials: Record<string, THREE.Material>, index: number) {
  const segment = new THREE.Group();
  addTempleColumn(segment, -5.2, materials);
  addTempleColumn(segment, 5.2, materials);
  const torches = [
    addTorch(segment, -4.25, materials),
    addTorch(segment, 4.25, materials),
  ];

  if (index % 2 === 0) {
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(5.2, 0.34, 8, 32, Math.PI),
      materials.stoneLight,
    );
    arch.position.y = 0.12;
    segment.add(arch);
    const keystone = new THREE.Mesh(
      new THREE.BoxGeometry(0.66, 0.76, 0.78),
      materials.goldDark,
    );
    keystone.position.set(0, 5.12, 0);
    segment.add(keystone);
  }

  addJungleTree(segment, -8.7, materials, index + 3);
  addJungleTree(segment, 8.7, materials, index + 9);
  for (const side of [-1, 1]) {
    const fern = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.55, 0),
      side < 0 ? materials.leaf : materials.leafLight,
    );
    fern.scale.set(1.3, 0.48, 0.9);
    fern.position.set(side * 6.5, 0.32, -4);
    segment.add(fern);
  }
  return { group: segment, torches };
}

function createHazard(
  kind: DeathBySpeedHazard["kind"],
  materials: Record<string, THREE.Material>,
  signs: Record<DeathBySpeedHazard["kind"], THREE.Material>,
) {
  const group = new THREE.Group();
  const addSign = (height: number) => {
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 0.16), materials.goldDark);
    plaque.position.set(0, height, 0.31);
    group.add(plaque);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 0.6), signs[kind]);
    sign.position.set(0, height, 0.405);
    group.add(sign);
  };
  if (kind === "block") {
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.82, 0), materials.rock);
    stone.scale.set(1.18, 0.82, 0.92);
    stone.position.y = 0.55;
    group.add(stone);
    const rune = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.1, 0.08), materials.rune);
    rune.position.set(0, 0.62, 0.75);
    group.add(rune);
    addSign(1.82);
  } else if (kind === "jump") {
    const barrier = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.22, 2.15, 8),
      materials.wood,
    );
    barrier.rotation.z = Math.PI / 2;
    barrier.position.y = 0.48;
    group.add(barrier);
    for (const x of [-0.82, 0.82]) {
      const support = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.58, 0.28), materials.stoneLight);
      support.position.set(x, 0.28, 0);
      group.add(support);
    }
    const warning = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.08), materials.jumpWarn);
    warning.position.set(0, 0.72, 0.18);
    group.add(warning);
    addSign(1.55);
  } else {
    for (const x of [-0.92, 0.92]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.7, 0.32), materials.stone);
      post.position.set(x, 0.85, 0);
      group.add(post);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.38, 0.55), materials.stoneLight);
    beam.position.y = 1.78;
    group.add(beam);
    const carving = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, 0.07), materials.slideWarn);
    carving.position.set(0, 1.78, 0.3);
    group.add(carving);
    addSign(2.62);
  }
  return group;
}

function createHazardSign(label: string, color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 160;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not create the obstacle warning signs.");
  context.fillStyle = color;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = "#fff2ce";
  context.lineWidth = 10;
  context.strokeRect(7, 7, canvas.width - 14, canvas.height - 14);
  context.fillStyle = "#fff8e9";
  context.font = "900 82px Arial, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(label, canvas.width / 2, canvas.height / 2 + 5);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, toneMapped: false });
}

function createPickup(materials: Record<string, THREE.Material>) {
  const group = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.1, 8, 20),
    materials.seal,
  );
  group.add(ring);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), materials.gem);
  group.add(gem);
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(0.7, 10, 8),
    materials.glow,
  );
  halo.scale.set(1, 1, 0.3);
  group.add(halo);
  group.userData.ring = ring;
  return group;
}

function disposeGroupGeometry(group: THREE.Group) {
  group.traverse((object) => {
    if (object instanceof THREE.Mesh) object.geometry.dispose();
  });
}

function elapsedTravelDistance(elapsedSeconds: number) {
  const accelerationSeconds = 310 / (1000 / 260);
  if (elapsedSeconds <= accelerationSeconds) {
    return 0.1 * (210 * elapsedSeconds + 0.5 * (1000 / 260) * elapsedSeconds ** 2);
  }
  const rampDistance =
    0.1 * (210 * accelerationSeconds + 0.5 * (1000 / 260) * accelerationSeconds ** 2);
  return rampDistance + 52 * (elapsedSeconds - accelerationSeconds);
}

export function createDeathBySpeedRenderer(container: HTMLDivElement) {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  container.replaceChildren(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#17251d");
  scene.fog = new THREE.FogExp2("#17251d", 0.012);
  const skyTexture = createSkyTexture();
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 120),
    new THREE.MeshBasicMaterial({ map: skyTexture, depthWrite: false, fog: false }),
  );
  sky.position.set(0, 34, -112);
  scene.add(sky);

  const camera = new THREE.PerspectiveCamera(54, 1, 0.1, 220);
  camera.position.set(0, 5.3, 10);
  camera.lookAt(0, 1.05, -20);

  scene.add(new THREE.HemisphereLight(0xc9d2b6, 0x2b2117, 2.2));
  const moonlight = new THREE.DirectionalLight(0xc9d3be, 2.2);
  moonlight.position.set(-5, 10, 7);
  scene.add(moonlight);
  for (const z of [-12, -42]) {
    for (const x of [-4.25, 4.25]) {
      const torchLight = new THREE.PointLight(0xffa64c, 12, 24, 2);
      torchLight.position.set(x, 3.6, z);
      scene.add(torchLight);
    }
  }

  const materials: Record<string, THREE.Material> = {
    stone: new THREE.MeshStandardMaterial({ color: "#625740", roughness: 0.94, flatShading: true }),
    stoneLight: new THREE.MeshStandardMaterial({ color: "#95815c", roughness: 0.9, flatShading: true }),
    goldDark: new THREE.MeshStandardMaterial({ color: "#9b713b", roughness: 0.75, metalness: 0.12 }),
    wood: new THREE.MeshStandardMaterial({ color: "#61402a", roughness: 0.95 }),
    bark: new THREE.MeshStandardMaterial({ color: "#3d3021", roughness: 1 }),
    leaf: new THREE.MeshStandardMaterial({ color: "#24472d", roughness: 0.92, side: THREE.DoubleSide }),
    leafLight: new THREE.MeshStandardMaterial({ color: "#49663a", roughness: 0.9, side: THREE.DoubleSide }),
    flame: new THREE.MeshStandardMaterial({
      color: "#ff9e38",
      emissive: "#ff6d1f",
      emissiveIntensity: 3.2,
      roughness: 0.4,
    }),
    glow: new THREE.MeshBasicMaterial({ color: "#ffb84d", transparent: true, opacity: 0.18, depthWrite: false }),
    rock: new THREE.MeshStandardMaterial({ color: "#8c382e", roughness: 1, flatShading: true }),
    rune: new THREE.MeshStandardMaterial({ color: "#a34631", emissive: "#47140d", emissiveIntensity: 0.8 }),
    jumpWarn: new THREE.MeshStandardMaterial({ color: "#ed8b2f", emissive: "#73310d", emissiveIntensity: 0.9 }),
    slideWarn: new THREE.MeshStandardMaterial({ color: "#46a6d8", emissive: "#145273", emissiveIntensity: 1.1 }),
    seal: new THREE.MeshStandardMaterial({
      color: "#ffdb70",
      emissive: "#f6a82f",
      emissiveIntensity: 1.8,
      metalness: 0.65,
      roughness: 0.28,
    }),
    gem: new THREE.MeshStandardMaterial({
      color: "#fff0b0",
      emissive: "#ffd85c",
      emissiveIntensity: 2.4,
      metalness: 0.3,
      roughness: 0.2,
    }),
    ground: new THREE.MeshStandardMaterial({ color: "#1c2a1c", roughness: 1 }),
    lane: new THREE.MeshStandardMaterial({ color: "#a68a55", emissive: "#45351a", emissiveIntensity: 0.4 }),
  };
  const hazardSigns = {
    block: createHazardSign("DODGE", "#a9342a"),
    jump: createHazardSign("JUMP", "#c56b1f"),
    slide: createHazardSign("SLIDE", "#176d9c"),
  };
  const runners = new Map<RunnerCharacterId, RunnerVisual>();
  for (const [index, character] of RUNNER_CHARACTERS.entries()) {
    const runner = createRunner(scene, character);
    const visible = index === 0;
    runner.root.visible = visible;
    (runner.root.userData.shadow as THREE.Mesh).visible = visible;
    runners.set(character.id, runner);
  }
  const defaultRunner = runners.get(RUNNER_CHARACTERS[0].id);
  if (!defaultRunner) throw new Error("Could not create the default runner character.");

  const roadTexture = createRoadTexture();
  const roadMaterial = new THREE.MeshStandardMaterial({
    color: "#b2a183",
    map: roadTexture,
    roughness: 0.98,
  });
  const road = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 320), roadMaterial);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, -0.04, -145);
  scene.add(road);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 340), materials.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.12, -150);
  scene.add(ground);

  const separatorGeometry = new THREE.BoxGeometry(0.055, 0.025, 300);
  for (const x of [-LANE_SPACING / 2, LANE_SPACING / 2]) {
    const separator = new THREE.Mesh(separatorGeometry, materials.lane);
    separator.position.set(x, 0.005, -140);
    scene.add(separator);
  }
  const curbGeometry = new THREE.BoxGeometry(0.18, 0.12, 300);
  for (const x of [-4.62, 4.62]) {
    const curb = new THREE.Mesh(curbGeometry, materials.stoneLight);
    curb.position.set(x, 0.04, -140);
    scene.add(curb);
  }

  const segments = Array.from({ length: SEGMENT_COUNT }, (_, index) =>
    createTempleSegment(materials, index),
  );
  for (const [index, segment] of segments.entries()) {
    segment.group.userData.baseZ = -index * SEGMENT_LENGTH;
    scene.add(segment.group);
  }

  const hazards = new Map<DeathBySpeedHazard, THREE.Group>();
  const pickups = new Map<DeathBySpeedPickup, THREE.Group>();
  let previousRenderMs = 0;
  let lastHitAtMs = -10000;
  let hitStartedAtMs = Number.NEGATIVE_INFINITY;
  let cameraTrackX = 0;

  const resize = () => {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width <= 0 || height <= 0) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  function render(
    state: DeathBySpeedState,
    nowMs: number,
    characterId: RunnerCharacterId,
    boardId: RunnerBoardId,
  ) {
    const delta = previousRenderMs === 0 ? 1 / 60 : Math.min((nowMs - previousRenderMs) / 1000, 0.05);
    previousRenderMs = nowMs;
    const elapsedMs = state.tick * DEATH_BY_SPEED_TICK_MS;
    const elapsedSeconds = elapsedMs / 1000;
    const travel = elapsedTravelDistance(elapsedSeconds);
    const motion = elapsedSeconds * 11 + (nowMs / 1000) * 0.25;
    if (state.lastHitAtMs > lastHitAtMs) {
      lastHitAtMs = state.lastHitAtMs;
      hitStartedAtMs = nowMs;
    }
    const hitAgeMs = nowMs - hitStartedAtMs;
    const impact = hitAgeMs >= 0 && hitAgeMs < 950 ? Math.exp(-hitAgeMs / 370) : 0;

    roadTexture.offset.y = (travel / 4) % 1;
    for (const segment of segments) {
      const loopedZ =
        ((((segment.group.userData.baseZ as number) + travel + TRACK_LENGTH / 2) % TRACK_LENGTH) +
          TRACK_LENGTH) %
          TRACK_LENGTH -
        TRACK_LENGTH / 2;
      segment.group.position.z = loopedZ;
      for (const [index, torch] of segment.torches.entries()) {
        const flicker = Math.sin(motion * 5 + index + loopedZ) * 0.08;
        torch.flame.scale.y = 1 + flicker;
        torch.glow.scale.set(1 + flicker * 1.6, 1.6 + flicker * 1.6, 0.7 + flicker);
      }
    }

    const runner = runners.get(characterId) ?? defaultRunner;
    if (!runner) throw new Error("Could not find the selected runner character.");
    for (const [id, visual] of runners) {
      const visible = id === characterId;
      visual.root.visible = visible;
      (visual.root.userData.shadow as THREE.Mesh).visible = visible;
      if (!visible) visual.tunic.emissive.set("#000000");
    }
    const boardStyle = RUNNER_BOARDS.find((board) => board.id === boardId) ?? RUNNER_BOARDS[0];
    runner.boardMaterial.color.set(boardStyle.color);
    runner.boardAccentMaterial.color.set(boardStyle.accent);
    runner.boardAccentMaterial.emissive.set(boardStyle.accent);

    const laneX = (state.lane - 1) * LANE_SPACING;
    runner.root.position.x = THREE.MathUtils.damp(runner.root.position.x, laneX, 12, delta);
    runner.root.position.z = PLAYER_Z;
    const isJumping = state.action === "jump" && state.actionUntilMs > elapsedMs;
    const isSliding = state.action === "slide" && state.actionUntilMs > elapsedMs;
    if (isJumping) {
      const progress = 1 - (state.actionUntilMs - elapsedMs) / 650;
      runner.root.position.y = Math.sin(Math.PI * progress) * 1.85 - impact * 0.16;
    } else {
      runner.root.position.y = -impact * 0.16;
    }
    runner.body.scale.y = isSliding ? 0.48 : 1 - impact * 0.18;
    runner.board.rotation.z = isJumping ? Math.sin(motion * 2) * 0.12 : 0;
    runner.root.rotation.x = -impact * 0.48;
    runner.root.rotation.z = Math.sin(nowMs * 0.06) * impact * 0.36;
    const stride = motion * 1.8;
    const runSwing = isSliding ? 0.08 : isJumping ? 0.18 : Math.sin(stride) * 0.62;
    runner.leftArm.rotation.x = -runSwing;
    runner.rightArm.rotation.x = runSwing;
    runner.leftLeg.rotation.x = runSwing;
    runner.rightLeg.rotation.x = -runSwing;
    runner.tunic.emissive.set(impact > 0.03 ? "#b51e12" : "#000000");
    const shadow = runner.root.userData.shadow as THREE.Mesh;
    shadow.position.x = runner.root.position.x;
    shadow.scale.setScalar(isJumping ? 0.72 : 1);
    cameraTrackX = THREE.MathUtils.damp(cameraTrackX, runner.root.position.x * 0.14, 3, delta);
    camera.position.x = cameraTrackX + Math.sin(nowMs * 0.08) * impact * 0.28;
    camera.position.y = 5.3 + Math.cos(nowMs * 0.065) * impact * 0.12;
    camera.lookAt(runner.root.position.x * 0.1, 1.05, -20);

    const activeHazards = new Set(state.hazards);
    for (const [hazard, group] of hazards) {
      if (activeHazards.has(hazard)) continue;
      scene.remove(group);
      disposeGroupGeometry(group);
      hazards.delete(hazard);
    }
    for (const hazard of state.hazards) {
      let group = hazards.get(hazard);
      if (!group) {
        group = createHazard(hazard.kind, materials, hazardSigns);
        hazards.set(hazard, group);
        scene.add(group);
      }
      group.position.set(
        (hazard.lane - 1) * LANE_SPACING,
        0,
        (hazard.y - PLAYER_COLLISION_Y) * WORLD_UNITS_PER_GAME_PIXEL,
      );
    }

    const activePickups = new Set(state.pickups);
    for (const [pickup, group] of pickups) {
      if (activePickups.has(pickup)) continue;
      scene.remove(group);
      disposeGroupGeometry(group);
      pickups.delete(pickup);
    }
    for (const pickup of state.pickups) {
      let group = pickups.get(pickup);
      if (!group) {
        group = createPickup(materials);
        pickups.set(pickup, group);
        scene.add(group);
      }
      group.position.set(
        (pickup.lane - 1) * LANE_SPACING,
        1.4 + Math.sin(motion * 1.8 + pickup.y) * 0.12,
        (pickup.y - PLAYER_COLLISION_Y) * WORLD_UNITS_PER_GAME_PIXEL,
      );
      (group.userData.ring as THREE.Mesh).rotation.y = motion * 1.7;
      group.rotation.z = Math.sin(motion + pickup.y) * 0.12;
    }

    renderer.render(scene, camera);
  }

  function dispose() {
    observer.disconnect();
    scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of objectMaterials) {
        if (material instanceof THREE.MeshBasicMaterial && material.map) material.map.dispose();
        material.dispose();
      }
    });
    roadTexture.dispose();
    skyTexture.dispose();
    renderer.dispose();
    container.replaceChildren();
  }

  return { render, dispose };
}
