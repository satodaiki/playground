import { describe, expect, it } from 'vitest';

import {
  hp, maxLife, multiplier, neutral, newFlight, rollTime, sectors, step,
  type Controls, type Flight,
} from '@/components/pages/tide-breaker/flight';

function tick(s: Flight, input: Partial<Controls> = {}, frames = 1) {
  const controls = { ...neutral(), ...input };
  for (let i = 0; i < frames; i++) step(s, controls, 1 / 60);
}

function nextSector(s: Flight) {
  s.elapsed = sectors[s.sector].duration;
  tick(s);
}

describe('TIDE BREAKER', () => {
  it('指定した敵を追尾し、4機目から得点を倍増する。倍率の上限は5倍', () => {
    const s = newFlight();
    tick(s, {}, 60);
    const focus = s.enemies[1];
    focus.hp = 1;
    s.chain = 3;
    s.chainLeft = 2;
    tick(s, { fire: true, focus });
    tick(s, {}, 60);
    expect(s.enemies).not.toContain(focus);
    expect(s).toMatchObject({ kills: 1, chain: 4, maxChain: 4, score: 200 });
    expect(s.charge).toBeGreaterThan(0);
    expect([3, 4, 16, 100].map(multiplier)).toEqual([1, 2, 5, 5]);
    s.chainLeft = 1 / 120;
    tick(s);
    expect(s).toMatchObject({ chain: 0, maxChain: 4 });
  });

  it('被弾で連鎖が途切れ、無敵時間が切れるまで追撃を受けない', () => {
    const s = newFlight();
    s.chain = 5;
    s.chainLeft = 2;
    const hit = () => {
      s.bullets.push({ ...s.player, vz: 0 });
      tick(s);
    };
    hit();
    hit();
    expect(s).toMatchObject({ life: maxLife - 1, chain: 0 });
    tick(s, {}, Math.ceil(s.invincible * 60) + 1);
    hit();
    expect(s.life).toBe(maxLife - 2);
  });

  it('ロールで敵弾をかすめると加点・充電され、連続発動はできない', () => {
    const s = newFlight();
    s.bullets.push({ ...s.player, vz: 0 });
    tick(s, { roll: true });
    expect(s).toMatchObject({ life: maxLife, bullets: [], score: 80, charge: 14 });
    tick(s, {}, Math.ceil(rollTime * 60));
    tick(s, { roll: true });
    expect(s.roll).toBe(0);
  });

  it('満充電のバーストは編隊を一掃し、敵弾と予告中の攻撃を消す', () => {
    const s = newFlight();
    tick(s, {}, 60);
    s.charge = 99;
    tick(s, { burst: true });
    expect(s.enemies).toHaveLength(2);
    s.charge = 100;
    s.bullets.push({ ...s.player, z: -20, vz: 10 });
    s.sweep = { y: s.player.y, time: 1 };
    tick(s, { burst: true });
    expect(s).toMatchObject({ enemies: [], kills: 2, bullets: [], sweep: null, charge: 0 });
  });

  it('リングを通過すると回復と連射強化を得て、充電は100を超えない', () => {
    const s = newFlight();
    s.life--;
    s.charge = 90;
    s.ring = { ...s.player };
    tick(s);
    expect(s).toMatchObject({ ring: null, life: maxLife, charge: 100, score: 300 });
    const normal = newFlight();
    tick(s, { fire: true }, 30);
    tick(normal, { fire: true }, 30);
    const shots = (run: Flight) => run.effects.filter(e => e.type === 'shot').length;
    expect(shots(s)).toBeGreaterThan(shots(normal));
    tick(s, {}, 300);
    expect(s.boost).toBe(0);
  });

  it('広域攻撃は予告された高度を離れるか、着弾時にロールすると回避できる', () => {
    const avoid = (controls: Partial<Controls>) => {
      const s = newFlight();
      s.sweep = { y: s.player.y, time: .45 };
      tick(s, controls, 30);
      expect(s.sweep).toBeNull();
      return s.life;
    };
    expect(avoid({ x: 1 })).toBe(maxLife - 1);
    expect(avoid({ y: 1 })).toBe(maxLife);
    expect(avoid({ roll: true })).toBe(maxLife);
  });

  it('移動とロールで3軸の位置が変わり、航路の端で止まる', () => {
    const s = newFlight();
    tick(s, { x: 1, y: -1, roll: true }, 17);
    expect(s.player.x).toBeGreaterThan(0);
    expect(s.player.y).toBeLessThan(7);
    expect(s.player.z).toBeLessThan(-4);
    tick(s, { x: 1, y: -1 }, 90);
    expect(s.player).toMatchObject({ x: 14, y: 2 });
    expect(s.player.z).toBeCloseTo(0);
  });

  it('海域を進むと回復し、ボスを倒すと残りの耐久値に応じたボーナスを得る', () => {
    const s = newFlight();
    s.life -= 3;
    nextSector(s);
    expect(s).toMatchObject({ sector: 1, life: maxLife - 1 });
    nextSector(s);
    nextSector(s);
    expect(s.enemies).toMatchObject([{ kind: 'boss', hp: hp.boss }]);
    const boss = s.enemies[0];
    boss.hp = 1;
    s.charge = 100;
    tick(s, { burst: true });
    expect(boss.hp).toBe(0);
    expect(s).toMatchObject({ result: 'clear', life: maxLife, score: 5000 + maxLife * 500 });
  });

  it('最後の被弾でゲームオーバーになり、その後の操作や時間経過を無視する', () => {
    const s = newFlight();
    s.life = 1;
    s.bullets.push({ ...s.player, vz: 0 });
    tick(s);
    expect(s).toMatchObject({ result: 'over', life: 0 });
    const ended = structuredClone(s);
    tick(s, { x: 1, fire: true, roll: true });
    expect(s).toEqual(ended);
  });
});
