import ScopeCore
import SwiftUI
import UniformTypeIdentifiers

/// メイン画面: 左に練習カード + スコープ、右に母音マップ
struct ContentView: View {
    @EnvironmentObject var app: AppModel
    @State private var importSlot: Slot?
    @State private var showSettings = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                header
                chips
                HStack(alignment: .top, spacing: 16) {
                    VStack(alignment: .leading, spacing: 14) {
                        PracticeCard(importSlot: $importSlot)
                        VStack(spacing: 0) {
                            SpectrogramView().frame(height: 260)
                            Divider().overlay(Theme.line)
                            PitchView().frame(height: 78)
                        }
                        .clipShape(RoundedRectangle(cornerRadius: 10))
                        .overlay(RoundedRectangle(cornerRadius: 10).stroke(Theme.line))
                        OptionsBar()
                        HStack(alignment: .top, spacing: 12) {
                            TakeStrip(slot: .you, importSlot: $importSlot)
                            TakeStrip(slot: .model, importSlot: $importSlot)
                        }
                    }
                    .frame(maxWidth: .infinity)
                    VStack(spacing: 14) {
                        VowelCard()
                        HowToCard()
                    }
                    .frame(width: 380)
                }
            }
            .padding(20)
        }
        .background(Theme.bg)
        .foregroundStyle(Theme.fg)
        .fileImporter(isPresented: Binding(get: { importSlot != nil }, set: { if !$0 { importSlot = nil } }),
                      allowedContentTypes: [.audio]) { result in
            if case let .success(url) = result, let slot = importSlot { app.loadFile(url, into: slot) }
            importSlot = nil
        }
        .sheet(isPresented: $showSettings) {
            VStack(alignment: .trailing) {
                SettingsView()
                Button("閉じる") { showSettings = false }.keyboardShortcut(.cancelAction).padding()
            }
            .environmentObject(app)
        }
    }

    private var header: some View {
        HStack(alignment: .firstTextBaseline, spacing: 14) {
            Text("発音スコープ").font(.system(size: 22, weight: .bold))
            Text("声を録音して、スペクトログラム・フォルマント・音の高さで自分の英語の発音を見る。")
                .font(.system(size: 13)).foregroundStyle(Theme.muted)
            Spacer()
            Button { showSettings = true } label: { Label("ElevenLabs 設定", systemImage: "gearshape") }
                .buttonStyle(PanelButtonStyle())
        }
    }

    private var chips: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(ScopeCore.Content.items.indices, id: \.self) { i in
                    let on = i == app.itemIndex
                    Button { app.itemIndex = i } label: {
                        Text(ScopeCore.Content.items[i].words)
                            .font(Theme.word(15))
                            .padding(.horizontal, 14).padding(.vertical, 6)
                            .background(on ? Theme.you.opacity(0.14) : Theme.panel, in: Capsule())
                            .overlay(Capsule().stroke(on ? Theme.you : Theme.line))
                            .contentShape(Capsule())
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }
}

private struct PracticeCard: View {
    @EnvironmentObject var app: AppModel
    @Binding var importSlot: Slot?

    var body: some View {
        let item = app.item
        let recordingYou = app.liveSlot == .you
        Card {
            Text(item.focus.uppercased()).font(.system(size: 11)).tracking(1).foregroundStyle(Theme.you)
            HStack(alignment: .firstTextBaseline, spacing: 16) {
                Text(item.words).font(Theme.word(34, bold: true))
                Text(item.ipa).font(Theme.word(20)).foregroundStyle(Theme.muted)
            }
            Text(item.tip).foregroundStyle(Theme.tip).frame(maxWidth: 620, alignment: .leading)
                .fixedSize(horizontal: false, vertical: true)
            HStack(spacing: 8) {
                Button { app.toggleRecording(.you) } label: {
                    HStack(spacing: 8) {
                        RoundedRectangle(cornerRadius: recordingYou ? 2 : 5).fill(.white).frame(width: 10, height: 10)
                        Text(recordingYou ? "停止" : "録音")
                    }
                }
                .buttonStyle(PanelButtonStyle(prominent: Theme.rec))
                .keyboardShortcut(.space, modifiers: [])
                .disabled(app.isRecording && !recordingYou)

                Button("お手本を聞く") { app.listenToExample() }
                    .buttonStyle(PanelButtonStyle())
                    .disabled(app.isGenerating)
                Button(app.isGenerating ? "生成中…" : (app.hasElevenLabs ? "ElevenLabs でお手本を作る" : "合成音声をお手本にする")) {
                    app.generateModel()
                }
                .buttonStyle(PanelButtonStyle())
                .disabled(app.isGenerating || app.isRecording)
                .help("マイクを通さず、合成音声を直接お手本として取り込みます")
                Button("音声ファイル") { importSlot = .you }.buttonStyle(PanelButtonStyle())
            }
            Text(app.status)
                .font(.system(size: 13))
                .foregroundStyle(app.statusIsError ? Color(hex: 0xff9a9d) : Theme.muted)
                .frame(minHeight: 18, alignment: .leading)
        }
    }
}

