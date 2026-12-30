import * as THREE from 'three';
import type { BiomePalette, BuildingKind } from '../shared/realmTypes.ts';
import {
  createAsphaltRoadTexture,
  createAwningTexture,
  createConcretePanelTexture,
  createCondoFacadeTextures,
  createContactShadowTexture,
  createStoneTexture,
  createTimberTexture,
} from './proceduralTextures.ts';

export interface BuildingMaterialPack {
  stone: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  condoFacade: THREE.MeshStandardMaterial;
  asphaltRoad: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  plaster: THREE.MeshStandardMaterial;
  slate: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  timber: THREE.MeshStandardMaterial;
  roof: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  windowGlow: THREE.MeshStandardMaterial;
  wheat: THREE.MeshStandardMaterial;
  darkIron: THREE.MeshStandardMaterial;
  awning: THREE.MeshStandardMaterial;
  shadowPlaneMat: THREE.MeshBasicMaterial;
  crystal: THREE.MeshStandardMaterial;
  oreGlow: THREE.MeshStandardMaterial;
  forgeGlow: THREE.MeshStandardMaterial;
  interiorFloor: THREE.MeshStandardMaterial;
  fabric: THREE.MeshStandardMaterial;
  foliageAccent: THREE.MeshStandardMaterial;
  turbineWhite: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createBuildingMaterialPack(
  palette: BiomePalette,
  bannerColor: string,
  maxAniso = 4
): BuildingMaterialPack {
  const stoneTex = createStoneTexture(palette.stoneWall, palette.stoneTrim, maxAniso);
  const concreteTex = createConcretePanelTexture('#E8E6DF', maxAniso);
  const condoTex = createCondoFacadeTextures(maxAniso);
  const asphaltTex = createAsphaltRoadTexture(maxAniso);
  const timberTex = createTimberTexture('#865938', maxAniso);
  const awningTex = createAwningTexture(bannerColor, maxAniso);
  const shadowTex = createContactShadowTexture();

  const stone = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.84, metalness: 0.05 });
  const concrete = new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.72, metalness: 0.06 });
  const condoFacade = new THREE.MeshStandardMaterial({
    map: condoTex.map,
    emissive: '#FFDCA0',
    emissiveMap: condoTex.emissiveMap,
    emissiveIntensity: 0.55,
    roughness: 0.28,
    metalness: 0.52,
  });
  const asphaltRoad = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.86,
    metalness: 0.06,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const trim = new THREE.MeshStandardMaterial({ color: '#6E7480', roughness: 0.62, metalness: 0.16 });
  const plaster = new THREE.MeshStandardMaterial({ map: concreteTex, color: '#F3F1EA', roughness: 0.68, metalness: 0.04 });
  const slate = new THREE.MeshStandardMaterial({ color: '#2B3444', roughness: 0.38, metalness: 0.62 });
  const glass = new THREE.MeshStandardMaterial({
    color: '#88C5E8',
    emissive: '#F6BE65',
    emissiveIntensity: 0.18,
    roughness: 0.08,
    metalness: 0.72,
    transparent: true,
    opacity: 0.78,
  });
  const timber = new THREE.MeshStandardMaterial({ map: timberTex, roughness: 0.76, metalness: 0.06 });
  const roof = new THREE.MeshStandardMaterial({ color: bannerColor, roughness: 0.42, metalness: 0.28 });
  const brass = new THREE.MeshStandardMaterial({ color: '#E2AF4A', roughness: 0.22, metalness: 0.9 });
  const windowGlow = new THREE.MeshStandardMaterial({
    color: '#FFE9B5',
    emissive: '#F59E0B',
    emissiveIntensity: 0.65,
    roughness: 0.22,
    metalness: 0.1,
  });
  const wheat = new THREE.MeshStandardMaterial({ color: '#D3B052', roughness: 0.9, metalness: 0.0 });
  const darkIron = new THREE.MeshStandardMaterial({ color: '#1F2530', roughness: 0.36, metalness: 0.85 });
  const awning = new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.68, metalness: 0.05 });
  const shadowPlaneMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.78,
  });
  const crystal = new THREE.MeshStandardMaterial({
    color: '#7DD3FC',
    emissive: '#0EA5E9',
    emissiveIntensity: 1.2,
    roughness: 0.1,
    metalness: 0.42,
  });
  const oreGlow = new THREE.MeshStandardMaterial({
    color: '#94A3B8',
    emissive: '#38BDF8',
    emissiveIntensity: 0.42,
    roughness: 0.32,
    metalness: 0.82,
  });
  const forgeGlow = new THREE.MeshStandardMaterial({
    color: '#FB923C',
    emissive: '#EA580C',
    emissiveIntensity: 1.25,
    roughness: 0.26,
  });
  const interiorFloor = new THREE.MeshStandardMaterial({
    color: '#B89268',
    roughness: 0.78,
    metalness: 0.04,
  });
  const fabric = new THREE.MeshStandardMaterial({
    color: '#F3EFE4',
    roughness: 0.88,
    metalness: 0.0,
  });
  const foliageAccent = new THREE.MeshStandardMaterial({
    color: palette.treeSecondary,
    roughness: 0.82,
    metalness: 0.02,
  });
  const turbineWhite = new THREE.MeshStandardMaterial({
    color: '#F1F5F9',
    roughness: 0.28,
    metalness: 0.32,
  });

  return {
    stone,
    concrete,
    condoFacade,
    asphaltRoad,
    trim,
    plaster,
    slate,
    glass,
    timber,
    roof,
    brass,
    windowGlow,
    wheat,
    darkIron,
    awning,
    shadowPlaneMat,
    crystal,
    oreGlow,
    forgeGlow,
    interiorFloor,
    fabric,
    foliageAccent,
    turbineWhite,
    dispose: () => {
      stoneTex.dispose();
      concreteTex.dispose();
      condoTex.map.dispose();
      condoTex.emissiveMap.dispose();
      asphaltTex.dispose();
      timberTex.dispose();
      awningTex.dispose();
      shadowTex.dispose();
      stone.dispose();
      concrete.dispose();
      condoFacade.dispose();
      asphaltRoad.dispose();
      trim.dispose();
      plaster.dispose();
      slate.dispose();
      glass.dispose();
      timber.dispose();
      roof.dispose();
      brass.dispose();
      windowGlow.dispose();
      wheat.dispose();
      darkIron.dispose();
      awning.dispose();
      shadowPlaneMat.dispose();
      crystal.dispose();
      oreGlow.dispose();
      forgeGlow.dispose();
      interiorFloor.dispose();
      fabric.dispose();
      foliageAccent.dispose();
      turbineWhite.dispose();
    },
  };
}

function addShadowDisc(group: THREE.Group, radius: number, mats: BuildingMaterialPack): void {
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2.35, radius * 2.35), mats.shadowPlaneMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.06;
  disc.renderOrder = 1;
  group.add(disc);
}

function enableShadows(group: THREE.Group): void {
  group.traverse((child) => {
    const m = child as THREE.Mesh;
    if (m.isMesh && m.material !== undefined) {
      if (m.geometry instanceof THREE.PlaneGeometry) return;
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
}

export interface AnimatedPart {
  obj: THREE.Object3D;
  kind: 'windmill' | 'saw' | 'flag' | 'ringX' | 'ringY' | 'bob' | 'crane' | 'flame' | 'smoke';
  phase: number;
}

export interface InteriorWaypointMeta {
  floorY: number;
  loftY: number;
  doorLocal: { x: number; z: number };
  centerLocal: { x: number; z: number };
  deskLocal: { x: number; y: number; z: number; faceYaw: number };
  sofaLocal?: { x: number; y: number; z: number; faceYaw: number };
  kitchenLocal?: { x: number; y: number; z: number; faceYaw: number };
  courtyardLocal?: { x: number; y: number; z: number; faceYaw: number };
  balconyLocal?: { x: number; y: number; z: number; faceYaw: number };
  bedLocal: { x: number; y: number; z: number };
  stairBottomLocal: { x: number; y: number; z: number };
  stairTopLocal: { x: number; y: number; z: number };
  chatSpotsLocal: Array<{ x: number; y: number; z: number }>;
}

export interface BuiltStructure {
  group: THREE.Group;
  anims: AnimatedPart[];
  doorPivot?: THREE.Object3D;
  roofGroup?: THREE.Group;
  interior?: InteriorWaypointMeta;
}

function addAreaRug(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  mats: BuildingMaterialPack
): void {
  const rug = new THREE.Mesh(new THREE.BoxGeometry(w, 0.025, d), mats.fabric);
  rug.position.set(x, y + 0.015, z);
  parent.add(rug);
  const border = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.03, d * 0.84), mats.concrete);
  border.position.set(x, y + 0.018, z);
  parent.add(border);
}

function addIndoorPlant(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  mats: BuildingMaterialPack,
  scale = 1
): void {
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16 * scale, 0.12 * scale, 0.28 * scale, 8),
    mats.plaster
  );
  pot.position.set(x, y + 0.14 * scale, z);
  parent.add(pot);
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03 * scale, 0.04 * scale, 0.24 * scale, 6),
    mats.timber
  );
  stem.position.set(x, y + 0.34 * scale, z);
  parent.add(stem);
  const crown = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.24 * scale, 0),
    mats.foliageAccent
  );
  crown.position.set(x, y + 0.56 * scale, z);
  parent.add(crown);
}

function addDeskAndChair(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  mats: BuildingMaterialPack
): void {
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.08, 0.62), mats.timber);
  deskTop.position.set(x, y + 0.56, z);
  parent.add(deskTop);
  for (const [lx, lz] of [
    [-0.5, -0.24],
    [0.5, -0.24],
    [-0.5, 0.24],
    [0.5, 0.24],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.06), mats.slate);
    leg.position.set(x + lx, y + 0.28, z + lz);
    parent.add(leg);
  }
  // Dual monitor workstation + glowing screen + keyboard
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.06), mats.slate);
  stand.position.set(x - 0.14, y + 0.64, z - 0.16);
  parent.add(stand);
  const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.03), mats.windowGlow);
  monitor.position.set(x - 0.14, y + 0.78, z - 0.16);
  parent.add(monitor);
  const sideMonitor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.03), mats.crystal);
  sideMonitor.position.set(x + 0.24, y + 0.75, z - 0.12);
  sideMonitor.rotation.y = -0.3;
  parent.add(sideMonitor);
  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.025, 0.12), mats.slate);
  kb.position.set(x - 0.1, y + 0.615, z + 0.08);
  parent.add(kb);
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.038, 0.08, 8), mats.roof);
  mug.position.set(x + 0.36, y + 0.64, z + 0.12);
  parent.add(mug);

  // Ergonomic chair
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.32, 6), mats.darkIron);
  pole.position.set(x, y + 0.16, z + 0.46);
  parent.add(pole);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.42), mats.slate);
  seat.position.set(x, y + 0.34, z + 0.46);
  parent.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.48, 0.06), mats.roof);
  back.position.set(x, y + 0.6, z + 0.64);
  parent.add(back);
}

