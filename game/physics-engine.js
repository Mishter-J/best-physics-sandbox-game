// physics-engine.js — a small 2D rigid-body engine written for this game.
// Bodies are circles or oriented boxes. Contacts are solved with sequential
// impulses (normal + friction), constraints are distance rods and point pins
// that can snap under load. No external code: plain vectors and geometry.

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function rotatePoint(x, y, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: x * c - y * s, y: x * s + y * c };
}

export function bodyPointVelocity(body, point) {
  const rx = point.x - body.x;
  const ry = point.y - body.y;
  return { x: body.vx - body.av * ry, y: body.vy + body.av * rx };
}

function applyImpulse(body, ix, iy, point) {
  if (body.isStatic) return;
  body.vx += ix * body.invMass;
  body.vy += iy * body.invMass;
  const rx = point.x - body.x;
  const ry = point.y - body.y;
  body.av += (rx * iy - ry * ix) * body.invInertia;
}

let nextBodyId = 1;

export function createCircleBody(options) {
  const radius = options.radius;
  const density = options.density ?? 0.0016;
  const mass = Math.PI * radius * radius * density;
  const inertia = 0.5 * mass * radius * radius;
  return {
    id: nextBodyId++,
    shape: 'circle',
    x: options.x,
    y: options.y,
    vx: options.vx ?? 0,
    vy: options.vy ?? 0,
    angle: options.angle ?? 0,
    av: options.av ?? 0,
    radius,
    width: radius * 2,
    height: radius * 2,
    mass,
    invMass: options.isStatic ? 0 : 1 / mass,
    inertia,
    invInertia: options.isStatic ? 0 : 1 / inertia,
    friction: options.friction ?? 0.55,
    restitution: options.restitution ?? 0.25,
    material: options.material ?? 'rubber',
    kind: options.kind ?? 'ball',
    isStatic: Boolean(options.isStatic),
    isMotor: Boolean(options.isMotor),
    label: options.label ?? '',
    tag: options.tag ?? '',
    sleepTime: 0,
    trail: [],
  };
}

export function createBoxBody(options) {
  const width = options.width;
  const height = options.height;
  const density = options.density ?? 0.0016;
  const mass = width * height * density;
  const inertia = (mass * (width * width + height * height)) / 12;
  return {
    id: nextBodyId++,
    shape: 'box',
    x: options.x,
    y: options.y,
    vx: options.vx ?? 0,
    vy: options.vy ?? 0,
    angle: options.angle ?? 0,
    av: options.av ?? 0,
    radius: 0,
    width,
    height,
    mass,
    invMass: options.isStatic ? 0 : 1 / mass,
    inertia,
    invInertia: options.isStatic ? 0 : 1 / inertia,
    friction: options.friction ?? 0.6,
    restitution: options.restitution ?? 0.12,
    material: options.material ?? 'wood',
    kind: options.kind ?? 'block',
    isStatic: Boolean(options.isStatic),
    isMotor: false,
    label: options.label ?? '',
    tag: options.tag ?? '',
    sleepTime: 0,
    trail: [],
  };
}

export function boxCorners(body) {
  const hw = body.width / 2;
  const hh = body.height / 2;
  const local = [
    { x: -hw, y: -hh },
    { x: hw, y: -hh },
    { x: hw, y: hh },
    { x: -hw, y: hh },
  ];
  return local.map((p) => {
    const r = rotatePoint(p.x, p.y, body.angle);
    return { x: body.x + r.x, y: body.y + r.y };
  });
}

function pointInBox(point, body) {
  const local = rotatePoint(point.x - body.x, point.y - body.y, -body.angle);
  return Math.abs(local.x) <= body.width / 2 && Math.abs(local.y) <= body.height / 2;
}

function supportPoint(body, dirX, dirY) {
  if (body.shape === 'circle') {
    return { x: body.x + dirX * body.radius, y: body.y + dirY * body.radius };
  }
  let best = null;
  let bestDot = -Infinity;
  for (const corner of boxCorners(body)) {
    const dot = corner.x * dirX + corner.y * dirY;
    if (dot > bestDot) {
      bestDot = dot;
      best = corner;
    }
  }
  return best;
}

function collideCircleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distSq = dx * dx + dy * dy;
  const radiusSum = a.radius + b.radius;
  if (distSq >= radiusSum * radiusSum) return null;
  const dist = Math.sqrt(distSq) || 0.0001;
  const nx = dx / dist;
  const ny = dy / dist;
  return {
    a,
    b,
    nx,
    ny,
    penetration: radiusSum - dist,
    point: { x: a.x + nx * a.radius, y: a.y + ny * a.radius },
  };
}

function collideCircleBox(circle, box) {
  const local = rotatePoint(circle.x - box.x, circle.y - box.y, -box.angle);
  const hw = box.width / 2;
  const hh = box.height / 2;
  const clampedX = clamp(local.x, -hw, hw);
  const clampedY = clamp(local.y, -hh, hh);
  const inside = clampedX === local.x && clampedY === local.y;
  let localNormal;
  let penetration;
  let localPoint;
  if (inside) {
    const distLeft = local.x + hw;
    const distRight = hw - local.x;
    const distTop = local.y + hh;
    const distBottom = hh - local.y;
    const minDist = Math.min(distLeft, distRight, distTop, distBottom);
    if (minDist === distLeft) {
      localNormal = { x: -1, y: 0 };
      localPoint = { x: -hw, y: local.y };
    } else if (minDist === distRight) {
      localNormal = { x: 1, y: 0 };
      localPoint = { x: hw, y: local.y };
    } else if (minDist === distTop) {
      localNormal = { x: 0, y: -1 };
      localPoint = { x: local.x, y: -hh };
    } else {
      localNormal = { x: 0, y: 1 };
      localPoint = { x: local.x, y: hh };
    }
    penetration = circle.radius + minDist;
  } else {
    const dx = local.x - clampedX;
    const dy = local.y - clampedY;
    const dist = Math.hypot(dx, dy);
    if (dist >= circle.radius) return null;
    localNormal = { x: dx / dist, y: dy / dist };
    localPoint = { x: clampedX, y: clampedY };
    penetration = circle.radius - dist;
  }
  const normal = rotatePoint(localNormal.x, localNormal.y, box.angle);
  const pointLocal = rotatePoint(localPoint.x, localPoint.y, box.angle);
  return {
    normalFromBoxToCircle: normal,
    penetration,
    point: { x: box.x + pointLocal.x, y: box.y + pointLocal.y },
  };
}

function projectCorners(corners, axisX, axisY) {
  let min = Infinity;
  let max = -Infinity;
  for (const corner of corners) {
    const dot = corner.x * axisX + corner.y * axisY;
    if (dot < min) min = dot;
    if (dot > max) max = dot;
  }
  return { min, max };
}

function collideBoxBox(a, b) {
  const cornersA = boxCorners(a);
  const cornersB = boxCorners(b);
  const axes = [];
  for (const body of [a, b]) {
    const c = Math.cos(body.angle);
    const s = Math.sin(body.angle);
    axes.push({ x: c, y: s });
    axes.push({ x: -s, y: c });
  }
  let bestOverlap = Infinity;
  let bestAxis = null;
  for (const axis of axes) {
    const projA = projectCorners(cornersA, axis.x, axis.y);
    const projB = projectCorners(cornersB, axis.x, axis.y);
    const overlap = Math.min(projA.max, projB.max) - Math.max(projA.min, projB.min);
    if (overlap <= 0) return null;
    if (overlap < bestOverlap) {
      bestOverlap = overlap;
      bestAxis = axis;
    }
  }
  let nx = bestAxis.x;
  let ny = bestAxis.y;
  const centerDx = b.x - a.x;
  const centerDy = b.y - a.y;
  if (centerDx * nx + centerDy * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  const points = [];
  for (const corner of cornersA) if (pointInBox(corner, b)) points.push(corner);
  for (const corner of cornersB) if (pointInBox(corner, a)) points.push(corner);
  if (points.length === 0) {
    const pa = supportPoint(a, nx, ny);
    const pb = supportPoint(b, -nx, -ny);
    points.push({ x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 });
  }
  return points.map((point) => ({ a, b, nx, ny, penetration: bestOverlap, point }));
}

function collideBodies(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') {
    const contact = collideCircleCircle(a, b);
    return contact ? [contact] : [];
  }
  if (a.shape === 'circle' && b.shape === 'box') {
    const hit = collideCircleBox(a, b);
    if (!hit) return [];
    return [{
      a,
      b,
      nx: -hit.normalFromBoxToCircle.x,
      ny: -hit.normalFromBoxToCircle.y,
      penetration: hit.penetration,
      point: hit.point,
    }];
  }
  if (a.shape === 'box' && b.shape === 'circle') {
    const hit = collideCircleBox(b, a);
    if (!hit) return [];
    return [{
      a,
      b,
      nx: hit.normalFromBoxToCircle.x,
      ny: hit.normalFromBoxToCircle.y,
      penetration: hit.penetration,
      point: hit.point,
    }];
  }
  return collideBoxBox(a, b) ?? [];
}

