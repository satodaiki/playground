import JoyaNoKane from "@/components/pages/JoyaNoKane";
// import WasmTerminal from '@/components/pages/WasmTerminal'
// import Tetlis from '@/components/pages/Tetlis';
// import Insider from "@/components/pages/Insider";
// チャットは電気通信事業法の確認が取れるまで一時的に非公開（コードは保持）。
// import Chat from "@/components/pages/Chat";
import JiyuGacha from "@/components/pages/JiyuGacha";
import FreeHaiku from "@/components/pages/FreeHaiku";
import VoiceAction from "@/components/pages/VoiceAction";
import SubscriptionScanner from "@/components/pages/SubscriptionScanner";
import TripPlanner from "@/components/pages/TripPlanner";
import SlidesLink from "@/components/atoms/SlidesLink";
import "@/App.css";

import { Link, Route, Switch } from "wouter";
import { lazy, Suspense } from "react";

// 各作品専用のアセットと3D描画ライブラリは他のルートで読み込まない。
const LeapToFreedom = lazy(() => import("@/components/pages/LeapToFreedom"));
const FreeBirds = lazy(() => import("@/components/pages/FreeBirds"));
const TideBreaker = lazy(() => import("@/components/pages/TideBreaker"));

// --- 1. 作品データの定義 ---
const PROJECTS = [
  {
    id: "joya",
    title: "除夜の鐘",
    description:
      "大晦日に作ったアプリ。ついてついてつきまくれ！目指せ108万回！",
    path: "/joya",
  },
  // 電気通信事業法の確認が取れるまで一時的に非公開。
  // {
  //   id: "chat",
  //   title: "チャット",
  //   description: "Peer.jsで作ったP2Pのリアルタイムチャットアプリ",
  //   path: "/chat",
  // },
  {
    id: "gacha",
    title: "JIYU GACHA（発想ガチャ）",
    description:
      "テーマ「自由」のハッカソン作品。領域×ターゲット×技術をガチャで引いて企画の種を出す。Rust→WASM製。",
    path: "/gacha",
  },
  {
    id: "haiku",
    title: "自由律俳句ジェネレーター",
    description:
      "テーマ「自由」を自由律で解釈。五・七・五に縛られず、語彙の組み合わせで一句を詠む。Rust→WASM製。",
    path: "/haiku",
  },
  {
    id: "leap",
    title: "LEAP TO FREEDOM（自由への跳躍）",
    description:
      "テーマ「自由」を重力からの解放で表現。ワンボタンで重力を反転し、迫る壁を避けて走り続けるランナー。Rust→WASM製。",
    path: "/leap",
  },
  {
    id: "birds",
    title: "FREE THE BIRDS（籠の外へ）",
    description:
      "テーマ「自由」を群れの創発で表現。籠を開けると200羽がboidsアルゴリズムで自己組織化して舞う。Rust→WASM製。",
    path: "/birds",
  },
  {
    id: "voice-action",
    title: "VoiceAction",
    description:
      "会話を記録し、5秒の沈黙をきっかけにWebLLMが次の話題を提案。会話は端末内だけに保存します。",
    path: "/voice-action",
  },
  {
    id: "subscription-scanner",
    title: "サブスク・スキャナー",
    description:
      "Google連携だけで、Gmailの請求メールから忘れていたサブスクと年間の見直し余地を自動発見します。",
    path: "/subscription-scanner",
  },
  // {
  //   id: 'insider',
  //   title: 'インサイダー',
  //   description: '好きなボドゲの一つ、インサイダーゲームをPeer.jsで実装しました。',
  //   path: '/insider'
  // },
  // {
  //   id: 'tetlis',
  //   title: 'テトリス',
  //   description: '大晦日といえば大掃除、大掃除といえば片付け、片付けといえばテトリス（？）ということで作りました。',
  //   path: '/tetlis'
  // },
  // 冷静に考えたらそんなに面白くなさそう
  // {
  //   id: 'wasm-terminal',
  //   title: 'Wasm Terminal',
  //   description: 'Web上でDockerコンテナを実行するためのターミナル。ぶっ壊してしまえ！！！',
  //   path: '/wasm-terminal'
  // },
  {
    id: "trip-planner",
    title: "旅の余白",
    description:
      "時間の棒をのばす、並べ替える。地図といっしょに、自分のペースで旅程を整えるツール。",
    path: "/trip-planner",
  },
  {
    id: "tide-breaker",
    title: "TIDE BREAKER（タイドブレイカー）",
    description:
      "群島の海を駆ける3D空戦シューティング。ロールで弾幕をすり抜け、波動砲で空の巨影に挑め！",
    path: "/tide-breaker",
  },
  {
    id: "coming-soon",
    title: "次の作品を制作中...",
    description: "現在、新しいアイデアを形にしています。お楽しみに！",
    path: "#", // 未実装や準備中の作品
  },
];