function addSofaAndTV(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  mats: BuildingMaterialPack,
  compact = false
): void {
  const s = compact ? 0.76 : 1;
  addAreaRug(parent, x, y, z + 0.18 * s, 1.95 * s, 1.45 * s, mats);

  // Modern sectional sofa facing -Z toward media wall TV
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.7 * s, 0.24 * s, 0.7 * s), mats.slate);
  base.position.set(x, y + 0.12 * s, z + 0.46 * s);
  parent.add(base);
  const seatCushion = new THREE.Mesh(new THREE.BoxGeometry(1.56 * s, 0.14 * s, 0.62 * s), mats.fabric);
  seatCushion.position.set(x, y + 0.31 * s, z + 0.44 * s);
  parent.add(seatCushion);
  const backRest = new THREE.Mesh(new THREE.BoxGeometry(1.7 * s, 0.42 * s, 0.18 * s), mats.roof);
  backRest.position.set(x, y + 0.46 * s, z + 0.74 * s);
  parent.add(backRest);
  for (const ax of [-0.79 * s, 0.79 * s]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14 * s, 0.32 * s, 0.68 * s), mats.roof);
    arm.position.set(x + ax, y + 0.36 * s, z + 0.46 * s);
    parent.add(arm);
  }

  // Coffee table with tray
  const table = new THREE.Mesh(new THREE.BoxGeometry(0.95 * s, 0.22 * s, 0.48 * s), mats.timber);
  table.position.set(x, y + 0.16 * s, z - 0.18 * s);
  parent.add(table);
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.32 * s, 0.04 * s, 0.24 * s), mats.brass);
  tray.position.set(x + 0.12 * s, y + 0.29 * s, z - 0.18 * s);
  parent.add(tray);

  // Low console + glowing wall TV screen
  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(1.45 * s, 0.28 * s, 0.32 * s), mats.timber);
  consoleBox.position.set(x, y + 0.14 * s, z - 0.72 * s);
  parent.add(consoleBox);
  const tvFrame = new THREE.Mesh(new THREE.BoxGeometry(1.16 * s, 0.62 * s, 0.06 * s), mats.darkIron);
  tvFrame.position.set(x, y + 0.66 * s, z - 0.76 * s);
  parent.add(tvFrame);
  const tvScreen = new THREE.Mesh(
    new THREE.BoxGeometry(1.06 * s, 0.52 * s, 0.07 * s),
    new THREE.MeshStandardMaterial({
      color: '#5EC8F8',
      emissive: '#38BDF8',
      emissiveIntensity: 1.05,
      roughness: 0.14,
      metalness: 0.2,
    })
  );
  tvScreen.position.set(x, y + 0.66 * s, z - 0.74 * s);
  parent.add(tvScreen);
}

function addKitchenette(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  mats: BuildingMaterialPack,
  compact = false
): void {
  const s = compact ? 0.78 : 1;
  // Counter cabinet + quartz top
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.75 * s, 0.56 * s, 0.58 * s), mats.slate);
  cab.position.set(x, y + 0.28 * s, z);
  parent.add(cab);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(1.82 * s, 0.08 * s, 0.64 * s), mats.plaster);
  counter.position.set(x, y + 0.6 * s, z);
  parent.add(counter);
  // Range burners / sink basin
  const stove = new THREE.Mesh(new THREE.BoxGeometry(0.46 * s, 0.04 * s, 0.38 * s), mats.darkIron);
  stove.position.set(x - 0.42 * s, y + 0.65 * s, z);
  parent.add(stove);
  const sink = new THREE.Mesh(new THREE.BoxGeometry(0.4 * s, 0.04 * s, 0.34 * s), mats.crystal);
  sink.position.set(x + 0.32 * s, y + 0.65 * s, z);
  parent.add(sink);
  // Coffee maker
  const espresso = new THREE.Mesh(new THREE.BoxGeometry(0.18 * s, 0.22 * s, 0.2 * s), mats.brass);
  espresso.position.set(x + 0.7 * s, y + 0.75 * s, z - 0.08 * s);
  parent.add(espresso);
  // Tall stainless fridge
  const fridge = new THREE.Mesh(new THREE.BoxGeometry(0.62 * s, 1.38 * s, 0.58 * s), mats.turbineWhite);
  fridge.position.set(x - 1.24 * s, y + 0.69 * s, z);
  parent.add(fridge);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04 * s, 0.38 * s, 0.06 * s), mats.brass);
  handle.position.set(x - 0.99 * s, y + 0.86 * s, z + 0.3 * s);
  parent.add(handle);
}

function addBed(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  mats: BuildingMaterialPack
): void {
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.22, 1.54), mats.timber);
  frame.position.set(x, y + 0.12, z);
  parent.add(frame);
  const headboard = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.64, 0.12), mats.slate);
  headboard.position.set(x, y + 0.42, z - 0.74);
  parent.add(headboard);
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.17, 1.42), mats.fabric);
  mattress.position.set(x, y + 0.29, z);
  parent.add(mattress);
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 0.86), mats.roof);
  blanket.position.set(x, y + 0.38, z + 0.22);
  parent.add(blanket);
  const pillowL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.13, 0.28), mats.plaster);
  pillowL.position.set(x - 0.21, y + 0.4, z - 0.5);
  parent.add(pillowL);
  const pillowR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.13, 0.28), mats.plaster);
  pillowR.position.set(x + 0.21, y + 0.4, z - 0.5);
  parent.add(pillowR);
  // Nightstand & warm bedside lamp
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.36), mats.timber);
  stand.position.set(x + 0.72, y + 0.16, z - 0.56);
  parent.add(stand);
  const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.18, 8), mats.windowGlow);
  lampShade.position.set(x + 0.72, y + 0.46, z - 0.56);
  parent.add(lampShade);
}

function addStaircase(
  parent: THREE.Group,
  x: number,
  y0: number,
  z0: number,
  y1: number,
  z1: number,
  steps: number,
  width: number,
  mats: BuildingMaterialPack
): void {
  for (let i = 0; i < steps; i++) {
    const t = i / Math.max(1, steps - 1);
    const step = new THREE.Mesh(new THREE.BoxGeometry(width, 0.1, (Math.abs(z1 - z0) / steps) + 0.12), mats.timber);
    step.position.set(x, y0 + (y1 - y0) * t + 0.05, z0 + (z1 - z0) * t);
    parent.add(step);
  }
  const railLen = Math.hypot(z1 - z0, y1 - y0);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, railLen), mats.brass);
  rail.position.set(x + width * 0.5, (y0 + y1) * 0.5 + 0.48, (z0 + z1) * 0.5);
  rail.rotation.x = -Math.atan2(y1 - y0, z1 - z0);
  parent.add(rail);
}

function buildHingedDoor(
  width: number,
  height: number,
  hingeX: number,
  hingeY: number,
  hingeZ: number,
  mats: BuildingMaterialPack
): THREE.Object3D {
  const pivot = new THREE.Group();
  pivot.position.set(hingeX, hingeY, hingeZ);
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.09), mats.timber);
  leaf.position.set(width * 0.5, height * 0.5, 0);
  pivot.add(leaf);
  const pane = new THREE.Mesh(new THREE.BoxGeometry(width * 0.52, height * 0.44, 0.11), mats.glass);
  pane.position.set(width * 0.5, height * 0.62, 0);
  pivot.add(pane);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), mats.brass);
  knob.position.set(width * 0.84, height * 0.46, 0.09);
  pivot.add(knob);
  return pivot;
}

function addPlanterBox(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  mats: BuildingMaterialPack
): void {
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, d), mats.slate);
  box.position.set(x, y + 0.14, z);
  parent.add(box);
  const hedge = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.34, d * 0.82), mats.foliageAccent);
  hedge.position.set(x, y + 0.42, z);
  parent.add(hedge);
}