private struct OptionsBar: View {
    @EnvironmentObject var app: AppModel

    var body: some View {
        HStack(spacing: 16) {
            HStack(spacing: 6) {
                Text("表示")
                Segmented(options: [(DisplayMode.wide, "フォルマント"), (.narrow, "倍音")], selection: $app.mode)
            }
            HStack(spacing: 6) {
                Text("周波数軸")
                Segmented(options: [(FreqAxis.lin, "リニア"), (.log, "対数")], selection: $app.axis)
            }
            Toggle("フォルマント", isOn: $app.showFormants).toggleStyle(.checkbox)
            ForEach(0..<3, id: \.self) { j in
                let name = "F\(j + 1)", color = [Theme.f1, Theme.f2, Theme.f3][j]
                HStack(spacing: 4) {
                    RoundedRectangle(cornerRadius: 2).fill(color).frame(width: 10, height: 10)
                    Text(name)
                }
            }
            Spacer()
        }
        .font(.system(size: 12))
        .foregroundStyle(Theme.muted)
    }
}

private struct TakeStrip: View {
    @EnvironmentObject var app: AppModel
    let slot: Slot
    @Binding var importSlot: Slot?

    var body: some View {
        let color = Theme.color(for: slot)
        let take = slot == .you ? app.you : app.model
        let recordingHere = app.liveSlot == slot
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(slot == .you ? "あなた" : "お手本").font(.system(size: 13, weight: .bold)).foregroundStyle(color)
                Spacer()
                Text(meta(take)).font(Theme.mono).foregroundStyle(Theme.muted).lineLimit(1).truncationMode(.middle)
            }
            MiniSpectrogram(slot: slot)
                .frame(height: 70)
                .onTapGesture { app.selected = slot }
            HStack(spacing: 6) {
                Button("▶ 再生") { app.play(slot) }.disabled(take == nil)
                if slot == .you {
                    Button("お手本にする") { app.moveYouToModel() }.disabled(take == nil)
                        .help("この録音をお手本に移す")
                } else {
                    Button(recordingHere ? "■ 停止" : "● 録音") { app.toggleRecording(.model) }
                        .disabled(app.isRecording && !recordingHere)
                    Button("ファイル") { importSlot = .model }
                }
            }
            .buttonStyle(PanelButtonStyle())
            .font(.system(size: 12))
        }
        .padding(10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.panel, in: RoundedRectangle(cornerRadius: 10))
        .overlay(RoundedRectangle(cornerRadius: 10).stroke(app.selected == slot ? color : Theme.line))
    }

    private func meta(_ t: Take?) -> String {
        guard let t else { return slot == .you ? "未録音" : "" }
        let dur = String(format: "%.2f s", t.duration)
        return slot == .you ? dur : "\(app.modelLabel) · \(dur)"
    }
}

private struct VowelCard: View {
    @EnvironmentObject var app: AppModel

    var body: some View {
        Card {
            HStack {
                Text("母音マップ（F1 × F2）").font(.system(size: 14, weight: .bold))
                Spacer()
                Segmented(options: [(VoiceType.male, "声 低め"), (.female, "声 高め")], selection: $app.voiceType)
            }
            VowelMapView()
            Text("点＝母音を発音している間の舌の位置の目安。左ほど舌が前（F2 高い）、下ほど口が大きく開く（F1 高い）。丸は米国英語話者の平均値（Hillenbrand ほか 1995）。")
                .font(.system(size: 12)).foregroundStyle(Theme.muted).fixedSize(horizontal: false, vertical: true)
        }
    }
}

private struct HowToCard: View {
    var body: some View {
        Card {
            Text("使い方").font(.system(size: 14, weight: .bold))
            VStack(alignment: .leading, spacing: 4) {
                Text("1. 上で練習する音を選ぶ")
                Text("2. 「お手本を聞く」で聞き、録音（Space）で発音。もう一度押すと停止")
                Text("3. 白・水色・緑の点（F1〜F3）と母音マップの点を、お手本と見比べる")
                Text("4. ElevenLabs の音声・音声ファイル・自分の録音を「お手本」に入れて並べて比較")
            }
            .font(.system(size: 13)).foregroundStyle(Theme.tip).fixedSize(horizontal: false, vertical: true)
            Text("フォルマント＝声道の共鳴。舌と唇の形で決まり、母音や R/L の違いがここに出ます。「倍音」表示にすると声の高さの縞が見えます。")
                .font(.system(size: 12)).foregroundStyle(Theme.muted).fixedSize(horizontal: false, vertical: true)
        }
    }
}
