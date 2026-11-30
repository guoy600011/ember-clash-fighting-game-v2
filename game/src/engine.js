// engine.js — the fight itself: movement, jumps, blocks, strikes, hit-stop,
// knockback, rounds, the timer and the KO slow-mo. One fixed step is 1/60s;
// the main loop calls update() once per step.

import { ARENA, createFighter, moveFrames } from './fighters.js';

const ROUND_TIME_FRAMES = 60 * 60;
const ROUNDS_TO_WIN = 2;

export class Engine {
  constructor(sfx) {
    this.sfx = sfx;
    this.fighters = [createFighter('kestrel', 0), createFighter('boulder', 1)];
    this.phase = 'title'; // title | intro | fight | ko | roundEnd | matchEnd
    this.phaseT = 0;
    this.round = 1;
    this.timer = ROUND_TIME_FRAMES;
    this.hitStop = 0;
    this.shake = 0;
    this.sparks = [];
    this.rings = [];
    this.floaters = [];
    this.banner = null; // { text, sub, t, dur }
    this.roundWinner = null;
    this.matchWinner = null;
    this.time = 0;
    this.aiEnabled = false;
  }

  get p1() {
    return this.fighters[0];
  }

  get p2() {
    return this.fighters[1];
  }

  startMatch(aiEnabled) {
    this.aiEnabled = aiEnabled;
    this.fighters = [createFighter('kestrel', 0), createFighter('boulder', 1)];
    this.fighters[1].ai = aiEnabled;
    this.round = 1;
    this.matchWinner = null;
    this.roundWinner = null;
    this.sparks = [];
    this.rings = [];
    this.floaters = [];
    this.hitStop = 0;
    this.shake = 0;
    this.beginRound();
  }

  beginRound() {
    for (const f of this.fighters) {
      f.x = f.side === 0 ? 380 : 900;
      f.y = ARENA.groundY;
      f.vx = 0;
      f.vy = 0;
      f.hp = f.def.hp;
      f.meter = 0;
      f.facing = f.side === 0 ? 1 : -1;
      f.state = 'idle';
      f.stateT = 0;
      f.move = null;
      f.flash = 0;
      f.onGround = true;
    }
    this.timer = ROUND_TIME_FRAMES;
    this.phase = 'intro';
    this.phaseT = 0;
    this.showBanner(`ROUND ${this.round}`, 'First to two rounds takes the match', 100);
    this.sfx.round();
  }

  showBanner(text, sub, dur) {
    this.banner = { text, sub: sub ?? '', t: 0, dur };
  }

  /** The match is over and the winner screen is showing. */
  rematch() {
    this.startMatch(this.aiEnabled);
  }

  toTitle() {
    this.phase = 'title';
    this.phaseT = 0;
    this.fighters = [createFighter('kestrel', 0), createFighter('boulder', 1)];
  }

  update(input, ai) {
    this.time++;
    if (this.banner) {
      this.banner.t++;
      if (this.banner.t > this.banner.dur) this.banner = null;
    }
    if (this.shake > 0) this.shake *= 0.86;
    this.updateParticles();

    switch (this.phase) {
      case 'intro': {
        this.phaseT++;
        if (this.phaseT >= 100) {
          this.phase = 'fight';
          this.phaseT = 0;
          this.showBanner('FIGHT!', '', 45);
          this.sfx.round();
        }
        break;
      }
      case 'fight': {
        if (this.hitStop > 0) {
          this.hitStop--;
          break;
        }
        this.timer--;
        if (this.timer <= 0) {
          this.timer = 0;
          this.endRoundByTime();
          break;
        }
        this.updateFighters(input, ai, 1);
        break;
      }
      case 'ko': {
        // Slow motion: the world crawls while the loser goes down.
        this.updateFighters(input, ai, 0.28);
        this.phaseT++;
        if (this.phaseT >= 85) this.finishRound();
        break;
      }
      case 'roundEnd': {
        this.updateFighters(input, ai, 0.5);
        this.phaseT++;
        if (this.phaseT >= 150) {
          if (this.matchWinner) {
            this.phase = 'matchEnd';
            this.phaseT = 0;
          } else {
            this.round++;
            this.beginRound();
          }
        }
        break;
      }
      default:
        break;
    }
  }

