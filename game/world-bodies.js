// world-bodies.js — materials, part factories, the arena, and preset scenes
// for Tinker Tumble Works. Every part the toolbar can spawn is described here
// so the build tools and the renderer agree on sizes and materials.

import {
  createBoxBody,
  createCircleBody,
  createPinConstraint,
  createRodConstraint,
} from './physics-engine.js';

export const WORLD_WIDTH = 980;
export const WORLD_HEIGHT = 620;
export const FLOOR_Y = 566;

export const MATERIALS = {
  wood: {
    name: 'Wood',
    density: 0.0015,
    friction: 0.62,
    restitution: 0.1,
    fill: '#c98d4b',
    edge: '#7a4a21',
    grain: '#a96f33',
  },
  steel: {
    name: 'Steel',
    density: 0.0042,
    friction: 0.42,
    restitution: 0.08,
    fill: '#8fa3b8',
    edge: '#45586c',
    grain: '#c7d5e4',
  },
  rubber: {
    name: 'Rubber',
    density: 0.0011,
    friction: 0.9,
    restitution: 0.55,
    fill: '#d9534f',
    edge: '#7c2723',
    grain: '#f2a49f',
  },
  ice: {
    name: 'Ice',
    density: 0.0009,
    friction: 0.05,
    restitution: 0.18,
    fill: '#a8d8ea',
    edge: '#4d7f9e',
    grain: '#e6f6fc',
  },
  foam: {
    name: 'Foam',
    density: 0.00045,
    friction: 0.7,
    restitution: 0.35,
    fill: '#f2c14e',
    edge: '#9a7114',
    grain: '#ffe9a8',
  },
};

export const PART_CATALOG = {
  block: { name: 'Block', width: 46, height: 46, shape: 'box' },
  plank: { name: 'Plank', width: 150, height: 18, shape: 'box' },
  beam: { name: 'Beam', width: 92, height: 24, shape: 'box' },
  ball: { name: 'Ball', radius: 22, shape: 'circle' },
  wheel: { name: 'Wheel', radius: 26, shape: 'circle' },
  motorWheel: { name: 'Motor wheel', radius: 26, shape: 'circle' },
  crate: { name: 'Crate', width: 44, height: 44, shape: 'box' },
  ramp: { name: 'Ramp', width: 170, height: 16, shape: 'box', fixedAngle: -0.42 },
};

export function makePart(kind, materialKey, x, y, angle = 0) {
  const spec = PART_CATALOG[kind];
  const material = MATERIALS[materialKey] ?? MATERIALS.wood;
  const shared = {
    x,
    y,
    angle: spec.fixedAngle ?? angle,
    density: material.density,
    friction: material.friction,
    restitution: material.restitution,
    material: materialKey,
    kind,
  };
  if (spec.shape === 'circle') {
    return createCircleBody({
      ...shared,
      radius: spec.radius,
      isMotor: kind === 'motorWheel',
      label: kind === 'motorWheel' ? 'M' : '',
    });
  }
  return createBoxBody({ ...shared, width: spec.width, height: spec.height });
}

export function buildArena(world) {
  const groundMaterial = { density: 0.01, friction: 0.85, restitution: 0.05, material: 'steel' };
  world.addBody(createBoxBody({
    x: WORLD_WIDTH / 2,
    y: FLOOR_Y + 30,
    width: WORLD_WIDTH + 80,
    height: 60,
    isStatic: true,
    kind: 'ground',
    ...groundMaterial,
  }));
  world.addBody(createBoxBody({
    x: -24,
    y: WORLD_HEIGHT / 2,
    width: 48,
    height: WORLD_HEIGHT + 80,
    isStatic: true,
    kind: 'wall',
    ...groundMaterial,
  }));
  world.addBody(createBoxBody({
    x: WORLD_WIDTH + 24,
    y: WORLD_HEIGHT / 2,
    width: 48,
    height: WORLD_HEIGHT + 80,
    isStatic: true,
    kind: 'wall',
    ...groundMaterial,
  }));
  world.addBody(createBoxBody({
    x: 150,
    y: FLOOR_Y - 42,
    width: 190,
    height: 16,
    angle: -0.3,
    isStatic: true,
    kind: 'fixedRamp',
    material: 'wood',
    density: 0.01,
    friction: 0.55,
    restitution: 0.05,
  }));
  world.addBody(createBoxBody({
    x: 828,
    y: FLOOR_Y - 86,
    width: 170,
    height: 16,
    isStatic: true,
    kind: 'shelf',
    material: 'wood',
    density: 0.01,
    friction: 0.6,
    restitution: 0.05,
  }));
  world.addBody(createBoxBody({
    x: 758,
    y: FLOOR_Y - 43,
    width: 14,
    height: 86,
    isStatic: true,
    kind: 'shelfLeg',
    material: 'steel',
    density: 0.01,
    friction: 0.6,
    restitution: 0.05,
  }));
}

function addPinnedWheel(world, chassis, wheel, localX) {
  world.addConstraint(createPinConstraint(
    chassis,
    { x: localX, y: wheel.y - chassis.y },
    wheel,
    { x: 0, y: 0 },
    { breakForce: 9000 },
  ));
}