export function buildCastleStructure(
  kind: BuildingKind,
  level: number,
  mats: BuildingMaterialPack,
  phase = 0
): BuiltStructure {
  const group = new THREE.Group();
  const anims: AnimatedPart[] = [];
  const scaleBump = 1 + (level - 1) * 0.06;
  let doorPivot: THREE.Object3D | undefined;
  let roofGroup: THREE.Group | undefined;
  let interior: InteriorWaypointMeta | undefined;

  if (kind === 'keep') {
    // ── MAYOR'S RESIDENCE: Large 2-story super-modern glass condo home with expansive courtyard ──
    addShadowDisc(group, 8.1, mats);
    const floorY = 0.52;
    const loftY = 3.55;

    // ── EXPANSIVE FRONT COURTYARD (z = +2.3 .. +7.2, width = 12.6m) ──
    const courtyardBase = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.38, 12.0), mats.concrete);
    courtyardBase.position.set(0, 0.19, 1.2);
    group.add(courtyardBase);
    const courtDeck = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.06, 5.2), mats.interiorFloor);
    courtDeck.position.set(0, 0.41, 4.6);
    group.add(courtDeck);

    // Glistening shallow reflecting pool with stone coping in the left courtyard
    const poolCoping = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.14, 2.8), mats.plaster);
    poolCoping.position.set(-2.9, 0.44, 4.65);
    group.add(poolCoping);
    const poolWater = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.16, 2.3), mats.crystal);
    poolWater.position.set(-2.9, 0.46, 4.65);
    group.add(poolWater);

    // Courtyard timber pergola lounge + outdoor sofa on the right
    for (const [px, pz] of [
      [1.7, 3.4],
      [4.5, 3.4],
      [1.7, 5.8],
      [4.5, 5.8],
    ]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.15, 0.16), mats.slate);
      post.position.set(px, 1.48, pz);
      group.add(post);
    }
    for (let s = 0; s < 5; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.09, 0.22), mats.timber);
      slat.position.set(3.1, 2.58, 3.45 + s * 0.56);
      group.add(slat);
    }
    const outdoorSofa = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.34, 0.72), mats.fabric);
    outdoorSofa.position.set(3.1, 0.62, 5.15);
    group.add(outdoorSofa);
    const outdoorBack = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.4, 0.16), mats.roof);
    outdoorBack.position.set(3.1, 0.84, 5.45);
    group.add(outdoorBack);
    const fireTable = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.28, 0.56), mats.slate);
    fireTable.position.set(3.1, 0.56, 4.1);
    group.add(fireTable);
    const fireGlow = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.2), mats.forgeGlow);
    fireGlow.position.set(3.1, 0.71, 4.1);
    group.add(fireGlow);

    // Low sleek architectural courtyard perimeter wall with open central entry gate (+Z)
    const wallL = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.68, 0.28), mats.plaster);
    wallL.position.set(-4.1, 0.7, 7.05);
    group.add(wallL);
    const wallR = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.68, 0.28), mats.plaster);
    wallR.position.set(4.1, 0.7, 7.05);
    group.add(wallR);
    const sideWallL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.68, 5.2), mats.plaster);
    sideWallL.position.set(-6.15, 0.7, 4.55);
    group.add(sideWallL);
    const sideWallR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.68, 5.2), mats.plaster);
    sideWallR.position.set(6.15, 0.7, 4.55);
    group.add(sideWallR);
    addPlanterBox(group, -3.4, 0.42, 6.55, 2.8, 0.68, mats);
    addPlanterBox(group, 3.4, 0.42, 6.55, 2.8, 0.68, mats);
    addIndoorPlant(group, -5.3, 0.42, 3.3, mats, 1.35);
    addIndoorPlant(group, 5.3, 0.42, 3.3, mats, 1.35);

    // ── MAIN 2-STORY SUPER-MODERN GLASS CONDO RESIDENCE (z = -4.3 .. +2.2) ──
    const houseFloor = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.14, 6.5), mats.interiorFloor);
    houseFloor.position.set(0, floorY, -1.05);
    group.add(houseFloor);

    // Architectural concrete back & minimal structural corner blades (maximizing huge glass panels!)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(10.4, 2.95, 0.28), mats.concrete);
    backWall.position.set(0, floorY + 1.48, -4.18);
    group.add(backWall);
    const backGlass = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.45, 0.34), mats.glass);
    backGlass.position.set(0, floorY + 1.48, -4.18);
    group.add(backGlass);

    // Left & right massive floor-to-ceiling glass curtain walls with slim dark mullions
    for (const sx of [-5.12, 5.12]) {
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.9, 6.2), mats.glass);
      pane.position.set(sx, floorY + 1.48, -1.05);
      group.add(pane);
      for (const mz of [-4.15, -2.1, -0.05, 2.1]) {
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.0, 0.12), mats.slate);
        mullion.position.set(sx, floorY + 1.5, mz);
        group.add(mullion);
      }
    }

    // Front huge floor-to-ceiling glass facade flanking the double glass sliding door
    const frontGlassL = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.9, 0.12), mats.glass);
    frontGlassL.position.set(-3.1, floorY + 1.48, 2.12);
    group.add(frontGlassL);
    const frontGlassR = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.9, 0.12), mats.glass);
    frontGlassR.position.set(3.1, floorY + 1.48, 2.12);
    group.add(frontGlassR);
    for (const mx of [-4.9, -3.0, -1.2, 1.2, 3.0, 4.9]) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.98, 0.2), mats.slate);
      mullion.position.set(mx, floorY + 1.5, 2.12);
      group.add(mullion);
    }

    // Entry hinged double-height glass-framed oak door opening directly to the courtyard
    doorPivot = buildHingedDoor(2.1, 2.55, -1.05, floorY, 2.18, mats);
    group.add(doorPivot);

    // Grand Floor-1 Interior: Living Room Sofa + TV, Modern Kitchenette + Fridge, Executive Desk, Plants
    addSofaAndTV(group, -2.7, floorY, -1.5, mats);
    addKitchenette(group, 2.65, floorY, -3.25, mats);
    addDeskAndChair(group, 2.8, floorY, 0.25, mats);
    addIndoorPlant(group, -4.45, floorY, 1.25, mats, 1.1);
    addIndoorPlant(group, 4.45, floorY, -0.5, mats, 1.0);

    // ── BOLD CANTILEVERED 2ND STORY FLOOR SLAB & GLASS BALCONY ──
    const level2Slab = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.3, 7.6), mats.concrete);
    level2Slab.position.set(0, loftY - 0.1, -0.75);
    group.add(level2Slab);
    const level2TimberSoffit = new THREE.Mesh(new THREE.BoxGeometry(11.1, 0.08, 7.2), mats.timber);
    level2TimberSoffit.position.set(0, loftY - 0.26, -0.75);
    group.add(level2TimberSoffit);
    const balcGlassFront = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.65, 0.06), mats.glass);
    balcGlassFront.position.set(0, loftY + 0.36, 2.98);
    group.add(balcGlassFront);

    // Open double-height master loft interior on Floor 2
    addBed(group, -2.9, loftY + 0.06, -2.25, mats);
    addDeskAndChair(group, 2.6, loftY + 0.06, -2.15, mats);
    addAreaRug(group, 0.2, loftY + 0.06, -1.2, 2.6, 1.6, mats);
    addIndoorPlant(group, 4.5, loftY + 0.06, 2.2, mats, 1.15);

    // Floating staircase with brass handrail linking Floor 1 and Floor 2
    addStaircase(group, -0.1, floorY, 1.2, loftY + 0.06, -2.35, 11, 1.18, mats);

    // Detachable 2nd-story glass enclosure & cantilevered flat super-modern roof slab
    roofGroup = new THREE.Group();
    const uGlassFront = new THREE.Mesh(new THREE.BoxGeometry(10.6, 2.65, 0.12), mats.glass);
    uGlassFront.position.set(0, loftY + 1.38, 1.65);
    roofGroup.add(uGlassFront);
    const uGlassBack = new THREE.Mesh(new THREE.BoxGeometry(10.6, 2.65, 0.12), mats.glass);
    uGlassBack.position.set(0, loftY + 1.38, -3.95);
    roofGroup.add(uGlassBack);
    for (const sx of [-5.25, 5.25]) {
      const sidePanel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.65, 5.6), mats.glass);
      sidePanel.position.set(sx, loftY + 1.38, -1.15);
      roofGroup.add(sidePanel);
    }
    for (const mx of [-5.2, -2.6, 0, 2.6, 5.2]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.75, 0.16), mats.slate);
      col.position.set(mx, loftY + 1.4, 1.65);
      roofGroup.add(col);
    }

    // Cantilevered flat architectural roof slab with warm brass fascia & rooftop planters
    const flatRoof = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.34, 8.2), mats.slate);
    flatRoof.position.set(0, loftY + 2.82, -0.7);
    roofGroup.add(flatRoof);
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(12.34, 0.08, 8.34), mats.brass);
    fascia.position.set(0, loftY + 2.98, -0.7);
    roofGroup.add(fascia);
    addPlanterBox(roofGroup, -3.8, loftY + 3.0, 2.1, 2.4, 1.0, mats);
    addPlanterBox(roofGroup, 3.8, loftY + 3.0, 2.1, 2.4, 1.0, mats);
    // Solar array on top of the flat modern roof
    for (let i = 0; i < 3; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.06, 1.15), mats.slate);
      sp.position.set(-2.6 + i * 2.6, loftY + 3.22, -2.2);
      sp.rotation.x = 0.22;
      roofGroup.add(sp);
    }
    const flagpole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.2, 6), mats.brass);
    flagpole.position.set(0, loftY + 4.05, 2.3);
    roofGroup.add(flagpole);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.65, 0.05), mats.roof);
    flag.position.set(0.72, loftY + 4.65, 2.3);
    roofGroup.add(flag);
    anims.push({ obj: flag, kind: 'flag', phase });
    group.add(roofGroup);

    interior = {
      floorY,
      loftY: loftY + 0.06,
      doorLocal: { x: 0, z: 1.75 },
      centerLocal: { x: 0, z: 0.25 },
      deskLocal: { x: 2.8, y: floorY, z: 0.72, faceYaw: Math.PI },
      sofaLocal: { x: -2.7, y: floorY, z: -1.1, faceYaw: Math.PI },
      kitchenLocal: { x: 2.65, y: floorY, z: -2.65, faceYaw: Math.PI },
      courtyardLocal: { x: 3.1, y: 0.42, z: 4.75, faceYaw: -Math.PI * 0.15 },
      balconyLocal: { x: -1.8, y: loftY + 0.06, z: 2.25, faceYaw: 0 },
      bedLocal: { x: -2.9, y: loftY + 0.06, z: -2.2 },
      stairBottomLocal: { x: -0.1, y: floorY, z: 1.2 },
      stairTopLocal: { x: -0.1, y: loftY + 0.06, z: -2.4 },
      chatSpotsLocal: [
        { x: -1.4, y: floorY, z: 0.9 },
        { x: 1.5, y: floorY, z: 0.9 },
        { x: -1.8, y: 0.42, z: 5.5 },
      ],
    };
  } else if (kind === 'house') {
    // ── MODERN NORDIC VILLA (hollow interior, panoramic glass, timber louvers, loft bed) ──
    addShadowDisc(group, 2.6, mats);
    const floorY = 0.42;
    const loftY = 1.98;
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.44, 3.3), mats.trim);
    base.position.y = 0.18;
    group.add(base);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.06, 2.9), mats.interiorFloor);
    floor.position.y = floorY;
    group.add(floor);

    const bW = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.4, 0.18), mats.plaster);
    bW.position.set(0, floorY + 1.2, -1.38);
    group.add(bW);
    const lW = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.4, 2.9), mats.plaster);
    lW.position.set(-1.62, floorY + 1.2, 0);
    group.add(lW);
    const rW = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.4, 2.9), mats.plaster);
    rW.position.set(1.62, floorY + 1.2, 0);
    group.add(rW);
    // Warm timber slat accent wall panel + panoramic side glass
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.55, 1.5), mats.glass);
    sideGlass.position.set(1.62, floorY + 1.1, -0.2);
    group.add(sideGlass);
    const fL = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.4, 0.18), mats.timber);
    fL.position.set(-1.1, floorY + 1.2, 1.38);
    group.add(fL);
    const fR = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.4, 0.18), mats.glass);
    fR.position.set(1.1, floorY + 1.2, 1.38);
    group.add(fR);
    const fTop = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.85, 0.18), mats.slate);
    fTop.position.set(0, floorY + 1.98, 1.38);
    group.add(fTop);
    const porchEave = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.12, 0.9), mats.slate);
    porchEave.position.set(0, floorY + 1.95, 1.78);
    group.add(porchEave);
    addPlanterBox(group, 1.2, 0.4, 1.85, 0.95, 0.35, mats);

    doorPivot = buildHingedDoor(0.95, 1.55, -0.47, floorY, 1.44, mats);
    group.add(doorPivot);

    addDeskAndChair(group, 0.95, floorY, -0.58, mats);
    addSofaAndTV(group, -0.25, floorY, 0.25, mats, true);
    addIndoorPlant(group, 1.32, floorY, 0.95, mats, 0.75);
    const loftDeck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 1.35), mats.interiorFloor);
    loftDeck.position.set(0, loftY, -0.78);
    group.add(loftDeck);
    addBed(group, 0.85, loftY + 0.06, -0.82, mats);
    addStaircase(group, -1.0, floorY, 0.9, loftY + 0.06, -0.42, 7, 0.65, mats);

    roofGroup = new THREE.Group();
    const rSlab1 = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.18, 2.2), mats.slate);
    rSlab1.position.set(0, floorY + 2.8, -0.85);
    rSlab1.rotation.x = 0.34;
    roofGroup.add(rSlab1);
    const rSlab2 = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.18, 2.2), mats.slate);
    rSlab2.position.set(0, floorY + 2.8, 0.85);
    rSlab2.rotation.x = -0.34;
    roofGroup.add(rSlab2);
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(4.36, 0.14, 0.22), mats.brass);
    ridge.position.set(0, floorY + 3.16, 0);
    roofGroup.add(ridge);
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.25, 0.46), mats.slate);
    chimney.position.set(-1.1, floorY + 3.45, -0.5);
    roofGroup.add(chimney);
    group.add(roofGroup);

    interior = {
      floorY,
      loftY: loftY + 0.06,
      doorLocal: { x: 0, z: 1.05 },
      centerLocal: { x: 0, z: 0.4 },
      deskLocal: { x: 0.95, y: floorY, z: -0.1, faceYaw: Math.PI },
      sofaLocal: { x: -0.25, y: floorY, z: 0.56, faceYaw: Math.PI },
      bedLocal: { x: 0.85, y: loftY + 0.06, z: -0.78 },
      stairBottomLocal: { x: -1.0, y: floorY, z: 0.9 },
      stairTopLocal: { x: -1.0, y: loftY + 0.06, z: -0.45 },
      chatSpotsLocal: [
        { x: -0.5, y: floorY, z: 0.45 },
        { x: 0.55, y: floorY, z: 0.45 },
      ],
    };
  } else if (kind === 'quarters') {
    // ── MODERN TWO-STORY RESIDENTIAL APARTMENT LOFT (balconies, glass facade, bunks, study desk) ──
    addShadowDisc(group, 3.3, mats);
    const floorY = 0.45;
    const loftY = 2.42;
    const base = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.46, 4.0), mats.trim);
    base.position.y = 0.2;
    group.add(base);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.06, 3.5), mats.interiorFloor);
    floor.position.y = floorY;
    group.add(floor);

    const bW = new THREE.Mesh(new THREE.BoxGeometry(4.5, 3.7, 0.2), mats.plaster);
    bW.position.set(0, floorY + 1.85, -1.68);
    group.add(bW);
    const lW = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.7, 3.5), mats.plaster);
    lW.position.set(-2.18, floorY + 1.85, 0);
    group.add(lW);
    const rW = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.7, 3.5), mats.plaster);
    rW.position.set(2.18, floorY + 1.85, 0);
    group.add(rW);

    const fL = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.7, 0.2), mats.timber);
    fL.position.set(-1.45, floorY + 1.85, 1.68);
    group.add(fL);
    const fR = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.7, 0.2), mats.plaster);
    fR.position.set(1.45, floorY + 1.85, 1.68);
    group.add(fR);
    const fGlassR = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.7, 0.25), mats.glass);
    fGlassR.position.set(1.45, floorY + 1.9, 1.68);
    group.add(fGlassR);
    const fTop = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.05, 0.2), mats.glass);
    fTop.position.set(0, floorY + 2.68, 1.68);
    group.add(fTop);

    // Cantilevered 2nd-floor balcony deck with glass railing
    const balcony = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.14, 0.85), mats.slate);
    balcony.position.set(0, loftY - 0.1, 2.02);
    group.add(balcony);
    const balcGlass = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.45, 0.06), mats.glass);
    balcGlass.position.set(0, loftY + 0.18, 2.42);
    group.add(balcGlass);

    doorPivot = buildHingedDoor(1.05, 1.62, -0.52, floorY, 1.74, mats);
    group.add(doorPivot);

    addDeskAndChair(group, 1.15, floorY, -0.95, mats);
    addKitchenette(group, -0.25, floorY, -1.25, mats, true);
    addSofaAndTV(group, 0.85, floorY, 0.6, mats, true);
    addIndoorPlant(group, 1.85, floorY, 1.25, mats, 0.82);

    const loftDeck = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.14, 1.75), mats.interiorFloor);
    loftDeck.position.set(0, loftY, -0.82);
    group.add(loftDeck);
    addBed(group, -1.25, loftY + 0.08, -0.92, mats);
    addBed(group, 1.25, loftY + 0.08, -0.92, mats);
    addStaircase(group, -1.3, floorY, 1.15, loftY + 0.08, -0.35, 9, 0.72, mats);

    roofGroup = new THREE.Group();
    const rSlab = new THREE.Mesh(new THREE.BoxGeometry(5.35, 0.26, 4.35), mats.slate);
    rSlab.position.y = floorY + 3.85;
    roofGroup.add(rSlab);
    const rTrim = new THREE.Mesh(new THREE.BoxGeometry(5.45, 0.08, 4.45), mats.brass);
    rTrim.position.y = floorY + 4.02;
    roofGroup.add(rTrim);
    addPlanterBox(roofGroup, -1.3, floorY + 4.04, -0.8, 1.8, 1.1, mats);
    addPlanterBox(roofGroup, 1.3, floorY + 4.04, 0.7, 1.8, 1.1, mats);
    group.add(roofGroup);

    interior = {
      floorY,
      loftY: loftY + 0.08,
      doorLocal: { x: 0, z: 1.32 },
      centerLocal: { x: 0, z: 0.5 },
      deskLocal: { x: 1.15, y: floorY, z: -0.45, faceYaw: Math.PI },
      sofaLocal: { x: 0.85, y: floorY, z: 0.92, faceYaw: Math.PI },
      kitchenLocal: { x: -0.25, y: floorY, z: -0.78, faceYaw: Math.PI },
      balconyLocal: { x: 0.15, y: loftY + 0.02, z: 2.02, faceYaw: 0 },
      bedLocal: { x: -1.25, y: loftY + 0.08, z: -0.9 },
      stairBottomLocal: { x: -1.3, y: floorY, z: 1.15 },
      stairTopLocal: { x: -1.3, y: loftY + 0.08, z: -0.35 },
      chatSpotsLocal: [
        { x: -0.55, y: floorY, z: 0.55 },
        { x: 0.65, y: floorY, z: 0.55 },
        { x: 0.1, y: loftY + 0.08, z: -0.8 },
      ],
    };
  } else if (kind === 'condo' || kind === 'farm') {
    // ── MODERN SMALL CONDO COMPLEX (60–100 tenants) / GARDEN CONDO BLOCK (55–90 tenants) — ZERO WINDMILLS ──
    const isGarden = kind === 'farm';
    addShadowDisc(group, 4.1, mats);
    const floorY = 0.48;
    const loftY = 2.62;
    const floors = isGarden ? 4 + level : 5 + level; // 5..7 / 6..8 floors!
    const towerW = isGarden ? 5.1 : 5.4;
    const towerD = isGarden ? 4.2 : 4.4;

    // Ground lobby concrete plinth & arrival pavers
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(towerW + 1.2, 0.48, towerD + 1.3), mats.trim);
    plinth.position.y = 0.22;
    group.add(plinth);
    const lobbyFloor = new THREE.Mesh(new THREE.BoxGeometry(towerW - 0.3, 0.06, towerD - 0.3), mats.interiorFloor);
    lobbyFloor.position.y = floorY;
    group.add(lobbyFloor);

    // Flanked entry landscaping planters
    addPlanterBox(group, -1.95, 0.48, towerD * 0.5 + 0.38, 1.4, 0.52, mats);
    addPlanterBox(group, 1.95, 0.48, towerD * 0.5 + 0.38, 1.4, 0.52, mats);

    // Hollow cutaway ground-floor lobby (so tenants open the door, sit at concierge desk, climb stairs, rest in bed!)
    const lobbyH = 3.2;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(towerW - 0.2, lobbyH, 0.22), mats.concrete);
    backWall.position.set(0, floorY + lobbyH * 0.5, -(towerD * 0.5 - 0.14));
    group.add(backWall);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, lobbyH, towerD - 0.2), mats.concrete);
    leftWall.position.set(-(towerW * 0.5 - 0.14), floorY + lobbyH * 0.5, 0);
    group.add(leftWall);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, lobbyH, towerD - 0.2), mats.concrete);
    rightWall.position.set(towerW * 0.5 - 0.14, floorY + lobbyH * 0.5, 0);
    group.add(rightWall);
    const sideGlassL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.1, towerD - 1.3), mats.glass);
    sideGlassL.position.set(-(towerW * 0.5 - 0.14), floorY + 1.35, 0);
    group.add(sideGlassL);
    const sideGlassR = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.1, towerD - 1.3), mats.glass);
    sideGlassR.position.set(towerW * 0.5 - 0.14, floorY + 1.35, 0);
    group.add(sideGlassR);

    // Front lobby curtain framing hinged glass entrance
    const fL = new THREE.Mesh(new THREE.BoxGeometry(1.75, lobbyH, 0.22), mats.timber);
    fL.position.set(-1.75, floorY + lobbyH * 0.5, towerD * 0.5 - 0.14);
    group.add(fL);
    const fR = new THREE.Mesh(new THREE.BoxGeometry(1.75, lobbyH, 0.22), mats.glass);
    fR.position.set(1.75, floorY + lobbyH * 0.5, towerD * 0.5 - 0.14);
    group.add(fR);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.3, 0.24), mats.slate);
    lintel.position.set(0, floorY + 2.55, towerD * 0.5 - 0.14);
    group.add(lintel);

    // Modern cantilevered entry canopy with warm LED brass fascia
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.16, 1.25), mats.slate);
    canopy.position.set(0, floorY + 2.02, towerD * 0.5 + 0.42);
    group.add(canopy);
    const canopyGlow = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.06, 0.1), mats.brass);
    canopyGlow.position.set(0, floorY + 2.02, towerD * 0.5 + 1.05);
    group.add(canopyGlow);

    doorPivot = buildHingedDoor(1.25, 1.85, -0.62, floorY, towerD * 0.5 - 0.04, mats);
    group.add(doorPivot);

    // Lobby interior: concierge desk, lounge sofa + TV, kitchenette, resident loft, beds & plants
    addDeskAndChair(group, 1.45, floorY, -1.15, mats);
    addSofaAndTV(group, 0.85, floorY, 0.65, mats, true);
    addKitchenette(group, -0.9, floorY, -1.55, mats, true);
    addIndoorPlant(group, 2.2, floorY, 1.45, mats, 0.9);
    const loftDeck = new THREE.Mesh(new THREE.BoxGeometry(towerW - 0.5, 0.14, 1.95), mats.interiorFloor);
    loftDeck.position.set(0, loftY, -0.95);
    group.add(loftDeck);
    addBed(group, -1.5, loftY + 0.07, -1.05, mats);
    addBed(group, 1.5, loftY + 0.07, -1.05, mats);
    addStaircase(group, -1.55, floorY, 1.15, loftY + 0.07, -0.42, 9, 0.78, mats);

    // Detachable upper residential floors (60–100 tenant capacity!) so cutaway reveals the lobby & loft
    roofGroup = new THREE.Group();
    const upperBaseY = floorY + lobbyH;
    const upperFloors = Math.max(3, floors - 2);
    const floorH = 1.18;
    const upperH = upperFloors * floorH;

    // Core facade block with lit condo window-grid texture
    const towerCore = new THREE.Mesh(
      new THREE.BoxGeometry(towerW - 0.12, upperH, towerD - 0.12),
      mats.condoFacade
    );
    towerCore.position.set(0, upperBaseY + upperH * 0.5, 0);
    roofGroup.add(towerCore);

    // Architectural concrete corner piers & floor-by-floor recessed balconies with glass rails
    for (const [px, pz] of [
      [-(towerW * 0.5), -(towerD * 0.5)],
      [towerW * 0.5, -(towerD * 0.5)],
      [-(towerW * 0.5), towerD * 0.5],
      [towerW * 0.5, towerD * 0.5],
    ]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.42, upperH + 0.25, 0.42), mats.concrete);
      pier.position.set(px, upperBaseY + upperH * 0.5, pz);
      roofGroup.add(pier);
    }

    for (let fl = 0; fl < upperFloors; fl++) {
      const fy = upperBaseY + fl * floorH;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(towerW + 0.3, 0.14, towerD + 0.45), mats.concrete);
      slab.position.set(0, fy, 0.12);
      roofGroup.add(slab);

      // Front & rear recessed balconies with translucent safety glass railings
      if (fl % 2 === 0 || isGarden) {
        const railF = new THREE.Mesh(new THREE.BoxGeometry(towerW - 0.6, 0.42, 0.06), mats.glass);
        railF.position.set(0, fy + 0.28, towerD * 0.5 + 0.32);
        roofGroup.add(railF);
        const railB = new THREE.Mesh(new THREE.BoxGeometry(towerW - 0.6, 0.42, 0.06), mats.glass);
        railB.position.set(0, fy + 0.28, -(towerD * 0.5 + 0.18));
        roofGroup.add(railB);
        if (isGarden) {
          addPlanterBox(roofGroup, -1.6, fy + 0.08, towerD * 0.5 + 0.18, 1.35, 0.26, mats);
          addPlanterBox(roofGroup, 1.6, fy + 0.08, towerD * 0.5 + 0.18, 1.35, 0.26, mats);
        }
      }
      // Subtle vertical warm timber accent fin on alternate sides
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, floorH - 0.08, 0.36), isGarden ? mats.foliageAccent : mats.timber);
      fin.position.set(fl % 2 === 0 ? -towerW * 0.34 : towerW * 0.34, fy + floorH * 0.5, towerD * 0.5 + 0.12);
      roofGroup.add(fin);
    }

    // Rooftop crown parapet, amenity penthouse, pergola & lush rooftop garden terrace
    const roofY = upperBaseY + upperH;
    const crownSlab = new THREE.Mesh(new THREE.BoxGeometry(towerW + 0.55, 0.28, towerD + 0.55), mats.slate);
    crownSlab.position.set(0, roofY + 0.14, 0);
    roofGroup.add(crownSlab);
    const crownAccent = new THREE.Mesh(new THREE.BoxGeometry(towerW + 0.62, 0.08, towerD + 0.62), mats.roof);
    crownAccent.position.set(0, roofY + 0.32, 0);
    roofGroup.add(crownAccent);

    const penthouse = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.15, 2.3), mats.plaster);
    penthouse.position.set(-0.65, roofY + 0.9, -0.55);
    roofGroup.add(penthouse);
    const phGlass = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.72, 1.6), mats.glass);
    phGlass.position.set(-0.65, roofY + 0.92, -0.55);
    roofGroup.add(phGlass);
    const phRoof = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.14, 2.7), mats.slate);
    phRoof.position.set(-0.65, roofY + 1.54, -0.55);
    roofGroup.add(phRoof);

    // Rooftop solar pergola & hydroponic / amenity planters
    for (let s = 0; s < 2; s++) {
      const solar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.95), mats.slate);
      solar.position.set(1.55, roofY + 0.72, -0.75 + s * 1.15);
      solar.rotation.x = 0.28;
      roofGroup.add(solar);
    }
    addPlanterBox(roofGroup, -1.5, roofY + 0.36, 1.35, 1.8, 0.95, mats);
    addPlanterBox(roofGroup, 1.15, roofY + 0.36, 1.35, 2.0, 0.95, mats);
    if (isGarden) {
      // Rooftop hydroponic glass conservatory (replaces old windmill!)
      const hydro = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.92, 1.4), mats.glass);
      hydro.position.set(-0.65, roofY + 2.05, -0.55);
      roofGroup.add(hydro);
    }
    group.add(roofGroup);

    interior = {
      floorY,
      loftY: loftY + 0.07,
      doorLocal: { x: 0, z: towerD * 0.5 - 0.5 },
      centerLocal: { x: 0, z: 0.45 },
      deskLocal: { x: 1.45, y: floorY, z: -0.65, faceYaw: Math.PI },
      sofaLocal: { x: 0.85, y: floorY, z: 0.98, faceYaw: Math.PI },
      kitchenLocal: { x: -0.9, y: floorY, z: -1.05, faceYaw: Math.PI },
      balconyLocal: { x: 0.0, y: loftY + 0.07, z: towerD * 0.5 + 0.48, faceYaw: 0 },
      bedLocal: { x: -1.5, y: loftY + 0.07, z: -1.0 },
      stairBottomLocal: { x: -1.55, y: floorY, z: 1.15 },
      stairTopLocal: { x: -1.55, y: loftY + 0.07, z: -0.42 },
      chatSpotsLocal: [
        { x: -0.55, y: floorY, z: 0.5 },
        { x: 0.65, y: floorY, z: 0.5 },
        { x: 0.0, y: loftY + 0.07, z: -0.85 },
      ],
    };
  } else if (kind === 'bakery') {
    // ── MODERN ARTISAN BAKERY & CAFÉ ──
    addShadowDisc(group, 2.8, mats);
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.45, 3.4), mats.trim);
    base.position.y = 0.18;
    group.add(base);
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.4, 2.9), mats.plaster);
    body.position.y = 1.55;
    group.add(body);
    const displayGlass = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.35, 0.14), mats.glass);
    displayGlass.position.set(0.55, 1.25, 1.48);
    group.add(displayGlass);
    doorPivot = buildHingedDoor(0.85, 1.5, -1.35, 0.4, 1.48, mats);
    group.add(doorPivot);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.14, 0.95), mats.awning);
    awning.position.set(0, 2.2, 1.82);
    awning.rotation.x = 0.18;
    group.add(awning);
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(4.25, 0.24, 3.35), mats.slate);
    roofSlab.position.y = 2.85;
    group.add(roofSlab);
    const ovenStack = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 2.0, 10), mats.slate);
    ovenStack.position.set(1.25, 3.7, -0.75);
    group.add(ovenStack);
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), mats.plaster);
    puff.position.set(1.25, 4.9, -0.75);
    group.add(puff);
    anims.push({ obj: puff, kind: 'smoke', phase });
  } else if (kind === 'lumber') {
    // ── Timber Loft Homes: Scandinavian 3-story mass-timber CLT loft residence ──
    addShadowDisc(group, 3.1, mats);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.36, 4.1), mats.concrete);
    pad.position.y = 0.14;
    group.add(pad);

    // Warm timber core & upper cantilevered loft massing
    const groundCore = new THREE.Mesh(new THREE.BoxGeometry(3.7, 1.85, 2.75), mats.timber);
    groundCore.position.set(0, 1.24, -0.2);
    group.add(groundCore);
    const loftMass = new THREE.Mesh(new THREE.BoxGeometry(4.05, 2.45, 2.95), mats.timber);
    loftMass.position.set(0, 3.38, -0.12);
    group.add(loftMass);

    // Exposed architectural glulam wood columns across front
    for (const cx of [-1.75, -0.58, 0.58, 1.75]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.5, 0.22), mats.slate);
      col.position.set(cx, 2.52, 1.38);
      group.add(col);
    }

    // Floor-to-ceiling loft glass & warm glowing unit interiors
    const gBot = new THREE.Mesh(new THREE.BoxGeometry(3.15, 1.35, 0.12), mats.windowGlow);
    gBot.position.set(0, 1.25, 1.18);
    const gMid = new THREE.Mesh(new THREE.BoxGeometry(3.45, 1.0, 0.12), mats.windowGlow);
    gMid.position.set(0, 2.78, 1.36);
    const gTop = new THREE.Mesh(new THREE.BoxGeometry(3.45, 1.0, 0.12), mats.condoFacade);
    gTop.position.set(0, 4.02, 1.36);
    group.add(gBot, gMid, gTop);

    // Cantilevered front timber deck balconies with glass rails
    for (const by of [2.18, 3.42]) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 1.15), mats.timber);
      slab.position.set(0, by, 1.56);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(4.18, 0.36, 0.06), mats.glass);
      rail.position.set(0, by + 0.24, 2.1);
      group.add(slab, rail);
    }

    // Hinged timber lobby door
    doorPivot = buildHingedDoor(0.85, 1.45, -0.42, 0.32, 1.22, mats);
    group.add(doorPivot);

    // Flat overhanging timber roof with crisp dark trim & planter strip
    const roofOver = new THREE.Mesh(new THREE.BoxGeometry(4.65, 0.22, 3.85), mats.slate);
    roofOver.position.set(0, 4.72, 0.05);
    const planter = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.26, 0.55), mats.foliageAccent);
    planter.position.set(0, 4.94, 1.25);
    const roofDeckWood = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 2.2), mats.timber);
    roofDeckWood.position.set(0, 4.86, -0.35);
    group.add(roofOver, planter, roofDeckWood);
  } else if (kind === 'quarry') {
    // ── Stone Courtyard Homes: Mediterranean-modern U-shaped stone residence & central reflecting pool ──
    addShadowDisc(group, 3.3, mats);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.34, 4.5), mats.stone);
    plinth.position.y = 0.14;
    group.add(plinth);

    // U-shaped limestone/precast wings embracing a serene central courtyard
    const backWing = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.8, 1.55), mats.stone);
    backWing.position.set(0, 1.72, -1.25);
    const leftWing = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.25, 2.75), mats.plaster);
    leftWing.position.set(-1.58, 1.44, 0.52);
    const rightWing = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.25, 2.75), mats.plaster);
    rightWing.position.set(1.58, 1.44, 0.52);
    group.add(backWing, leftWing, rightWing);

    // Flat crisp stone parapets with timber privacy louvers
    const capBack = new THREE.Mesh(new THREE.BoxGeometry(4.78, 0.2, 1.72), mats.concrete);
    capBack.position.set(0, 3.18, -1.25);
    const capL = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.18, 2.9), mats.concrete);
    capL.position.set(-1.58, 2.64, 0.52);
    const capR = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.18, 2.9), mats.concrete);
    capR.position.set(1.58, 2.64, 0.52);
    group.add(capBack, capL, capR);

    // Recessed courtyard glazing & warm glowing residential suites
    const backGlass = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.95, 0.12), mats.windowGlow);
    backGlass.position.set(0, 1.38, -0.44);
    const leftGlass = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.55, 1.8), mats.glass);
    leftGlass.position.set(-0.84, 1.24, 0.6);
    const rightGlass = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.55, 1.8), mats.glass);
    rightGlass.position.set(0.84, 1.24, 0.6);
    group.add(backGlass, leftGlass, rightGlass);

    // Central courtyard reflecting pool, stepping pavers & lush garden planters
    const pool = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.1, 1.55), mats.crystal);
    pool.position.set(0, 0.34, 0.62);
    const pergola = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.12, 0.9), mats.timber);
    pergola.position.set(0, 2.55, -0.15);
    const shrubL = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), mats.foliageAccent);
    shrubL.position.set(-0.55, 0.58, 1.65);
    const shrubR = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), mats.foliageAccent);
    shrubR.position.set(0.55, 0.54, 1.65);
    group.add(pool, pergola, shrubL, shrubR);

    // Front entry archway & subtle glowing stone pillars
    const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.6, 0.32), mats.stone);
    pillarL.position.set(-0.82, 1.1, 1.98);
    const pillarR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.6, 0.32), mats.stone);
    pillarR.position.set(0.82, 1.1, 1.98);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.22, 0.42), mats.timber);
    lintel.position.set(0, 1.95, 1.98);
    group.add(pillarL, pillarR, lintel);
    doorPivot = buildHingedDoor(0.8, 1.35, -0.4, 0.32, 1.98, mats);
    group.add(doorPivot);
  } else if (kind === 'mine') {
    // ── Ridge Terrace Condos: Cascading 3-tier coastal hillside condo building ──
    addShadowDisc(group, 3.3, mats);
    const base = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.36, 4.7), mats.concrete);
    base.position.y = 0.14;
    group.add(base);

    // Discreet ground-level materials/lobby vault podium
    const podium = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.25, 3.9), mats.slate);
    podium.position.set(0, 0.92, -0.1);
    const lobbyGlass = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.92, 0.12), mats.windowGlow);
    lobbyGlass.position.set(0, 0.82, 1.86);
    group.add(podium, lobbyGlass);
    doorPivot = buildHingedDoor(0.85, 1.22, -0.42, 0.32, 1.92, mats);
    group.add(doorPivot);

    // Three cascading stepped condo tiers receding up the ridge
    const tiers = [
      { w: 4.35, h: 1.45, d: 3.35, y: 2.25, z: -0.2 },
      { w: 3.85, h: 1.5, d: 2.45, y: 3.72, z: -0.68 },
      { w: 3.25, h: 1.55, d: 1.65, y: 5.22, z: -1.1 },
    ];
    for (const t of tiers) {
      const vol = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, t.d), mats.plaster);
      vol.position.set(0, t.y, t.z);
      const glazing = new THREE.Mesh(new THREE.BoxGeometry(t.w - 0.38, t.h - 0.36, t.d + 0.08), mats.condoFacade);
      glazing.position.set(0, t.y + 0.04, t.z);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(t.w + 0.35, 0.15, t.d + 0.65), mats.turbineWhite);
      slab.position.set(0, t.y - t.h * 0.5 + 0.02, t.z + 0.25);
      // Terraced planter box along each stepped edge
      const rail = new THREE.Mesh(new THREE.BoxGeometry(t.w + 0.3, 0.28, 0.07), mats.glass);
      rail.position.set(0, t.y - t.h * 0.5 + 0.22, t.z + t.d * 0.5 + 0.55);
      const green = new THREE.Mesh(new THREE.BoxGeometry(t.w - 0.5, 0.24, 0.36), mats.foliageAccent);
      green.position.set(0, t.y - t.h * 0.5 + 0.18, t.z + t.d * 0.5 + 0.32);
      group.add(vol, glazing, slab, rail, green);
    }

    // Crisp crown canopy slab on top terrace
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.18, 2.0), mats.slate);
    roofCap.position.set(0, 6.08, -1.05);
    const finL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.75, 2.2), mats.timber);
    finL.position.set(-2.15, 3.85, -0.55);
    const finR = finL.clone();
    finR.position.x = 2.15;
    group.add(roofCap, finL, finR);
  } else if (kind === 'warehouse') {
    // ── Parcel & Mail Building: Modern concierge & smart locker hub ──
    addShadowDisc(group, 3.1, mats);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.34, 3.9), mats.concrete);
    pad.position.y = 0.14;
    group.add(pad);

    // Sleek dark-framed mailroom pavilion with bright white architectural shell
    const shell = new THREE.Mesh(new THREE.BoxGeometry(4.35, 2.45, 2.95), mats.plaster);
    shell.position.set(0, 1.54, -0.22);
    const topBand = new THREE.Mesh(new THREE.BoxGeometry(4.55, 0.42, 3.15), mats.slate);
    topBand.position.set(0, 2.92, -0.22);
    const brassSign = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 0.08), mats.brass);
    brassSign.position.set(0, 2.92, 1.38);
    group.add(shell, topBand, brassSign);

    // Large glass concierge lobby & glowing locker bank visible inside
    const lobbyWin = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.55, 0.12), mats.glass);
    lobbyWin.position.set(0, 1.25, 1.27);
    const lockerBank = new THREE.Mesh(new THREE.BoxGeometry(2.85, 1.35, 0.25), mats.windowGlow);
    lockerBank.position.set(0.35, 1.15, 1.12);
    group.add(lobbyWin, lockerBank);

    // Vertical locker grid dividers
    for (const lx of [-0.65, -0.15, 0.35, 0.85, 1.35]) {
      const div = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.38, 0.28), mats.slate);
      div.position.set(lx, 1.15, 1.12);
      group.add(div);
    }

    // Covered pickup canopy with sleek support posts & parcel drop zone
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 1.18), mats.slate);
    canopy.position.set(0, 2.18, 1.72);
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.9, 8), mats.darkIron);
    postL.position.set(-1.75, 1.22, 2.15);
    const postR = postL.clone();
    postR.position.x = 1.75;
    group.add(canopy, postL, postR);

    // Neat modern parcel boxes on pickup bench
    const dropBench = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.36, 0.55), mats.timber);
    dropBench.position.set(-1.15, 0.5, 1.62);
    const box1 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.3, 0.32), mats.timber);
    box1.position.set(-1.35, 0.84, 1.62);
    const box2 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.28), mats.fabric);
    box2.position.set(-0.92, 0.8, 1.62);
    group.add(dropBench, box1, box2);

    doorPivot = buildHingedDoor(0.9, 1.5, -0.65, 0.32, 1.3, mats);
    group.add(doorPivot);
  } else if (kind === 'granary') {
    // ── Pantry & Cold Suites: Modern chilled grocery market & upstairs suites ──
    addShadowDisc(group, 2.9, mats);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.34, 3.8), mats.concrete);
    pad.position.y = 0.14;
    group.add(pad);

    // Crisp bright white chilled pantry ground floor
    const marketBox = new THREE.Mesh(new THREE.BoxGeometry(3.85, 1.9, 2.8), mats.turbineWhite);
    marketBox.position.set(0, 1.26, -0.2);
    // Frosted cool blue cold-display storefront glazing
    const coldGlass = new THREE.Mesh(new THREE.BoxGeometry(3.35, 1.22, 0.12), mats.crystal);
    coldGlass.position.set(0, 1.05, 1.22);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(3.95, 0.12, 0.92), mats.awning);
    awning.position.set(0, 1.88, 1.52);
    awning.rotation.x = 0.32;
    group.add(marketBox, coldGlass, awning);

    // Upper residential pantry suites floor with warm windows & balcony
    const upper = new THREE.Mesh(new THREE.BoxGeometry(3.55, 1.75, 2.45), mats.plaster);
    upper.position.set(0, 3.08, -0.35);
    const upperWin = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.95, 0.12), mats.windowGlow);
    upperWin.position.set(0, 3.12, 0.9);
    const balcony = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.12, 0.78), mats.turbineWhite);
    balcony.position.set(0, 2.26, 1.16);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(3.62, 0.28, 0.06), mats.glass);
    rail.position.set(0, 2.44, 1.52);
    group.add(upper, upperWin, balcony, rail);

    // Sleek architectural roof chill-louvers (modern refrigeration design)
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.2, 2.75), mats.slate);
    roof.position.set(0, 4.04, -0.35);
    const chillUnit = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.45, 0.95), mats.trim);
    chillUnit.position.set(-0.7, 4.35, -0.5);
    const freshPlanter = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.32, 0.45), mats.foliageAccent);
    freshPlanter.position.set(1.1, 0.48, 1.58);
    const crateL = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.34, 0.42), mats.timber);
    crateL.position.set(-1.15, 0.48, 1.58);
    group.add(roof, chillUnit, freshPlanter, crateL);
    doorPivot = buildHingedDoor(0.85, 1.4, -0.4, 0.32, 1.24, mats);
    group.add(doorPivot);
  } else if (kind === 'workshop') {
    // ── Live-Work Studio Bldg: Double-height glass artist/maker studio & mezzanine loft ──
    addShadowDisc(group, 3.1, mats);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.36, 4.0), mats.concrete);
    pad.position.y = 0.14;
    group.add(pad);

    // Contemporary concrete & timber studio cube
    const studioBody = new THREE.Mesh(new THREE.BoxGeometry(4.1, 3.85, 3.05), mats.plaster);
    studioBody.position.set(0, 2.24, -0.2);
    group.add(studioBody);

    // Signature double-height studio curtain wall with dark steel mullions
    const bigGlass = new THREE.Mesh(new THREE.BoxGeometry(2.65, 2.95, 0.12), mats.windowGlow);
    bigGlass.position.set(-0.48, 2.02, 1.35);
    group.add(bigGlass);
    for (const mx of [-1.78, -0.9, -0.04, 0.82]) {
      const mull = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.0, 0.16), mats.darkIron);
      mull.position.set(mx, 2.02, 1.36);
      group.add(mull);
    }
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.1, 0.16), mats.darkIron);
    crossBar.position.set(-0.48, 2.05, 1.36);
    group.add(crossBar);

    // Right-side timber residential entry wing & upper Juliet balcony
    const entryWing = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.85, 3.12), mats.timber);
    entryWing.position.set(1.5, 2.24, -0.16);
    const upperDoor = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.15, 0.12), mats.glass);
    upperDoor.position.set(1.5, 2.95, 1.42);
    const julietBal = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.52), mats.slate);
    julietBal.position.set(1.5, 2.38, 1.6);
    group.add(entryWing, upperDoor, julietBal);
    doorPivot = buildHingedDoor(0.82, 1.45, 1.12, 0.32, 1.42, mats);
    group.add(doorPivot);

    // Angled modern skylight roof & solar panels (clean studio aesthetic)
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.45, 0.22, 3.45), mats.slate);
    roof.position.set(0, 4.24, -0.2);
    const skylight1 = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.26, 0.88), mats.glass);
    skylight1.position.set(-0.85, 4.46, -0.5);
    skylight1.rotation.x = 0.24;
    const skylight2 = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.26, 0.88), mats.glass);
    skylight2.position.set(0.9, 4.46, -0.5);
    skylight2.rotation.x = 0.24;
    group.add(roof, skylight1, skylight2);
  } else if (kind === 'market') {
    // ── Mixed-Use Condo Mall: Ground-floor retail arcade topped by residential condo suites ──
    addShadowDisc(group, 3.3, mats);
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.36, 4.4), mats.concrete);
    plaza.position.y = 0.14;
    group.add(plaza);

    // Ground-floor double-height retail mall arcade with glass storefronts
    const mallBase = new THREE.Mesh(new THREE.BoxGeometry(4.65, 2.0, 3.45), mats.slate);
    mallBase.position.set(0, 1.32, -0.25);
    const arcadeGlass = new THREE.Mesh(new THREE.BoxGeometry(4.15, 1.55, 0.14), mats.windowGlow);
    arcadeGlass.position.set(0, 1.15, 1.5);
    const marquee = new THREE.Mesh(new THREE.BoxGeometry(4.78, 0.28, 0.92), mats.awning);
    marquee.position.set(0, 2.02, 1.65);
    marquee.rotation.x = 0.18;
    group.add(mallBase, arcadeGlass, marquee);

    // Outdoor promenade café parasol in front
    const pPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.05, 6), mats.darkIron);
    pPole.position.set(-1.65, 0.82, 1.88);
    const pTop = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.26, 8), mats.fabric);
    pTop.position.set(-1.65, 1.36, 1.88);
    group.add(pPole, pTop);

    // Three sleek residential condo floors stacked above the retail podium
    const condoH = 3.95;
    const condoCore = new THREE.Mesh(new THREE.BoxGeometry(3.85, condoH, 2.75), mats.turbineWhite);
    condoCore.position.set(0, 2.32 + condoH * 0.5, -0.35);
    const facade = new THREE.Mesh(new THREE.BoxGeometry(3.55, condoH - 0.35, 2.82), mats.condoFacade);
    facade.position.set(0, 2.32 + condoH * 0.5, -0.35);
    group.add(condoCore, facade);

    for (const fy of [3.55, 4.82, 6.1]) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(4.18, 0.12, 3.28), mats.turbineWhite);
      slab.position.set(0, fy, -0.22);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(4.16, 0.26, 0.06), mats.glass);
      rail.position.set(0, fy + 0.18, 1.39);
      group.add(slab, rail);
    }

    // Landscaped sky-deck roof
    const greenStrip = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.28, 0.72), mats.foliageAccent);
    greenStrip.position.set(0, 6.46, 0.45);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(4.05, 0.18, 2.95), mats.slate);
    crown.position.set(0, 6.36, -0.35);
    group.add(crown, greenStrip);
    doorPivot = buildHingedDoor(1.0, 1.5, -0.5, 0.32, 1.54, mats);
    group.add(doorPivot);
  } else if (kind === 'dock') {
    // ── Waterfront Condo Pier: Coastal glass condo residence overlooking a private marina deck ──
    addShadowDisc(group, 3.4, mats);
    // Extended timber marina pier boardwalk supported on sleek pilings
    const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.3, 6.2), mats.timber);
    pierDeck.position.set(0, 0.45, 0.75);
    group.add(pierDeck);
    for (const px of [-1.85, 0, 1.85]) {
      for (const pz of [-1.7, 0.8, 3.35]) {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.2, 8), mats.slate);
        piling.position.set(px, -0.6, pz);
        group.add(piling);
      }
    }

    // Sleek coastal glass condo building at rear half of the pier
    const condoH = 4.65;
    const condoBody = new THREE.Mesh(new THREE.BoxGeometry(3.6, condoH, 2.45), mats.turbineWhite);
    condoBody.position.set(0, 0.6 + condoH * 0.5, -1.05);
    const glassWrap = new THREE.Mesh(new THREE.BoxGeometry(3.25, condoH - 0.45, 2.52), mats.condoFacade);
    glassWrap.position.set(0, 0.6 + condoH * 0.5, -1.05);
    group.add(condoBody, glassWrap);

    // Ocean-facing cantilevered resort balconies
    for (const by of [2.05, 3.42, 4.78]) {
      const bal = new THREE.Mesh(new THREE.BoxGeometry(3.92, 0.12, 1.15), mats.turbineWhite);
      bal.position.set(0, by, 0.42);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.28, 0.06), mats.glass);
      rail.position.set(0, by + 0.18, 0.96);
      group.add(bal, rail);
    }
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(3.95, 0.2, 2.85), mats.slate);
    roofCap.position.set(0, 5.36, -0.95);
    group.add(roofCap);

    // Marina pier glass railings, ferry-stop canopy & warm bollards
    const pierRailL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 3.3), mats.glass);
    pierRailL.position.set(-2.12, 0.8, 2.1);
    const pierRailR = pierRailL.clone();
    pierRailR.position.x = 2.12;
    const ferryCanopy = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 1.25), mats.roof);
    ferryCanopy.position.set(0, 2.15, 2.75);
    const fp1 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.65, 6), mats.slate);
    fp1.position.set(-0.9, 1.32, 2.75);
    const fp2 = fp1.clone();
    fp2.position.x = 0.9;
    const beaconL = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), mats.windowGlow);
    beaconL.position.set(-1.75, 0.98, 3.55);
    const beaconR = beaconL.clone();
    beaconR.position.x = 1.75;
    group.add(pierRailL, pierRailR, ferryCanopy, fp1, fp2, beaconL, beaconR);
    anims.push({ obj: beaconL, kind: 'flame', phase });
    doorPivot = buildHingedDoor(0.85, 1.45, -0.42, 0.6, 0.2, mats);
    group.add(doorPivot);
  } else if (kind === 'tower') {
    // ── Penthouse High-Rise: Slim glass residential skyscraper with illuminated sky lounge ──
    addShadowDisc(group, 2.5, mats);
    const h = 8.4 + Math.min(3, level) * 1.15;
    const podium = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.85, 3.3), mats.concrete);
    podium.position.y = 0.36;
    const lobby = new THREE.Mesh(new THREE.BoxGeometry(2.85, 1.1, 2.75), mats.windowGlow);
    lobby.position.y = 1.25;
    group.add(podium, lobby);

    // Slim architectural glass tower shaft
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(2.5, h, 2.4), mats.condoFacade);
    shaft.position.y = 1.75 + h * 0.5;
    group.add(shaft);

    // Crisp vertical white structural corner fins
    for (const fx of [-1.28, 1.28]) {
      for (const fz of [-1.22, 1.22]) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.2, h + 0.5, 0.2), mats.turbineWhite);
        fin.position.set(fx, 1.75 + h * 0.5 + 0.15, fz);
        group.add(fin);
      }
    }

    // Stacked residential balcony bands every ~1.4m
    const floors = Math.floor(h / 1.4);
    for (let i = 1; i <= floors; i++) {
      const fy = 1.75 + i * 1.4;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.1, 2.78), mats.turbineWhite);
      slab.position.y = fy;
      group.add(slab);
    }

    // Double-height top-floor Penthouse Sky Lounge & cantilevered roof terrace
    const loungeY = 1.75 + h + 0.65;
    const loungeGlass = new THREE.Mesh(new THREE.BoxGeometry(2.62, 1.25, 2.52), mats.windowGlow);
    loungeGlass.position.y = loungeY;
    const skyRoof = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.22, 3.15), mats.slate);
    skyRoof.position.y = loungeY + 0.72;
    const crownGlow = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.12, 2.85), mats.crystal);
    crownGlow.position.y = loungeY + 0.88;
    const terraceGreen = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.24, 0.6), mats.foliageAccent);
    terraceGreen.position.set(0, loungeY + 0.92, 0.85);
    group.add(loungeGlass, skyRoof, crownGlow, terraceGreen);
    doorPivot = buildHingedDoor(0.82, 1.28, -0.4, 0.78, 1.42, mats);
    group.add(doorPivot);
  } else if (kind === 'academy') {
    // ── Civic Clubhouse Bldg: Modern community fitness, library, co-working & pool pavilion ──
    addShadowDisc(group, 3.4, mats);
    const terrace = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.34, 4.6), mats.concrete);
    terrace.position.y = 0.14;
    group.add(terrace);

    // Outdoor resort lap pool deck in front with wooden sun loungers
    const pool = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.12, 1.15), mats.crystal);
    pool.position.set(-0.65, 0.32, 1.48);
    const deckWood = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 1.15), mats.timber);
    deckWood.position.set(1.55, 0.32, 1.48);
    const lounger1 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.85), mats.fabric);
    lounger1.position.set(1.3, 0.42, 1.48);
    const lounger2 = lounger1.clone();
    lounger2.position.x = 1.85;
    group.add(pool, deckWood, lounger1, lounger2);

    // Two modern clubhouse wings joined by a double-height glass atrium lobby
    const leftWing = new THREE.Mesh(new THREE.BoxGeometry(2.05, 2.55, 2.45), mats.plaster);
    leftWing.position.set(-1.35, 1.56, -0.65);
    const rightWing = new THREE.Mesh(new THREE.BoxGeometry(2.05, 2.95, 2.45), mats.timber);
    rightWing.position.set(1.35, 1.76, -0.65);
    const atrium = new THREE.Mesh(new THREE.BoxGeometry(1.35, 2.85, 2.15), mats.windowGlow);
    atrium.position.set(0, 1.72, -0.58);
    group.add(leftWing, rightWing, atrium);

    // Floor-to-ceiling library & fitness glazing facing the pool
    const fitnessGlass = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.75, 0.12), mats.glass);
    fitnessGlass.position.set(-1.35, 1.38, 0.6);
    const libraryGlass = new THREE.Mesh(new THREE.BoxGeometry(1.65, 2.05, 0.12), mats.windowGlow);
    libraryGlass.position.set(1.35, 1.52, 0.6);
    group.add(fitnessGlass, libraryGlass);

    // Sweeping cantilevered clubhouse overhang roof with lush rooftop yoga terrace
    const roofL = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.2, 3.05), mats.slate);
    roofL.position.set(0, 3.25, -0.55);
    const pergolaTop = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 1.05), mats.timber);
    pergolaTop.position.set(0, 2.75, 0.92);
    const roofGarden = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.28, 0.72), mats.foliageAccent);
    roofGarden.position.set(-0.45, 3.48, -0.95);
    group.add(roofL, pergolaTop, roofGarden);

    doorPivot = buildHingedDoor(0.95, 1.55, -0.46, 0.32, 0.54, mats);
    group.add(doorPivot);
  } else if (kind === 'factory') {
    // ── Timber & Goods Factory: Modern eco-timber sawmill & fabrication plant ──
    addShadowDisc(group, 3.6, mats);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.34, 4.9), mats.concrete);
    pad.position.y = 0.14;
    group.add(pad);

    // Main steel-and-timber fabrication hall
    const hallBase = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.25, 3.1), mats.plaster);
    hallBase.position.set(-0.35, 1.42, -0.55);
    const hallClad = new THREE.Mesh(new THREE.BoxGeometry(4.46, 0.9, 3.16), mats.timber);
    hallClad.position.set(-0.35, 0.78, -0.55);
    const trimBand = new THREE.Mesh(new THREE.BoxGeometry(4.52, 0.14, 3.22), mats.slate);
    trimBand.position.set(-0.35, 2.58, -0.55);
    group.add(hallBase, hallClad, trimBand);

    // Iconic 3-bay architectural sawtooth skylight roof
    for (let i = 0; i < 3; i++) {
      const rx = -1.65 + i * 1.3;
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.72, 3.02), mats.slate);
      tooth.position.set(rx, 2.95, -0.55);
      tooth.rotation.z = -0.22;
      const skylight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 2.86), mats.windowGlow);
      skylight.position.set(rx + 0.56, 2.98, -0.55);
      group.add(tooth, skylight);
    }

    // Elevated glass foreman & logistics control office mezzanine on right end
    const office = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.65, 2.2), mats.darkIron);
    office.position.set(2.05, 1.15, -0.2);
    const officeGlass = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.95, 2.26), mats.windowGlow);
    officeGlass.position.set(2.05, 1.45, -0.2);
    const officeRoof = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.16, 2.4), mats.slate);
    officeRoof.position.set(2.05, 2.02, -0.2);
    group.add(office, officeGlass, officeRoof);

    // Clean eco dust-collector silo & exhaust stack with soft steam puff
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.42, 2.65, 12), mats.turbineWhite);
    silo.position.set(-2.3, 1.65, -1.55);
    const siloCap = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.42, 12), mats.slate);
    siloCap.position.set(-2.3, 3.16, -1.55);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.45, 10), mats.darkIron);
    stack.position.set(-2.3, 3.7, -1.55);
    group.add(silo, siloCap, stack);

    for (let i = 0; i < 2; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.24 + i * 0.08, 8, 8), mats.turbineWhite);
      puff.position.set(-2.3, 4.55 + i * 0.45, -1.55);
      group.add(puff);
      anims.push({ obj: puff, kind: 'smoke', phase: phase + i * 2.1 });
    }

    // Raw island logs & neatly milled lumber stacks on the front loading deck
    const logGeo = new THREE.CylinderGeometry(0.14, 0.15, 1.55, 8);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3 - r; c++) {
        const log = new THREE.Mesh(logGeo, mats.timber);
        log.rotation.z = Math.PI / 2;
        log.position.set(-1.35, 0.44 + r * 0.23, 1.5 + c * 0.28 + r * 0.14);
        group.add(log);
      }
    }
    const milledStack1 = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.42, 0.72), mats.wheat);
    milledStack1.position.set(0.65, 0.52, 1.62);
    const milledStack2 = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.34, 0.65), mats.timber);
    milledStack2.position.set(0.65, 0.9, 1.62);
    const safetyStripe = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.04, 0.14), mats.forgeGlow);
    safetyStripe.position.set(0, 0.32, 2.26);
    group.add(milledStack1, milledStack2, safetyStripe);

    // Wide roll-up loading bay + hinged personnel door
    const bay = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.35, 0.1), mats.darkIron);
    bay.position.set(-0.85, 1.0, 1.02);
    const bayCanopy = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.7), mats.slate);
    bayCanopy.position.set(-0.35, 1.85, 1.25);
    group.add(bay, bayCanopy);

    doorPivot = buildHingedDoor(0.84, 1.38, 0.55, 0.32, 1.01, mats);
    group.add(doorPivot);
  }

  group.scale.setScalar(scaleBump);
  enableShadows(group);
  return { group, anims, doorPivot, roofGroup, interior };
}

