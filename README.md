# 発音スコープ (Pronunciation Scope)

お手本と自分の声を、**スペクトログラム・フォルマント・音の高さ**でリアルタイムに並べて比べ、
点数とその推移で反復練習するブラウザアプリ。サーバー不要。**録音した声は端末の外に出ません。**
外部と通信するのは、ElevenLabs を設定したときのお手本の生成だけです（送るのは英文と API キーのみ）。フォントも同梱しています。

- 上段にお手本、下段に録音中の自分。話している間、お手本上に「いまここ」の線が進み、自分の段にはお手本のフォルマントが太い帯で重なる
- 言い終わって黙ると自動停止して採点（母音の響き・子音・抑揚・長さ）。ずれの大きい区間を色の帯で表示
- 練習項目ごとに点数の推移をグラフ化。お手本（合成音声の録音・音声ファイル・自分の録音）と記録はこの端末（IndexedDB / localStorage）に保存
- お手本は ElevenLabs で自動生成できる（API キーは画面右の設定欄に入力。このブラウザにだけ保存）。生成した音声は IndexedDB にキャッシュし、同じ文・声・モデルでは API を呼ばない（クレジットを使うのは初回だけ）
- ブラウザの合成音声は端末内の声（`localService`）だけを使用

**公開URL**: https://k-ohki.github.io/pronunciation-scope/

**Mac アプリ版**: [mac/](mac/README.md)（SwiftUI。録音の安定化と ElevenLabs によるお手本生成に対応）

**iPad 版**: [ios/](ios/README.md)（Mac 版と同じコードを Xcode でビルド）

## 開発

```bash
npm install
npm run dev        # 開発サーバー
npm test           # DSP のユニットテスト (Vitest)
npm run build      # 型チェック + 本番ビルド → dist/
```

マイク入力は HTTPS または `localhost` が必要です（Pages・`npm run dev` はどちらも OK）。

## 公開 (GitHub Pages)

`main` への push で `.github/workflows/deploy.yml` が自動デプロイします。
初回のみ、リポジトリの **Settings → Pages → Source** を **GitHub Actions** に設定してください。

## 構成

```
src/
  content/   練習データ (ITEMS: 採点の重み含む) と母音の基準値。コンテンツ追加はここだけ
  dsp/       純粋な信号処理 (FFT / LPC フォルマント / ピッチ)。DOM 非依存でテスト可能
  score/     比較と採点。特徴量・DTW (録音後に 1 回)・リアルタイム追従 (1 フレーム 6 回の距離計算)
  store/     点数の記録 (localStorage)、お手本と ElevenLabs のキャッシュ (IndexedDB)
  practice.ts 練習の流れ (お手本の管理・自動停止・採点)
  audio/     AudioContext・録音・再生・TTS・ファイル読み込み
  render/    Canvas 描画 (スペクトログラム / ピッチ / 母音マップ)
  ui/        DOM のイベント配線
  state.ts   アプリ状態 (単一ストア)
  events.ts  audio → ui を疎結合にする小さなイベントバス
tests/       DSP・採点のテスト (合成音声で検証。リアルタイム解析の速度も計測)
mac/         macOS ネイティブ版 (Swift Package)
ios/         iPad 版の Xcode プロジェクト (mac/ のソースを共有)
```

設計の詳細と今後の拡張方針は [docs/architecture.md](docs/architecture.md)。

## 参考

母音の平均値: Hillenbrand et al. (1995), *Acoustic characteristics of American English vowels*.
