// renderer.js — draws the workshop: backdrop, arena, textured parts,
// joints, impact particles, ghost previews, and challenge markers.
// Everything is drawn with canvas paths; the game ships no image files.

import { anchorWorld, boxCorners } from './physics-engine.js';
import { DELIVERY_ZONE, TOWER_TARGET_Y } from './challenges.js';
import { FLOOR_Y, MATERIALS, PART_CATALOG, WORLD_HEIGHT, WORLD_WIDTH } from './world-bodies.js';

export class ParticleField {
  constructor() {
    this.particles = [];
  }

  burst(x, y, strength, color) {
    const count = Math.round(3 + strength * 6);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 30 + Math.random() * 110 * strength;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 45,
        life: 0.35 + Math.random() * 0.25,
        age: 0,
        size: 1.5 + Math.random() * 2,
        color,
      });
    }
    if (this.particles.length > 220) {
      this.particles.splice(0, this.particles.length - 220);
    }
  }

  update(dt) {
    for (const particle of this.particles) {
      particle.age += dt;
      particle.vy += 500 * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
    }
    this.particles = this.particles.filter((particle) => particle.age < particle.life);
  }

  draw(ctx) {
    for (const particle of this.particles) {
      const alpha = 1 - particle.age / particle.life;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = particle.color;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

function drawBackdrop(ctx) {
  const gradient = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
  gradient.addColorStop(0, '#1d2b3a');
  gradient.addColorStop(0.65, '#2c4258');
  gradient.addColorStop(1, '#3a546e');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= WORLD_WIDTH; x += 49) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, FLOOR_Y);
    ctx.stroke();
  }
  for (let y = 0; y <= FLOOR_Y; y += 49) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WORLD_WIDTH, y);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(255, 214, 120, 0.10)';
  ctx.beginPath();
  ctx.arc(WORLD_WIDTH - 120, 86, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd678';
  ctx.beginPath();
  ctx.arc(WORLD_WIDTH - 120, 86, 30, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.ellipse(180, 92, 90, 22, 0, 0, Math.PI * 2);
  ctx.ellipse(240, 78, 60, 18, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawGround(ctx) {
  ctx.fillStyle = '#26313d';
  ctx.fillRect(0, FLOOR_Y, WORLD_WIDTH, WORLD_HEIGHT - FLOOR_Y);
  ctx.fillStyle = '#f2c14e';
  ctx.fillRect(0, FLOOR_Y, WORLD_WIDTH, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let x = 8; x < WORLD_WIDTH; x += 46) {
    ctx.fillRect(x, FLOOR_Y + 14, 26, 5);
  }
}

function drawChallengeMarkers(ctx, challengeId) {
  if (challengeId === 'tower') {
    ctx.strokeStyle = '#ffd678';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.moveTo(20, TOWER_TARGET_Y);
    ctx.lineTo(WORLD_WIDTH - 20, TOWER_TARGET_Y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd678';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('TOWER LINE', 26, TOWER_TARGET_Y - 8);
  }
  if (challengeId === 'delivery') {
    ctx.fillStyle = 'rgba(92, 220, 140, 0.18)';
    ctx.fillRect(DELIVERY_ZONE.x, DELIVERY_ZONE.y, DELIVERY_ZONE.width, DELIVERY_ZONE.height);
    ctx.strokeStyle = '#5cdc8c';
    ctx.lineWidth = 3;
    ctx.strokeRect(DELIVERY_ZONE.x, DELIVERY_ZONE.y, DELIVERY_ZONE.width, DELIVERY_ZONE.height);
    ctx.fillStyle = '#5cdc8c';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText('DELIVERY', DELIVERY_ZONE.x + 16, DELIVERY_ZONE.y + 22);
    ctx.fillText('ZONE', DELIVERY_ZONE.x + 36, DELIVERY_ZONE.y + 42);
  }
}

function drawBodyShadow(ctx, body) {
  const heightAboveFloor = Math.max(0, FLOOR_Y - body.y);
  const scale = Math.max(0.35, 1 - heightAboveFloor / 900);
  const width = (body.shape === 'circle' ? body.radius * 2 : body.width) * scale;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(body.x, FLOOR_Y + 8, width / 2, 6 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawWoodGrain(ctx, body, material) {
  ctx.strokeStyle = material.grain;
  ctx.lineWidth = 2;
  const lines = Math.max(2, Math.round(body.height / 14));
  for (let i = 1; i < lines; i++) {
    const y = -body.height / 2 + (body.height / lines) * i;
    ctx.beginPath();
    ctx.moveTo(-body.width / 2 + 4, y);
    ctx.bezierCurveTo(-body.width / 6, y + 2, body.width / 6, y - 2, body.width / 2 - 4, y);
    ctx.stroke();
  }
}

function drawSteelRivets(ctx, body, material) {
  ctx.fillStyle = material.grain;
  const insetX = body.width / 2 - 7;
  const insetY = body.height / 2 - 7;
  for (const [x, y] of [[-insetX, -insetY], [insetX, -insetY], [-insetX, insetY], [insetX, insetY]]) {
    ctx.beginPath();
    ctx.arc(x, y, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBoxBody(ctx, body) {
  const material = MATERIALS[body.material] ?? MATERIALS.wood;
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  ctx.fillStyle = material.fill;
  ctx.strokeStyle = material.edge;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-body.width / 2, -body.height / 2, body.width, body.height, 4);
  ctx.fill();
  ctx.stroke();
  if (body.material === 'wood') drawWoodGrain(ctx, body, material);
  if (body.material === 'steel') drawSteelRivets(ctx, body, material);
  if (body.kind === 'crate') {
    ctx.strokeStyle = material.edge;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-body.width / 2, -body.height / 2);
    ctx.lineTo(body.width / 2, body.height / 2);
    ctx.moveTo(body.width / 2, -body.height / 2);
    ctx.lineTo(-body.width / 2, body.height / 2);
    ctx.stroke();
    if (body.tag === 'delivery-crate') {
      ctx.fillStyle = '#5cdc8c';
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (body.tag === 'target-pin') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-body.width / 2, -8, body.width, 6);
    ctx.fillRect(-body.width / 2, 8, body.width, 6);
  }
  ctx.restore();
}

function drawCircleBody(ctx, body) {
  const material = MATERIALS[body.material] ?? MATERIALS.rubber;
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  ctx.fillStyle = material.fill;
  ctx.strokeStyle = material.edge;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, body.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = material.grain;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, body.radius * 0.62, 0.3, Math.PI * 1.2);
  ctx.stroke();
  if (body.kind === 'wheel' || body.kind === 'motorWheel') {
    ctx.strokeStyle = material.edge;
    ctx.lineWidth = 4;
    for (let i = 0; i < 4; i++) {
      const angle = (Math.PI / 2) * i;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(angle) * body.radius * 0.85, Math.sin(angle) * body.radius * 0.85);
      ctx.stroke();
    }
    ctx.fillStyle = '#e8eef4';
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    if (body.isMotor) {
      ctx.fillStyle = '#ffd678';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('M', 0, -body.radius - 6);
    }
  }
  ctx.restore();
}

function drawStaticBody(ctx, body) {
  if (body.kind === 'ground' || body.kind === 'wall') return;
  drawBoxBody(ctx, body);
}

function drawConstraints(ctx, world) {
  for (const constraint of world.constraints) {
    const pointA = anchorWorld(constraint.bodyA, constraint.localA);
    const pointB = anchorWorld(constraint.bodyB, constraint.localB);
    if (constraint.type === 'rod') {
      ctx.strokeStyle = '#d7e3ef';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(pointA.x, pointA.y);
      ctx.lineTo(pointB.x, pointB.y);
      ctx.stroke();
      ctx.strokeStyle = '#5b7186';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pointA.x, pointA.y);
      ctx.lineTo(pointB.x, pointB.y);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffd678';
    ctx.strokeStyle = '#7a5a12';
    ctx.lineWidth = 2;
    for (const point of [pointA, pointB]) {
      ctx.beginPath();
      ctx.arc(point.x, point.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}

function drawTrails(ctx, world, showTrails) {
  if (!showTrails) return;
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  for (const body of world.bodies) {
    if (body.isStatic || body.trail.length < 3) continue;
    const speed = Math.hypot(body.vx, body.vy);
    if (speed < 160) continue;
    ctx.beginPath();
    ctx.moveTo(body.trail[0].x, body.trail[0].y);
    for (const point of body.trail) ctx.lineTo(point.x, point.y);
    ctx.stroke();
  }
}

function drawGhost(ctx, tools) {
  if (!tools.pointer.inside || !tools.isPartTool()) return;
  const spec = PART_CATALOG[tools.activeTool];
  const material = MATERIALS[tools.material] ?? MATERIALS.wood;
  const position = tools.ghostPosition();
  ctx.save();
  ctx.translate(position.x, position.y);
  ctx.rotate(spec.fixedAngle ?? tools.ghostAngle);
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = material.fill;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  if (spec.shape === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, spec.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.roundRect(-spec.width / 2, -spec.height / 2, spec.width, spec.height, 4);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawPendingJoint(ctx, tools) {
  const point = tools.pendingJointPoint();
  if (!point) return;
  ctx.strokeStyle = '#ffd678';
  ctx.lineWidth = 3;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.moveTo(point.x, point.y);
  ctx.lineTo(tools.pointer.x, tools.pointer.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ffd678';
  ctx.beginPath();
  ctx.arc(point.x, point.y, 6, 0, Math.PI * 2);
  ctx.fill();
}

export function renderWorld(ctx, world, tools, view) {
  drawBackdrop(ctx);
  drawChallengeMarkers(ctx, view.challengeId);
  drawGround(ctx);
  drawTrails(ctx, world, view.showTrails);
  for (const body of world.bodies) {
    if (!body.isStatic) drawBodyShadow(ctx, body);
  }
  for (const body of world.bodies) {
    if (body.isStatic) drawStaticBody(ctx, body);
  }
  for (const body of world.bodies) {
    if (body.isStatic) continue;
    if (body.shape === 'circle') drawCircleBody(ctx, body);
    else drawBoxBody(ctx, body);
  }
  drawConstraints(ctx, world);
  drawGhost(ctx, tools);
  drawPendingJoint(ctx, tools);
  view.particles.draw(ctx);
  if (view.celebration) {
    ctx.fillStyle = 'rgba(20, 40, 26, 0.55)';
    ctx.fillRect(0, 0, WORLD_WIDTH, 64);
    ctx.fillStyle = '#a9f2c2';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CHALLENGE COMPLETE', WORLD_WIDTH / 2, 42);
    ctx.textAlign = 'left';
  }
}

export { boxCorners };
