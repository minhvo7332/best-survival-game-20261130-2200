// Emberkeep — canvas rendering. Camera, ground, the clearing, the
// night lightmap, the HUD and the screens. All drawing lives here;
// the simulation never touches a pixel, and this file never mutates
// the world except for its own cosmetic particles.

import { CFG } from './config.js';

const TAU = Math.PI * 2;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Soft radial glow on a canvas context.
function glow(ctx, x, y, r, color, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const light = document.createElement('canvas');
  const lctx = light.getContext('2d');
  // Cosmetic particles live here, never in the simulation.
  const parts = [];
  let tGlobal = 0;

  function spawnEmbers(x, y, n) {
    for (let i = 0; i < n; i++) {
      parts.push({
        x: x + (Math.random() - 0.5) * 26,
        y: y + (Math.random() - 0.5) * 10,
        vx: (Math.random() - 0.5) * 12,
        vy: -14 - Math.random() * 26,
        life: 0.7 + Math.random() * 0.9,
        t: 0,
        size: 1.5 + Math.random() * 2.5,
        color: Math.random() < 0.6 ? '#ffb347' : '#ff7a3c',
      });
    }
  }

  function spawnSparks(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const sp = 60 + Math.random() * 140;
      parts.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.25 + Math.random() * 0.3,
        t: 0,
        size: 1.5 + Math.random() * 2,
        color: color || '#ffd34d',
      });
    }
  }

  function cameraFor(w, vw, vh) {
    const fx = w.camX !== null && w.camX !== undefined ? w.camX : w.player.x;
    const fy = w.camY !== null && w.camY !== undefined ? w.camY : w.player.y;
    return {
      x: clamp(fx - vw / 2, 0, Math.max(0, CFG.WORLD_W - vw)),
      y: clamp(fy - vh / 2, 0, Math.max(0, CFG.WORLD_H - vh)),
    };
  }

  function screenToWorld(w, vw, vh, sx, sy) {
    const cam = cameraFor(w, vw, vh);
    return { x: cam.x + sx, y: cam.y + sy };
  }

  function drawGround(w, cam, vw, vh) {
    ctx.fillStyle = '#3d5a34';
    ctx.fillRect(0, 0, vw, vh);
    // Mown patches and tufts, placed by a hash of tile so they never move.
    const tile = 90;
    const x0 = Math.floor(cam.x / tile);
    const y0 = Math.floor(cam.y / tile);
    for (let ty = y0; ty <= y0 + vh / tile + 1; ty++) {
      for (let tx = x0; tx <= x0 + vw / tile + 1; tx++) {
        const h = Math.abs(Math.sin(tx * 127.1 + ty * 311.7) * 43758.5453) % 1;
        if (h < 0.5) {
          ctx.fillStyle = h < 0.25 ? '#46663c' : '#35512e';
          ctx.beginPath();
          ctx.ellipse(tx * tile + 45, ty * tile + 45, 34 + h * 30, 22 + h * 18, h * 3, 0, TAU);
          ctx.fill();
        }
        if (h > 0.72) {
          ctx.strokeStyle = '#557a45';
          ctx.lineWidth = 2;
          const gx = tx * tile + 20 + h * 50;
          const gy = ty * tile + 20 + ((h * 91) % 50);
          ctx.beginPath();
          ctx.moveTo(gx, gy);
          ctx.lineTo(gx - 3, gy - 9);
          ctx.moveTo(gx + 4, gy);
          ctx.lineTo(gx + 7, gy - 10);
          ctx.stroke();
        }
      }
    }
    // The world's edge: a dark treeline wall.
    ctx.strokeStyle = '#2c4426';
    ctx.lineWidth = 26;
    ctx.strokeRect(-13 - cam.x, -13 - cam.y, CFG.WORLD_W + 26, CFG.WORLD_H + 26);
  }

  function drawNode(w, n) {
    if (n.gone) return;
    const sway = Math.sin(tGlobal * 0.8 + n.sway) * 0.03;
    if (n.kind === 'pine') {
      ctx.save();
      ctx.translate(n.x, n.y);
      ctx.rotate(sway);
      ctx.fillStyle = '#5d4126';
      ctx.fillRect(-5, -6, 10, 26);
      ctx.fillStyle = '#2e6b34';
      ctx.beginPath();
      ctx.moveTo(0, -62);
      ctx.lineTo(-30, -8);
      ctx.lineTo(30, -8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3a7d40';
      ctx.beginPath();
      ctx.moveTo(0, -78);
      ctx.lineTo(-22, -30);
      ctx.lineTo(22, -30);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      if (n.hp < n.maxHp) {
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(n.x - 16, n.y - 88, 32, 5);
        ctx.fillStyle = '#e8b25a';
        ctx.fillRect(n.x - 16, n.y - 88, 32 * (n.hp / n.maxHp), 5);
      }
    } else if (n.kind === 'boulder') {
      ctx.fillStyle = '#7d8891';
      ctx.beginPath();
      ctx.ellipse(n.x, n.y, 30, 22, 0.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#9aa5ad';
      ctx.beginPath();
      ctx.ellipse(n.x - 6, n.y - 6, 18, 12, 0.2, 0, TAU);
      ctx.fill();
      if (n.hp < n.maxHp) {
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(n.x - 16, n.y - 34, 32, 5);
        ctx.fillStyle = '#b9c4cc';
        ctx.fillRect(n.x - 16, n.y - 34, 32 * (n.hp / n.maxHp), 5);
      }
    } else {
      // Berry bush.
      ctx.fillStyle = '#2f6b2f';
      ctx.beginPath();
      ctx.arc(n.x - 12, n.y, 14, 0, TAU);
      ctx.arc(n.x + 12, n.y, 14, 0, TAU);
      ctx.arc(n.x, n.y - 10, 15, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#e86a8a';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + n.sway;
        ctx.beginPath();
        ctx.arc(n.x + Math.cos(a) * 13, n.y - 4 + Math.sin(a) * 9, 3.4, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawStruct(w, s) {
    const flick = 0.85 + Math.sin(tGlobal * 7 + s.flick) * 0.15;
    if (s.type === 'campfire') {
      ctx.fillStyle = '#6b6f75';
      ctx.beginPath();
      ctx.arc(s.x, s.y, 24, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#8a8f96';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        ctx.beginPath();
        ctx.arc(s.x + Math.cos(a) * 20, s.y + Math.sin(a) * 20, 5, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(s.x - 14, s.y - 3, 28, 6);
      ctx.fillRect(s.x - 3, s.y - 14, 6, 28);
      glow(ctx, s.x, s.y - 8, 34 * flick, 'rgba(255,150,50,0.55)', 0.8);
      ctx.fillStyle = '#ff9d2e';
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - 26 * flick);
      ctx.quadraticCurveTo(s.x + 12, s.y - 6, s.x, s.y + 4);
      ctx.quadraticCurveTo(s.x - 12, s.y - 6, s.x, s.y - 26 * flick);
      ctx.fill();
      ctx.fillStyle = '#ffe08a';
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - 14 * flick);
      ctx.quadraticCurveTo(s.x + 6, s.y - 2, s.x, s.y + 4);
      ctx.quadraticCurveTo(s.x - 6, s.y - 2, s.x, s.y - 14 * flick);
      ctx.fill();
    } else if (s.type === 'wall') {
      ctx.fillStyle = '#7a5a34';
      ctx.fillRect(s.x - 40, s.y - 14, 80, 28);
      ctx.fillStyle = '#8f6c3e';
      for (let i = -2; i <= 2; i++) {
        ctx.fillRect(s.x + i * 16 - 3, s.y - 18, 6, 36);
      }
      ctx.fillStyle = '#5d4126';
      ctx.fillRect(s.x - 40, s.y - 16, 80, 4);
    } else if (s.type === 'spike') {
      ctx.fillStyle = '#5d4126';
      ctx.fillRect(s.x - 20, s.y - 12, 40, 24);
      ctx.fillStyle = '#cfd6db';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(s.x + i * 13 - 5, s.y + 10);
        ctx.lineTo(s.x + i * 13, s.y - 14);
        ctx.lineTo(s.x + i * 13 + 5, s.y + 10);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      // Torch.
      ctx.fillStyle = '#5d4126';
      ctx.fillRect(s.x - 3, s.y - 4, 6, 22);
      glow(ctx, s.x, s.y - 12, 18 * flick, 'rgba(255,150,50,0.6)', 0.85);
      ctx.fillStyle = '#ff9d2e';
      ctx.beginPath();
      ctx.arc(s.x, s.y - 12, 6 * flick, 0, TAU);
      ctx.fill();
    }
    if (s.hp < s.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(s.x - 18, s.y - 34, 36, 5);
      ctx.fillStyle = '#7ee081';
      ctx.fillRect(s.x - 18, s.y - 34, 36 * (s.hp / s.maxHp), 5);
    }
  }

  function drawFoe(w, f) {
    const def = CFG.FOE[f.kind];
    const flash = f.flash > 0;
    if (f.kind === 'wolf') {
      ctx.fillStyle = flash ? '#ffffff' : '#8d97a3';
      ctx.beginPath();
      ctx.ellipse(f.x, f.y, 20, 12, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(f.x + 16, f.y - 4, 9, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(f.x + 12, f.y - 12);
      ctx.lineTo(f.x + 15, f.y - 20);
      ctx.lineTo(f.x + 19, f.y - 11);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(f.x + 19, f.y - 6, 2, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = flash ? '#ffffff' : '#8d97a3';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(f.x - 18, f.y);
      ctx.lineTo(f.x - 28, f.y - 8);
      ctx.stroke();
    } else if (f.kind === 'bat') {
      const flap = Math.sin(tGlobal * 14 + f.weave) * 0.6;
      ctx.fillStyle = flash ? '#ffffff' : '#5a4a72';
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.quadraticCurveTo(f.x - 22, f.y - 14 - flap * 14, f.x - 30, f.y + 4);
      ctx.quadraticCurveTo(f.x - 12, f.y + 6, f.x, f.y);
      ctx.quadraticCurveTo(f.x + 12, f.y + 6, f.x + 30, f.y + 4);
      ctx.quadraticCurveTo(f.x + 22, f.y - 14 - flap * 14, f.x, f.y);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(f.x, f.y, 8, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ff5d5d';
      ctx.beginPath();
      ctx.arc(f.x - 3, f.y - 2, 1.8, 0, TAU);
      ctx.arc(f.x + 3, f.y - 2, 1.8, 0, TAU);
      ctx.fill();
    } else if (f.kind === 'crag') {
      ctx.fillStyle = flash ? '#ffffff' : '#6e6258';
      ctx.beginPath();
      ctx.arc(f.x, f.y, 24, 0, TAU);
      ctx.fill();
      ctx.fillStyle = flash ? '#ffffff' : '#8a7d6f';
      ctx.beginPath();
      ctx.arc(f.x - 8, f.y - 8, 10, 0, TAU);
      ctx.arc(f.x + 10, f.y - 6, 9, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(f.x - 6, f.y - 2, 2.4, 0, TAU);
      ctx.arc(f.x + 6, f.y - 2, 2.4, 0, TAU);
      ctx.fill();
    } else {
      // The Ember Wraith: a tall wisp of cinder and smoke.
      const bob = Math.sin(tGlobal * 2) * 4;
      ctx.fillStyle = flash ? '#ffffff' : 'rgba(40,16,48,0.92)';
      ctx.beginPath();
      ctx.moveTo(f.x, f.y - 52 + bob);
      ctx.quadraticCurveTo(f.x + 26, f.y - 10, f.x + 14, f.y + 22 + bob);
      ctx.quadraticCurveTo(f.x, f.y + 30 + bob, f.x - 14, f.y + 22 + bob);
      ctx.quadraticCurveTo(f.x - 26, f.y - 10, f.x, f.y - 52 + bob);
      ctx.fill();
      glow(ctx, f.x, f.y - 14 + bob, 40, 'rgba(255,90,40,0.35)', 0.9);
      ctx.fillStyle = '#ffcf5e';
      ctx.beginPath();
      ctx.arc(f.x - 8, f.y - 22 + bob, 4, 0, TAU);
      ctx.arc(f.x + 8, f.y - 22 + bob, 4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ff5a2e';
      ctx.beginPath();
      ctx.arc(f.x, f.y - 8 + bob, 5, 0, TAU);
      ctx.fill();
    }
    // Health bar over anything hurt.
    if (f.hp < f.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(f.x - 18, f.y - f.r - 14, 36, 5);
      ctx.fillStyle = f.kind === 'wraith' ? '#ff5a2e' : '#ff6b5e';
      ctx.fillRect(f.x - 18, f.y - f.r - 14, 36 * (f.hp / f.maxHp), 5);
    }
    // A faint warm rim on foes standing inside firelight, so night
    // fights stay readable.
    if (w.phase === 'night') {
      let nearest = null;
      let nd = Infinity;
      for (const s of w.structs) {
        const def2 = CFG.BUILD[s.type];
        if (!def2.light) continue;
        const d = Math.hypot(f.x - s.x, f.y - s.y);
        if (d < def2.light && d < nd) {
          nd = d;
          nearest = s;
        }
      }
      if (nearest) {
        const a = Math.atan2(nearest.y - f.y, nearest.x - f.x);
        ctx.strokeStyle = `rgba(255,170,80,${CFG.RIM_LIGHT * (1 - nd / 300)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r + 2, a - 0.9, a + 0.9);
        ctx.stroke();
      }
    }
  }

  function drawPlayer(w) {
    const p = w.player;
    const bob = p.moving ? Math.sin(tGlobal * 10) * 2 : 0;
    ctx.save();
    ctx.translate(p.x, p.y + bob * 0.3);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 14, 5, 0, 0, TAU);
    ctx.fill();
    // Cloak, hood, face.
    ctx.fillStyle = p.hurtT > 0 ? '#c25a4a' : '#7a5c38';
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, TAU);
    ctx.fill();
    ctx.fillStyle = p.hurtT > 0 ? '#a84a3c' : '#5d4126';
    ctx.beginPath();
    ctx.arc(Math.cos(p.face) * 4, Math.sin(p.face) * 4 - 4, 10, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f2d5a0';
    ctx.beginPath();
    ctx.arc(Math.cos(p.face) * 6, Math.sin(p.face) * 6 - 4, 5, 0, TAU);
    ctx.fill();
    // The axe, swung on an arc while the swing animation runs.
    const swingA = p.swingAnim > 0 ? (0.28 - p.swingAnim) / 0.28 : 0;
    const axeA = p.face + (p.swingAnim > 0 ? -1.1 + swingA * 2.2 : 0.5);
    ctx.save();
    ctx.rotate(axeA);
    ctx.strokeStyle = '#6b4a26';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(30, 0);
    ctx.stroke();
    ctx.fillStyle = '#cfd6db';
    ctx.beginPath();
    ctx.moveTo(30, -8);
    ctx.lineTo(40, 0);
    ctx.lineTo(30, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  function drawFloaters(w, cam) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px Georgia, serif';
    for (const f of w.floaters) {
      const a = 1 - f.t / f.life;
      ctx.globalAlpha = a;
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x - cam.x, f.y - cam.y - f.t * 34);
    }
    ctx.globalAlpha = 1;
  }

  function drawLightmap(w, cam, vw, vh) {
    const night = w.phase === 'night';
    if (!night) return;
    light.width = vw;
    light.height = vh;
    lctx.clearRect(0, 0, vw, vh);
    lctx.fillStyle = `rgba(6,8,20,${CFG.NIGHT_DARK})`;
    lctx.fillRect(0, 0, vw, vh);
    lctx.globalCompositeOperation = 'destination-out';
    const punch = (x, y, r, a) => {
      const g = lctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${a})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(x, y, r, 0, TAU);
      lctx.fill();
    };
    // The keeper carries a little light of their own.
    punch(w.player.x - cam.x, w.player.y - cam.y, 150, 0.85);
    for (const s of w.structs) {
      const def = CFG.BUILD[s.type];
      if (!def.light) continue;
      const fl = 0.9 + Math.sin(tGlobal * 7 + s.flick) * 0.1;
      punch(s.x - cam.x, s.y - cam.y, def.light * fl, 0.95);
    }
    // The boss slam telegraph glows through the dark.
    if (w.slam) {
      punch(w.slam.x - cam.x, w.slam.y - cam.y, CFG.WRAITH_SLAM_R, 0.5);
    }
    lctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(light, 0, 0);
  }

  function bar(x, y, wpx, h, frac, color, label) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 1, y - 1, wpx + 2, h + 2);
    ctx.fillStyle = '#2a2118';
    ctx.fillRect(x, y, wpx, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, wpx * clamp(frac, 0, 1), h);
    ctx.fillStyle = '#fff8e6';
    ctx.font = 'bold 12px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 6, y + h - 4);
  }

  function drawHud(w, vw, vh, view) {
    const p = w.player;
    // Top-left: vitals.
    ctx.fillStyle = 'rgba(20,14,8,0.72)';
    ctx.fillRect(10, 10, 250, 108);
    ctx.strokeStyle = '#8a6d3b';
    ctx.lineWidth = 1;
    ctx.strokeRect(10, 10, 250, 108);
    bar(20, 20, 230, 16, p.hp / CFG.PLAYER_HP_MAX, '#c0392b', `Health ${Math.ceil(p.hp)}`);
    bar(20, 44, 230, 16, p.hunger / CFG.HUNGER_MAX, '#d98a2b', `Hunger ${Math.ceil(p.hunger)}`);
    bar(20, 68, 230, 16, p.warmth / CFG.WARMTH_MAX, '#e8a13c', `Warmth ${Math.ceil(p.warmth)}`);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 14px Georgia, serif';
    ctx.textAlign = 'left';
    const clock = w.phase === 'day' ? '☀ Day' : '☾ Night';
    ctx.fillText(`${clock} ${w.day} / 7`, 20, 108);
    // Top-right: inventory.
    ctx.fillStyle = 'rgba(20,14,8,0.72)';
    ctx.fillRect(vw - 250, 10, 240, 84);
    ctx.strokeStyle = '#8a6d3b';
    ctx.strokeRect(vw - 250, 10, 240, 84);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText(`🪵 ${p.wood}   🪨 ${p.stone}   🫐 ${p.berries}   🍖 ${p.roast}`, vw - 238, 32);
    ctx.fillStyle = '#d8c9a3';
    ctx.font = '13px Georgia, serif';
    ctx.fillText(`Score ${w.score}   Kills ${w.kills}`, vw - 238, 56);
    ctx.fillText(`Q berry · F roast · C cook at fire`, vw - 238, 78);
    // Bottom: build menu.
    ctx.fillStyle = 'rgba(20,14,8,0.72)';
    ctx.fillRect(10, vh - 58, 560, 48);
    ctx.strokeStyle = '#8a6d3b';
    ctx.strokeRect(10, vh - 58, 560, 48);
    ctx.font = '13px Georgia, serif';
    ctx.textAlign = 'left';
    CFG.BUILD_ORDER.forEach((type, i) => {
      const def = CFG.BUILD[type];
      const x = 22 + i * 138;
      const afford = p.wood >= def.wood && p.stone >= def.stone;
      const sel = view.selected === type;
      if (sel) {
        ctx.fillStyle = 'rgba(255,180,80,0.3)';
        ctx.fillRect(x - 8, vh - 50, 130, 32);
      }
      ctx.fillStyle = afford ? '#ffe9a8' : '#8a7a5a';
      ctx.fillText(`${i + 1} ${def.name} (${buildCostText(type)})`, x, vh - 28);
    });
    // Boss bar.
    if (w.boss && !w.boss.dead) {
      const bw = 420;
      const bx = (vw - bw) / 2;
      const by = 16;
      ctx.fillStyle = 'rgba(20,8,8,0.8)';
      ctx.fillRect(bx - 2, by - 2, bw + 4, 22);
      ctx.fillStyle = '#3a0d0d';
      ctx.fillRect(bx, by, bw, 18);
      ctx.fillStyle = '#ff5a2e';
      ctx.fillRect(bx, by, bw * clamp(w.boss.hp / w.boss.maxHp, 0, 1), 18);
      ctx.fillStyle = '#ffe9a8';
      ctx.font = 'bold 13px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(`EMBER WRAITH  ${Math.ceil(w.boss.hp)} / ${w.boss.maxHp}`, vw / 2, by + 14);
      ctx.textAlign = 'left';
    }
  }

  function buildCostText(type) {
    const c = CFG.BUILD[type];
    const bits = [];
    if (c.wood) bits.push(`${c.wood}🪵`);
    if (c.stone) bits.push(`${c.stone}🪨`);
    return bits.join('+');
  }

  function drawGhost(w, view, cam) {
    if (!view.selected || !view.mouseWorld) return;
    const def = CFG.BUILD[view.selected];
    const { x, y } = view.mouseWorld;
    const afford = w.player.wood >= def.wood && w.player.stone >= def.stone;
    const near = Math.hypot(x - w.player.x, y - w.player.y) <= CFG.BUILD_RANGE + 60;
    const ok = afford && near;
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = ok ? '#7ee081' : '#ff6b5e';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(x - cam.x, y - cam.y, view.selected === 'wall' ? 40 : 22, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    ctx.fillStyle = ok ? '#7ee081' : '#ff6b5e';
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      ok ? def.name : afford ? 'Too far — build near the keeper' : `Need ${buildCostText(view.selected)}`,
      x - cam.x,
      y - cam.y - 30,
    );
    ctx.textAlign = 'left';
  }

  function drawOverlay(w, vw, vh, view) {
    ctx.textAlign = 'center';
    if (view.screen === 'title') {
      ctx.fillStyle = 'rgba(10,8,4,0.62)';
      ctx.fillRect(0, 0, vw, vh);
      ctx.fillStyle = '#ffb347';
      ctx.font = 'bold 64px Georgia, serif';
      ctx.fillText('EMBERKEEP', vw / 2, vh / 2 - 90);
      ctx.fillStyle = '#ffe9a8';
      ctx.font = 'italic 22px Georgia, serif';
      ctx.fillText('Chop, craft and hold the fire through seven nights.', vw / 2, vh / 2 - 48);
      ctx.fillStyle = '#f2e3c0';
      ctx.font = '17px Georgia, serif';
      ctx.fillText('WASD move · Click / Space swing the axe · 1–4 build · Q berry · F roast · C cook', vw / 2, vh / 2 + 6);
      ctx.fillText('Gather by day. At night the cold and the dark come hunting.', vw / 2, vh / 2 + 34);
      ctx.fillStyle = '#ffb347';
      ctx.font = 'bold 22px Georgia, serif';
      ctx.fillText('Press Space or click to begin', vw / 2, vh / 2 + 92);
      if (view.best > 0) {
        ctx.fillStyle = '#d8c9a3';
        ctx.font = '15px Georgia, serif';
        ctx.fillText(`Best score: ${view.best}`, vw / 2, vh / 2 + 124);
      }
    } else if (view.screen === 'paused') {
      ctx.fillStyle = 'rgba(10,8,4,0.6)';
      ctx.fillRect(0, 0, vw, vh);
      ctx.fillStyle = '#ffe9a8';
      ctx.font = 'bold 44px Georgia, serif';
      ctx.fillText('Paused', vw / 2, vh / 2 - 10);
      ctx.font = '17px Georgia, serif';
      ctx.fillText('Press P to keep playing', vw / 2, vh / 2 + 26);
    } else if (view.screen === 'over' || view.screen === 'win') {
      ctx.fillStyle = 'rgba(10,8,4,0.72)';
      ctx.fillRect(0, 0, vw, vh);
      const win = view.screen === 'win';
      ctx.fillStyle = win ? '#ffd34d' : '#ff6b5e';
      ctx.font = 'bold 52px Georgia, serif';
      ctx.fillText(win ? 'DAWN OF DAY 8 — YOU SURVIVED' : 'THE FIRE WENT OUT', vw / 2, vh / 2 - 70);
      ctx.fillStyle = '#ffe9a8';
      ctx.font = '20px Georgia, serif';
      ctx.fillText(
        win ? 'Seven nights held. Emberkeep stands.' : `You fell on ${w.phase === 'day' ? 'day' : 'night'} ${w.day}.`,
        vw / 2,
        vh / 2 - 28,
      );
      ctx.fillStyle = '#f2e3c0';
      ctx.font = '17px Georgia, serif';
      ctx.fillText(`Score ${w.score}  ·  Best ${view.best}  ·  Nights ${w.day - 1}  ·  Kills ${w.kills}`, vw / 2, vh / 2 + 8);
      ctx.fillStyle = '#ffb347';
      ctx.font = 'bold 19px Georgia, serif';
      ctx.fillText('Press Space to play again', vw / 2, vh / 2 + 52);
    }
    ctx.textAlign = 'left';
  }

  // One frame. `view` carries the screen state and the build selection.
  function render(w, view, dt) {
    tGlobal += dt;
    const vw = canvas.width;
    const vh = canvas.height;
    const cam = cameraFor(w, vw, vh);
    // Embers drift up from every lit fire.
    for (const s of w.structs) {
      if ((s.type === 'campfire' || s.type === 'torch') && Math.random() < 0.25) {
        spawnEmbers(s.x, s.y - 10, 1);
      }
    }
    // Spark bursts queued by the world.
    for (const ev of w.events) {
      if (ev === 'hit') spawnSparks(w.player.x + Math.cos(w.player.face) * 40, w.player.y + Math.sin(w.player.face) * 40, 8);
      if (ev === 'chop') spawnSparks(w.player.x + Math.cos(w.player.face) * 40, w.player.y + Math.sin(w.player.face) * 40, 5, '#e8b25a');
      if (ev === 'fell') spawnSparks(w.player.x, w.player.y - 20, 12, '#e8b25a');
    }
    for (const pt of parts) {
      pt.t += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy -= 6 * dt;
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      if (parts[i].t >= parts[i].life) parts.splice(i, 1);
    }

    ctx.save();
    drawGround(w, cam, vw, vh);
    ctx.translate(-cam.x, -cam.y);
    // Boss slam telegraph, under everything.
    if (w.slam) {
      const pulse = 0.25 + 0.2 * Math.sin(tGlobal * 12);
      ctx.fillStyle = `rgba(255,60,30,${pulse})`;
      ctx.beginPath();
      ctx.arc(w.slam.x, w.slam.y, CFG.WRAITH_SLAM_R, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,120,60,0.9)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    for (const n of w.nodes) drawNode(w, n);
    for (const s of w.structs) drawStruct(w, s);
    for (const f of w.foes) drawFoe(w, f);
    drawPlayer(w);
    for (const pt of parts) {
      ctx.globalAlpha = 1 - pt.t / pt.life;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawFloaters(w, cam);
    ctx.restore();

    drawLightmap(w, cam, vw, vh);
    if (view.screen === 'play' || view.screen === 'paused' || view.screen === 'over' || view.screen === 'win') {
      drawGhost(w, view, cam);
      drawHud(w, vw, vh, view);
    }
    if (view.screen !== 'play') drawOverlay(w, vw, vh, view);
  }

  return { render, screenToWorld, cameraFor };
}
