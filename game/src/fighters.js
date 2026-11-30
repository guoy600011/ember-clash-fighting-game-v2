// fighters.js — the two fighters of Ember Clash: their stats, their moves and
// the state a match keeps for each of them. All art, names and moves are original.

export const ARENA = {
  width: 1280,
  height: 720,
  groundY: 600,
  leftWall: 90,
  rightWall: 1190,
};

// A move's frame data. Times are in 1/60s frames. `range` is how far in front
// of the fighter's feet the hit reaches, `arc` how tall the hit box is.
function move(startup, active, recovery, range, arc, damage, knockback, hitstun, hitstop) {
  return { startup, active, recovery, range, arc, damage, knockback, hitstun, hitstop };
}

export const FIGHTERS = {
  kestrel: {
    id: 'kestrel',
    name: 'KESTREL',
    title: 'the Fox-Blade Duellist',
    // Look: slim, amber-orange fur, cream belly, dark ears, a headband and a
    // long curved blade. Fast feet, long reach, light hits.
    colors: {
      fur: '#e8822e',
      furDark: '#b85c14',
      belly: '#ffe8c9',
      ear: '#5c2e12',
      band: '#c22e3d',
      blade: '#dfe9f2',
      bladeGlow: '#ffd76a',
      accent: '#ffb347',
    },
    height: 118,
    width: 46,
    speed: 5.4,
    jumpV: 15.5,
    hp: 100,
    moves: {
      // Quick slash: short reach, barely any recovery, chains into itself.
      light: move(5, 3, 9, 92, 70, 6, 2.2, 11, 4),
      // Lunging cross-cut: long reach, commits the duellist forward.
      heavy: move(13, 4, 20, 138, 80, 13, 5.5, 18, 7),
      // Ember Dash: a forward dash slash that carries Kestrel across the
      // arena. Costs 50 meter.
      special: move(9, 10, 22, 150, 90, 22, 8, 24, 10),
    },
    specialName: 'EMBER DASH',
    specialCost: 50,
    specialDash: 13,
    blurb: 'Fast feet and a long blade. Win by poking from range and dashing through gaps.',
  },
  boulder: {
    id: 'boulder',
    name: 'BOULDER',
    title: 'the Stone Golem Brawler',
    // Look: wide, slate-blue stone body, cracked plates, moss on the
    // shoulders, glowing amber eyes, fists like boulders. Slow, huge damage.
    colors: {
      fur: '#7d8ea3',
      furDark: '#4d5d70',
      belly: '#9fb0c2',
      ear: '#3a4757',
      band: '#5f7d4a',
      blade: '#c8d2dd',
      bladeGlow: '#ff9a3d',
      accent: '#8fd0a0',
    },
    height: 132,
    width: 74,
    speed: 3.1,
    jumpV: 12.5,
    hp: 100,
    moves: {
      // Jab with a stone fist: stubby reach, but it staggers.
      light: move(8, 4, 13, 78, 80, 8, 3.2, 13, 5),
      // Overhead slam: slow, huge, armoured through the wind-up, and it
      // shakes the ground on hit.
      heavy: move(20, 5, 26, 118, 100, 18, 8.5, 24, 9),
      // Quake Slam: both fists hit the ground and a shockwave runs along the
      // floor. Costs 50 meter.
      special: move(16, 6, 30, 230, 60, 24, 10, 26, 11),
    },
    specialName: 'QUAKE SLAM',
    specialCost: 50,
    specialDash: 0,
    blurb: 'Slow, armoured, and every hit hurts. Win by walking your opponent down and punishing whiffs.',
  },
};

/** A fresh fighter state for a match. `side` is 0 (left, player one) or 1. */
export function createFighter(defId, side) {
  const def = FIGHTERS[defId];
  return {
    def,
    side,
    x: side === 0 ? 380 : 900,
    y: ARENA.groundY,
    vx: 0,
    vy: 0,
    facing: side === 0 ? 1 : -1,
    hp: def.hp,
    meter: 0,
    rounds: 0,
    state: 'idle', // idle | walk | jump | attack | block | hit | ko | win
    stateT: 0,
    move: null,
    moveHitDone: false,
    attackId: 0,
    flash: 0,
    onGround: true,
    walkPhase: 0,
    armour: false,
    ai: false,
  };
}

/** The frame counts of a fighter's current move, or null when not attacking. */
export function moveFrames(fighter) {
  if (fighter.state !== 'attack' || !fighter.move) return null;
  return fighter.def.moves[fighter.move];
}
