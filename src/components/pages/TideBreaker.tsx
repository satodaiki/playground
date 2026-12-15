import { useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  ArrowLeft, BookOpen, ChevronRight, ChevronsRight, Crosshair, Heart, Maximize, Minimize, Pause, Play,
  RotateCcw, Target, Trophy, Volume2, VolumeX, X, Zap,
} from 'lucide-react';
import { Link } from 'wouter';
import PageFooter from '@/components/atoms/PageFooter';
import { mountGame, readBest, snapshot, type Display, type Game } from './tide-breaker/game';
import { comboWindow, newFlight, hp, maxLife, multiplier, sectors } from './tide-breaker/flight';
import Wordmark from './tide-breaker/Wordmark';
import './TideBreaker.css';

const digits = (n: number) => String(n).padStart(6, '0');
const clock = (seconds: number) => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');

function Joystick({ game }: { game: Game }) {
  const active = useRef<number | null>(null);
  function slide(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerId !== active.current) return;
    const pad = e.currentTarget;
    const bounds = pad.getBoundingClientRect();
    const x = e.clientX - bounds.x - bounds.width / 2;
    const y = e.clientY - bounds.y - bounds.height / 2;
    const r = bounds.width * .32, scale = r / Math.max(r, Math.hypot(x, y));
    pad.style.setProperty('--stick-x', x * scale + 'px');
    pad.style.setProperty('--stick-y', y * scale + 'px');
    game.move(x * scale / r, -y * scale / r);
  }
  return (
    <div className="tb-stick" aria-label="上下左右に移動" role="group"
      onPointerDown={e => {
        if (active.current !== null) return;
        active.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        slide(e);
      }}
      onPointerMove={slide}
      onLostPointerCapture={e => {
        if (active.current !== e.pointerId) return;
        active.current = null;
        game.move(0, 0);
        e.currentTarget.style.removeProperty('--stick-x');
        e.currentTarget.style.removeProperty('--stick-y');
      }}
    ><div /></div>
  );
}

function TouchPad({ game, view }: { game: Game; view: Display }) {
  return (
    <div className="tb-touch">
      <Joystick game={game} />
      <div className="tb-actions">
        <button className="tb-roll" aria-label="ロールで回避" onPointerDown={game.roll} onClick={e => { if (!e.detail) game.roll(); }}>
          <RotateCcw />{view.cooldown ? view.cooldown.toFixed(1) : 'ロール'}
        </button>
        <button className="tb-burst" aria-label={'波動砲 ' + view.charge + '%'} disabled={view.charge < 100}
          onPointerDown={game.burst} onClick={e => { if (!e.detail) game.burst(); }}>
          <Zap />{view.charge < 100 ? view.charge + '%' : '波動砲'}
        </button>
        <button className="tb-fire" aria-label="射撃（長押しで連射）"
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); game.fire(e.pointerId, true); }}
          onLostPointerCapture={e => game.fire(e.pointerId, false)}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') game.fire('keyboard', true); }}
          onKeyUp={() => game.fire('keyboard', false)} onBlur={() => game.fire('keyboard', false)}>
          <Crosshair />射撃
        </button>
      </div>
    </div>
  );
}

function SoundButton({ game, muted }: { game: Game | null; muted: boolean }) {
  return (
    <button className="tb-icon" aria-label={muted ? '音を出す' : 'ミュート'} disabled={!game}
      onMouseDown={e => e.preventDefault()} onClick={game?.mute}>
      {muted ? <VolumeX /> : <Volume2 />}
    </button>
  );
}

