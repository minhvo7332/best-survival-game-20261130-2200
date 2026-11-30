// Drawing only: the world's state and the current screen in, pixels out.
// A camera follows the player across a 2400x1600 clearing; day fades into a
// night lit only by campfires and torches (a lightmap punched with radial
// holes), so the fire really is what keeps the dark back. Flat canvas shapes,
// no images, no network.
// v2: enemies standing inside a fire's light get a faint warm rim on the side
// facing the fire, so wolves still read at night.
import { BUILDINGS, ENEMIES, FONT, NODES, PALETTE, RIM_LIGHT, VIEW, WORLD } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const TAU = Math.PI * 2;

function lerp(a, b, t) { return a + (b - a) * t; }
function mixColor(c1, c2, t) {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t)),
  ];
}
function rgb(c, a) { return a === undefined ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a})`; }

const GRASS_DAY = [93, 138, 72];
const GRASS_DUSK = [112, 98, 58];
const GRASS_NIGHT = [29, 47, 34];
const DIRT = [122, 92, 56];
const WATER_DAY = [63, 127, 168];
const WATER_NIGHT = [24, 52, 74];

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const light = document.createElement('canvas');
  const lctx = light.getContext('2d');
  const cam = { x: WORLD.w / 2, y: WORLD.h / 2 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const w = Math.round(window.innerWidth * ratio);
    const h = Math.round(window.innerHeight * ratio);
    canvas.width = w;
    canvas.height = h;
    light.width = w;
    light.height = h;
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || ''} ${size}px ${FONT}`);
    ctx.font = fonts.get(key);
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function scale() {
    return Math.min(canvas.width / VIEW.w, canvas.height / VIEW.h);
  }

  // Screen (CSS px) -> world coordinates, for the mouse.
  function toWorld(sx, sy) {
    // Canvas is stretched to the window; compute via bounding rect.
    const rect = canvas.getBoundingClientRect();
    const kx = VIEW.w / rect.width;
    const ky = VIEW.h / rect.height;
    const vx = sx * kx;
    const vy = sy * ky;
    return { x: cam.x - VIEW.w / 2 + vx, y: cam.y - VIEW.h / 2 + vy };
  }

  function viewTransform() {
    const s = scale();
    const vx = (canvas.width - VIEW.w * s) / 2;
    const vy = (canvas.height - VIEW.h * s) / 2;
    ctx.setTransform(s, 0, 0, s, vx - (cam.x - VIEW.w / 2) * s, vy - (cam.y - VIEW.h / 2) * s);
  }

  function drawGround(state, dark) {
    const grass = mixColor(mixColor(GRASS_DAY, GRASS_DUSK, Math.min(1, dark * 1.4)), GRASS_NIGHT, Math.max(0, dark - 0.4) / 0.6);
    ctx.fillStyle = rgb(grass);
    ctx.fillRect(cam.x - VIEW.w / 2 - 40, cam.y - VIEW.h / 2 - 40, VIEW.w + 80, VIEW.h + 80);
    // A dirt clearing around the start camp, worn by feet.
    ctx.fillStyle = rgb(mixColor(DIRT, [38, 30, 22], dark * 0.7));
    ctx.beginPath();
    ctx.ellipse(WORLD.w / 2, WORLD.h / 2, 260, 190, 0, 0, TAU);
    ctx.fill();
    // The pond.
    const water = mixColor(WATER_DAY, WATER_NIGHT, dark);
    ctx.fillStyle = rgb(water);
    ctx.beginPath();
    ctx.ellipse(state.pond.x, state.pond.y, state.pond.rx, state.pond.ry, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = rgb(mixColor([140, 190, 220], [40, 70, 95], dark));
    ctx.lineWidth = 3;
    ctx.stroke();
    // Decor: tufts, flowers, pebbles.
    for (const d of state.decor) {
      if (Math.abs(d.x - cam.x) > VIEW.w / 2 + 30 || Math.abs(d.y - cam.y) > VIEW.h / 2 + 30) continue;
      if (d.kind === 'tuft') {
        ctx.strokeStyle = rgb(mixColor([74, 110, 56], [24, 38, 28], dark));
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(d.x - 4 * d.s, d.y);
        ctx.lineTo(d.x - 6 * d.s, d.y - 9 * d.s);
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x, d.y - 11 * d.s);
        ctx.moveTo(d.x + 4 * d.s, d.y);
        ctx.lineTo(d.x + 6 * d.s, d.y - 8 * d.s);
        ctx.stroke();
      } else if (d.kind === 'flower') {
        const cols = ['#e8a0b4', '#f2d06b', '#c9a0e8'];
        ctx.fillStyle = cols[Math.floor(d.hue * 3) % 3];
        ctx.beginPath();
        ctx.arc(d.x, d.y - 4 * d.s, 3.5 * d.s, 0, TAU);
        ctx.fill();
      } else {
        ctx.fillStyle = rgb(mixColor([150, 148, 138], [52, 52, 50], dark));
        ctx.beginPath();
        ctx.arc(d.x, d.y, 3 * d.s, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawNode(n, dark, time) {
    const def = NODES[n.kind];
    if (n.hp <= 0) {
      if (n.kind === 'bush') {
        // A picked bush: bare twigs until it regrows.
        ctx.strokeStyle = rgb(mixColor([90, 70, 40], [30, 24, 18], dark));
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(n.x - 8, n.y + 6); ctx.lineTo(n.x - 4, n.y - 8);
        ctx.moveTo(n.x + 6, n.y + 6); ctx.lineTo(n.x + 2, n.y - 10);
        ctx.stroke();
      } else {
        // A felled stump or a broken rock.
        ctx.fillStyle = rgb(mixColor([110, 80, 45], [36, 28, 20], dark));
        ctx.beginPath();
        ctx.arc(n.x, n.y + 6, 12, 0, TAU);
        ctx.fill();
      }
      return;
    }
    const shake = n.hp < def.hp ? Math.sin(time * 30) * 1.5 : 0;
    if (n.kind === 'pine') {
      ctx.fillStyle = rgb(mixColor([96, 62, 32], [32, 22, 14], dark));
      ctx.fillRect(n.x - 5, n.y - 2, 10, 18);
      const greens = [[46, 96, 52], [58, 118, 60], [38, 82, 46]];
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = rgb(mixColor(greens[i], [18, 30, 20], dark));
        const w = 46 - i * 11;
        const y = n.y - 6 - i * 20;
        ctx.beginPath();
        ctx.moveTo(n.x - w / 2 + shake, y);
        ctx.lineTo(n.x + shake, y - 30);
        ctx.lineTo(n.x + w / 2 + shake, y);
        ctx.closePath();
        ctx.fill();
      }
    } else if (n.kind === 'boulder') {
      ctx.fillStyle = rgb(mixColor([150, 155, 163], [52, 54, 58], dark));
      ctx.beginPath();
      ctx.ellipse(n.x + shake, n.y, 26, 20, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = rgb(mixColor([120, 124, 132], [42, 44, 48], dark));
      ctx.beginPath();
      ctx.ellipse(n.x - 8 + shake, n.y - 6, 12, 8, -0.4, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = rgb(mixColor([52, 96, 44], [20, 34, 20], dark));
      ctx.beginPath();
      ctx.arc(n.x + shake, n.y, 18, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#c94f6d';
      const berries = [[-8, -4], [6, -8], [0, 4], [9, 3], [-3, -10]];
      for (const [bx, by] of berries) {
        ctx.beginPath();
        ctx.arc(n.x + bx + shake, n.y + by, 3.4, 0, TAU);
        ctx.fill();
      }
    }
    // Hits left, as small notches under the node.
    if (n.hp < def.hp) {
      ctx.fillStyle = '#ffd76a';
      for (let i = 0; i < n.hp; i++) {
        ctx.beginPath();
        ctx.arc(n.x - 10 + i * 10, n.y + 26, 3, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawBuilding(b, state, dark) {
    const flick = Math.sin(state.fireT * 9 + b.flicker) * 0.5 + 0.5;
    if (b.kind === 'campfire') {
      ctx.fillStyle = rgb(mixColor([120, 118, 110], [44, 44, 42], dark));
      ctx.beginPath();
      ctx.arc(b.x, b.y + 4, 20, 0, TAU);
      ctx.fill();
      ctx.fillStyle = rgb(mixColor([90, 86, 80], [34, 34, 32], dark));
      ctx.beginPath();
      ctx.arc(b.x, b.y + 2, 13, 0, TAU);
      ctx.fill();
      // Logs crossed under the flame.
      ctx.strokeStyle = rgb(mixColor([96, 62, 32], [32, 22, 14], dark));
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(b.x - 14, b.y + 8); ctx.lineTo(b.x + 14, b.y - 2);
      ctx.moveTo(b.x + 14, b.y + 8); ctx.lineTo(b.x - 14, b.y - 2);
      ctx.stroke();
      // Flame: three licks, flickering.
      const flames = [[0, 16, '#ffdd55'], [-5, 11, '#ff9a2a'], [5, 12, '#ff7a2a']];
      for (const [dx, h, col] of flames) {
        const hh = h * (0.85 + flick * 0.35);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(b.x + dx - 6, b.y);
        ctx.quadraticCurveTo(b.x + dx - 3, b.y - hh, b.x + dx, b.y - hh - 6);
        ctx.quadraticCurveTo(b.x + dx + 3, b.y - hh, b.x + dx + 6, b.y);
        ctx.closePath();
        ctx.fill();
      }
    } else if (b.kind === 'wall') {
      ctx.fillStyle = rgb(mixColor([139, 94, 52], [48, 34, 20], dark));
      ctx.fillRect(b.x - 26, b.y - 12, 52, 24);
      ctx.strokeStyle = rgb(mixColor([96, 62, 32], [32, 22, 14], dark));
      ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(b.x + i * 17, b.y - 12);
        ctx.lineTo(b.x + i * 17, b.y + 12);
        ctx.stroke();
      }
      ctx.fillStyle = rgb(mixColor([110, 74, 40], [38, 26, 16], dark));
      ctx.beginPath();
      ctx.moveTo(b.x - 26, b.y - 12);
      ctx.lineTo(b.x - 20, b.y - 22);
      ctx.lineTo(b.x - 14, b.y - 12);
      ctx.moveTo(b.x + 8, b.y - 12);
      ctx.lineTo(b.x + 14, b.y - 22);
      ctx.lineTo(b.x + 20, b.y - 12);
      ctx.fill();
    } else if (b.kind === 'spikes') {
      ctx.fillStyle = rgb(mixColor([120, 100, 70], [42, 36, 26], dark));
      ctx.fillRect(b.x - 24, b.y - 24, 48, 48);
      ctx.fillStyle = '#d8d3c8';
      for (const [sx, sy] of [[-14, -12], [0, -14], [14, -10], [-12, 6], [2, 8], [14, 6], [-4, -2]]) {
        ctx.beginPath();
        ctx.moveTo(b.x + sx - 5, b.y + sy + 6);
        ctx.lineTo(b.x + sx, b.y + sy - 10);
        ctx.lineTo(b.x + sx + 5, b.y + sy + 6);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      // Torch: a post with a burning head.
      ctx.fillStyle = rgb(mixColor([96, 62, 32], [32, 22, 14], dark));
      ctx.fillRect(b.x - 3, b.y - 4, 6, 22);
      ctx.fillStyle = '#ff9a2a';
      ctx.beginPath();
      ctx.arc(b.x, b.y - 8, 6 + flick * 2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffdd55';
      ctx.beginPath();
      ctx.arc(b.x, b.y - 8, 3 + flick, 0, TAU);
      ctx.fill();
    }
    // Damage shows as cracks: a building under half health darkens.
    if (b.hp < b.maxHp * 0.5) {
      ctx.strokeStyle = 'rgba(20,12,6,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.x - 10, b.y - 8);
      ctx.lineTo(b.x, b.y + 2);
      ctx.lineTo(b.x + 8, b.y - 6);
      ctx.stroke();
    }
  }

  // v2: the nearest fire whose light reaches (x, y), and how strong the rim
  // is there (1 at the fire, 0 at the edge of its light). Null in daylight
  // or outside every light — the rim only matters in the dark.
  function rimLight(x, y, state, dark) {
    if (dark <= 0.05) return null;
    let best = null;
    let bestStrength = 0;
    for (const b of state.buildings) {
      const def = BUILDINGS[b.kind];
      if (def.light <= 0) continue;
      const d = Math.hypot(x - b.x, y - b.y);
      if (d >= def.light) continue;
      const strength = 1 - d / def.light;
      if (strength > bestStrength) { bestStrength = strength; best = b; }
    }
    if (!best) return null;
    return { angle: Math.atan2(y - best.y, x - best.x), strength: bestStrength };
  }

  function drawEnemy(e, state, dark) {
    const def = ENEMIES[e.kind];
    // Enemies keep a little more of their colour at night than the ground
    // does, so the threat still reads in the dark.
    const nightDark = dark * 0.55;
    const bob = e.kind === 'bat' ? Math.sin(state.elapsed * 6 + e.wobble) * 6 : 0;
    const x = e.x;
    const y = e.y + bob;
    if (e.kind === 'wolf') {
      ctx.fillStyle = rgb(mixColor([107, 114, 128], [40, 42, 48], nightDark));
      ctx.beginPath();
      ctx.ellipse(x, y, 20, 12, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x + 16, y - 8, 9, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x + 10, y - 14); ctx.lineTo(x + 12, y - 22); ctx.lineTo(x + 16, y - 14);
      ctx.moveTo(x + 18, y - 14); ctx.lineTo(x + 20, y - 22); ctx.lineTo(x + 24, y - 14);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x - 18, y - 2); ctx.lineTo(x - 28, y - 8); ctx.lineTo(x - 26, y + 2);
      ctx.fill();
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath(); ctx.arc(x + 19, y - 9, 2.2, 0, TAU); ctx.fill();
    } else if (e.kind === 'bat') {
      const flap = Math.sin(state.elapsed * 14 + e.wobble) * 0.5;
      ctx.fillStyle = rgb(mixColor([124, 92, 214], [48, 36, 84], nightDark));
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x - 22, y - 14 - flap * 14, x - 30, y + 2);
      ctx.quadraticCurveTo(x - 14, y + 4, x, y + 4);
      ctx.quadraticCurveTo(x + 14, y + 4, x + 30, y + 2);
      ctx.quadraticCurveTo(x + 22, y - 14 - flap * 14, x, y);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ff5a5a';
      ctx.beginPath(); ctx.arc(x - 3, y - 2, 1.8, 0, TAU); ctx.arc(x + 3, y - 2, 1.8, 0, TAU); ctx.fill();
    } else if (e.kind === 'crag') {
      ctx.fillStyle = rgb(mixColor([138, 109, 75], [50, 40, 28], nightDark));
      ctx.beginPath();
      ctx.ellipse(x, y, 26, 22, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = rgb(mixColor([110, 86, 58], [40, 32, 22], nightDark));
      ctx.beginPath();
      ctx.arc(x - 12, y - 16, 9, 0, TAU);
      ctx.arc(x + 12, y - 16, 9, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffb347';
      ctx.beginPath(); ctx.arc(x - 8, y - 4, 3, 0, TAU); ctx.arc(x + 8, y - 4, 3, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgb(mixColor([90, 70, 46], [34, 26, 18], nightDark));
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - 14, y + 6); ctx.lineTo(x + 14, y + 6);
      ctx.stroke();
    } else {
      // The Ember Wraith: a burning crowned figure, bigger than the rest.
      const pulse = 1 + Math.sin(state.elapsed * 4) * 0.06;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = 'rgba(226,88,62,0.25)';
      ctx.beginPath(); ctx.arc(0, 0, 48, 0, TAU); ctx.fill();
      ctx.fillStyle = rgb(mixColor([226, 88, 62], [90, 30, 20], nightDark));
      ctx.beginPath();
      ctx.moveTo(-22, 20);
      ctx.quadraticCurveTo(-26, -18, 0, -30);
      ctx.quadraticCurveTo(26, -18, 22, 20);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#2a0f08';
      ctx.beginPath(); ctx.arc(-8, -8, 4, 0, TAU); ctx.arc(8, -8, 4, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath(); ctx.arc(-8, -8, 1.8, 0, TAU); ctx.arc(8, -8, 1.8, 0, TAU); ctx.fill();
      // Crown of embers.
      ctx.fillStyle = '#ffdd55';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 12 - 5, -26);
        ctx.lineTo(i * 12, -38);
        ctx.lineTo(i * 12 + 5, -26);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    // v2 rim light: a warm arc on the side facing the nearest fire, so an
    // enemy closing through the firelight is outlined instead of a dark blob.
    const rim = rimLight(x, y, state, dark);
    if (rim) {
      const [r, g, b] = RIM_LIGHT.color;
      ctx.strokeStyle = `rgba(${r},${g},${b},${(RIM_LIGHT.alpha * rim.strength).toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, def.radius + 3, rim.angle - 1.1, rim.angle + 1.1);
      ctx.stroke();
    }
    // Health bar over anything hurt.
    if (e.hp < e.maxHp) {
      const w = def.radius * 2;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x - w / 2, y - def.radius - 14, w, 6);
      ctx.fillStyle = e.kind === 'wraith' ? '#ff5a2a' : '#e2583e';
      ctx.fillRect(x - w / 2, y - def.radius - 14, w * (e.hp / e.maxHp), 6);
    }
    // The wraith's slam telegraph.
    if (e.kind === 'wraith' && e.slamT > 0) {
      ctx.strokeStyle = `rgba(255,90,42,${0.5 + 0.5 * Math.sin(state.elapsed * 16)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(e.slamX, e.slamY, 110, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,90,42,0.15)';
      ctx.beginPath();
      ctx.arc(e.slamX, e.slamY, 110, 0, TAU);
      ctx.fill();
    }
  }

  function drawPlayer(p, state, dark) {
    const blink = p.invuln > 0 && Math.floor(p.invuln * 12) % 2 === 0;
    if (blink) return;
    const x = p.x;
    const y = p.y;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(x, y + 14, 16, 6, 0, 0, TAU);
    ctx.fill();
    // Cloak body.
    ctx.fillStyle = rgb(mixColor([74, 122, 74], [28, 46, 30], dark));
    ctx.beginPath();
    ctx.moveTo(x - 13, y + 12);
    ctx.quadraticCurveTo(x - 15, y - 8, x, y - 14);
    ctx.quadraticCurveTo(x + 15, y - 8, x + 13, y + 12);
    ctx.closePath();
    ctx.fill();
    // Hood and face.
    ctx.fillStyle = rgb(mixColor([58, 96, 58], [22, 36, 24], dark));
    ctx.beginPath();
    ctx.arc(x, y - 12, 10, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f3d9a4';
    ctx.beginPath();
    ctx.arc(x, y - 11, 6.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#2a2018';
    ctx.beginPath(); ctx.arc(x - 2.5, y - 12, 1.2, 0, TAU); ctx.arc(x + 2.5, y - 12, 1.2, 0, TAU); ctx.fill();
    // The axe, swung on the facing angle.
    const swingA = p.swing > 0 ? p.face + (0.22 - p.swing) * 9 : p.face;
    const ax = x + Math.cos(swingA) * 18;
    const ay = y + Math.sin(swingA) * 18 - 4;
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y - 2);
    ctx.lineTo(ax, ay);
    ctx.stroke();
    ctx.fillStyle = '#cfd6dd';
    ctx.beginPath();
    ctx.arc(ax, ay, 7, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#9aa3ad';
    ctx.beginPath();
    ctx.arc(ax, ay, 4, 0, TAU);
    ctx.fill();
    // Swing arc flash.
    if (p.swing > 0) {
      ctx.strokeStyle = `rgba(255,215,106,${p.swing / 0.22})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y - 4, 44, p.face - 1.1, p.face + 1.1);
      ctx.stroke();
    }
  }

  function drawGhost(state, dark) {
    const g = state.buildGhost;
    if (!g) return;
    const def = BUILDINGS[g.kind];
    ctx.save();
    ctx.globalAlpha = 0.65;
    drawBuilding({ kind: g.kind, x: g.x, y: g.y, hp: def.hp, maxHp: def.hp, flicker: 0 }, state, dark);
    ctx.restore();
    ctx.strokeStyle = g.valid ? '#8fd98a' : '#ff5a5a';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(g.x, g.y, 34, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    text(`${def.name} — ${Object.entries(def.cost).map(([k, v]) => `${v} ${k}`).join(' + ')}`, g.x, g.y - 44, 15, g.valid ? '#eaffea' : '#ffb0a0', 'center');
  }

  function drawParticles(state) {
    for (const pt of state.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const f of state.floaters) {
      ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
      text(f.text, f.x, f.y, 15, f.color, 'center', 'bold');
    }
    ctx.globalAlpha = 1;
  }

  function drawNight(state, dark) {
    if (dark <= 0.02) return;
    const s = scale();
    const ratio = window.devicePixelRatio || 1;
    // Lightmap in screen space: darkness everywhere, holes at fires and the player.
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.clearRect(0, 0, light.width, light.height);
    lctx.fillStyle = `rgba(8,12,28,${dark * 0.82})`;
    lctx.fillRect(0, 0, light.width, light.height);
    const toScreen = (wx, wy) => {
      const vx = (canvas.width / ratio - VIEW.w * (s / ratio)) / 2;
      const vy = (canvas.height / ratio - VIEW.h * (s / ratio)) / 2;
      return {
        x: (vx + (wx - (cam.x - VIEW.w / 2)) * (s / ratio)) * ratio,
        y: (vy + (wy - (cam.y - VIEW.h / 2)) * (s / ratio)) * ratio,
      };
    };
    lctx.globalCompositeOperation = 'destination-out';
    const holes = [];
    for (const b of state.buildings) {
      const def = BUILDINGS[b.kind];
      if (def.light > 0) holes.push({ x: b.x, y: b.y, r: def.light * (0.92 + Math.sin(state.fireT * 7 + b.flicker) * 0.08) });
    }
    holes.push({ x: state.player.x, y: state.player.y, r: 130 });
    for (const h of holes) {
      const sp = toScreen(h.x, h.y);
      const r = h.r * (s / ratio) * ratio;
      const grad = lctx.createRadialGradient(sp.x, sp.y, r * 0.15, sp.x, sp.y, r);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(0.7, 'rgba(0,0,0,0.75)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = grad;
      lctx.beginPath();
      lctx.arc(sp.x, sp.y, r, 0, TAU);
      lctx.fill();
    }
    lctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(light, 0, 0);
  }

  function drawPanel(title, lines, prompt, accent) {
    const w = 620;
    const h = 150 + lines.length * 30;
    const x = (VIEW.w - w) / 2;
    const y = (VIEW.h - h) / 2;
    ctx.setTransform(scale(), 0, 0, scale(), 0, 0);
    ctx.fillStyle = 'rgba(24,16,10,0.88)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = accent || '#d8b25c';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
    text(title, VIEW.w / 2, y + 66, 44, PALETTE.text, 'center', 'bold');
    lines.forEach((line, i) => text(line, VIEW.w / 2, y + 112 + i * 30, 20, '#c9b48a', 'center'));
    text(prompt, VIEW.w / 2, y + h - 30, 20, '#ffd76a', 'center');
  }

  function draw(state, screen, best, dark) {
    const p = state.player;
    // Camera eases toward the player and stays inside the world.
    cam.x = Math.max(VIEW.w / 2, Math.min(WORLD.w - VIEW.w / 2, p.x));
    cam.y = Math.max(VIEW.h / 2, Math.min(WORLD.h - VIEW.h / 2, p.y));
    const s = scale();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#11141b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    viewTransform();
    drawGround(state, dark);
    // Draw order: nodes, buildings, enemies, player — nodes first so the
    // player walks in front of the pines.
    const nodes = [...state.nodes].sort((a, b) => a.y - b.y);
    for (const n of nodes) {
      if (Math.abs(n.x - cam.x) > VIEW.w / 2 + 80 || Math.abs(n.y - cam.y) > VIEW.h / 2 + 80) continue;
      drawNode(n, dark, state.elapsed);
    }
    for (const b of state.buildings) drawBuilding(b, state, dark);
    const actors = [...state.enemies].sort((a, b) => a.y - b.y);
    for (const e of actors) drawEnemy(e, state, dark);
    drawPlayer(p, state, dark);
    drawGhost(state, dark);
    drawParticles(state);
    // Warm glow around every fire, drawn over the world before the night.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of state.buildings) {
      const def = BUILDINGS[b.kind];
      if (def.light <= 0) continue;
      const flick = 0.9 + Math.sin(state.fireT * 7 + b.flicker) * 0.12;
      const grad = ctx.createRadialGradient(b.x, b.y, 10, b.x, b.y, def.light * flick);
      grad.addColorStop(0, 'rgba(255,170,60,0.20)');
      grad.addColorStop(1, 'rgba(255,170,60,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(b.x, b.y, def.light * flick, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    drawNight(state, dark);
    // Boss bar, drawn in screen space.
    const boss = state.enemies.find((e) => e.kind === 'wraith');
    if (boss) {
      ctx.setTransform(s, 0, 0, s, 0, 0);
      const w = 420;
      const x = (VIEW.w - w) / 2;
      text('EMBER WRAITH — NIGHT 7', VIEW.w / 2, 118, 20, '#ff8a6a', 'center', 'bold');
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(x, 126, w, 14);
      ctx.fillStyle = '#e2583e';
      ctx.fillRect(x, 126, w * (boss.hp / boss.maxHp), 14);
      ctx.strokeStyle = '#ffd76a';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, 126, w, 14);
    }
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The fire keeps burning without you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      // v2: the game-over panel keeps the best-score line v1 already had —
      // it fits without clutter, and it is the score chase for the next run.
      drawPanel(state.won ? 'THE FIRE HELD' : 'THE FIRE DIED', [
        state.won
          ? `Seven nights survived. ${state.player.kills} threats felled, ${state.player.gathered} gathered.`
          : `You fell on night ${state.day}, day ${state.day}. ${state.player.kills} threats felled.`,
        `Score ${state.score} · Best ${best}`,
      ], 'Press Space or click to play again', state.won ? '#8fd98a' : '#e2583e');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toWorld, get camera() { return cam; } };
}
