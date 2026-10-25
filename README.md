# 発音スコープ (Pronunciation Scope)

声を録音して、**スペクトログラム・フォルマント・音の高さ**で自分の英語の発音を「見る」ブラウザアプリ。
サーバー不要。音声は端末の外に出ません。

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
  content/   練習データ (ITEMS) と母音の基準値。コンテンツ追加はここだけ
  dsp/       純粋な信号処理 (FFT / LPC フォルマント / ピッチ)。DOM 非依存でテスト可能
  audio/     AudioContext・録音・再生・TTS・ファイル読み込み
  render/    Canvas 描画 (スペクトログラム / ピッチ / 母音マップ)
  ui/        DOM のイベント配線
  state.ts   アプリ状態 (単一ストア)
  events.ts  audio → ui を疎結合にする小さなイベントバス
tests/       DSP のテスト
mac/         macOS ネイティブ版 (Swift Package)
ios/         iPad 版の Xcode プロジェクト (mac/ のソースを共有)
```

設計の詳細と今後の拡張方針は [docs/architecture.md](docs/architecture.md)。

## 参考

母音の平均値: Hillenbrand et al. (1995), *Acoustic characteristics of American English vowels*.