// --- 2. 各コンポーネント ---

// 作品カード
const ProjectCard = ({ project }: { project: (typeof PROJECTS)[0] }) => (
  <div className="group overflow-hidden rounded-2xl bg-white p-6 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl border border-gray-100 dark:bg-gray-800 dark:border-gray-700 dark:text-white">
    <h3 className="mb-2 text-xl font-bold text-gray-800 dark:text-white">
      {project.title}
    </h3>
    <p className="mb-4 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
      {project.description}
    </p>
    <Link
      href={project.path}
      className="inline-flex items-center font-semibold text-indigo-600 transition-colors duration-300 group-hover:text-indigo-500 dark:text-indigo-400 dark:group-hover:text-indigo-300"
    >
      作品を見る{" "}
      <span className="ml-1 transition-transform duration-300 group-hover:translate-x-1">
        →
      </span>
    </Link>
  </div>
);

// トップページ（作品一覧）
const TopPage = () => (
  <main className="min-h-screen bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-white">
    <div className="container mx-auto px-4 py-16">
      <header className="text-center mb-16">
        <h1 className="text-5xl font-extrabold tracking-tight text-gray-900 dark:text-white sm:text-6xl md:text-7xl">
          ナナオのあそびば
        </h1>
        <p className="mt-4 text-xl text-gray-600 dark:text-gray-400">
          個人的に作った作品を置いていきます。
        </p>
        <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">
          JIYU GACHA・自由律俳句・LEAP TO FREEDOM は、ハッカソン（テーマ「自由」）で制作した作品です。
        </p>
        <SlidesLink
          className="mt-6 inline-flex items-center gap-2 rounded-full border border-indigo-300 px-5 py-2 text-sm font-semibold text-indigo-600 transition-colors hover:bg-indigo-50 dark:border-indigo-700 dark:text-indigo-300 dark:hover:bg-indigo-950"
          label="📊 3作品の発表資料を見る"
        />
      </header>

      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {PROJECTS.map((p) => (
          <ProjectCard key={p.id} project={p} />
        ))}
      </section>
    </div>
  </main>
);

// --- 3. メインアプリ (ルーティング) ---
export default function App() {
  return (
    <Suspense fallback={<div role="status">読み込み中…</div>}>
      <Switch>
        <Route path="/" component={TopPage} />
        <Route path="/joya" component={JoyaNoKane} />
        {/* チャットは電気通信事業法の確認が取れるまで一時的に非公開 */}
        {/* <Route path="/chat" component={Chat} /> */}
        <Route path="/gacha" component={JiyuGacha} />
        <Route path="/haiku" component={FreeHaiku} />
        {/* フォントが取得できない場合も遅延読み込みのCSSを使えるよう、別に読み込む。 */}
        <Route path="/leap">
          <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anton&family=Space+Grotesk:wght@400;500;700&family=Space+Mono:wght@400;700&display=swap" />
          <LeapToFreedom />
        </Route>
        <Route path="/birds">
          <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Shippori+Mincho+B1:wght@700;800&family=Zen+Kaku+Gothic+New:wght@400;500&family=IBM+Plex+Mono:wght@400;500&display=swap" />
          <FreeBirds />
        </Route>
        <Route path="/voice-action" component={VoiceAction} />
        <Route path="/subscription-scanner" component={SubscriptionScanner} />
        <Route path="/trip-planner" component={TripPlanner} />
        <Route path="/tide-breaker" component={TideBreaker} />
        {/*<Route path="/insider" component={Insider} />*/}
        {/* <Route path="/wasm-terminal" component={WasmTerminal} /> */}
        {/* <Route path="/tetlis" component={Tetlis} /> */}
        {/* 404ページ */}
        <Route>
          <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-white text-2xl font-bold">
            404: ページが見つかりません
            <Link href="/">
              <a className="ml-4 text-indigo-600 dark:text-indigo-400 hover:underline">
                トップに戻る
              </a>
            </Link>
          </div>
        </Route>
      </Switch>
    </Suspense>
  );
}
