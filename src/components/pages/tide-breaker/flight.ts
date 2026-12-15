// The world scrolls along +Z. Positions and velocities are relative to cruise speed.
export interface Point { x: number; y: number; z: number }
export type Kind = 'scout' | 'striker' | 'heavy' | 'boss';
export interface Enemy extends Point {
  kind: Kind;
  hp: number;
  homeX: number;
  homeY: number;
  time: number;
  reload: number;
  volley: number;
  flash: number;
  bank: number;
}
interface Shot extends Point {
  vx: number;
  vy: number;
  vz: number;
  target?: Enemy;
}

export interface Controls {
  x: number;
  y: number;
  fire: boolean;
  roll: boolean;
  burst: boolean;
  focus?: Enemy;
}

export const sectors = [
  { name: '珊瑚の水道', duration: 45 },
  { name: '夕凪の列島', duration: 50 },
  { name: '星降る海峡', duration: 55 },
  { name: '空の巨影', duration: Infinity },
];
export const hp = { scout: 4, striker: 7, heavy: 19, boss: 510 };
export const rollTime = 0.58;
export const rollDelay = 1.85;
export const maxLife = 8;
const value = { scout: 100, striker: 180, heavy: 360, boss: 5000 };
export const comboWindow = 6;
const formations = [
  ['ss', 'sss', 'ss', 'tst', 'ssss', 'shs', 'stts', 'sssss'],
  ['tst', 'shs', 'ttt', 'sstss', 'hth', 'stts', 'shts', 'tttt', 'shhs'],
  ['tstt', 'htth', 'tstst', 'shts', 'thht', 'tttt', 'shtts', 'tthtt', 'hth', 'sshss'],
];

export type Cue = 'shot' | 'hit' | 'kill' | 'hurt' | 'dash' | 'burst' | 'pickup' |
  'warning' | 'stage' | 'over' | 'clear' | 'graze';
export interface Effect extends Point { type: Cue; points: number }
export const neutral = (): Controls => ({ x: 0, y: 0, fire: false, roll: false, burst: false });

export function newFlight() {
  return {
    player: { x: 0, y: 7, z: 0, vx: 0, vy: 0 },
    time: 0, distance: 0, sector: 0, elapsed: 0, formation: 0, nextRing: 7,
    life: maxLife, score: 0, chain: 0, maxChain: 0, chainLeft: 0, kills: 0, charge: 0,
    cooldown: 0, roll: 0, spin: 1, invincible: 0, boost: 0, reload: 0,
    enemies: [] as Enemy[], bullets: [] as Shot[], lasers: [] as Shot[],
    ring: null as Point | null, sweep: null as { y: number; time: number } | null,
    target: undefined as Enemy | undefined, effects: [] as Effect[],
    announcement: '', noticeLeft: 0,
    result: null as 'over' | 'clear' | null,
  };
}
export type Flight = ReturnType<typeof newFlight>;

export function multiplier(chain: number) {
  return Math.min(5, 1 + Math.floor(chain / 4));
}

function cue(s: Flight, type: Cue, at: Point = s.player, points = 0) {
  s.effects.push({ type, x: at.x, y: at.y, z: at.z, points });
}

function notice(s: Flight, text: string, seconds: number) {
  s.announcement = text;
  s.noticeLeft = seconds;
}

function charge(s: Flight, units: number) {
  if (s.charge < 100 && s.charge + units >= 100) notice(s, '波動砲 チャージ完了', 2);
  s.charge = Math.min(100, s.charge + units);
}

function hit(s: Flight, e: Enemy, power: number) {
  if (e.hp <= 0) return;
  e.hp = Math.max(0, e.hp - power);
  e.flash = 0.075;
  if (power === 1) charge(s, e.kind === 'boss' ? 1 : 1.4);
  if (e.hp > 0) {
    cue(s, 'hit', e);
    return;
  }
  s.chain++;
  s.kills++;
  s.chainLeft = comboWindow;
  s.maxChain = Math.max(s.chain, s.maxChain);
  const points = value[e.kind] * multiplier(s.chain);
  s.score += points;
  cue(s, 'kill', e, points);
  if (e.kind === 'boss') {
    s.result = 'clear';
    s.score += s.life * 500;
    s.bullets.length = 0;
    s.sweep = null;
    cue(s, 'clear', e);
  }
}

function collide(s: Flight, point: Point) {
  if (s.roll > 0) {
    if (s.charge < 86) notice(s, '回避成功！ エネルギー吸収', 1.2);
    charge(s, 14);
    s.score += 80;
    cue(s, 'graze', point, 80);
  } else if (s.invincible <= 0 && !s.result) {
    s.life--;
    s.chain = s.chainLeft = 0;
    s.invincible = 1.4;
    cue(s, 'hurt');
    if (!s.life) {
      s.result = 'over';
      cue(s, 'over');
    }
  }
}