export function createRodConstraint(bodyA, localA, bodyB, localB, options = {}) {
  const pointA = anchorWorld(bodyA, localA);
  const pointB = anchorWorld(bodyB, localB);
  return {
    type: 'rod',
    bodyA,
    bodyB,
    localA,
    localB,
    restLength: options.restLength ?? Math.hypot(pointB.x - pointA.x, pointB.y - pointA.y),
    breakForce: options.breakForce ?? Infinity,
    stiffness: options.stiffness ?? 1,
    impulseThisStep: 0,
    broken: false,
  };
}

export function createPinConstraint(bodyA, localA, bodyB, localB, options = {}) {
  return {
    type: 'pin',
    bodyA,
    bodyB,
    localA,
    localB,
    restLength: 0,
    breakForce: options.breakForce ?? Infinity,
    stiffness: options.stiffness ?? 1,
    impulseThisStep: 0,
    broken: false,
  };
}

export function anchorWorld(body, local) {
  const r = rotatePoint(local.x, local.y, body.angle);
  return { x: body.x + r.x, y: body.y + r.y };
}

function effectiveMass(bodyA, bodyB, point, dirX, dirY) {
  const ra = { x: point.x - bodyA.x, y: point.y - bodyA.y };
  const rb = { x: point.x - bodyB.x, y: point.y - bodyB.y };
  const crossA = ra.x * dirY - ra.y * dirX;
  const crossB = rb.x * dirY - rb.y * dirX;
  const total =
    bodyA.invMass + bodyB.invMass +
    crossA * crossA * bodyA.invInertia +
    crossB * crossB * bodyB.invInertia;
  return total > 0 ? 1 / total : 0;
}