function Hud({ game, view: v }: { game: Game; view: Display }) {
  const stage = sectors[v.sector];
  const danger = v.boss !== undefined;
  const tip = v.warning !== undefined ? '広域攻撃！ 高度変更かロールで回避' :
    v.notice ? v.notice :
    v.elapsed < 3 ? (danger ? '最終決戦　空の巨影を撃破せよ' : '第 ' + (v.sector + 1) + ' 海域　' + stage.name) :
    v.time < 8 ? <><span className="tb-pc">WASD で移動 ・ Z か左クリック長押しで連射</span>
      <span className="tb-mobile">左で移動 ・ 射撃を長押しで連射</span></> :
    v.boost > 0 ? '機体回復 ＋ 高速連射' :
    v.time < 12 ? '金のリングをくぐって回復 ＋ 高速連射' :
    v.time > 14 && v.time < 20 ? 'ロールで弾に触れると波動砲をチャージ' : '';
  return (
    <>
      <div className="tb-hud">
        <div className="tb-life">
          <span><Heart size={16} fill="currentColor" /> 耐久 {v.life}/{maxLife}</span>
          <div>{Array.from({ length: maxLife }, (_, i) => <i key={i} className={v.life > i ? 'on' : ''} />)}</div>
        </div>
        <div className="tb-sector">
          <span>{danger ? '旗艦' : '海域 0' + (v.sector + 1) + ' / 03'} &ensp; {stage.name}</span>
          <progress aria-label={danger ? '旗艦の耐久' : '海域の進行度'} max={danger ? hp.boss : stage.duration}
            value={v.boss ?? v.elapsed} className={danger ? 'is-boss' : ''} />
        </div>
        <div className="tb-score">
          <b>{digits(v.score)}</b>
          {v.chain > 0 && <>
            <span>{v.chain} 連撃 ×{multiplier(v.chain)}</span>
            <i style={{ width: (100 * v.chainLeft / comboWindow) + '%' }} />
          </>}
        </div>
        <div className="tb-options">
          <SoundButton game={game} muted={v.muted} />
          <button className="tb-icon" aria-label="一時停止" onClick={game.pause}><Pause fill="currentColor" /></button>
        </div>
      </div>
      {tip && (
        <p className={'tb-hint' + (v.warning !== undefined ? ' danger' : '')}>
          <span role="status">{tip}</span>
          {v.warning !== undefined
            ? <span aria-hidden="true"> あと {v.warning.toFixed(1)} 秒</span>
            : v.boost > 0 && !v.notice && v.time >= 8 && v.elapsed >= 3 &&
              <span aria-hidden="true"> あと {Math.ceil(v.boost)} 秒</span>}
        </p>
      )}
      <div className="tb-gauges">
        <span><RotateCcw />ロール <kbd>Space</kbd> <b>{v.cooldown ? v.cooldown.toFixed(1) + ' 秒' : '可能'}</b></span>
        <span className={v.charge >= 100 ? 'ready' : ''}><Zap />波動砲 <kbd>X</kbd> <b>{v.charge}%</b></span>
      </div>
      <TouchPad game={game} view={v} />
    </>
  );
}

function Instructions({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} className="tb-dialog" onCancel={close} aria-labelledby="tb-instructions">
      <button className="tb-icon" aria-label="閉じる" onClick={close}><X /></button>
      <h2 id="tb-instructions">遊び方</h2>
      <p>3つの海域を飛び抜け、最後に待つ旗艦を倒そう。前進は自動。上下で高度を変え、敵弾と体当たりを避けよう。</p>
      <dl>
        <dt>移動</dt><dd>WASD・矢印キー ／ 左スティック</dd>
        <dt>連射</dt><dd>Z・左クリック ／ 射撃を長押し</dd>
        <dt>ロール</dt><dd>Space・Shift ／ ロール</dd>
        <dt>波動砲</dt><dd>X・右クリック ／ 波動砲</dd>
        <dt>一時停止</dt><dd>P・Esc ／ 右上の一時停止</dd>
        <dt>音の切替</dt><dd>M ／ スピーカーボタン</dd>
      </dl>
      <p><strong>照準は自動。</strong>マウスを重ねるとその敵を優先。6秒以内に次の敵を倒して連撃をつなぐと、得点は最大5倍に。</p>
      <p><strong>ロール中は無敵。</strong>敵弾をかすめてエネルギーを吸収。100%で敵弾を消し、全体を攻撃する波動砲が使えます。</p>
      <p><strong>金のリング</strong>で耐久が1回復し、5秒間連射速度が上昇。次の海域に入ると耐久が2回復します。</p>
    </dialog>
  );
}

