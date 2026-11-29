# アーキテクチャ

## 依存の向き

```
main.ts → ui → audio → dsp
              ↘ render ↗   (すべて state / events / content を参照可)
```

- **dsp/** は DOM・Web Audio に依存しない純粋関数/クラス。Node でテストできる。
- **audio/** はブラウザ API の薄いラッパー。UI を直接触らず `events.ts` 経由で通知する。
- **render/** は `state` を読んで Canvas に描くだけ（状態を変更しない）。
- **ui/** は DOM イベントを `state` / `audio` に配線する。

## データの流れ

マイク → `Recorder` が `Take.push()` → `Take.process()` が 8 ms ホップでフレーム (`spec`/`f0`/`F1-3`) を生成
→ 描画ループが `state.dirty` のときだけ再描画。録音終了時に `trimAndAnalyze` で無音を削って再解析。

## 拡張のしかた

| やりたいこと | 触る場所 |
| --- | --- |
| 練習する音・ヒントを足す | `src/content/items.ts` |
| 新しい可視化を足す | `src/render/` に描画関数を追加し `render/index.ts` から呼ぶ |
| 解析 (例: 強さ・長さ) を足す | `src/dsp/take.ts` の `Frame` を拡張し、`tests/` にテスト |
| 録音履歴・スコアの保存 | `src/storage/` を新設 (IndexedDB)。`state.you` の保存/復元から |
| ページ/ルーティング | `ui/` を画面単位に分割。規模が出たら Preact 等を導入し、`state` を store として流用 |

## 既知の課題 / TODO

- 録音は AudioWorklet（未対応環境は ScriptProcessor にフォールバック）。解析はまだメインスレッド（録音中に逐次解析し、停止時は解析済みフレームを切り出すだけ）
- 解析をメインスレッドで行っている → Web Worker 化（`Take` は DOM 非依存なので移しやすい）
- 母音マップ以外の子音の定量フィードバックがない
- Google Fonts を外部読み込み → セルフホスト（オフライン/PWA 化の前提）
