// game-main.js — wires the page together: DOM controls, pointer and
// keyboard input, the fixed-step simulation loop, impact sounds, and the
// challenge status line. Physics, tools, challenges, and drawing live in
// their own modules.

import { PhysicsWorld } from './physics-engine.js';
import { BuildTools, TOOLS } from './build-tools.js';
import { CHALLENGES, getChallenge, spawnTargetPins } from './challenges.js';
import { ParticleField, renderWorld } from './renderer.js';
import { MATERIALS, PRESETS, WORLD_HEIGHT, WORLD_WIDTH, buildArena, makePart } from './world-bodies.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const toolList = document.getElementById('tool-list');
const materialList = document.getElementById('material-list');
const challengeSelect = document.getElementById('challenge-select');
const presetSelect = document.getElementById('preset-select');
const challengeName = document.getElementById('challenge-name');
const challengeProgress = document.getElementById('challenge-progress');
const partCount = document.getElementById('part-count');
const toolHint = document.getElementById('tool-hint');
const pauseButton = document.getElementById('pause-button');
const gravitySlider = document.getElementById('gravity-slider');
const gravityOutput = document.getElementById('gravity-output');
const speedSlider = document.getElementById('speed-slider');
const speedOutput = document.getElementById('speed-output');

const world = new PhysicsWorld(WORLD_WIDTH, WORLD_HEIGHT);
buildArena(world);
const tools = new BuildTools(world);
const particles = new ParticleField();

const state = {
  paused: false,
  speed: 1,
  challengeId: 'free',
  towerHoldTime: 0,
  dt: 0,
  celebration: false,
  soundEnabled: true,
  audioContext: null,
  lastTime: performance.now(),
  accumulator: 0,
};

function playImpactSound(strength) {
  if (!state.soundEnabled) return;
  try {
    if (!state.audioContext) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      state.audioContext = new AudioCtor();
    }
    const audio = state.audioContext;
    if (audio.state === 'suspended') audio.resume();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.value = 90 + strength * 120;
    gain.gain.setValueAtTime(0.08 + strength * 0.12, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.12);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start();
    oscillator.stop(audio.currentTime + 0.13);
  } catch {
    state.soundEnabled = false;
  }
}

function buildToolButtons() {
  TOOLS.forEach((tool, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tool-button';
    button.dataset.tool = tool.id;
    const key = index < 9 ? String(index + 1) : '·';
    button.innerHTML = `<span class="tool-key">${key}</span><span>${tool.name}</span>`;
    button.addEventListener('click', () => selectTool(tool.id));
    toolList.appendChild(button);
  });
}

function buildMaterialButtons() {
  for (const [key, material] of Object.entries(MATERIALS)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'material-button';
    button.dataset.material = key;
    button.innerHTML = `<span class="material-swatch" style="background:${material.fill}"></span><span>${material.name}</span>`;
    button.addEventListener('click', () => selectMaterial(key));
    materialList.appendChild(button);
  }
}

function buildSelects() {
  for (const challenge of CHALLENGES) {
    const option = document.createElement('option');
    option.value = challenge.id;
    option.textContent = challenge.name;
    challengeSelect.appendChild(option);
  }
  for (const preset of PRESETS) {
    const option = document.createElement('option');
    option.value = preset.id;
    option.textContent = preset.name;
    presetSelect.appendChild(option);
  }
}

function refreshButtons() {
  for (const button of toolList.querySelectorAll('button')) {
    button.classList.toggle('active', button.dataset.tool === tools.activeTool);
  }
  for (const button of materialList.querySelectorAll('button')) {
    button.classList.toggle('active', button.dataset.material === tools.material);
  }
  const tool = TOOLS.find((candidate) => candidate.id === tools.activeTool);
  toolHint.textContent = tool ? tool.hint : 'Pick a tool and start building.';
}

function selectTool(toolId) {
  tools.setTool(toolId);
  refreshButtons();
}

function selectMaterial(materialKey) {
  tools.material = materialKey;
  refreshButtons();
}

function resetScene(loadPreset = true) {
  world.clearDynamic();
  state.towerHoldTime = 0;
  state.celebration = false;
  if (loadPreset) {
    const preset = PRESETS.find((candidate) => candidate.id === presetSelect.value) ?? PRESETS[0];
    preset.load(world);
  }
  if (state.challengeId === 'topple') {
    spawnTargetPins(world, makePart);
  }
  if (state.challengeId === 'delivery' && !world.bodies.some((body) => body.tag === 'delivery-crate')) {
    const crate = makePart('crate', 'wood', 180, 500);
    crate.tag = 'delivery-crate';
    world.addBody(crate);
  }
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * WORLD_WIDTH,
    y: ((event.clientY - rect.top) / rect.height) * WORLD_HEIGHT,
  };
}

canvas.addEventListener('pointermove', (event) => {
  const point = canvasPoint(event);
  tools.pointerMove(point.x, point.y);
});

canvas.addEventListener('pointerdown', (event) => {
  canvas.setPointerCapture(event.pointerId);
  const point = canvasPoint(event);
  tools.pointerDown(point.x, point.y);
});