export function buildAgentDroneMesh(color: string): THREE.Group {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 14, 14),
    new THREE.MeshStandardMaterial({ color: '#1A2030', roughness: 0.3, metalness: 0.82 })
  );
  g.add(core);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.84, 0.09, 8, 24),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.65,
      roughness: 0.22,
      metalness: 0.85,
    })
  );
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  const eye = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 10, 10),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.5, roughness: 0.12 })
  );
  eye.position.z = 0.42;
  g.add(eye);
  return g;
}

export function buildAnimalMesh(
  kind: 'sheep' | 'deer' | 'bird' | 'dog' | 'cat' | 'horse'
): { group: THREE.Group; wingL?: THREE.Object3D; wingR?: THREE.Object3D; tail?: THREE.Object3D } {
  const group = new THREE.Group();
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#1A202C', roughness: 0.2, metalness: 0.1 });

  const addRoundedLegs = (
    mat: THREE.Material,
    coords: Array<[number, number]>,
    radius: number,
    height: number
  ) => {
    const legGeo = new THREE.CapsuleGeometry(radius, Math.max(0.04, height - radius * 2), 6, 10);
    for (const [lx, lz] of coords) {
      const leg = new THREE.Mesh(legGeo, mat);
      leg.position.set(lx, height * 0.5, lz);
      leg.castShadow = true;
      group.add(leg);
    }
  };

  if (kind === 'dog') {
    const furMat = new THREE.MeshStandardMaterial({ color: '#C98A4B', roughness: 0.88 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: '#E9C69F', roughness: 0.92 });
    const collarMat = new THREE.MeshStandardMaterial({ color: '#EF4444', roughness: 0.4 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.36, 8, 12), furMat);
    body.rotation.x = Math.PI / 2;
    body.position.y = 0.36;
    body.castShadow = true;
    group.add(body);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.175, 12, 10), bellyMat);
    chest.position.set(0, 0.35, 0.18);
    group.add(chest);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.032, 8, 16), collarMat);
    collar.rotation.x = Math.PI / 2.6;
    collar.position.set(0, 0.48, 0.28);
    group.add(collar);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 10), furMat);
    head.position.set(0, 0.55, 0.36);
    head.castShadow = true;
    group.add(head);
    const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.1, 6, 10), bellyMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0.5, 0.5);
    group.add(snout);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
    nose.position.set(0, 0.52, 0.58);
    group.add(nose);
    for (const ex of [-0.06, 0.06]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeMat);
      eye.position.set(ex, 0.59, 0.5);
      group.add(eye);
    }
    for (const ex of [-0.125, 0.125]) {
      const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.1, 6, 8), furMat);
      ear.position.set(ex, 0.65, 0.31);
      ear.rotation.z = ex < 0 ? 0.38 : -0.38;
      group.add(ear);
    }
    const tail = new THREE.Group();
    tail.position.set(0, 0.42, -0.34);
    const tailMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.2, 6, 8), furMat);
    tailMesh.position.set(0, 0.1, -0.06);
    tailMesh.rotation.x = -0.45;
    tail.add(tailMesh);
    group.add(tail);
    addRoundedLegs(furMat, [[-0.1, -0.2], [0.1, -0.2], [-0.1, 0.2], [0.1, 0.2]], 0.045, 0.24);
    return { group, tail };
  }

  if (kind === 'cat') {
    const furMat = new THREE.MeshStandardMaterial({ color: '#4B5563', roughness: 0.86 });
    const innerMat = new THREE.MeshStandardMaterial({ color: '#E5C6C9', roughness: 0.9 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.28, 8, 12), furMat);
    body.rotation.x = Math.PI / 2;
    body.position.y = 0.25;
    body.castShadow = true;
    group.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), furMat);
    head.position.set(0, 0.39, 0.26);
    head.castShadow = true;
    group.add(head);
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), innerMat);
    muzzle.position.set(0, 0.36, 0.36);
    muzzle.scale.set(1.1, 0.72, 0.8);
    group.add(muzzle);
    for (const ex of [-0.075, 0.075]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.1, 10), furMat);
      ear.position.set(ex, 0.51, 0.25);
      ear.rotation.z = ex < 0 ? 0.2 : -0.2;
      group.add(ear);
    }
    const tail = new THREE.Group();
    tail.position.set(0, 0.31, -0.24);
    const tMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.26, 6, 8), furMat);
    tMesh.position.set(0, 0.12, -0.06);
    tMesh.rotation.x = -0.35;
    tail.add(tMesh);
    group.add(tail);
    addRoundedLegs(furMat, [[-0.075, -0.15], [0.075, -0.15], [-0.075, 0.15], [0.075, 0.15]], 0.032, 0.17);
    return { group, tail };
  }

  if (kind === 'horse') {
    const coat = new THREE.MeshStandardMaterial({ color: '#7C4E2D', roughness: 0.76 });
    const mane = new THREE.MeshStandardMaterial({ color: '#2B1C12', roughness: 0.92 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.37, 0.95, 10, 14), coat);
    body.rotation.x = Math.PI / 2;
    body.position.y = 1.12;
    body.castShadow = true;
    group.add(body);
    const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.58, 8, 12), coat);
    neck.position.set(0, 1.54, 0.62);
    neck.rotation.x = 0.42;
    neck.castShadow = true;
    group.add(neck);
    const maneRidge = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.52, 6, 8), mane);
    maneRidge.position.set(0, 1.62, 0.5);
    maneRidge.rotation.x = 0.44;
    group.add(maneRidge);
    const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.155, 0.34, 8, 12), coat);
    head.rotation.x = Math.PI / 2 + 0.28;
    head.position.set(0, 1.88, 0.92);
    head.castShadow = true;
    group.add(head);
    for (const ex of [-0.1, 0.1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.16, 10), coat);
      ear.position.set(ex, 2.08, 0.76);
      group.add(ear);
    }
    const tail = new THREE.Group();
    tail.position.set(0, 1.24, -0.78);
    const tMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.56, 6, 10), mane);
    tMesh.position.set(0, -0.28, -0.06);
    tail.add(tMesh);
    group.add(tail);
    addRoundedLegs(coat, [[-0.22, -0.52], [0.22, -0.52], [-0.22, 0.5], [0.22, 0.5]], 0.075, 0.94);
    return { group, tail };
  }

  if (kind === 'sheep') {
    const woolMat = new THREE.MeshStandardMaterial({ color: '#F6F3EB', roughness: 0.96 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#3E3934', roughness: 0.9 });
    // Fluffy multi-sphere rounded fleece!
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 12), woolMat);
    body.scale.set(0.95, 0.85, 1.26);
    body.position.y = 0.56;
    body.castShadow = true;
    group.add(body);
    for (const [ox, oy, oz, r] of [
      [-0.2, 0.72, 0.15, 0.24],
      [0.2, 0.7, -0.1, 0.25],
      [0, 0.78, -0.22, 0.23],
      [0, 0.76, 0.22, 0.22],
    ]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), woolMat);
      puff.position.set(ox, oy, oz);
      group.add(puff);
    }
    const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.2, 8, 10), darkMat);
    head.rotation.x = Math.PI / 2 + 0.12;
    head.position.set(0, 0.68, 0.58);
    group.add(head);
    for (const ex of [-0.18, 0.18]) {
      const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.1, 6, 8), darkMat);
      ear.rotation.z = ex < 0 ? 1.1 : -1.1;
      ear.position.set(ex, 0.72, 0.52);
      group.add(ear);
    }
    addRoundedLegs(darkMat, [[-0.2, -0.3], [0.2, -0.3], [-0.2, 0.3], [0.2, 0.3]], 0.055, 0.38);
    return { group };
  }

  if (kind === 'deer') {
    const furMat = new THREE.MeshStandardMaterial({ color: '#AA7446', roughness: 0.86 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: '#E8D5BE', roughness: 0.9 });
    const antlerMat = new THREE.MeshStandardMaterial({ color: '#E2D2B8', roughness: 0.76 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.68, 10, 12), furMat);
    body.rotation.x = Math.PI / 2;
    body.position.y = 0.86;
    body.castShadow = true;
    group.add(body);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), bellyMat);
    chest.position.set(0, 0.82, 0.32);
    group.add(chest);
    const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.45, 8, 10), furMat);
    neck.position.set(0, 1.22, 0.48);
    neck.rotation.x = 0.28;
    group.add(neck);
    const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.24, 8, 10), furMat);
    head.rotation.x = Math.PI / 2 + 0.14;
    head.position.set(0, 1.52, 0.66);
    group.add(head);
    const antL = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.42, 6, 8), antlerMat);
    antL.position.set(-0.14, 1.82, 0.56);
    antL.rotation.z = 0.42;
    group.add(antL);
    const antR = antL.clone();
    antR.position.x = 0.14;
    antR.rotation.z = -0.42;
    group.add(antR);
    addRoundedLegs(furMat, [[-0.18, -0.4], [0.18, -0.4], [-0.18, 0.38], [0.18, 0.38]], 0.052, 0.72);
    return { group };
  }

  // Smooth rounded coastal gull
  const birdMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.65 });
  const tipMat = new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.72 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.52, 8, 10), birdMat);
  body.rotation.x = Math.PI / 2;
  group.add(body);
  const wingGeo = new THREE.CapsuleGeometry(0.08, 0.92, 6, 8);
  wingGeo.rotateZ(Math.PI / 2);
  wingGeo.scale(1, 0.35, 1.55);
  wingGeo.translate(0.54, 0, 0);
  const wingL = new THREE.Mesh(wingGeo, birdMat);
  wingL.position.set(0, 0.04, 0);
  const tipL = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), tipMat);
  tipL.position.set(0.98, 0, 0.05);
  tipL.scale.set(1.2, 0.3, 0.8);
  wingL.add(tipL);
  group.add(wingL);
  const wingRGeo = new THREE.CapsuleGeometry(0.08, 0.92, 6, 8);
  wingRGeo.rotateZ(Math.PI / 2);
  wingRGeo.scale(1, 0.35, 1.55);
  wingRGeo.translate(-0.54, 0, 0);
  const wingR = new THREE.Mesh(wingRGeo, birdMat);
  wingR.position.set(0, 0.04, 0);
  const tipR = tipL.clone();
  tipR.position.x = -0.98;
  wingR.add(tipR);
  group.add(wingR);
  return { group, wingL, wingR };
}

