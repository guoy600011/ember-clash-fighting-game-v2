// render.js — everything the eye sees: the two fighters drawn as vector art
// (no images), the hit sparks and shockwaves, the health bars and timer, and
// the title, banner, winner and help screens. The stage is drawn first, the
// fighters and effects next, the HUD last so it never shakes with the world.

import { ARENA, moveFrames } from './fighters.js';
import { Stage } from './stage.js';

function limb(ctx, x1, y1, x2, y2, w, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function ball(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.stage = new Stage();
  }

  draw(engine, ui) {
    const ctx = this.ctx;
    const { width, height } = ARENA;
    ctx.save();
    ctx.clearRect(0, 0, width, height);

    // The world shakes on heavy hits; the HUD does not.
    const sh = engine.shake;
    if (sh > 0.5) ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
    this.stage.draw(ctx, engine.time);
    this.drawRings(ctx, engine);
    // On the title screen the title draws its own demo fighters, so the
    // match's fighters stay out of the way instead of ghosting behind it.
    if (engine.phase !== 'title') {
      for (const f of engine.fighters) this.drawFighter(ctx, f, engine.time);
    }
    this.drawSparks(ctx, engine);
    this.drawFloaters(ctx, engine);
    ctx.restore();

    // No HUD behind the title screen: the title is its own screen.
    if (engine.phase !== 'title') this.drawHud(ctx, engine, ui);

    if (engine.phase === 'title') this.drawTitle(ctx, engine, ui);
    if (engine.phase === 'matchEnd') this.drawWinner(ctx, engine);
    if (engine.banner) this.drawBanner(ctx, engine.banner);
    if (ui.paused) this.drawPaused(ctx);
    if (ui.help) this.drawHelp(ctx, ui);
  }

  // ------------------------------------------------------------ fighters

  /** The pose a fighter holds this frame: lean, lunge, arm and blade angles. */
  poseFor(f, time) {
    const p = {
      lean: 0, lunge: 0, crouch: 0,
      armF: 0.3, armFExt: 0, armB: -0.5,
      blade: -0.6, bladeGlow: false,
      legSwing: 0, jumpTuck: 0, armRaise: 0,
    };
    const idleBob = Math.sin(time * 0.06 + f.side * 2.1);
    switch (f.state) {
      case 'idle':
        p.lean = 0.04 + idleBob * 0.015;
        p.armF = 0.35 + idleBob * 0.05;
        p.legSwing = 0;
        break;
      case 'walk':
        p.legSwing = Math.sin(f.walkPhase) * 0.55;
        p.lean = 0.08;
        p.armF = 0.4 + Math.sin(f.walkPhase) * 0.12;
        break;
      case 'jump':
        p.jumpTuck = 1;
        p.legSwing = 0.4;
        p.lean = 0.12;
        p.armF = -0.6;
        p.armB = -1.1;
        break;
      case 'block':
        p.crouch = 8;
        p.lean = -0.12;
        p.armF = 1.35;
        p.armB = 1.15;
        p.blade = 1.2;
        break;
      case 'hit':
        p.lean = -0.28;
        p.armF = -0.9;
        p.armB = -1.3;
        p.blade = -1.4;
        break;
      case 'win':
        p.armRaise = 1;
        p.armF = -2.4;
        p.armB = -2.2;
        p.lean = -0.06;
        p.lunge = Math.sin(time * 0.12) * 2;
        break;
      case 'attack': {
        const frames = moveFrames(f);
        if (!frames) break;
        const total = frames.startup + frames.active + frames.recovery;
        const t = f.stateT;
        const wind = t < frames.startup;
        const active = t >= frames.startup && t <= frames.startup + frames.active;
        const prog = wind ? t / frames.startup : active ? 1 : 1 - (t - frames.startup - frames.active) / frames.recovery;
        if (f.move === 'light') {
          p.lean = wind ? -0.1 : 0.22;
          p.lunge = active ? 14 : wind ? -4 : 4;
          p.blade = wind ? -1.5 : 0.55;
          p.armF = wind ? -0.4 : 0.9;
          p.armFExt = active ? 26 : 0;
        } else if (f.move === 'heavy') {
          p.lean = wind ? -0.22 : 0.3;
          p.lunge = active ? 20 : wind ? -6 : 6;
          p.blade = wind ? -2.5 : 1.1;
          p.armF = wind ? -1.8 : 1.3;
          p.armFExt = active ? 30 : 0;
          p.crouch = active ? 6 : 0;
        } else if (f.move === 'special') {
          if (f.def.id === 'kestrel') {
            p.lean = 0.5;
            p.lunge = 26;
            p.blade = 0.15;
            p.armF = 1.5;
            p.armFExt = 34;
            p.bladeGlow = true;
            p.legSwing = 0.9;
          } else {
            p.lean = 0.35;
            p.crouch = 16;
            p.armF = 1.9;
            p.armB = 1.9;
            p.armFExt = 20;
            p.bladeGlow = true;
          }
        }
        break;
      }
      default:
        break;
    }
    return p;
  }

  drawFighter(ctx, f, time) {
    const c = f.def.colors;
    const flash = f.flash > 0;
    const col = (normal) => (flash ? '#ffffff' : normal);
    const p = this.poseFor(f, time);
    ctx.save();
    ctx.translate(f.x + p.lunge * f.facing, f.y);
    ctx.scale(f.facing, 1);

    if (f.state === 'ko') {
      // Lying flat on the platform, with dizzy stars circling above.
      ctx.translate(0, -14);
      ctx.rotate(-Math.PI / 2 + 0.12);
      this.drawBody(ctx, f, c, col, { ...p, lean: 0, crouch: 0, legSwing: 0.2 }, time);
      ctx.restore();
      const sx = f.x - f.facing * 10;
      const sy = f.y - f.def.height - 18 + Math.sin(time * 0.08) * 4;
      for (let i = 0; i < 3; i++) {
        const a = time * 0.05 + (i * Math.PI * 2) / 3;
        this.star(ctx, sx + Math.cos(a) * 22, sy + Math.sin(a) * 7, 5, '#ffd76a');
      }
      return;
    }

    ctx.rotate(p.lean * 0.4);
    ctx.translate(0, p.crouch);
    this.drawBody(ctx, f, c, col, p, time);
    ctx.restore();
  }

  /** The body itself, drawn facing +x from the feet. `col` swaps in white on a hit flash. */
  drawBody(ctx, f, c, col, p, time) {
    if (f.def.id === 'kestrel') this.drawKestrel(ctx, f, c, col, p, time);
    else this.drawBoulder(ctx, f, c, col, p, time);
  }

  drawKestrel(ctx, f, c, col, p, time) {
    const wag = Math.sin(time * 0.09 + f.side) * 0.18;
    const legSwing = p.legSwing;
    const tuck = p.jumpTuck;

    // Tail, wagging behind.
    ctx.strokeStyle = col(c.fur);
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-12, -62);
    ctx.quadraticCurveTo(-38, -58 + wag * 30, -44, -84 + wag * 24);
    ctx.stroke();
    ctx.strokeStyle = col(c.belly);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-34, -70 + wag * 26);
    ctx.quadraticCurveTo(-42, -76 + wag * 24, -44, -84 + wag * 24);
    ctx.stroke();

    // Legs.
    const hipY = -58;
    const footA = tuck ? -26 : Math.sin(legSwing) * 12;
    const footB = tuck ? -30 : -Math.sin(legSwing) * 12;
    limb(ctx, -6, hipY, -6 + footA, tuck ? -22 : 0, 9, col(c.furDark));
    limb(ctx, 6, hipY, 6 + footB, tuck ? -26 : 0, 9, col(c.fur));

    // Torso: slim, with a cream belly.
    ctx.fillStyle = col(c.fur);
    ctx.beginPath();
    ctx.moveTo(-13, hipY);
    ctx.quadraticCurveTo(-17, -88, -9, -96);
    ctx.lineTo(10, -96);
    ctx.quadraticCurveTo(16, -78, 12, hipY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = col(c.belly);
    ctx.beginPath();
    ctx.ellipse(4, -76, 7, 14, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Head: fox muzzle, ears, headband with trailing ribbons.
    const hx = 4;
    const hy = -106;
    ctx.fillStyle = col(c.fur);
    ctx.beginPath();
    ctx.arc(hx, hy, 15, 0, Math.PI * 2);
    ctx.fill();
    // Ears.
    ctx.fillStyle = col(c.fur);
    ctx.beginPath();
    ctx.moveTo(hx - 11, hy - 10);
    ctx.lineTo(hx - 15, hy - 28);
    ctx.lineTo(hx - 2, hy - 16);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(hx + 6, hy - 13);
    ctx.lineTo(hx + 13, hy - 29);
    ctx.lineTo(hx + 15, hy - 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = col(c.ear);
    ctx.beginPath();
    ctx.moveTo(hx - 11, hy - 13);
    ctx.lineTo(hx - 13, hy - 24);
    ctx.lineTo(hx - 5, hy - 16);
    ctx.closePath();
    ctx.fill();
    // Muzzle and nose.
    ctx.fillStyle = col(c.belly);
    ctx.beginPath();
    ctx.ellipse(hx + 11, hy + 4, 8, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ball(ctx, hx + 18, hy + 2, 3, col('#2b1a10'));
    // Eye: sharp, determined.
    ctx.fillStyle = '#1d1208';
    ctx.beginPath();
    ctx.ellipse(hx + 6, hy - 3, 3.4, 4.4, 0.2, 0, Math.PI * 2);
    ctx.fill();
    // Headband and ribbons.
    ctx.fillStyle = col(c.band);
    ctx.fillRect(hx - 11, hy - 12, 26, 5);
    const rib = Math.sin(time * 0.12 + f.side) * 5;
    ctx.strokeStyle = col(c.band);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(hx - 11, hy - 9);
    ctx.quadraticCurveTo(-26, hy - 4 + rib, -34, hy + 8 + rib);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hx - 11, hy - 9);
    ctx.quadraticCurveTo(-24, hy + 2 - rib, -30, hy + 14 - rib);
    ctx.stroke();

    // Back arm.
    limb(ctx, -2, -88, -14 + Math.sin(p.armB) * 8, -78 + Math.cos(p.armB) * 8, 8, col(c.furDark));
    // Front arm + blade.
    const shoulderX = 6;
    const shoulderY = -88;
    const reach = 22 + p.armFExt;
    const ax = shoulderX + Math.cos(p.armF) * reach;
    const ay = shoulderY + Math.sin(p.armF) * reach;
    limb(ctx, shoulderX, shoulderY, ax, ay, 8, col(c.fur));
    ball(ctx, ax, ay, 5, col(c.belly));
    // The blade: a long curved edge from the fist.
    const bladeLen = 52;
    const bx = ax + Math.cos(p.blade) * bladeLen;
    const by = ay + Math.sin(p.blade) * bladeLen;
    ctx.strokeStyle = p.bladeGlow ? col(c.bladeGlow) : col(c.blade);
    ctx.lineWidth = p.bladeGlow ? 7 : 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(ax + Math.cos(p.blade) * bladeLen * 0.6, ay + Math.sin(p.blade) * bladeLen * 0.6 - 4, bx, by);
    ctx.stroke();
    if (p.bladeGlow) {
      ctx.strokeStyle = 'rgba(255, 215, 106, 0.35)';
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
    // Motion lines on the dash.
    if (f.move === 'special' && f.state === 'attack') {
      ctx.strokeStyle = 'rgba(255, 215, 106, 0.5)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        const yy = -40 - i * 22;
        ctx.beginPath();
        ctx.moveTo(-70 - i * 14, yy);
        ctx.lineTo(-20 - i * 14, yy);
        ctx.stroke();
      }
    }
  }

  drawBoulder(ctx, f, c, col, p, time) {
    const legSwing = p.legSwing;
    const tuck = p.jumpTuck;

    // Legs: short stone pillars.
    const hipY = -42;
    const footA = tuck ? -18 : Math.sin(legSwing) * 8;
    const footB = tuck ? -20 : -Math.sin(legSwing) * 8;
    limb(ctx, -16, hipY, -16 + footA, tuck ? -16 : 0, 16, col(c.furDark));
    limb(ctx, 16, hipY, 16 + footB, tuck ? -18 : 0, 16, col(c.fur));
    // Stone feet.
    ctx.fillStyle = col(c.furDark);
    ctx.fillRect(-28 + footA, -8, 24, 8);
    ctx.fillRect(6 + footB, -8, 24, 8);

    // Torso: a wide slab of stone with cracks and moss.
    ctx.fillStyle = col(c.fur);
    ctx.beginPath();
    ctx.moveTo(-34, hipY);
    ctx.lineTo(-38, -96);
    ctx.quadraticCurveTo(0, -104, 38, -96);
    ctx.lineTo(34, hipY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = col(c.belly);
    ctx.beginPath();
    ctx.ellipse(0, -66, 22, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cracks.
    ctx.strokeStyle = 'rgba(30, 38, 50, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-14, -98);
    ctx.lineTo(-8, -82);
    ctx.lineTo(-16, -70);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(20, -96);
    ctx.lineTo(14, -78);
    ctx.lineTo(22, -66);
    ctx.stroke();
    // Moss on the shoulders.
    ctx.fillStyle = col(c.accent);
    ctx.beginPath();
    ctx.ellipse(-30, -92, 10, 5, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(28, -94, 8, 4, 0.3, 0, Math.PI * 2);
    ctx.fill();

    // Rocky shoulder plates.
    ball(ctx, -34, -92, 15, col(c.furDark));
    ball(ctx, 34, -92, 15, col(c.furDark));
    ball(ctx, -34, -92, 9, col(c.fur));
    ball(ctx, 34, -92, 9, col(c.fur));

    // Head: small, square-jawed, glowing amber eyes.
    const hx = 2;
    const hy = -114;
    ctx.fillStyle = col(c.fur);
    ctx.beginPath();
    ctx.moveTo(hx - 13, hy - 12);
    ctx.lineTo(hx + 13, hy - 12);
    ctx.lineTo(hx + 15, hy + 10);
    ctx.lineTo(hx - 15, hy + 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = col(c.furDark);
    ctx.fillRect(hx - 15, hy - 14, 30, 6);
    ctx.fillStyle = '#ffd76a';
    ball(ctx, hx - 5, hy - 2, 2.6, '#ffd76a');
    ball(ctx, hx + 8, hy - 2, 2.6, '#ffd76a');
    ctx.strokeStyle = 'rgba(30, 38, 50, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hx - 6, hy + 6);
    ctx.lineTo(hx + 10, hy + 6);
    ctx.stroke();

    // Back arm.
    const backReach = 26 + p.armFExt * 0.5;
    limb(ctx, -30, -88, -30 + Math.cos(p.armB) * backReach, -88 + Math.sin(p.armB) * backReach, 15, col(c.furDark));
    ball(ctx, -30 + Math.cos(p.armB) * backReach, -88 + Math.sin(p.armB) * backReach, 13, col(c.furDark));
    // Front arm: a huge fist.
    const fx = 30 + Math.cos(p.armF) * (26 + p.armFExt);
    const fy = -88 + Math.sin(p.armF) * (26 + p.armFExt);
    limb(ctx, 30, -88, fx, fy, 16, col(c.fur));
    ball(ctx, fx, fy, 17, col(c.furDark));
    ball(ctx, fx + 3, fy - 2, 11, col(c.fur));
    // Knuckle studs.
    ctx.fillStyle = col(c.blade);
    ball(ctx, fx + 12, fy - 8, 3, col(c.blade));
    ball(ctx, fx + 14, fy + 2, 3, col(c.blade));
    ball(ctx, fx + 10, fy + 10, 3, col(c.blade));
  }

  // ------------------------------------------------------------ effects

  drawSparks(ctx, engine) {
    for (const s of engine.sparks) {
      const k = 1 - s.life / s.maxLife;
      const colour = s.blocked ? '#9fd8ff' : s.heavy ? '#ffb347' : '#ffe9a8';
      ctx.strokeStyle = colour;
      ctx.lineCap = 'round';
      for (const part of s.parts) {
        const len = part.len * (0.4 + 0.6 * k);
        const r0 = part.speed * s.life * 0.6;
        const x0 = s.x + Math.cos(part.angle) * r0;
        const y0 = s.y + Math.sin(part.angle) * r0;
        ctx.lineWidth = s.heavy ? 5 : 3.5;
        ctx.globalAlpha = Math.max(0.15, k);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 + Math.cos(part.angle) * len, y0 + Math.sin(part.angle) * len);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ball(ctx, s.x, s.y, (s.heavy ? 9 : 6) * k + 2, '#ffffff');
    }
  }

  drawRings(ctx, engine) {
    for (const r of engine.rings) {
      const k = 1 - r.life / 26;
      ctx.strokeStyle = `rgba(255, 190, 90, ${0.8 * k})`;
      ctx.lineWidth = 5 * k + 1;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y + 8, r.r, r.r * 0.22, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  drawFloaters(ctx, engine) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 22px system-ui, sans-serif';
    for (const fl of engine.floaters) {
      const k = 1 - fl.life / 55;
      ctx.globalAlpha = Math.min(1, k * 2);
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, fl.x, fl.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  star(ctx, x, y, r, colour) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const rr = i % 2 === 0 ? r : r * 0.45;
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  // ------------------------------------------------------------ HUD

  drawHud(ctx, engine, ui) {
    const { width } = ARENA;
    // Health bars.
    this.healthBar(ctx, 40, 26, 520, 24, engine.fighters[0], false);
    this.healthBar(ctx, width - 560, 26, 520, 24, engine.fighters[1], true);
    // Names and round pips.
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText('KESTREL', 42, 74);
    ctx.textAlign = 'right';
    ctx.fillText('BOULDER', width - 42, 74);
    this.roundPips(ctx, 42, 84, engine.fighters[0]);
    this.roundPips(ctx, width - 42, 84, engine.fighters[1]);
    // Timer.
    ctx.fillStyle = 'rgba(20, 12, 28, 0.85)';
    ctx.beginPath();
    ctx.arc(width / 2, 52, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.ceil(engine.timer / 60)), width / 2, 63);
    // Meter bars.
    this.meterBar(ctx, 40, 100, 260, engine.fighters[0]);
    this.meterBar(ctx, width - 300, 100, 260, engine.fighters[1]);
    ctx.textAlign = 'left';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.fillText('P1  A/D MOVE · W JUMP · S BLOCK · F/G STRIKE · R SPECIAL', 40, 700);
    ctx.textAlign = 'right';
    ctx.fillText('P2  ←/→ MOVE · ↑ JUMP · ↓ BLOCK · 1/2 STRIKE · 3 SPECIAL', width - 40, 700);
    ctx.textAlign = 'left';
    // AI + mute status, small, bottom centre.
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(`AI OPPONENT ${ui.aiOn ? 'ON (T to turn off)' : 'OFF (T for solo play)'} · H HELP · M ${ui.muted ? 'UNMUTE' : 'MUTE'}`, width / 2, 700);
    ctx.textAlign = 'left';
  }

  healthBar(ctx, x, y, w, h, fighter, flip) {
    const hp = Math.max(0, fighter.hp) / fighter.def.hp;
    ctx.fillStyle = 'rgba(10, 6, 16, 0.8)';
    ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
    ctx.fillStyle = '#5c1f24';
    ctx.fillRect(x, y, w, h);
    const grad = ctx.createLinearGradient(x, y, x + w, y);
    grad.addColorStop(0, '#ffd76a');
    grad.addColorStop(0.6, '#ffb347');
    grad.addColorStop(1, '#ff7a3d');
    ctx.fillStyle = grad;
    if (flip) ctx.fillRect(x + w * (1 - hp), y, w * hp, h);
    else ctx.fillRect(x, y, w * hp, h);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 3, y - 3, w + 6, h + 6);
  }

  roundPips(ctx, x, y, fighter) {
    for (let i = 0; i < 2; i++) {
      ctx.fillStyle = i < fighter.rounds ? '#ffd76a' : 'rgba(255, 255, 255, 0.25)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x + i * 22, y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  meterBar(ctx, x, y, w, fighter) {
    const full = fighter.meter >= fighter.def.specialCost;
    ctx.fillStyle = 'rgba(10, 6, 16, 0.8)';
    ctx.fillRect(x - 2, y - 2, w + 4, 12);
    ctx.fillStyle = '#3a2a12';
    ctx.fillRect(x, y, w, 8);
    ctx.fillStyle = full ? '#ffd76a' : '#c98f2e';
    ctx.fillRect(x, y, w * (fighter.meter / 100), 8);
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillStyle = full ? '#ffd76a' : 'rgba(255, 255, 255, 0.7)';
    ctx.textAlign = 'left';
    ctx.fillText(full ? `${fighter.def.specialName} READY` : 'SPECIAL', x, y + 24);
    ctx.textAlign = 'left';
  }

  // ------------------------------------------------------------ screens

  drawBanner(ctx, banner) {
    const k = banner.t < 10 ? banner.t / 10 : banner.t > banner.dur - 10 ? (banner.dur - banner.t) / 10 : 1;
    const scale = banner.t < 12 ? 1.35 - (banner.t / 12) * 0.35 : 1;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, k));
    ctx.translate(ARENA.width / 2, 250);
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.font = '900 84px system-ui, sans-serif';
    ctx.shadowColor = 'rgba(255, 120, 40, 0.9)';
    ctx.shadowBlur = 34;
    ctx.fillStyle = '#fff3d6';
    ctx.fillText(banner.text, 0, 0);
    ctx.shadowBlur = 0;
    if (banner.sub) {
      ctx.font = '600 24px system-ui, sans-serif';
      ctx.fillStyle = '#ffe9c4';
      ctx.fillText(banner.sub, 0, 44);
    }
    ctx.restore();
    ctx.textAlign = 'left';
  }

  drawTitle(ctx, engine, ui) {
    const { width, height } = ARENA;
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, 'rgba(16, 8, 26, 0.78)');
    grad.addColorStop(1, 'rgba(16, 8, 26, 0.94)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // The two fighters, idling at centre stage.
    const demo1 = { ...engine.fighters[0], x: 480, y: ARENA.groundY, state: 'idle', stateT: 0, facing: 1 };
    const demo2 = { ...engine.fighters[1], x: 800, y: ARENA.groundY, state: 'idle', stateT: 0, facing: -1 };
    this.drawFighter(ctx, demo1, engine.time);
    this.drawFighter(ctx, demo2, engine.time);

    ctx.textAlign = 'center';
    ctx.font = '900 92px system-ui, sans-serif';
    ctx.shadowColor = 'rgba(255, 120, 40, 0.9)';
    ctx.shadowBlur = 40;
    ctx.fillStyle = '#fff3d6';
    ctx.fillText('EMBER CLASH', width / 2, 150);
    ctx.shadowBlur = 0;
    ctx.font = '600 26px system-ui, sans-serif';
    ctx.fillStyle = '#ffd9a0';
    ctx.fillText('A two-player fighting game — fox-blade against stone fist', width / 2, 192);

    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillStyle = '#ffb347';
    ctx.fillText('KESTREL', 480, 470);
    ctx.fillStyle = '#9fd8ff';
    ctx.fillText('BOULDER', 800, 470);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    // Blurbs sit beside the fighters, clear of their faces.
    ctx.fillText('Swift · long blade', 300, 520);
    ctx.fillText('dash special', 300, 544);
    ctx.fillText('Slow · armoured', 980, 520);
    ctx.fillText('quake special', 980, 544);

    const blink = Math.sin(engine.time * 0.08) > -0.2;
    if (blink) {
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('PRESS ENTER TO FIGHT', width / 2, 626);
    }
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.fillText('Best of 3 · 60-second rounds · build meter to unleash your special', width / 2, 658);
    ctx.fillText(`T — AI opponent ${ui.aiOn ? 'ON' : 'OFF'}      H — controls      M — mute`, width / 2, 688);
    ctx.textAlign = 'left';
  }

  drawWinner(ctx, engine) {
    const { width, height } = ARENA;
    ctx.fillStyle = 'rgba(16, 8, 26, 0.55)';
    ctx.fillRect(0, 0, width, height);
    const w = engine.matchWinner;
    ctx.textAlign = 'center';
    ctx.font = '900 72px system-ui, sans-serif';
    ctx.shadowColor = 'rgba(255, 120, 40, 0.9)';
    ctx.shadowBlur = 36;
    ctx.fillStyle = '#fff3d6';
    ctx.fillText(w ? `${w.def.name} WINS THE MATCH` : 'DRAW', width / 2, 300);
    ctx.shadowBlur = 0;
    ctx.font = '600 26px system-ui, sans-serif';
    ctx.fillStyle = '#ffd9a0';
    ctx.fillText(w ? w.def.title : '', width / 2, 348);
    const blink = Math.sin(engine.time * 0.08) > -0.2;
    if (blink) {
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('ENTER — REMATCH      ESC — TITLE', width / 2, 420);
    }
    ctx.textAlign = 'left';
  }

  drawPaused(ctx) {
    ctx.fillStyle = 'rgba(16, 8, 26, 0.6)';
    ctx.fillRect(0, 0, ARENA.width, ARENA.height);
    ctx.textAlign = 'center';
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.fillStyle = '#fff3d6';
    ctx.fillText('PAUSED', ARENA.width / 2, 340);
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillStyle = '#ffd9a0';
    ctx.fillText('Press P to resume', ARENA.width / 2, 384);
    ctx.textAlign = 'left';
  }

  drawHelp(ctx, ui) {
    const { width, height } = ARENA;
    ctx.fillStyle = 'rgba(10, 5, 18, 0.88)';
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.fillStyle = '#fff3d6';
    ctx.fillText('HOW TO FIGHT', width / 2, 120);
    const rows = [
      ['PLAYER 1 — KESTREL', 'A / D move · W jump · S block (hold)'],
      ['', 'F light slash · G heavy cross-cut · R Ember Dash (50 meter)'],
      ['PLAYER 2 — BOULDER', '← / → move · ↑ jump · ↓ block (hold)'],
      ['', 'Numpad 1 light jab · 2 heavy slam · 3 Quake Slam (50 meter)'],
      ['', 'Comma / period / slash work too, if there is no numpad.'],
      ['THE MATCH', 'Best of 3 rounds, 60 seconds each.'],
      ['', 'Blocking stops damage but takes a little chip.'],
      ['', 'Hits build meter; at 50, your special is ready.'],
      ['', 'Boulder’s heavy is armoured — pokes will not stop it.'],
      ['', 'Boulder’s Quake Slam runs along the floor: jump it.'],
      ['KEYS', 'ENTER start · T AI opponent · P pause · M mute · H close this'],
    ];
    ctx.font = '19px system-ui, sans-serif';
    let y = 180;
    for (const [head, body] of rows) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffb347';
      ctx.font = 'bold 19px system-ui, sans-serif';
      ctx.fillText(head, width / 2 - 20, y);
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.font = '19px system-ui, sans-serif';
      ctx.fillText(body, width / 2, y);
      y += 34;
    }
    ctx.textAlign = 'left';
  }
}
