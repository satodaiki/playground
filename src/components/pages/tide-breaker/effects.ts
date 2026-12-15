import { hp, type Point, type Flight, type Effect } from './flight';

type Screen = { x: number; y: number };
type Spark = Screen & { dx: number; dy: number; size: number; color: string; life: number };

const bulletGlow = 2.8;

// Bake the concentric rings and halo once, large enough for the nearest shot at full DPR.
function createBulletSprite() {
  const sprite = document.createElement('canvas');
  const radius = 40;
  const half = radius * bulletGlow;
  sprite.width = sprite.height = 2 * half;
  const c = sprite.getContext('2d')!;
  const halo = c.createRadialGradient(half, half, 0, half, half, half);
  halo.addColorStop(0, '#ff1740');
  halo.addColorStop(1, '#ff174000');
  c.fillStyle = halo;
  c.fillRect(0, 0, sprite.width, sprite.height);
  for (const [scale, color] of [[1.05, '#fff1aa'], [.95, '#df003d'], [.72, '#ff8732'], [.5, '#ffffdb']] as const) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(half, half, radius * scale, 0, 2 * Math.PI);
    c.fill();
  }
  return sprite;
}

// Screen-space marks stay crisp even if dynamic resolution reduces the 3D buffer.
export function createEffects(canvas: HTMLCanvasElement, project: (point: Point) => Screen) {
  const c = canvas.getContext('2d')!;
  const bullet = createBulletSprite();
  let sparks: Spark[] = [];
  let flashes: (Screen & { age: number; effect: Effect })[] = [];
  let shake = 0;
  function line(x: number, y: number, u: number, v: number, color: string, size: number) {
    c.strokeStyle = color;
    c.lineWidth = size;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.stroke();
  }
  function circle(x: number, y: number, r: number, color: string, size = 0) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    if (size) {
      c.strokeStyle = color;
      c.lineWidth = size;
      c.stroke();
    } else {
      c.fillStyle = color;
      c.fill();
    }
  }
  function glow(x: number, y: number, r: number, color: string) {
    const gradient = c.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, color.slice(0, 7) + '00');
    c.fillStyle = gradient;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function spawn(e: Effect, scale: number) {
    const hit = e.type === 'hit';
    const explosion = e.type === 'kill' || e.type === 'over' || e.type === 'clear';
    if (e.type === 'shot' || e.type === 'stage' || e.type === 'warning') return;
    const pos = project(e);
    if (!hit) flashes.push({ ...pos, effect: e, age: 0 });
    shake = Math.max(shake, e.type === 'hurt' || e.type === 'burst' ? .48 : explosion ? .09 : 0);
    const count = hit ? 4 : explosion ? 42 : 22;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * 2 * Math.PI;
      const speed = (hit ? 95 : 345) * scale * (.2 + Math.random());
      sparks.push({
        ...pos, dx: speed * Math.cos(angle), dy: speed * Math.sin(angle),
        size: 1 + Math.random() * (hit ? 2 : 4),
        color: i % 3 === 0 ? '#fff' : explosion ? (i % 2 ? '#ffe372' : '#ff6927') : '#52fdff',
        life: hit ? .15 : .25 + Math.random() * .45,
      });
    }
  }
  function animate(dt: number, w: number, h: number) {
    c.save();
    shake = Math.max(0, shake - dt * 1.75);
    sparks = sparks.filter(p => {
      p.life -= dt;
      if (p.life <= 0) return false;
      p.dx *= Math.exp(-3 * dt);
      p.dy *= Math.exp(-3 * dt);
      p.x += p.dx * dt;
      p.y += p.dy * dt;
      c.globalAlpha = Math.min(1, p.life * 8);
      line(p.x, p.y, p.x + p.dx * .052, p.y + p.dy * .052, p.color, p.size);
      return true;
    });
    flashes = flashes.filter(f => {
      f.age += dt;
      const { type, points } = f.effect;
      if (f.age > .8) return false;
      const a = Math.min(1, f.age / .48);
      const big = type === 'burst' || type === 'clear';
      c.globalAlpha = 1 - a;
      const tint = type === 'kill' ? '#ff942a' : '#43e9ff';
      glow(f.x, f.y, big ? h * 1.6 : 100, tint);
      circle(f.x, f.y, (big ? w : 90) * Math.sqrt(a), '#ffffff', 1 + 4 * (1 - a));
      if (type === 'burst') {
        // Converging rings along the flight path give the shock wave depth.
        for (let i = 1; i <= 5; i++) {
          const t = Math.min(1, a * i * .5);
          circle(f.x * (1 - t) + w * .5 * t, f.y * (1 - t) + h * .39 * t,
            h * (.05 + .35 * (1 - t)), '#71ffff', 2 + (1 - t) * 8);
        }
      }
      if (type === 'hurt') {
        const vignette = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * .55);
        vignette.addColorStop(0, '#e2133900');
        vignette.addColorStop(1, '#ff1645ff');
        c.fillStyle = vignette;
        c.fillRect(0, 0, w, h);
      }
      if (points) {
        c.globalAlpha = Math.min(1, (.8 - f.age) * 4);
        c.font = 'italic 900 18px system-ui';
        c.lineWidth = 4;
        c.strokeStyle = '#002b55';
        c.fillStyle = type === 'kill' ? '#fff' : '#ffea73';
        const label = '+' + points;
        c.strokeText(label, f.x + 12, f.y - 18 - f.age * 65);
        c.fillText(label, f.x + 12, f.y - 18 - f.age * 65);
      }
      return true;
    });
    c.restore();
  }
  function drawCombat(s: Flight, w: number, h: number, time: number, pointer: Screen | null) {
    const p = project(s.player);
    if (s.sweep) {
      const top = project({ ...s.player, y: s.sweep.y + 2.8 }).y;
      const bottom = project({ ...s.player, y: s.sweep.y - 2.8 }).y;
      c.fillStyle = s.sweep.time < .2 ? '#ff3131a8' : '#ff235532';
      c.fillRect(0, top, w, bottom - top);
      for (const y of [top, bottom]) {
        line(0, y, w, y, '#ff1c45', 5);
        line(0, y, w, y, 'white', 1);
      }
    }
    for (const b of s.lasers) {
      const { x, y } = project(b);
      const prev = project({ x: b.x - b.vx * .031, y: b.y - b.vy * .031, z: b.z - b.vz * .031 });
      const dx = Math.max(1, h * .019 * (1 + b.z / 120));
      for (const i of [-dx, dx]) {
        line(x + i, y, prev.x + i, prev.y, '#0088ffc4', 6);
        line(x + i, y, prev.x + i, prev.y, '#7dffff', 3.4);
        line(x + i, y, prev.x + i, prev.y, 'white', 1.6);
      }
    }
    for (const e of s.enemies) {
      if (e.hp <= 0) continue;
      const { x, y } = project(e);
      if (e.flash > 0) glow(x, y, e.kind === 'boss' ? 90 : 35, '#fffade');
      if (e === s.target) {
        const r = Math.min(85, Math.max(17, 2.3 * h / (16 - e.z)));
        c.save();
        c.translate(x, y);
        for (let i = 0; i < 4; i++) {
          c.rotate(Math.PI / 2);
          for (const [color, size] of [['#00345ce3', 4.5], ['#6cffff', 2.5]] as const) {
            line(-r, -r, -r * .48, -r, color, size);
            line(-r, -r, -r, -r * .48, color, size);
          }
        }
        if (e.kind !== 'boss') {
          line(-r, -r - 7, r, -r - 7, '#002451', 5);
          line(-r, -r - 7, r * (2 * e.hp / hp[e.kind] - 1), -r - 7, '#60fffc', 3);
        }
        c.restore();
      }
    }
    for (const b of s.bullets) {
      const { x, y } = project(b);
      const r = Math.max(5, Math.min(22, h * .52 / (17 - b.z)));
      const last = project({ x: b.x - b.vx * .1, y: b.y - b.vy * .1, z: b.z - b.vz * .1 });
      line(x, y, last.x, last.y, '#ff246297', r * 1.3);
      const half = r * bulletGlow;
      c.drawImage(bullet, x - half, y - half, 2 * half, 2 * half);
    }
    if (s.roll > 0 || s.invincible > 0) {
      const r = h * .153;
      circle(p.x, p.y, r, '#00f6ff1f');
      circle(p.x, p.y, r, '#7ff6ff99', 2);
    }
    if (s.ring && s.ring.z < -3) {
      const { x, y } = project(s.ring);
      const path = project({ ...s.player, z: s.ring.z });
      const aligned = Math.hypot(s.ring.x - s.player.x, s.ring.y - s.player.y) < 4;
      if (!aligned) {
        c.setLineDash([4, 6]);
        line(x, y, path.x, path.y, '#fff8b8cc', 2);
        c.setLineDash([]);
      }
      circle(path.x, path.y, 9, '#004772ad', 4);
      circle(path.x, path.y, 9, aligned ? '#7fffe6' : 'white', 2);
      const r = 5 + Math.sin(time * 6);
      line(x - r, y, x + r, y, '#fff9b1', 3);
      line(x, y - r, x, y + r, '#fff9b1', 3);
    }
    if (pointer) {
      const { x, y } = pointer;
      circle(x, y, 11, '#07324f', 3);
      circle(x, y, 11, '#fff', 1.5);
      circle(x, y, 2, '#fff');
    }
  }

  return {
    reset() { sparks = []; flashes = []; shake = 0; },
    shake: () => shake * (Math.random() - .5) * 2,
    draw(s: Flight, w: number, h: number, time: number, title: boolean,
      dt: number, pointer: Screen | null, reduced: boolean) {
      c.clearRect(0, 0, w, h);
      if (!reduced) {
        const dash = s.roll > 0;
        for (let i = 1; i <= (dash ? 85 : 28); i++) {
          const a = i * 2.4;
          const d = .17 + ((time * (dash ? 2 : .53) + i * .615) % 1) ** 2 * .57;
          const x = Math.cos(a) * w, y = Math.sin(a) * h;
          const length = d + (dash ? .21 : .085) * d;
          line(w / 2 + d * x, h * .4 + d * y, w / 2 + length * x, h * .4 + length * y,
            dash ? '#bffeffae' : '#ffffff61', dash ? 2 : 1.2);
        }
      }
      if (title) return;
      drawCombat(s, w, h, time, pointer);
      for (const e of s.effects) spawn(e, Math.min(1, w / 750));
      animate(dt, w, h);
    },
  };
}
