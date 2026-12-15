import { FlightAudio } from './audio';
import { createScene } from './scene';
import { newFlight, neutral, step, type Flight } from './flight';

type Phase = 'loading' | 'error' | 'interrupted' | 'title' | 'playing' | 'paused' | 'over' | 'clear';
const bestKey = 'tide_breaker_highscore';

export function isNewBest(score: number, best: number) {
  return Number.isSafeInteger(score) && score > best;
}

export function readBest() {
  try {
    const score = Number(localStorage.getItem(bestKey));
    return isNewBest(score, 0) ? score : 0;
  } catch {
    return 0;
  }
}

export function snapshot(s: Flight, phase: Phase, best: number, muted = false, record = false) {
  const { score, life, kills, maxChain, chain, chainLeft, charge, boost, sector, elapsed, time, cooldown } = s;
  return {
    phase, best, record, muted, score, life, kills, maxChain, chain, chainLeft,
    charge: Math.floor(charge), boost, sector, elapsed, time, cooldown,
    boss: s.enemies.find(e => e.kind === 'boss')?.hp,
    warning: s.sweep?.time, notice: s.noticeLeft > 0 ? s.announcement : '',
  };
}
export type Display = ReturnType<typeof snapshot>;
export type Game = ReturnType<typeof mountGame>;

