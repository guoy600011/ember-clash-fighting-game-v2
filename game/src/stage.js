// stage.js — the Ember Arena: a sunset stone platform under a big low sun,
// layered mountain silhouettes, two clan banners and drifting embers. The
// stage is drawn in muted purples and oranges so the fighters always read
// against it, and the platform is flat and plain where the fight happens.

import { ARENA } from './fighters.js';

/** One drifting ember: position, size, speed and a phase for its flicker. */
function makeEmber() {
  return {
    x: Math.random() * ARENA.width,
    y: ARENA.groundY - Math.random() * 260,
    r: 1 + Math.random() * 2.6,
    vy: 0.25 + Math.random() * 0.6,
    sway: Math.random() * Math.PI * 2,
    swaySpeed: 0.01 + Math.random() * 0.02,
  };
}

export class Stage {
  constructor() {
    this.embers = [];
    for (let i = 0; i < 46; i++) this.embers.push(makeEmber());
  }

  update() {
    for (const e of this.embers) {
      e.y -= e.vy;
      e.sway += e.swaySpeed;
      e.x += Math.sin(e.sway) * 0.35;
      if (e.y < 60) {
        e.y = ARENA.groundY - 10;
        e.x = Math.random() * ARENA.width;
      }
    }
  }

  draw(ctx, time) {
    const { width, height, groundY } = ARENA;

    // Sky: deep violet at the top, burning orange at the horizon.
    const sky = ctx.createLinearGradient(0, 0, 0, groundY);
    sky.addColorStop(0, '#241536');
    sky.addColorStop(0.45, '#5b2a4e');
    sky.addColorStop(0.78, '#c65a33');
    sky.addColorStop(1, '#e8833a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, groundY + 2);

    // The low sun, with a soft halo.
    const sunX = width / 2;
    const sunY = 330;
    const halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 190);
    halo.addColorStop(0, 'rgba(255, 214, 130, 0.85)');
    halo.addColorStop(0.4, 'rgba(255, 170, 90, 0.28)');
    halo.addColorStop(1, 'rgba(255, 150, 70, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 62, 0, Math.PI * 2);
    ctx.fill();

    // Far mountains, then nearer ones: two flat silhouette layers.
    ctx.fillStyle = '#4a2b52';
    this.ridge(ctx, groundY, 0.32, 120, 300);
    ctx.fillStyle = '#33203f';
    this.ridge(ctx, groundY, 0.55, 200, 210);

    // A distant torii gate on the ridge, small and dark.
    ctx.strokeStyle = '#241536';
    ctx.lineWidth = 7;
    const gx = 180;
    const gy = groundY - 196;
    ctx.beginPath();
    ctx.moveTo(gx - 42, gy);
    ctx.lineTo(gx + 42, gy);
    ctx.moveTo(gx - 34, gy + 10);
    ctx.lineTo(gx + 34, gy + 10);
    ctx.moveTo(gx - 26, gy + 8);
    ctx.lineTo(gx - 26, gy + 52);
    ctx.moveTo(gx + 26, gy + 8);
    ctx.lineTo(gx + 26, gy + 52);
    ctx.stroke();

    // Clan banners on poles at either end of the platform.
    this.banner(ctx, 150, groundY, '#c22e3d', 'KESTREL');
    this.banner(ctx, width - 150, groundY, '#5f7d4a', 'BOULDER');

    // The stone platform: a warm slab with a dark rim and carved seams.
    ctx.fillStyle = '#3d2b3f';
    ctx.fillRect(0, groundY, width, height - groundY);
    ctx.fillStyle = '#6b4a35';
    ctx.fillRect(0, groundY, width, 10);
    ctx.fillStyle = '#8a6248';
    ctx.fillRect(0, groundY, width, 4);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const x = 60 + i * 160;
      ctx.beginPath();
      ctx.moveTo(x, groundY + 12);
      ctx.lineTo(x - 30, height);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, groundY + 58);
    ctx.lineTo(width, groundY + 58);
    ctx.stroke();

    // A painted ring in the middle of the platform, where the fight starts.
    ctx.strokeStyle = 'rgba(255, 190, 110, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(width / 2, groundY + 42, 250, 26, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Drifting embers, brighter as they flicker.
    for (const e of this.embers) {
      const flicker = 0.45 + 0.45 * Math.sin(time * 0.09 + e.sway * 6);
      ctx.fillStyle = `rgba(255, ${Math.floor(150 + 60 * flicker)}, 70, ${0.35 + 0.5 * flicker})`;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** A jagged mountain ridge across the given baseline. */
  ridge(ctx, baseY, amp, peakH, seed) {
    let s = seed;
    const rnd = () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
    ctx.beginPath();
    ctx.moveTo(0, baseY);
    let x = 0;
    while (x < ARENA.width) {
      const w = 90 + rnd() * 160;
      const h = peakH * (0.4 + rnd() * 0.6) * amp * 2;
      ctx.lineTo(x + w / 2, baseY - h);
      ctx.lineTo(x + w, baseY);
      x += w;
    }
    ctx.lineTo(ARENA.width, baseY);
    ctx.closePath();
    ctx.fill();
  }

  banner(ctx, x, groundY, colour, label) {
    ctx.strokeStyle = '#241536';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, groundY - 190);
    ctx.lineTo(x, groundY);
    ctx.stroke();
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(x, groundY - 188);
    ctx.lineTo(x + 64, groundY - 172);
    ctx.lineTo(x + 64, groundY - 96);
    ctx.lineTo(x, groundY - 112);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.save();
    ctx.translate(x + 32, groundY - 128);
    ctx.rotate(Math.PI / 2);
    ctx.fillText(label, 0, 4);
    ctx.restore();
    ctx.textAlign = 'left';
  }
}