export interface ArticulatedWorkerRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  cargo: THREE.Mesh;
  chatDisc: THREE.Mesh;
}

export function buildWorkerMesh(tunicHex: string): ArticulatedWorkerRig {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const tunic = new THREE.MeshStandardMaterial({ color: tunicHex, roughness: 0.72 });
  const skin = new THREE.MeshStandardMaterial({ color: '#E9C4A4', roughness: 0.82 });
  const pants = new THREE.MeshStandardMaterial({ color: '#273244', roughness: 0.88 });
  const cargoMat = new THREE.MeshStandardMaterial({ color: '#C28246', roughness: 0.82 });

  const legGeo = new THREE.BoxGeometry(0.11, 0.32, 0.11);
  legGeo.translate(0, -0.16, 0);
  const legL = new THREE.Mesh(legGeo, pants);
  legL.position.set(-0.08, 0.32, 0);
  bodyPivot.add(legL);
  const legR = new THREE.Mesh(legGeo, pants);
  legR.position.set(0.08, 0.32, 0);
  bodyPivot.add(legR);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.21), tunic);
  torso.position.y = 0.52;
  bodyPivot.add(torso);

  const armGeo = new THREE.BoxGeometry(0.09, 0.29, 0.09);
  armGeo.translate(0, -0.12, 0);
  const armL = new THREE.Mesh(armGeo, tunic);
  armL.position.set(-0.21, 0.68, 0);
  bodyPivot.add(armL);
  const armR = new THREE.Mesh(armGeo, tunic);
  armR.position.set(0.21, 0.68, 0);
  bodyPivot.add(armR);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 10), skin);
  head.position.y = 0.87;
  bodyPivot.add(head);

  const cargo = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.24), cargoMat);
  cargo.position.set(0, 0.56, 0.26);
  cargo.visible = false;
  bodyPivot.add(cargo);

  const chatDisc = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#FDE68A' })
  );
  chatDisc.position.set(0, 1.22, 0);
  chatDisc.visible = false;
  group.add(chatDisc);

  return { group, bodyPivot, legL, legR, armL, armR, cargo, chatDisc };
}