  updateParticles() {
    for (const s of this.sparks) s.life++;
    this.sparks = this.sparks.filter((s) => s.life < s.maxLife);
    for (const r of this.rings) {
      r.life++;
      r.r += 14;
    }
    this.rings = this.rings.filter((r) => r.life < 26);
    for (const f of this.floaters) {
      f.life++;
      f.y -= 1.1;
    }
    this.floaters = this.floaters.filter((f) => f.life < 55);
  }

  // ------------------------------------------------------------ fighters

  updateFighters(input, ai, timeScale) {
    const [a, b] = this.fighters;
    for (const f of this.fighters) {
      if (f.flash > 0) f.flash--;
      if (f.state === 'ko') {
        this.updateKo(f, timeScale);
        continue;
      }
      this.updateFighter(f, f === a ? b : a, input, ai, timeScale);
    }
    this.pushApart();
    for (const f of this.fighters) {
      if (f.state !== 'ko') {
        f.x = Math.max(ARENA.leftWall, Math.min(ARENA.rightWall, f.x));
      }
    }
  }

  updateFighter(f, foe, input, ai, timeScale) {
    const dt = timeScale;
    f.stateT += dt;

    // A round winner holds their pose until the next round begins.
    if (f.state === 'win') {
      this.applyPhysics(f, dt);
      return;
    }

    if (f.state === 'hit') {
      const stun = f.hitstun ?? 12;
      if (f.stateT >= stun) {
        f.state = 'idle';
        f.stateT = 0;
      }
      this.applyPhysics(f, dt);
      return;
    }

    if (f.state === 'attack') {
      const frames = moveFrames(f);
      const t = f.stateT;
      // The special dash carries Kestrel forward through the active frames.
      if (f.move === 'special' && f.def.specialDash > 0 && t > frames.startup && t <= frames.startup + frames.active) {
        f.vx = f.def.specialDash * f.facing;
      }
      if (frames && t > frames.startup && t <= frames.startup + frames.active && !f.moveHitDone) {
        this.tryHit(f, foe);
      }
      if (frames && t >= frames.startup + frames.active + frames.recovery) {
        f.state = 'idle';
        f.stateT = 0;
        f.move = null;
        f.vx = 0;
      }
      this.applyPhysics(f, dt);
      return;
    }

    // Face the opponent whenever we are free to act.
    if (f.onGround) f.facing = foe.x >= f.x ? 1 : -1;

    // Read this frame's intent: keyboard for a human, the brain for the AI.
    const intent = this.readIntent(f, input, ai);

    if (f.state === 'block') {
      if (!intent.block || !f.onGround) {
        f.state = 'idle';
        f.stateT = 0;
      } else {
        f.vx = 0;
        this.applyPhysics(f, dt);
        return;
      }
    }

    if (intent.block && f.onGround) {
      f.state = 'block';
      f.stateT = 0;
      f.vx = 0;
      this.applyPhysics(f, dt);
      return;
    }

    if (intent.light) {
      this.startAttack(f, 'light');
      this.applyPhysics(f, dt);
      return;
    }
    if (intent.heavy) {
      this.startAttack(f, 'heavy');
      this.applyPhysics(f, dt);
      return;
    }
    if (intent.special && f.meter >= f.def.specialCost) {
      f.meter -= f.def.specialCost;
      this.startAttack(f, 'special');
      this.sfx.special();
      if (f.def.id === 'boulder') {
        this.rings.push({ x: f.x, y: ARENA.groundY, r: 30, life: 0 });
      }
      this.applyPhysics(f, dt);
      return;
    }

    if (intent.jump && f.onGround) {
      f.vy = -f.def.jumpV;
      f.onGround = false;
      f.state = 'jump';
      f.stateT = 0;
      this.sfx.jump();
    }

    if (!f.onGround) {
      f.state = 'jump';
    } else if (intent.steer !== 0) {
      f.state = 'walk';
      f.vx = intent.steer * f.def.speed;
      f.walkPhase += dt * 0.35;
    } else {
      f.state = 'idle';
      f.vx = 0;
    }
    this.applyPhysics(f, dt);
  }