export function loadTowerPreset(world) {
  const baseY = FLOOR_Y;
  const columns = [390, 470, 550];
  for (const x of columns) {
    for (let level = 0; level < 4; level++) {
      world.addBody(makePart('block', level % 2 ? 'wood' : 'steel', x, baseY - 23 - level * 47));
    }
  }
  world.addBody(makePart('plank', 'wood', 470, baseY - 4 * 47 - 9));
  world.addBody(makePart('block', 'foam', 470, baseY - 4 * 47 - 40));
  world.addBody(makePart('ball', 'rubber', 470, baseY - 4 * 47 - 88));
  world.addBody(makePart('beam', 'wood', 330, baseY - 12, 0.5));
  world.addBody(makePart('ball', 'steel', 250, baseY - 190));
  world.addBody(makePart('ball', 'rubber', 690, baseY - 120));
  world.addBody(makePart('crate', 'wood', 720, baseY - 22));
  world.addBody(makePart('crate', 'wood', 720, baseY - 66));
}

export function loadVehiclePreset(world) {
  const chassis = world.addBody(makePart('plank', 'steel', 300, FLOOR_Y - 64));
  const cabin = world.addBody(makePart('block', 'wood', 270, FLOOR_Y - 96));
  const crate = world.addBody(makePart('crate', 'wood', 360, FLOOR_Y - 96));
  crate.tag = 'delivery-crate';
  world.addConstraint(createRodConstraint(chassis, { x: -30, y: -9 }, cabin, { x: 0, y: 23 }, { breakForce: 7000 }));
  world.addConstraint(createRodConstraint(chassis, { x: 60, y: -9 }, crate, { x: 0, y: 22 }, { breakForce: 7000 }));
  const wheelBack = world.addBody(makePart('motorWheel', 'rubber', 240, FLOOR_Y - 26));
  const wheelFront = world.addBody(makePart('motorWheel', 'rubber', 365, FLOOR_Y - 26));
  addPinnedWheel(world, chassis, wheelBack, -60);
  addPinnedWheel(world, chassis, wheelFront, 65);
  world.addBody(makePart('block', 'wood', 560, FLOOR_Y - 23));
  world.addBody(makePart('block', 'wood', 606, FLOOR_Y - 23));
  world.addBody(makePart('plank', 'wood', 583, FLOOR_Y - 55));
  world.addBody(makePart('ball', 'rubber', 583, FLOOR_Y - 86));
  world.addBody(makePart('beam', 'steel', 700, FLOOR_Y - 12, -0.35));
}

export function loadCollapsePreset(world) {
  const startX = 470;
  for (let level = 0; level < 5; level++) {
    const y = FLOOR_Y - 23 - level * 47;
    world.addBody(makePart('block', 'wood', startX - 70, y));
    world.addBody(makePart('block', 'wood', startX + 70, y));
    world.addBody(makePart('plank', 'steel', startX, y - 32));
  }
  world.addBody(makePart('crate', 'wood', startX, FLOOR_Y - 5 * 47 - 30));
  world.addBody(makePart('ball', 'steel', 210, FLOOR_Y - 260));
  world.addBody(makePart('ball', 'rubber', 300, FLOOR_Y - 320));
  world.addBody(makePart('beam', 'wood', 730, FLOOR_Y - 40, 0.8));
  world.addBody(makePart('block', 'foam', 760, FLOOR_Y - 23));
  world.addBody(makePart('wheel', 'rubber', 150, FLOOR_Y - 26));
}

export function loadBridgePreset(world) {
  const leftPier = world.addBody(makePart('block', 'steel', 300, FLOOR_Y - 23));
  const rightPier = world.addBody(makePart('block', 'steel', 680, FLOOR_Y - 23));
  const deckA = world.addBody(makePart('plank', 'wood', 395, FLOOR_Y - 70));
  const deckB = world.addBody(makePart('plank', 'wood', 545, FLOOR_Y - 70));
  world.addConstraint(createPinConstraint(leftPier, { x: 23, y: -23 }, deckA, { x: -75, y: 0 }, { breakForce: 6500 }));
  world.addConstraint(createPinConstraint(deckA, { x: 75, y: 0 }, deckB, { x: -75, y: 0 }, { breakForce: 6500 }));
  world.addConstraint(createPinConstraint(deckB, { x: 75, y: 0 }, rightPier, { x: -23, y: -23 }, { breakForce: 6500 }));
  const cart = world.addBody(makePart('beam', 'steel', 420, FLOOR_Y - 104));
  const cartWheel = world.addBody(makePart('motorWheel', 'rubber', 420, FLOOR_Y - 82));
  addPinnedWheel(world, cart, cartWheel, 0);
  world.addBody(makePart('crate', 'wood', 420, FLOOR_Y - 138));
  world.addBody(makePart('ball', 'rubber', 180, FLOOR_Y - 180));
  world.addBody(makePart('ball', 'steel', 800, FLOOR_Y - 220));
}

export const PRESETS = [
  { id: 'tower', name: 'Tower yard', load: loadTowerPreset },
  { id: 'vehicle', name: 'Delivery cart', load: loadVehiclePreset },
  { id: 'collapse', name: 'Collapse test', load: loadCollapsePreset },
  { id: 'bridge', name: 'Bridge run', load: loadBridgePreset },
];