export function buildTradeShipMesh(bannerColor: string): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: '#2B3444', roughness: 0.42, metalness: 0.45 });
  const deckMat = new THREE.MeshStandardMaterial({ color: '#9C6D46', roughness: 0.78 });
  const sailMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.68, side: THREE.DoubleSide });
  const flagMat = new THREE.MeshStandardMaterial({ color: bannerColor, roughness: 0.52 });
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 4.6), hullMat);
  hull.position.y = 0.25;
  hull.castShadow = true;
  g.add(hull);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.14, 4.1), deckMat);
  deck.position.y = 0.62;
  g.add(deck);
  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.08, 1.5, 4), hullMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.position.set(0, 0.25, 2.85);
  g.add(bow);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 4.5, 8), hullMat);
  mast.position.set(0, 2.35, 0.1);
  g.add(mast);
  const sail = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.6), sailMat);
  sail.position.set(0, 2.6, 0.28);
  sail.rotation.y = 0.08;
  g.add(sail);
  const pennant = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.35, 0.95), flagMat);
  pennant.position.set(0, 4.45, -0.35);
  g.add(pennant);
  return g;
}

/**
 * Dependent child "Void" mesh that smoothly follows its parent tenant.
 */
export function buildChildVoidMesh(colorHex: string): THREE.Group {
  const g = new THREE.Group();
  const coreMat = new THREE.MeshStandardMaterial({
    color: '#0B1020',
    emissive: colorHex,
    emissiveIntensity: 0.42,
    roughness: 0.16,
    metalness: 0.65,
    transparent: true,
    opacity: 0.92,
  });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 14), coreMat);
  body.scale.set(0.95, 1.18, 0.95);
  body.castShadow = true;
  g.add(body);

  const haloMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.032, 8, 22), haloMat);
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 0.04;
  halo.name = 'voidHalo';
  g.add(halo);

  const eyeMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
  for (const ex of [-0.08, 0.08]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), eyeMat);
    eye.position.set(ex, 0.06, 0.21);
    g.add(eye);
  }
  return g;
}