  readIntent(f, input, ai) {
    if (f.ai) {
      const out = { steer: 0, jump: false, block: false, light: false, heavy: false, special: false };
      ai.decide(f, f.side === 0 ? this.fighters[1] : this.fighters[0], out);
      return out;
    }
    return {
      steer: input.steer(f.side),
      jump: input.hit(f.side, 'jump'),
      block: input.held(f.side, 'block'),
      light: input.hit(f.side, 'light'),
      heavy: input.hit(f.side, 'heavy'),
      special: input.hit(f.side, 'special'),
    };
  }

  startAttack(f, key) {
    f.state = 'attack';
    f.stateT = 0;
    f.move = key;
    f.moveHitDone = false;
    f.attackId++;
    f.vx = 0;
    // Boulder's heavy is armoured through its wind-up: pokes do not stop it.
    f.armour = f.def.id === 'boulder' && key === 'heavy';
    this.sfx.swing();
  }

  applyPhysics(f, dt) {
    if (!f.onGround) {
      f.vy += 0.85 * dt;
    }
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    if (f.y >= ARENA.groundY) {
      if (!f.onGround && f.vy > 6) this.sfx.land();
      f.y = ARENA.groundY;
      f.vy = 0;
      f.onGround = true;
      if (f.state === 'jump') {
        f.state = 'idle';
        f.stateT = 0;
      }
    }
  }

  updateKo(f, dt) {
    f.stateT += dt;
    f.vy += 0.85 * dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    if (f.y >= ARENA.groundY) {
      f.y = ARENA.groundY;
      f.vy = 0;
      f.vx *= 0.9;
    }
  }

  /** Keep the two bodies from standing inside each other. */
  pushApart() {
    const [a, b] = this.fighters;
    const minGap = (a.def.width + b.def.width) / 2 - 6;
    const dx = b.x - a.x;
    if (Math.abs(dx) >= minGap || Math.abs(a.y - b.y) > 80) return;
    const push = (minGap - Math.abs(dx)) / 2;
    const dir = dx >= 0 ? 1 : -1;
    if (a.state !== 'ko') a.x -= push * dir;
    if (b.state !== 'ko') b.x += push * dir;
  }

  // ------------------------------------------------------------ hitting

  tryHit(attacker, defender) {
    const frames = moveFrames(attacker);
    if (!frames) return;
    if (attacker.move === 'special' && attacker.def.id === 'boulder' && !defender.onGround) {
      return; // the shockwave runs along the floor: jump over it.
    }
    const front = attacker.x + attacker.facing * frames.range;
    const hitX0 = Math.min(attacker.x, front);
    const hitX1 = Math.max(attacker.x, front);
    const hurtX0 = defender.x - defender.def.width / 2;
    const hurtX1 = defender.x + defender.def.width / 2;
    const hitTop = attacker.y - frames.arc;
    const hurtTop = defender.y - defender.def.height;
    const overlapX = hitX1 >= hurtX0 && hitX0 <= hurtX1;
    const overlapY = attacker.y >= hurtTop && hitTop <= defender.y;
    if (!overlapX || !overlapY) return;
    attacker.moveHitDone = true;
    this.landHit(attacker, defender, frames);
  }