canvas.addEventListener('pointerup', () => tools.pointerUp());
canvas.addEventListener('pointerleave', () => {
  tools.pointer.inside = false;
  tools.pointerUp();
});

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === ' ') {
    event.preventDefault();
    togglePause();
  } else if (key === 'r') {
    tools.rotateGhost(Math.PI / 12);
  } else if (key === 'q') {
    tools.rotateHeld(-Math.PI / 24);
  } else if (key === 'e') {
    tools.rotateHeld(Math.PI / 24);
  } else if (key === 'a' || key === 'arrowleft') {
    world.motorDirection = -1;
  } else if (key === 'd' || key === 'arrowright') {
    world.motorDirection = 1;
  } else if (/^[1-9]$/.test(key)) {
    const tool = TOOLS[Number(key) - 1];
    if (tool) selectTool(tool.id);
  }
});

window.addEventListener('keyup', (event) => {
  const key = event.key.toLowerCase();
  if (key === 'a' || key === 'd' || key === 'arrowleft' || key === 'arrowright') {
    world.motorDirection = 0;
  }
});

function togglePause() {
  state.paused = !state.paused;
  pauseButton.textContent = state.paused ? 'Resume' : 'Pause';
}

pauseButton.addEventListener('click', togglePause);

document.getElementById('clear-button').addEventListener('click', () => {
  world.clearDynamic();
  state.celebration = false;
});

document.getElementById('load-preset').addEventListener('click', () => resetScene(true));
document.getElementById('reset-button').addEventListener('click', () => resetScene(true));

challengeSelect.addEventListener('change', () => {
  state.challengeId = challengeSelect.value;
  state.towerHoldTime = 0;
  state.celebration = false;
  if (state.challengeId === 'topple' && !world.bodies.some((body) => body.tag === 'target-pin')) {
    spawnTargetPins(world, makePart);
  }
  if (state.challengeId === 'delivery' && !world.bodies.some((body) => body.tag === 'delivery-crate')) {
    const crate = makePart('crate', 'wood', 180, 500);
    crate.tag = 'delivery-crate';
    world.addBody(crate);
  }
});

gravitySlider.addEventListener('input', () => {
  const factor = Number(gravitySlider.value);
  world.gravity = 1500 * factor;
  gravityOutput.textContent = `${factor.toFixed(1)}×`;
});

speedSlider.addEventListener('input', () => {
  state.speed = Number(speedSlider.value);
  speedOutput.textContent = `${state.speed.toFixed(1)}×`;
});

document.getElementById('slow-button').addEventListener('click', () => {
  state.speed = state.speed === 0.35 ? 1 : 0.35;
  speedSlider.value = String(state.speed);
  speedOutput.textContent = `${state.speed.toFixed(1)}×`;
});

document.getElementById('shake-button').addEventListener('click', () => {
  for (const body of world.bodies) {
    if (body.isStatic) continue;
    body.vx += (Math.random() - 0.5) * 260;
    body.vy -= Math.random() * 120;
    body.av += (Math.random() - 0.5) * 2.4;
  }
});

document.getElementById('launch-button').addEventListener('click', () => {
  const ball = makePart('ball', 'steel', 90, 300);
  ball.vx = 620;
  ball.vy = -260;
  world.addBody(ball);
});

document.getElementById('snap-toggle').addEventListener('change', (event) => {
  tools.snapToGrid = event.target.checked;
});

document.getElementById('sound-toggle').addEventListener('change', (event) => {
  state.soundEnabled = event.target.checked;
});

tools.onPartPlaced = (body) => {
  particles.burst(body.x, body.y, 0.35, '#ffffff');
};

tools.onJointMade = () => {
  playImpactSound(0.3);
};

function updateStatus() {
  const challenge = getChallenge(state.challengeId);
  const result = challenge.evaluate(world, state);
  challengeName.textContent = challenge.name;
  challengeProgress.textContent = result.progress;
  state.celebration = result.done;
  const dynamicCount = world.bodies.filter((body) => !body.isStatic).length;
  partCount.textContent = `${dynamicCount} parts · ${world.constraints.length} joints`;
}

function frame(now) {
  const elapsed = Math.min(0.05, (now - state.lastTime) / 1000);
  state.lastTime = now;
  state.dt = elapsed * state.speed;
  if (!state.paused) {
    state.accumulator += elapsed * state.speed;
    const fixedStep = 1 / 120;
    while (state.accumulator >= fixedStep) {
      world.step(fixedStep);
      state.accumulator -= fixedStep;
      const loudestImpacts = [...world.impacts]
        .filter((impact) => impact.strength > 0.3)
        .sort((a, b) => b.strength - a.strength)
        .slice(0, 3);
      for (const impact of loudestImpacts) {
        particles.burst(impact.x, impact.y, impact.strength, '#ffd678');
        if (impact.strength > 0.45) playImpactSound(impact.strength);
      }
      for (const broken of world.brokenConstraints) {
        particles.burst(broken.x, broken.y, 0.8, '#ff9a8a');
        playImpactSound(0.7);
      }
    }
    particles.update(elapsed);
  }
  updateStatus();
  renderWorld(ctx, world, tools, {
    challengeId: state.challengeId,
    showTrails: document.getElementById('trail-toggle').checked,
    particles,
    celebration: state.celebration,
  });
  requestAnimationFrame(frame);
}

buildToolButtons();
buildMaterialButtons();
buildSelects();
selectTool('drag');
selectMaterial('wood');
resetScene(true);
requestAnimationFrame(frame);
