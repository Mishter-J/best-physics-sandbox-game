// build-tools.js — pointer tools for placing, dragging, joining, and
// removing parts. The main loop feeds it pointer events in world coordinates;
// this module owns the tool state (ghost angle, pending joint anchor, drag).

import { anchorWorld, createPinConstraint, createRodConstraint, rotatePoint } from './physics-engine.js';
import { makePart } from './world-bodies.js';

export const TOOLS = [
  { id: 'drag', name: 'Drag', hint: 'Drag parts around. Q/E rotates the held part.' },
  { id: 'block', name: 'Block', hint: 'Click to place a block. R rotates the ghost.' },
  { id: 'plank', name: 'Plank', hint: 'Click to place a long plank.' },
  { id: 'beam', name: 'Beam', hint: 'Click to place a sturdy beam.' },
  { id: 'ball', name: 'Ball', hint: 'Click to drop a ball.' },
  { id: 'wheel', name: 'Wheel', hint: 'Click to place a free wheel, then pin it to a chassis.' },
  { id: 'motorWheel', name: 'Motor wheel', hint: 'Motor wheels drive with A / D once pinned.' },
  { id: 'crate', name: 'Crate', hint: 'Click to place a crate (the delivery goal).' },
  { id: 'ramp', name: 'Ramp', hint: 'Click to place an angled ramp.' },
  { id: 'pin', name: 'Pin', hint: 'Click two parts to pin them at the clicked points.' },
  { id: 'rod', name: 'Rod', hint: 'Click two parts to join them with a breakable rod.' },
  { id: 'erase', name: 'Erase', hint: 'Click a part to remove it.' },
];

const PART_TOOLS = new Set(['block', 'plank', 'beam', 'ball', 'wheel', 'motorWheel', 'crate', 'ramp']);

export class BuildTools {
  constructor(world) {
    this.world = world;
    this.activeTool = 'drag';
    this.material = 'wood';
    this.ghostAngle = 0;
    this.snapToGrid = true;
    this.pointer = { x: 0, y: 0, inside: false };
    this.pendingJoint = null;
    this.heldBody = null;
    this.onPartPlaced = null;
    this.onJointMade = null;
  }

  setTool(toolId) {
    this.activeTool = toolId;
    this.pendingJoint = null;
    this.releaseDrag();
  }

  snap(value) {
    return this.snapToGrid ? Math.round(value / 10) * 10 : value;
  }

  ghostPosition() {
    return { x: this.snap(this.pointer.x), y: this.snap(this.pointer.y) };
  }

  rotateGhost(step) {
    this.ghostAngle += step;
  }

  pointerMove(x, y) {
    this.pointer.x = x;
    this.pointer.y = y;
    this.pointer.inside = true;
    if (this.world.drag) {
      this.world.drag.target = { x, y };
    }
  }

  pointerDown(x, y) {
    this.pointerMove(x, y);
    if (PART_TOOLS.has(this.activeTool)) {
      const position = this.ghostPosition();
      const body = makePart(this.activeTool, this.material, position.x, position.y, this.ghostAngle);
      this.world.addBody(body);
      if (this.onPartPlaced) this.onPartPlaced(body);
      return;
    }
    if (this.activeTool === 'drag') {
      const body = this.world.findBodyAt(x, y);
      if (body) {
        const localPoint = rotatePoint(x - body.x, y - body.y, -body.angle);
        this.heldBody = body;
        this.world.drag = { body, localPoint, target: { x, y } };
      }
      return;
    }
    if (this.activeTool === 'erase') {
      const body = this.world.findBodyAt(x, y);
      if (body) this.world.removeBody(body);
      return;
    }
    if (this.activeTool === 'pin' || this.activeTool === 'rod') {
      const body = this.world.findBodyAt(x, y);
      if (!body) {
        this.pendingJoint = null;
        return;
      }
      const localPoint = rotatePoint(x - body.x, y - body.y, -body.angle);
      if (!this.pendingJoint) {
        this.pendingJoint = { body, localPoint };
        return;
      }
      const first = this.pendingJoint;
      this.pendingJoint = null;
      if (first.body === body) return;
      const constraint = this.activeTool === 'pin'
        ? createPinConstraint(first.body, first.localPoint, body, localPoint, { breakForce: 8000 })
        : createRodConstraint(first.body, first.localPoint, body, localPoint, { breakForce: 5200 });
      this.world.addConstraint(constraint);
      if (this.onJointMade) this.onJointMade(constraint);
    }
  }

  pointerUp() {
    this.releaseDrag();
  }

  releaseDrag() {
    this.world.drag = null;
    this.heldBody = null;
  }

  rotateHeld(step) {
    if (this.heldBody) {
      this.heldBody.angle += step;
      this.heldBody.av = 0;
    } else {
      this.rotateGhost(step);
    }
  }

  pendingJointPoint() {
    if (!this.pendingJoint) return null;
    return anchorWorld(this.pendingJoint.body, this.pendingJoint.localPoint);
  }

  isPartTool() {
    return PART_TOOLS.has(this.activeTool);
  }
}