export default function TideBreaker() {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [view, setView] = useState(() => snapshot(newFlight(), 'loading', readBest()));
  const [help, setHelp] = useState(false);
  const [full, setFull] = useState(false);
  const { phase, muted } = view;
  useEffect(() => {
    const game = mountGame(canvas.current!, overlay.current!, next => {
      setGame(game);
      setView(next);
    });
    const onFull = () => setFull(document.fullscreenElement === root.current);
    document.addEventListener('fullscreenchange', onFull);
    return () => {
      game.dispose();
      document.removeEventListener('fullscreenchange', onFull);
    };
  }, []);

  const start = () => game?.start();
  const openHelp = () => setHelp(true);
  const toggleFull = () => {
    const action = full ? document.exitFullscreen() : root.current?.requestFullscreen();
    void action?.catch(() => setFull(!!document.fullscreenElement));
  };
  const playing = phase === 'playing';
  const paused = phase === 'paused';
  return (
    <main className={'tb-root tb-' + phase} lang="ja" ref={root}>
      <canvas className="tb-canvas" ref={canvas} tabIndex={-1} aria-label="タイドブレイカーの飛行画面" />
      <canvas className="tb-overlay" ref={overlay} aria-hidden="true" />
      {!playing && <div className="tb-shade" />}
      {!playing && (
        <header className="tb-header">
          <Link href="/" className="tb-back"><ArrowLeft size={17} />トップに戻る</Link>
          <div className="tb-options">
            <SoundButton game={game} muted={muted} />
            {document.fullscreenEnabled && (
              <button className="tb-icon" aria-label={full ? '全画面を解除' : '全画面表示'} onClick={toggleFull}>
                {full ? <Minimize /> : <Maximize />}
              </button>
            )}
          </div>
        </header>
      )}
      {phase === 'title' && <>
        <section className="tb-hero">
          <Wordmark />
          <div className="tb-menu">
            <button className="tb-primary" onClick={start}><Play fill="currentColor" />出撃する<ChevronsRight /></button>
            <button className="tb-help" onClick={openHelp}><BookOpen />遊び方</button>
          </div>
        </section>
        <PageFooter className="tb-footer">
          <span><Trophy size={18} />最高スコア <b>{digits(view.best)}</b></span>
          <span><Target size={17} />3D 空戦シューティング</span>
        </PageFooter>
      </>}
      {game && playing && <Hud view={view} game={game} />}
      {game && (paused || phase === 'clear' || phase === 'over') && (
        <section className="tb-panel">
          <h2>{paused ? '一時停止' : phase === 'clear' ? '作戦成功' : '機体撃墜'}</h2>
          <div className="tb-results" role="status">
            <span>{view.record ? '最高スコア更新！' : 'スコア'}</span>
            <strong>{digits(view.score)}</strong>
            <span>撃破 {view.kills} 機  最大 {view.maxChain} 連撃  飛行 {clock(view.time)}</span>
          </div>
          <button className="tb-primary" autoFocus onClick={paused ? game.pause : start}>
            <Play fill="currentColor" />{paused ? '再開する' : '再出撃'}<ChevronsRight />
          </button>
          <div className="tb-submenu">
            {paused && <button onClick={start}><RotateCcw />最初から</button>}
            <button onClick={openHelp}><BookOpen />遊び方</button>
            <button onClick={game.title}><ChevronRight />タイトルへ</button>
          </div>
        </section>
      )}
      {phase === 'loading' && <p role="status" className="tb-status">飛行準備中…</p>}
      {phase === 'error' && <p role="status" className="tb-status">
        3D画面を開けません。WebGL 2 対応のブラウザで再読み込みしてください。
      </p>}
      {phase === 'interrupted' && <p role="status" className="tb-status">
        描画が中断されました。自動で復旧しない場合は再読み込みしてください。
      </p>}
      {help && <Instructions close={() => setHelp(false)} />}
    </main>
  );
}