export class PhysicsWorld {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.bodies = [];
    this.constraints = [];
    this.gravity = 1500;
    this.motorDirection = 0;
    this.drag = null;
    this.impacts = [];
    this.brokenConstraints = [];
    this.time = 0;
  }

  addBody(body) {
    this.bodies.push(body);
    return body;
  }

  removeBody(body) {
    this.bodies = this.bodies.filter((candidate) => candidate !== body);
    this.constraints = this.constraints.filter(
      (constraint) => constraint.bodyA !== body && constraint.bodyB !== body,
    );
    if (this.drag && this.drag.body === body) this.drag = null;
  }

  addConstraint(constraint) {
    this.constraints.push(constraint);
    return constraint;
  }

  clearDynamic() {
    this.bodies = this.bodies.filter((body) => body.isStatic);
    this.constraints = [];
    this.drag = null;
  }

  findBodyAt(x, y) {
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const body = this.bodies[i];
      if (body.isStatic) continue;
      if (body.shape === 'circle') {
        if (Math.hypot(x - body.x, y - body.y) <= body.radius) return body;
      } else if (pointInBox({ x, y }, body)) {
        return body;
      }
    }
    return null;
  }

  step(dt) {
    this.time += dt;
    this.impacts = [];
    this.brokenConstraints = [];
    const subSteps = 3;
    const subDt = dt / subSteps;
    for (let s = 0; s < subSteps; s++) {
      this.integrateForces(subDt);
      this.integratePositions(subDt);
      const contacts = this.collectContacts();
      this.solveContacts(contacts, subDt);
      this.solveConstraints(subDt);
      this.correctPositions(contacts);
    }
    this.updateSleepAndTrails(dt);
  }

  integrateForces(dt) {
    for (const body of this.bodies) {
      if (body.isStatic) continue;
      body.vy += this.gravity * dt;
      body.vx *= 1 - 0.06 * dt;
      body.vy *= 1 - 0.02 * dt;
      body.av *= 1 - 0.35 * dt;
      if (body.isMotor && this.motorDirection !== 0) {
        body.av += this.motorDirection * 26 * dt;
        body.av = clamp(body.av, -16, 16);
      }
    }
    if (this.drag) {
      const { body, localPoint, target } = this.drag;
      const point = anchorWorld(body, localPoint);
      const velocity = bodyPointVelocity(body, point);
      const fx = (target.x - point.x) * 90 - velocity.x * 7;
      const fy = (target.y - point.y) * 90 - velocity.y * 7;
      const scale = body.mass * 0.02;
      applyImpulse(body, fx * scale * dt * 60, fy * scale * dt * 60, point);
    }
  }

  integratePositions(dt) {
    for (const body of this.bodies) {
      if (body.isStatic) continue;
      body.x += body.vx * dt;
      body.y += body.vy * dt;
      body.angle += body.av * dt;
    }
  }

  collectContacts() {
    const contacts = [];
    for (let i = 0; i < this.bodies.length; i++) {
      for (let j = i + 1; j < this.bodies.length; j++) {
        const a = this.bodies[i];
        const b = this.bodies[j];
        if (a.isStatic && b.isStatic) continue;
        const reachA = a.shape === 'circle' ? a.radius : Math.hypot(a.width, a.height) / 2;
        const reachB = b.shape === 'circle' ? b.radius : Math.hypot(b.width, b.height) / 2;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (dx * dx + dy * dy > (reachA + reachB) * (reachA + reachB)) continue;
        for (const contact of collideBodies(a, b)) {
          contact.normalImpulse = 0;
          contact.tangentImpulse = 0;
          contacts.push(contact);
        }
      }
    }
    return contacts;
  }

  solveContacts(contacts, dt) {
    const iterations = 9;
    for (let iteration = 0; iteration < iterations; iteration++) {
      for (const contact of contacts) {
        const { a, b, nx, ny, point } = contact;
        const velocityA = bodyPointVelocity(a, point);
        const velocityB = bodyPointVelocity(b, point);
        const relativeX = velocityB.x - velocityA.x;
        const relativeY = velocityB.y - velocityA.y;
        const velocityAlongNormal = relativeX * nx + relativeY * ny;
        const restitution = Math.max(a.restitution, b.restitution);
        const bounce = velocityAlongNormal < -140 ? -restitution * velocityAlongNormal : 0;
        const bias = Math.max(0, contact.penetration - 0.4) * 0.35 / dt;
        const massNormal = effectiveMass(a, b, point, nx, ny);
        let lambda = massNormal * (-velocityAlongNormal + bounce + bias * dt);
        const previous = contact.normalImpulse;
        contact.normalImpulse = Math.max(0, previous + lambda);
        lambda = contact.normalImpulse - previous;
        applyImpulse(a, -lambda * nx, -lambda * ny, point);
        applyImpulse(b, lambda * nx, lambda * ny, point);

        const tangentX = -ny;
        const tangentY = nx;
        const freshA = bodyPointVelocity(a, point);
        const freshB = bodyPointVelocity(b, point);
        const tangentVelocity = (freshB.x - freshA.x) * tangentX + (freshB.y - freshA.y) * tangentY;
        const massTangent = effectiveMass(a, b, point, tangentX, tangentY);
        const friction = Math.sqrt(a.friction * b.friction);
        const maxFriction = friction * contact.normalImpulse;
        let tangentLambda = -massTangent * tangentVelocity;
        const previousTangent = contact.tangentImpulse;
        contact.tangentImpulse = clamp(previousTangent + tangentLambda, -maxFriction, maxFriction);
        tangentLambda = contact.tangentImpulse - previousTangent;
        applyImpulse(a, -tangentLambda * tangentX, -tangentLambda * tangentY, point);
        applyImpulse(b, tangentLambda * tangentX, tangentLambda * tangentY, point);

        if (iteration === 0 && velocityAlongNormal < -180) {
          this.impacts.push({
            x: point.x,
            y: point.y,
            strength: clamp(-velocityAlongNormal / 900, 0.1, 1),
            material: b.material,
          });
        }
      }
    }
  }

  solveConstraints(dt) {
    for (const constraint of this.constraints) {
      constraint.impulseThisStep = 0;
    }
    const iterations = 8;
    for (let iteration = 0; iteration < iterations; iteration++) {
      for (const constraint of this.constraints) {
        if (constraint.broken) continue;
        const pointA = anchorWorld(constraint.bodyA, constraint.localA);
        const pointB = anchorWorld(constraint.bodyB, constraint.localB);
        if (constraint.type === 'pin') {
          this.solvePinAxis(constraint, pointA, pointB, 1, 0, dt);
          this.solvePinAxis(constraint, pointA, pointB, 0, 1, dt);
        } else {
          const dx = pointB.x - pointA.x;
          const dy = pointB.y - pointA.y;
          const distance = Math.hypot(dx, dy) || 0.0001;
          const nx = dx / distance;
          const ny = dy / distance;
          const error = distance - constraint.restLength;
          const velocityA = bodyPointVelocity(constraint.bodyA, pointA);
          const velocityB = bodyPointVelocity(constraint.bodyB, pointB);
          const relative = (velocityB.x - velocityA.x) * nx + (velocityB.y - velocityA.y) * ny;
          const mass = effectiveMass(constraint.bodyA, constraint.bodyB, pointA, nx, ny);
          const lambda = -mass * (relative + error * 14) * constraint.stiffness;
          applyImpulse(constraint.bodyA, -lambda * nx, -lambda * ny, pointA);
          applyImpulse(constraint.bodyB, lambda * nx, lambda * ny, pointB);
          constraint.impulseThisStep += Math.abs(lambda);
        }
      }
    }
    for (const constraint of this.constraints) {
      if (!constraint.broken && constraint.impulseThisStep > constraint.breakForce) {
        constraint.broken = true;
        const pointA = anchorWorld(constraint.bodyA, constraint.localA);
        const pointB = anchorWorld(constraint.bodyB, constraint.localB);
        this.brokenConstraints.push({ x: (pointA.x + pointB.x) / 2, y: (pointA.y + pointB.y) / 2 });
      }
    }
    this.constraints = this.constraints.filter((constraint) => !constraint.broken);
  }

  solvePinAxis(constraint, pointA, pointB, axisX, axisY, dt) {
    const error = (pointB.x - pointA.x) * axisX + (pointB.y - pointA.y) * axisY;
    const velocityA = bodyPointVelocity(constraint.bodyA, pointA);
    const velocityB = bodyPointVelocity(constraint.bodyB, pointB);
    const relative = (velocityB.x - velocityA.x) * axisX + (velocityB.y - velocityA.y) * axisY;
    const mass = effectiveMass(constraint.bodyA, constraint.bodyB, pointA, axisX, axisY);
    const lambda = -mass * (relative + error * 18) * constraint.stiffness;
    applyImpulse(constraint.bodyA, -lambda * axisX, -lambda * axisY, pointA);
    applyImpulse(constraint.bodyB, lambda * axisX, lambda * axisY, pointB);
    constraint.impulseThisStep += Math.abs(lambda);
  }

  correctPositions(contacts) {
    for (const contact of contacts) {
      const totalInvMass = contact.a.invMass + contact.b.invMass;
      if (totalInvMass === 0) continue;
      const correction = Math.max(contact.penetration - 0.35, 0) * 0.55;
      const moveA = correction * (contact.a.invMass / totalInvMass);
      const moveB = correction * (contact.b.invMass / totalInvMass);
      contact.a.x -= contact.nx * moveA;
      contact.a.y -= contact.ny * moveA;
      contact.b.x += contact.nx * moveB;
      contact.b.y += contact.ny * moveB;
    }
    for (const body of this.bodies) {
      if (body.isStatic) continue;
      const reach = body.shape === 'circle' ? body.radius : Math.hypot(body.width, body.height) / 2;
      body.x = clamp(body.x, reach * 0.4, this.width - reach * 0.4);
      if (body.y > this.height + 160) {
        body.y = this.height - reach;
        body.vy = Math.min(body.vy, 0);
      }
    }
  }

  updateSleepAndTrails(dt) {
    for (const body of this.bodies) {
      if (body.isStatic) continue;
      const speed = Math.hypot(body.vx, body.vy);
      if (speed < 7 && Math.abs(body.av) < 0.12) {
        body.sleepTime += dt;
        if (body.sleepTime > 0.5) {
          body.vx *= 0.82;
          body.vy *= 0.82;
          body.av *= 0.82;
        }
      } else {
        body.sleepTime = 0;
      }
      body.trail.push({ x: body.x, y: body.y });
      if (body.trail.length > 14) body.trail.shift();
    }
  }
}
