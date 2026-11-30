// ai.js — a simple opponent for solo play-testing. It reads the same fight
// the players see: distance, the other fighter's state, its own meter. It
// decides in bursts, then commits to the decision for a few frames, so it
// feels like a person reacting rather than a frame-perfect machine.

export class AiBrain {
  constructor() {
    this.decideIn = 0; // frames until the next decision
    this.plan = { steer: 0, jump: false, block: false, light: false, heavy: false, special: false };
    this.blockHold = 0;
  }

  reset() {
    this.decideIn = 0;
    this.blockHold = 0;
    this.plan = { steer: 0, jump: false, block: false, light: false, heavy: false, special: false };
  }

  /**
   * Fill `out` with this frame's inputs for `me` against `foe`.
   * `out` has the same shape as the plan: steer, jump, block, light, heavy, special.
   */
  decide(me, foe, out) {
    out.steer = 0;
    out.jump = false;
    out.block = false;
    out.light = false;
    out.heavy = false;
    out.special = false;

    // Busy states: no new input while attacking, reeling or knocked out.
    if (me.state === 'attack' || me.state === 'hit' || me.state === 'ko') return;
    if (this.blockHold > 0) {
      this.blockHold--;
      out.block = true;
      return;
    }

    if (this.decideIn > 0) {
      this.decideIn--;
      out.steer = this.plan.steer;
      out.block = this.plan.block;
      return;
    }

    const gap = Math.abs(foe.x - me.x);
    const toward = foe.x > me.x ? 1 : -1;
    const foeAttacking = foe.state === 'attack';
    const foeMove = foe.move ? foe.def.moves[foe.move] : null;
    const foeClose = foeAttacking && foeMove && gap < foeMove.range + 60;
    const roll = Math.random();

    this.plan = { steer: 0, jump: false, block: false, light: false, heavy: false, special: false };

    // Read the opponent: block when a swing is already coming at us.
    if (foeClose && roll < 0.55) {
      this.plan.block = true;
      this.blockHold = 8 + Math.floor(Math.random() * 10);
      this.decideIn = 6;
      out.block = true;
      return;
    }

    // Spend the meter when we are close enough for the special to land.
    if (me.meter >= me.def.specialCost && gap < me.def.moves.special.range + 20 && roll < 0.7) {
      out.special = true;
      this.decideIn = 24;
      return;
    }

    if (gap > me.def.moves.light.range + 10) {
      // Out of reach: walk in, sometimes hop over a low poke.
      this.plan.steer = toward;
      if (foeAttacking && roll < 0.18) {
        out.jump = true;
        this.decideIn = 18;
        return;
      }
      this.decideIn = 10 + Math.floor(Math.random() * 14);
      out.steer = toward;
      return;
    }

    // In range: pick a strike. Heavy is tempting for Boulder, light for Kestrel.
    const heavyBias = me.def.id === 'boulder' ? 0.45 : 0.25;
    if (roll < heavyBias) {
      out.heavy = true;
    } else if (roll < 0.85) {
      out.light = true;
    } else {
      // Back off a step to bait a whiff, then come back in.
      this.plan.steer = -toward;
      this.decideIn = 12;
      out.steer = -toward;
      return;
    }
    this.decideIn = 14 + Math.floor(Math.random() * 16);
  }
}
