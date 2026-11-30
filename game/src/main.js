// main.js — the entry point. It wires the canvas, the fixed-step loop, the
// global keys (start, AI toggle, help, pause, mute) and the debug hooks the
// screenshot run uses to stage a mid-fight moment.

import { ARENA } from './fighters.js';
import { Input } from './input.js';
import { Sfx } from './audio.js';
import { AiBrain } from './ai.js';
import { Engine } from './engine.js';
import { Renderer } from './render.js';

const canvas = document.getElementById('game');
canvas.width = ARENA.width;
canvas.height = ARENA.height;

const input = new Input();
const sfx = new Sfx();
const ai = new AiBrain();
const engine = new Engine(sfx);
const renderer = new Renderer(canvas);

const ui = {
  help: false,
  paused: false,
  aiOn: false,
  muted: false,
};

function fitCanvas() {
  const scale = Math.min(window.innerWidth / ARENA.width, window.innerHeight / ARENA.height);
  canvas.style.width = `${Math.floor(ARENA.width * scale)}px`;
  canvas.style.height = `${Math.floor(ARENA.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function globalKeys() {
  if (input.anyPressed(['Enter', 'NumpadEnter'])) {
    sfx.unlock();
    if (engine.phase === 'title') {
      sfx.ui();
      engine.startMatch(ui.aiOn);
    } else if (engine.phase === 'matchEnd') {
      sfx.ui();
      engine.rematch();
    }
  }
  if (input.anyPressed(['KeyT'])) {
    ui.aiOn = !ui.aiOn;
    engine.aiEnabled = ui.aiOn;
    engine.fighters[1].ai = ui.aiOn && engine.phase !== 'title';
    ai.reset();
    sfx.ui();
  }
  if (input.anyPressed(['KeyH'])) {
    ui.help = !ui.help;
    sfx.ui();
  }
  if (input.anyPressed(['KeyM'])) {
    ui.muted = sfx.toggleMute();
  }
  if (input.anyPressed(['KeyP'])) {
    if (engine.phase === 'fight' || engine.phase === 'intro' || engine.phase === 'ko' || engine.phase === 'roundEnd') {
      ui.paused = !ui.paused;
    }
  }
  if (input.anyPressed(['Escape'])) {
    if (engine.phase === 'matchEnd') engine.toTitle();
    else if (ui.help) ui.help = false;
  }
}

// Fixed-step loop: the fight advances in exact 1/60s steps, so a move's
// frame data is the same on every machine.
let last = performance.now();
let acc = 0;
const STEP = 1000 / 60;

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = Math.min(100, now - last);
  last = now;
  globalKeys();
  if (!ui.paused && !ui.help) {
    acc += elapsed;
    let steps = 0;
    while (acc >= STEP && steps < 4) {
      if (engine.phase !== 'title' && engine.phase !== 'matchEnd') {
        engine.update(input, ai);
      } else {
        // The title screen still needs its clock for the idle animation.
        engine.time++;
        if (engine.banner) {
          engine.banner.t++;
          if (engine.banner.t > engine.banner.dur) engine.banner = null;
        }
      }
      acc -= STEP;
      steps++;
    }
    if (steps === 4) acc = 0;
  }
  renderer.draw(engine, ui);
  input.endFrame();
}
requestAnimationFrame(frame);

// The stage's embers drift on the renderer's own clock.
setInterval(() => {
  renderer.stage.update();
}, 50);

// ---- debug hooks: used by the screenshot run to stage exact moments.
// They only move fighters and spawn effects the engine itself can make.
window.__ember = {
  engine,
  ui,
  startFight(aiOn = false) {
    ui.aiOn = aiOn;
    engine.startMatch(aiOn);
    engine.phase = 'fight';
    engine.phaseT = 0;
    engine.banner = null;
    return engine;
  },
  setPositions(x1, x2) {
    engine.fighters[0].x = x1;
    engine.fighters[1].x = x2;
    engine.fighters[0].facing = x2 >= x1 ? 1 : -1;
    engine.fighters[1].facing = x2 >= x1 ? -1 : 1;
  },
  setHealth(h1, h2) {
    engine.fighters[0].hp = h1;
    engine.fighters[1].hp = h2;
  },
  setMeter(m1, m2) {
    engine.fighters[0].meter = m1;
    engine.fighters[1].meter = m2;
  },
  // Land a hit from fighter `side` right now, freezing the frame on the spark.
  forceHit(side = 0) {
    const attacker = engine.fighters[side];
    const defender = engine.fighters[1 - side];
    attacker.state = 'attack';
    attacker.stateT = attacker.def.moves.heavy.startup + 1;
    attacker.move = 'heavy';
    attacker.moveHitDone = false;
    engine.tryHit(attacker, defender);
    engine.hitStop = 999; // hold the spark on screen for the camera
    return engine;
  },
  // Land fighter `side`'s special right now: pay its meter cost, spawn the
  // ground ring Boulder's slam makes, and freeze on the impact spark.
  forceSpecial(side = 0) {
    const attacker = engine.fighters[side];
    const defender = engine.fighters[1 - side];
    attacker.meter = Math.max(0, attacker.meter - attacker.def.specialCost);
    if (attacker.def.id === 'boulder') {
      engine.rings.push({ x: attacker.x, y: ARENA.groundY, r: 30, life: 0 });
    }
    attacker.state = 'attack';
    attacker.stateT = attacker.def.moves.special.startup + 2;
    attacker.move = 'special';
    attacker.moveHitDone = false;
    engine.tryHit(attacker, defender);
    engine.hitStop = 999; // hold the spark on screen for the camera
    return engine;
  },
  forceSpark(x, y) {
    engine.spawnSpark(x, y, true, false);
    engine.hitStop = 999;
  },
  forceKO(winnerSide = 0) {
    const loser = engine.fighters[1 - winnerSide];
    const winner = engine.fighters[winnerSide];
    engine.phase = 'ko';
    engine.phaseT = 60;
    engine.roundWinner = winner;
    loser.hp = 0;
    loser.state = 'ko';
    loser.stateT = 10;
    loser.x = winnerSide === 0 ? 760 : 520;
    loser.facing = winnerSide === 0 ? -1 : 1;
    winner.state = 'win';
    winner.stateT = 20;
    winner.x = winnerSide === 0 ? 520 : 760;
    engine.showBanner('K.O.!', '', 80);
    engine.banner.t = 30;
    return engine;
  },
  forceWin(winnerSide = 0) {
    const winner = engine.fighters[winnerSide];
    engine.phase = 'matchEnd';
    engine.phaseT = 0;
    engine.matchWinner = winner;
    winner.rounds = 2;
    winner.state = 'win';
    return engine;
  },
  unfreeze() {
    engine.hitStop = 0;
  },
};
