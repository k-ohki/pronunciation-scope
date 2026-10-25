# 発音スコープ for Mac

Web 版と同じ解析（スペクトログラム・フォルマント・ピッチ・母音マップ）を、SwiftUI のネイティブアプリにしたもの。

- **録音**: AVAudioEngine のタップでオーディオスレッドから直接取り込むので、描画や解析が重くても音が途切れない
- **お手本**: ElevenLabs Text-to-Speech で生成し、マイクを通さず PCM のまま取り込む（キーがなければ macOS 標準音声を同様に直接取り込む）
- **API キー**: macOS のキーチェーンに保存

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
`ELEVENLABS_API_KEY` 環境変数があれば、キーチェーン未設定時の初期値として使います。

## ElevenLabs の設定

画面右上の「ElevenLabs 設定」（または ⌘,）で API キーを保存し、「声の一覧を取得」で声を選びます。
既定は `eleven_multilingual_v2` / プリセット音声 Rachel。生成結果は `~/Library/Caches/PronunciationScope/tts` にキャッシュされ、
同じ文・声・モデルでは API を再度呼びません。

## 構成

```
Sources/ScopeCore/            Foundation のみ。Linux でもビルド可能
  DSP.swift                   定数・FFT・窓関数
  Take.swift                  録音 1 回分の逐次解析（ピッチ / LPC フォルマント）
  Heatmap.swift               配色とスペクトログラムのラスタライズ
  ElevenLabs.swift            TTS クライアントとディスクキャッシュ
  Content.swift / Synth.swift 練習データ・デモ音声
Sources/PronunciationScope/   SwiftUI アプリ
  AppModel.swift              状態と操作
  Audio.swift                 録音・再生・標準音声の取り込み
  Keychain.swift
  Views/                      Canvas による描画
App/                          Info.plist・entitlements
```
