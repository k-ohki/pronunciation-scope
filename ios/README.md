# 発音スコープ for iPad

Mac 版（[mac/](../mac/README.md)）と同じ SwiftUI のコードを、iPad 向けにビルドするための Xcode プロジェクトです。
アプリのソースは `../mac/Sources/PronunciationScope` を共有し、信号処理は Swift Package の `ScopeCore` を使います。

## ビルド（Xcode 26 以降・iPadOS 26.6 以降）

1. `ios/PronunciationScope.xcodeproj` を Xcode で開く
2. ターゲット **PronunciationScope** → **Signing & Capabilities** で **Team** に自分の Apple ID のチームを選ぶ
   （Bundle Identifier `io.github.k-ohki.PronunciationScope` が使えない場合は、自分用の ID に変える）
3. 実行先に接続した iPad を選んで ▶︎（⌘R）

初回起動時にマイクの使用許可を求められます。無料の Apple ID で署名したアプリは 7 日で期限が切れるので、そのときは再度ビルドしてください。

## 画面

- 横向き（幅 1100pt 以上）: Mac 版と同じ 3 列
- 縦向き: ステージ一覧の右に練習カード・比較・操作を並べ、母音マップと録音一覧は下にスクロール
- 外付けキーボードがあれば Space / M / R / P / ← → のショートカットも使えます

## プロジェクトの作り直し

`project.yml` が元の定義です。ソースのファイル構成を変えたときなどは [XcodeGen](https://github.com/yonaskolb/XcodeGen) で作り直します。

```bash
cd ios && xcodegen generate
```