function spawn(s: Flight, kind: Kind, x: number, y: number, z: number) {
  s.enemies.push({
    kind, x, y, z, homeX: x, homeY: y, hp: hp[kind], reload: 1.5 + Math.abs(x) / 15,
    time: 0, volley: 0, flash: 0, bank: 0,
  });
}

function advance(s: Flight, dt: number) {
  s.elapsed += dt;
  if (s.elapsed >= sectors[s.sector].duration) {
    s.elapsed -= sectors[s.sector].duration;
    s.sector++;
    s.formation = 0;
    s.life = Math.min(maxLife, s.life + 2);
    s.enemies.length = s.lasers.length = s.bullets.length = 0;
    s.ring = null;
    s.sweep = null;
    s.noticeLeft = 0;
    s.nextRing = 7;
    cue(s, 'stage');
    if (s.sector === 3) spawn(s, 'boss', 0, 10, -115);
  }
  if (s.elapsed >= s.nextRing) {
    const number = Math.round(s.nextRing / 11) + s.sector;
    s.ring = { x: [0, -6, 9, -10, 6][number % 5], y: number % 2 ? 5 : 11, z: -83 };
    s.nextRing += 11;
  }
  if (s.sector === 3) return;
  const wave = formations[s.sector];
  const index = s.formation;
  if (index >= wave.length || s.elapsed < 0.6 + index * ((sectors[s.sector].duration - 7) / (wave.length - 1))) return;
  [...wave[index]].forEach((letter, i, group) => {
    const side = i - (group.length - 1) / 2;
    const x = side * 6.4 + Math.sin(index * 2) * 2;
    const y = 8 + Math.sin(2 * index + side * 1.8) * 3.8;
    spawn(s, letter === 's' ? 'scout' : letter === 't' ? 'striker' : 'heavy',
      x, y, -84 - Math.abs(side) * 6);
  });
  s.formation++;
}

function move(s: Flight, input: Controls, dt: number) {
  const p = s.player;
  const norm = Math.max(1, Math.hypot(input.x, input.y));
  if (input.roll && s.cooldown <= 0) {
    s.roll = rollTime;
    s.spin = input.x < 0 ? 1 : -1;
    s.cooldown = rollDelay;
    cue(s, 'dash');
  }
  const speed = (s.roll > 0 ? 28 : 16) / norm;
  const ease = 1 - Math.exp(-13 * dt);
  p.vx += (input.x * speed - p.vx) * ease;
  p.vy += (input.y * speed * 0.8 - p.vy) * ease;
  p.x = Math.min(14, Math.max(-14, p.x + p.vx * dt));
  p.y = Math.min(14, Math.max(2, p.y + p.vy * dt));
  p.z = -4.5 * Math.sin(Math.PI * s.roll / rollTime);
  s.distance += (24 + s.sector * 2 + (s.roll > 0 ? 18 : 0)) * dt;
  if (s.ring) {
    const r = s.ring;
    r.z += 24 * dt;
    if (Math.abs(p.z - r.z) < 1.6 && Math.hypot(p.x - r.x, p.y - r.y) < 4) {
      s.boost = 5;
      s.life = Math.min(maxLife, s.life + 1);
      charge(s, 25);
      s.score += 300;
      cue(s, 'pickup', r, 300);
      s.ring = null;
    } else if (r.z > 3) s.ring = null;
  }
}

