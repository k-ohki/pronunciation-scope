# 発音スコープ (Pronunciation Scope)

日本語話者がつまずきやすい英語の音（R/L、TH、V/B、F/H、母音の対など10組）を、
**聞き分け → 発音 → 文** の順に練習するブラウザアプリ。サーバー不要。

**公開URL**: https://k-ohki.github.io/pronunciation-scope/

## 練習のしかた

| タブ | やること | 仕組み |
|---|---|---|
| コツ | 2つの音の口・舌の動かし方と、日本語話者がやりがちな置き換え | — |
| 聞き分け | 読み上げられた語が最小対のどちらかを選ぶ（10問） | 高変動音声訓練 (HVPT) にならい、毎回ちがう英語の声・速さで読み上げ。苦手な語を優先して出題 |
| 発音 | 1語ずつ言い、狙った語として伝わったかを判定 | ブラウザの音声認識の候補から「狙った語／相手の語／どちらでもない」を判定。自分の声とお手本を交互に聞ける |
| 文で練習 | 対象の音を含む文を読み、伝わらなかった語を色で表示 | 認識結果と手本の文を語単位で対応づけ |

正答率は項目ごとにこの端末の localStorage に保存され、一覧で「次はこれ」を提示します。

### 対応ブラウザ

- 聞き分け: 読み上げ (Web Speech Synthesis) に対応した主要ブラウザ。声の種類は OS に入っている英語音声に依存します。
- 発音・文の判定: 音声認識 (Web Speech Recognition) に対応した Chrome / Edge / Safari。Chrome では音声が Google のサーバーで処理されます。Firefox は判定非対応。

## 開発

```bash
npm install
npm run dev        # 開発サーバー
npm test           # 判定・出題・記録ロジックのテスト (Vitest)
npm run build      # 型チェック + 本番ビルド → dist/
```

マイク入力は HTTPS または `localhost` が必要です。

## 構成

```
src/
  content/contrasts.ts  練習データ（最小対・文・口の動かし方）。内容の追加はここだけ
  core/                 DOM 非依存の純粋ロジック（判定・出題・学習記録）。tests/ でテスト
  audio/                読み上げ・音声認識・録音
  ui/                   画面（一覧 / 各練習タブ）
  styles/main.css
```

`main` への push で GitHub Pages に自動デプロイします。

`mac/` と `ios/` は旧版（スペクトログラム表示）のネイティブアプリで、このWeb版とは独立しています。

## 参考

- Logan, Lively & Pisoni (1991); Lively et al. (1994) — 日本語話者の /r/–/l/ 高変動音声訓練
- Uchihara, Karas & Thomson — HVPT のメタ分析