  landHit(attacker, defender, frames) {
    const facingAttacker = defender.facing === -attacker.facing;
    const blocked = defender.state === 'block' && facingAttacker && defender.onGround;
    const midX = defender.x - defender.facing * (defender.def.width / 2);
    const midY = defender.y - defender.def.height * 0.6;
    if (blocked) {
      const chip = Math.max(1, Math.floor(frames.damage * 0.1));
      defender.hp = Math.max(0, defender.hp - chip);
      defender.vx = attacker.facing * frames.knockback * 0.5;
      defender.meter = Math.min(100, defender.meter + 4);
      attacker.meter = Math.min(100, attacker.meter + 4);
      this.spawnSpark(midX, midY, false, true);
      this.floaters.push({ x: midX, y: midY - 30, text: `BLOCK ${chip}`, life: 0, color: '#9fd8ff' });
      this.sfx.block();
      this.hitStop = 2;
      if (defender.hp <= 0) this.knockOut(attacker, defender);
      return;
    }

    const armoured = defender.armour && defender.state === 'attack';
    defender.hp = Math.max(0, defender.hp - frames.damage);
    defender.meter = Math.min(100, defender.meter + 6);
    attacker.meter = Math.min(100, attacker.meter + 10);
    this.spawnSpark(midX, midY, frames.damage >= 13, false);
    this.floaters.push({ x: midX, y: midY - 30, text: `${frames.damage}`, life: 0, color: '#ffd76a' });
    this.sfx.hit(frames.damage >= 13);
    this.hitStop = frames.hitstop;
    this.shake = frames.damage >= 13 ? 9 : 4;

    if (!armoured) {
      defender.state = 'hit';
      defender.stateT = 0;
      defender.hitstun = frames.hitstun;
      defender.move = null;
      defender.vx = attacker.facing * frames.knockback;
      defender.flash = 6;
      if (!defender.onGround) defender.vy = -3;
    } else {
      // Armoured through: Boulder takes the damage but keeps swinging.
      this.floaters.push({ x: midX, y: midY - 56, text: 'ARMOUR', life: 0, color: '#c9d6e2' });
    }

    if (defender.hp <= 0) this.knockOut(attacker, defender);
  }

  knockOut(attacker, defender) {
    defender.hp = 0;
    defender.state = 'ko';
    defender.stateT = 0;
    defender.vx = attacker.facing * 7;
    defender.vy = -7;
    defender.onGround = false;
    this.roundWinner = attacker;
    this.phase = 'ko';
    this.phaseT = 0;
    this.hitStop = 0;
    this.shake = 14;
    this.showBanner('K.O.!', '', 80);
    this.sfx.ko();
  }

  endRoundByTime() {
    const [a, b] = this.fighters;
    if (a.hp === b.hp) {
      this.roundWinner = null;
      this.showBanner('DRAW', 'Nobody takes the round — it is fought again', 110);
    } else {
      this.roundWinner = a.hp > b.hp ? a : b;
      const loser = this.roundWinner === a ? b : a;
      loser.state = 'hit';
      loser.stateT = 0;
      loser.hitstun = 999;
      this.showBanner('TIME UP', `${this.roundWinner.def.name} takes the round on health`, 110);
    }
    this.phase = 'roundEnd';
    this.phaseT = 0;
    this.sfx.round();
  }

  finishRound() {
    if (this.roundWinner) {
      this.roundWinner.rounds++;
      this.roundWinner.state = 'win';
      this.roundWinner.stateT = 0;
      if (this.roundWinner.rounds >= ROUNDS_TO_WIN) {
        this.matchWinner = this.roundWinner;
        this.showBanner(`${this.matchWinner.def.name} WINS THE MATCH`, '', 160);
        this.sfx.win();
      } else {
        this.showBanner(`${this.roundWinner.def.name} TAKES ROUND ${this.round}`, '', 140);
        this.sfx.round();
      }
    }
    this.phase = 'roundEnd';
    this.phaseT = 0;
  }

  spawnSpark(x, y, heavy, blocked) {
    const count = heavy ? 14 : 9;
    const parts = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const speed = heavy ? 5 + Math.random() * 4 : 3 + Math.random() * 3;
      parts.push({ angle: a, speed, len: heavy ? 26 : 18 });
    }
    this.sparks.push({ x, y, life: 0, maxLife: heavy ? 16 : 11, parts, heavy, blocked });
  }
}