function fire(s: Flight, input: Controls, dt: number) {
  const p = s.player;
  if (input.burst && s.charge >= 100) {
    s.charge = 0;
    s.invincible = Math.max(s.invincible, 1);
    s.bullets.length = 0;
    s.sweep = null;
    notice(s, '波動砲 発射！', 1.1);
    cue(s, 'burst');
    for (const e of s.enemies) hit(s, e, 30);
  }
  let nearest = Infinity;
  s.target = undefined;
  for (const e of s.enemies) {
    if (e.z >= p.z - 1 || e.hp <= 0) continue;
    const distance = e === input.focus ? -1 : Math.hypot(e.x - p.x, e.y - p.y) - e.z * 0.26;
    if (distance < nearest) {
      s.target = e;
      nearest = distance;
    }
  }
  if (input.fire && s.reload <= 0) {
    s.reload = s.boost > 0 ? 0.06 : 0.115;
    s.lasers.push({ x: p.x, y: p.y, z: p.z - 1, vx: 0, vy: 0, vz: -178, target: s.target });
    cue(s, 'shot');
  }
  s.lasers = s.lasers.filter(b => {
    const t = b.target;
    if (t && t.hp > 0 && t.z < p.z) {
      const remaining = Math.max(0.001, (t.z - b.z) / b.vz);
      if (remaining <= dt) {
        hit(s, t, 1);
        return false;
      }
      b.vx = (t.x - b.x) / remaining;
      b.vy = (t.y - b.y) / remaining;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    return b.z > -115;
  });
}

function volley(s: Flight, e: Enemy) {
  const boss = e.kind === 'boss';
  const angry = boss && e.hp < hp.boss / 2;
  const speed = 20 + 2 * s.sector;
  const flightTime = -e.z / speed;
  const count = boss ? (angry ? 11 : 7) : e.kind === 'heavy' ? 5 : 1;
  const circle = boss && e.volley % 2 === 1;
  for (let i = 0; i < count; i++) {
    const angle = i / count * 2 * Math.PI + e.time;
    const offset = i - (count - 1) / 2;
    const dx = circle ? 5 * Math.cos(angle) : offset * 3.5;
    const dy = circle ? 5 * Math.sin(angle) : boss ? Math.sin(e.time) * offset : 0;
    s.bullets.push({
      x: e.x, y: e.y, z: e.z, vz: speed,
      vx: (s.player.x + dx - e.x) / flightTime,
      vy: (s.player.y + dy - e.y) / flightTime,
    });
  }
  e.volley++;
  const heavySweep = e.kind === 'heavy' && s.sector === 2 && e.volley === 2;
  if ((boss && e.volley % (angry ? 4 : 5) === 0) || (heavySweep && !s.sweep)) {
    s.sweep = { y: s.player.y, time: 1.55 };
    cue(s, 'warning');
  }
  e.reload = boss ? (angry ? 0.79 : 1.1) : e.kind === 'heavy' ? 1.65 : 2.2;
}

function attack(s: Flight, dt: number) {
  const p = s.player;
  s.enemies = s.enemies.filter(e => {
    if (e.hp <= 0 || e.z > 5) return false;
    e.flash = Math.max(0, e.flash - dt);
    e.time += dt;
    e.reload -= dt;
    const t = e.time;
    const x = e.x;
    if (e.kind === 'scout') {
      e.z += (15 + s.sector * 2) * dt;
      const track = e.z < -15 ? 0.34 : 0;
      e.x += (p.x - x) * track * dt;
      e.y += (p.y - e.y) * track * dt;
    } else {
      const boss = e.kind === 'boss';
      const stride = e.kind === 'striker';
      const cruise = boss ? -39 : stride ? -26 : -34;
      e.z = Math.min(cruise, e.z + dt * 27);
      if (!boss && t > (stride ? 5.4 : 7.6)) e.z = cruise + (t - (stride ? 5.4 : 7.6)) * 23;
      e.x = e.homeX + (boss ? 10 : stride ? 5 : 2) * Math.sin(t * (stride ? 1.7 : 0.78) + e.homeX);
      e.y = Math.max(2.8, e.homeY + (boss ? 4 : 2) * Math.sin(t * 1.36));
    }
    e.bank = Math.max(-0.6, Math.min(0.6, (x - e.x) / dt * 0.06));
    if (e.reload <= 0 && e.z < -12 && e.z > -56) volley(s, e);
    if (Math.abs(e.z - p.z) < 1.6 && Math.hypot(e.x - p.x, e.y - p.y) < 2.4) {
      collide(s, e);
      if (s.roll > 0) hit(s, e, e.hp);
      return false;
    }
    return true;
  });
  s.bullets = s.bullets.filter(b => {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    if (Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z) < (s.roll > 0 ? 4.5 : 1.48)) {
      collide(s, b);
      return false;
    }
    return b.z < 3;
  });
  if (s.sweep) {
    s.sweep.time -= dt;
    if (s.sweep.time <= 0) {
      if (Math.abs(s.sweep.y - p.y) < 2.8) collide(s, p);
      s.sweep = null;
    }
  }
}

// Fixed steps keep collisions independent of rendering rate. The caller drains effects after each frame.
export function step(s: Flight, input: Controls, dt: number) {
  if (s.result) return;
  s.time += dt;
  for (const key of ['chainLeft', 'cooldown', 'roll', 'invincible', 'boost', 'reload', 'noticeLeft'] as const) {
    s[key] = Math.max(0, s[key] - dt);
  }
  if (s.chainLeft === 0) s.chain = 0;
  advance(s, dt);
  move(s, input, dt);
  fire(s, input, dt);
  if (!s.result) attack(s, dt);
}
