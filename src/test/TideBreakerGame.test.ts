import { describe, expect, it, vi } from 'vitest';

import { FlightAudio } from '@/components/pages/tide-breaker/audio';
import { isNewBest, mountGame, readBest, type Display } from '@/components/pages/tide-breaker/game';
import { createScene } from '@/components/pages/tide-breaker/scene';

vi.mock('@/components/pages/tide-breaker/scene', () => ({ createScene: vi.fn() }));

const bestKey = 'tide_breaker_highscore';

describe('TIDE BREAKER のハイスコア', () => {
  it.each([
    [null, 0], ['abc', 0], ['-1', 0], ['1.5', 0], ['12340', 12340],
  ] as const)('保存値 %s を読み込むと %i 点になる', (raw, expected) => {
    if (raw !== null) localStorage.setItem(bestKey, raw);
    expect(readBest()).toBe(expected);
  });

  it('保存先が利用できないときは0点から始める', () => {
    vi.stubGlobal('localStorage', { getItem() { throw new DOMException('SecurityError'); } });
    expect(readBest()).toBe(0);
  });

  it('前の記録を上回ったときだけ新記録になる', () => {
    expect(isNewBest(101, 100)).toBe(true);
    expect(isNewBest(100, 100)).toBe(false);
    expect(isNewBest(99, 100)).toBe(false);
  });
});

it('WebGLの中断時に記録を保存し、復旧後は描画ループを重複させずポーズから再開する', () => {
  const scene = { draw: vi.fn(), focus: vi.fn(), invalidate: vi.fn(), reset: vi.fn(), dispose: vi.fn() };
  vi.mocked(createScene).mockReturnValue(scene);
  const pause = vi.spyOn(FlightAudio.prototype, 'pause');
  const frames = new Map<number, FrameRequestCallback>();
  let id = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(++id, callback);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (key: number) => frames.delete(key));
  function frame(now: number) {
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach(callback => callback(now));
  }

  const canvas = document.createElement('canvas');
  const views: Display[] = [];
  const game = mountGame(canvas, document.createElement('canvas'), view => views.push(view));
  try {
    frame(0);
    game.start();
    game.fire('keyboard', true);
    for (let i = 1; i <= 30; i++) frame(i * 100);
    const { score, time } = views.at(-1)!;
    expect(score).toBeGreaterThan(0);

    const loss = new Event('webglcontextlost', { cancelable: true });
    canvas.dispatchEvent(loss);
    expect(loss.defaultPrevented).toBe(true);
    expect(pause).toHaveBeenLastCalledWith(true);
    expect(views.at(-1)).toMatchObject({ phase: 'interrupted', best: score });
    expect(readBest()).toBe(score);
    expect(frames.size).toBe(0);

    canvas.dispatchEvent(new Event('webglcontextrestored'));
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(scene.invalidate).toHaveBeenCalledOnce();
    expect(frames.size).toBe(1);
    frame(3100);
    expect(views.at(-1)).toMatchObject({ phase: 'paused', score, time });
    game.pause();
    frame(3200);
    expect(views.at(-1)?.phase).toBe('playing');
    expect(views.at(-1)?.time).toBeGreaterThan(time);
  } finally {
    game.dispose();
  }
  canvas.dispatchEvent(new Event('webglcontextlost'));
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  expect(scene.dispose).toHaveBeenCalledOnce();
  expect(frames.size).toBe(0);
});
