// challenges.js — goals beyond free play. Each challenge reads the world
// state and reports progress text plus whether the goal is met, so the main
// loop only has to display the result.

import { FLOOR_Y, WORLD_WIDTH } from './world-bodies.js';

export const TOWER_TARGET_Y = 170;
export const DELIVERY_ZONE = { x: WORLD_WIDTH - 150, y: FLOOR_Y - 130, width: 120, height: 130 };
export const TARGET_PIN_X = [700, 745, 790];

export function spawnTargetPins(world, makePart) {
  for (const x of TARGET_PIN_X) {
    const pin = makePart('beam', 'foam', x, FLOOR_Y - 12);
    pin.tag = 'target-pin';
    pin.angle = Math.PI / 2;
    pin.width = 24;
    pin.height = 92;
    pin.y = FLOOR_Y - 46;
    world.addBody(pin);
  }
}

function highestBodyTop(world) {
  let highest = Infinity;
  for (const body of world.bodies) {
    if (body.isStatic) continue;
    const reach = body.shape === 'circle' ? body.radius : Math.hypot(body.width, body.height) / 2;
    highest = Math.min(highest, body.y - reach);
  }
  return highest;
}

export const CHALLENGES = [
  {
    id: 'free',
    name: 'Free play',
    goal: 'Build anything. Break it, fix it, build it better.',
    evaluate() {
      return { done: false, progress: 'Free play — no goal, just build.' };
    },
  },
  {
    id: 'tower',
    name: 'Reach the line',
    goal: 'Stack parts until something crosses the gold line and stays there.',
    evaluate(world, state) {
      const top = highestBodyTop(world);
      const height = Math.max(0, Math.round(FLOOR_Y - top));
      const targetHeight = FLOOR_Y - TOWER_TARGET_Y;
      if (top <= TOWER_TARGET_Y) {
        state.towerHoldTime += state.dt;
      } else {
        state.towerHoldTime = 0;
      }
      const done = state.towerHoldTime >= 2;
      return {
        done,
        progress: done
          ? 'Tower held above the line. Challenge complete!'
          : `Tower height ${height} / ${targetHeight} px — hold it for 2 s.`,
      };
    },
  },
  {
    id: 'delivery',
    name: 'Crate delivery',
    goal: 'Get the marked crate into the green delivery zone.',
    evaluate(world) {
      const crate = world.bodies.find((body) => body.tag === 'delivery-crate')
        ?? world.bodies.find((body) => body.kind === 'crate');
      if (!crate) return { done: false, progress: 'Add a crate, then carry it to the green zone.' };
      const inside =
        crate.x > DELIVERY_ZONE.x &&
        crate.x < DELIVERY_ZONE.x + DELIVERY_ZONE.width &&
        crate.y > DELIVERY_ZONE.y &&
        crate.y < DELIVERY_ZONE.y + DELIVERY_ZONE.height;
      return {
        done: inside,
        progress: inside
          ? 'Crate delivered. Challenge complete!'
          : `Crate is ${Math.max(0, Math.round(DELIVERY_ZONE.x - crate.x))} px from the zone.`,
      };
    },
  },
  {
    id: 'topple',
    name: 'Topple the pins',
    goal: 'Knock all three foam pins off their feet.',
    evaluate(world) {
      const pins = world.bodies.filter((body) => body.tag === 'target-pin');
      if (pins.length === 0) return { done: false, progress: 'Pins are missing — restart the challenge.' };
      const fallen = pins.filter((pin) => {
        const upright = Math.abs(Math.cos(pin.angle)) < 0.45;
        return !upright || pin.y > FLOOR_Y - 30;
      }).length;
      return {
        done: fallen === pins.length,
        progress: fallen === pins.length
          ? 'All pins down. Challenge complete!'
          : `${fallen} / ${pins.length} pins toppled.`,
      };
    },
  },
];

export function getChallenge(id) {
  return CHALLENGES.find((challenge) => challenge.id === id) ?? CHALLENGES[0];
}