export function mountGame(canvas: HTMLCanvasElement, overlay: HTMLCanvasElement, publish: (view: Display) => void) {
  const audio = new FlightAudio();
  const events = new AbortController();
  const { signal } = events;
  const keys = new Set<string>();
  const triggers = new Set<number | 'keyboard'>();
  let scene: ReturnType<typeof createScene> | undefined;
  let state = newFlight();
  let phase: Phase = 'loading';
  let restorePhase: Phase = 'title';
  let muted = false, record = false;
  let best = readBest();
  let input = neutral();
  let tapped = false;
  let pointer: { x: number; y: number } | null = null;
  let animation = 0, last = 0, clock = 0, lag = 0, stop = 0, lastUpdate = 0;
  function send() {
    publish(snapshot(state, phase, best, muted, record));
  }
  function change(next: Phase) {
    phase = next;
    keys.clear();
    triggers.clear();
    input = neutral();
    tapped = false;
    pointer = null;
    lag = stop = 0;
    send();
  }
  function start() {
    if (!scene || phase === 'error' || phase === 'interrupted') return;
    state = newFlight();
    record = false;
    scene.reset();
    audio.start();
    change('playing');
    canvas.focus({ preventScroll: true });
  }
  function pause() {
    if (phase === 'playing' || phase === 'paused') {
      const paused = phase === 'playing';
      audio.pause(paused);
      change(paused ? 'paused' : 'playing');
      if (!paused) canvas.focus({ preventScroll: true });
    }
  }
  function mute() {
    muted = !muted;
    audio.mute(muted);
    send();
  }
  function title() {
    state = newFlight();
    record = false;
    scene?.reset();
    audio.pause(true);
    change('title');
  }
  function fire(id: number | 'keyboard', active: boolean) {
    if (active) {
      triggers.add(id);
      tapped = true;
    } else {
      triggers.delete(id);
    }
  }
  function saveBest() {
    if (!isNewBest(state.score, best)) return;
    record = true;
    best = state.score;
    try { localStorage.setItem(bestKey, String(best)); } catch { /* セッション内の記録は保持 */ }
  }

  const held = (...codes: string[]) => codes.some(k => keys.has(k));
  const keyCodes = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS',
    'KeyZ', 'KeyX', 'Space', 'ShiftLeft', 'ShiftRight'];
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (!e.repeat) pause();
      return;
    }
    if (e.code === 'KeyM' && !e.repeat) mute();
    if (phase !== 'playing' || !keyCodes.includes(e.code)) return;
    if (e.code === 'Space' && e.target instanceof HTMLButtonElement) return;
    e.preventDefault();
    keys.add(e.code);
    if (!e.repeat) {
      if (e.code === 'KeyZ') tapped = true;
      if (e.code === 'Space' || e.code.startsWith('Shift')) input.roll = true;
      if (e.code === 'KeyX') input.burst = true;
    }
  }, { signal });
  window.addEventListener('keyup', e => keys.delete(e.code), { signal });
  window.addEventListener('blur', () => { if (phase === 'playing') pause(); }, { signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden && phase === 'playing') pause(); }, { signal });
  canvas.addEventListener('pointermove', e => {
    if (phase !== 'playing' || e.pointerType !== 'mouse') return;
    pointer = { x: e.offsetX, y: e.offsetY };
    if (!(e.buttons & 1)) fire(e.pointerId, false);
    else if (e.button === 0) fire(e.pointerId, true);
  }, { signal });
  canvas.addEventListener('pointerleave', () => { pointer = null; }, { signal });
  canvas.addEventListener('pointerdown', e => {
    if (phase !== 'playing' || e.pointerType === 'touch') return;
    canvas.focus();
    canvas.setPointerCapture(e.pointerId);
    pointer = { x: e.offsetX, y: e.offsetY };
    if (e.button === 0) fire(e.pointerId, true);
  }, { signal });
  // Mouse button chords do not emit another pointerdown while firing.
  canvas.addEventListener('mousedown', e => {
    if (phase === 'playing' && e.button === 2) input.burst = true;
  }, { signal });
  canvas.addEventListener('lostpointercapture', e => fire(e.pointerId, false), { signal });
  canvas.addEventListener('contextmenu', e => e.preventDefault(), { signal });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    if (!scene || phase === 'interrupted') return;
    cancelAnimationFrame(animation);
    audio.pause(true);
    restorePhase = phase === 'playing' ? 'paused' : phase;
    if (restorePhase === 'paused') saveBest();
    change('interrupted');
  }, { signal });
  canvas.addEventListener('webglcontextrestored', () => {
    if (!scene || phase !== 'interrupted') return;
    // Three.js が描画状態を復元した後の最初のフレームは、ポーズ中でも描き直す。
    scene.invalidate();
    last = performance.now();
    change(restorePhase);
    animation = requestAnimationFrame(frame);
  }, { signal });

  function simulate(dt: number) {
    if (stop > 0) {
      stop -= dt;
      return;
    }
    const commands = {
      ...input,
      x: input.x + Number(held('KeyD', 'ArrowRight')) - Number(held('KeyA', 'ArrowLeft')),
      y: input.y + Number(held('KeyW', 'ArrowUp')) - Number(held('KeyS', 'ArrowDown')),
      fire: triggers.size > 0 || held('KeyZ') || tapped,
      focus: pointer ? scene?.focus(state.enemies, pointer) : undefined,
    };
    lag += dt;
    while (lag >= 1 / 60) {
      step(state, commands, 1 / 60);
      tapped = false;
      commands.roll = commands.burst = input.roll = input.burst = false;
      lag -= 1 / 60;
    }
    audio.update(state.sector + 1);
    for (const e of state.effects) {
      audio.play(e.type === 'graze' ? 'pickup' : e.type);
      if (e.type === 'hurt' || e.type === 'burst') stop = .065;
    }
  }
  function frame(now: number) {
    if (!scene) {
      try {
        scene = createScene(canvas, overlay);
        change('title');
      } catch {
        change('error');
        return;
      }
    }
    const dt = Math.max(0, Math.min(.1, (now - last) / 1000));
    last = now;
    if (phase === 'playing') simulate(dt);
    if (phase !== 'paused') clock += dt;
    scene.draw(state, clock, phase === 'title', phase === 'paused' ? 0 : dt, pointer);
    state.effects.length = 0;
    if (phase === 'playing') {
      if (state.result) {
        saveBest();
        change(state.result);
      } else if (now - lastUpdate > 64) {
        lastUpdate = now;
        send();
      }
    }
    animation = requestAnimationFrame(frame);
  }
  animation = requestAnimationFrame(frame);
  return {
    start, pause, mute, title,
    move(x: number, y: number) { input.x = x; input.y = y; },
    roll() { input.roll = true; },
    burst() { input.burst = true; },
    fire,
    dispose() {
      cancelAnimationFrame(animation);
      events.abort();
      scene?.dispose();
      audio.dispose();
    },
  };
}
