# 発音スコープ for Mac

Web 版と同じ解析（スペクトログラム・フォルマント・ピッチ・母音マップ）を、SwiftUI のネイティブアプリにしたもの。

- **録音**: AVAudioEngine のタップでオーディオスレッドから直接取り込むので、描画や解析が重くても音が途切れない
- **お手本**: ElevenLabs Text-to-Speech で生成し、マイクを通さず PCM のまま取り込む（キーがなければ macOS 標準音声を同様に直接取り込む）
- **フレーズ生成**: Claude Haiku に練習フレーズを作ってもらう（個数も Haiku が決める）
- **API キー**: ElevenLabs・Claude とも macOS のキーチェーンに保存

## 使い方

左のステージから練習する音を選び、**Space** で反復練習を開始します。
お手本 → 発音（声を検出して録音し、発話が終わると自動で停止）→ 自分の声の再生 を、もう一度 Space を押すまで繰り返します。
左の「マイフレーズ」の ＋（⌘N）から、好きなフレーズを入力して練習できます。
Claude の API キーを設定すると、「空港で使う表現」「R と L の区別」のように練習したい内容を書くだけで、
Haiku（`claude-haiku-5-5`）がフレーズを発音記号・注目点・ヒント付きで生成します。何個作るかも Haiku が決め、その理由を表示します。
マイフレーズは右クリック、または練習カードの「削除」で消せます。

録音は右の「録音一覧」にステージごとに最大 8 回分保存され、クリックで聞き比べできます。「自分」欄の再生ボタンの隣にも録音ボタンがあります。

| キー | 操作 |
| --- | --- |
| Space | 反復練習の開始・停止 |
| M | お手本を聞く |
| R | 1 回録音（発話が終わると自動で停止） |
| P | 選んでいる録音を再生 |
| ← → | 前後のステージへ |

## 入手

GitHub Actions の「macOS app」ワークフローの成果物 `PronunciationScope-mac.zip` をダウンロードして展開します。
署名は公証なしのアドホック署名なので、初回は Finder で右クリック →「開く」、または:

```bash
xattr -dr com.apple.quarantine PronunciationScope.app
```

## ビルド（macOS 13 以降・Xcode 15 以降）

```bash
cd mac
swift test                    # ScopeCore のテスト
./scripts/build-app.sh        # build/PronunciationScope.app を作成
open build/PronunciationScope.app
```

開発中は `swift run` でも起動できます（マイク権限はターミナルに対して求められます）。
`ELEVENLABS_API_KEY`・`ANTHROPIC_API_KEY` 環境変数があれば、キーチェーン未設定時の初期値として使います。

## ElevenLabs の設定

画面右上の「ElevenLabs 設定」（または ⌘,）で API キーを保存し、「声の一覧を取得」で声を選びます。
既定は `eleven_multilingual_v2` / プリセット音声 Rachel。生成結果は `~/Library/Application Support/PronunciationScope/tts` に保存され、
同じ文・声・モデルでは API を再度呼びません（OS に自動で消される Caches には置きません。以前の Caches の分は初回起動時に移します）。

## 構成

```
Sources/ScopeCore/            Foundation のみ。Linux でもビルド可能
  DSP.swift                   定数・FFT・窓関数
  Take.swift                  録音 1 回分の逐次解析（ピッチ / LPC フォルマント）
  Heatmap.swift               配色とスペクトログラムのラスタライズ
  ElevenLabs.swift            TTS クライアントとディスクキャッシュ
  ClaudeClient.swift          Haiku による練習フレーズ生成 (JSON スキーマ出力)
  VoiceDetector.swift         録音の自動開始・停止のための発話検出
  Content.swift / Synth.swift 練習データ・デモ音声
Sources/PronunciationScope/   SwiftUI アプリ
  AppModel.swift              状態と操作
  Audio.swift                 録音・再生・標準音声の取り込み
  Keychain.swift
  Views/                      Canvas による描画
App/                          Info.plist・entitlements
```
