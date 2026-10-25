import ScopeCore
import SwiftUI
import UniformTypeIdentifiers

/// メイン画面: 左にステージ一覧、中央に「お手本 vs あなた」と操作、右に母音マップと録音の履歴。
/// 幅が足りないとき (iPad の縦向きなど) は右の列を下に回してスクロールにする
struct ContentView: View {
    @EnvironmentObject var app: AppModel
    @State private var importing = false
    @State private var showSettings = false
    @State private var showAddPhrase = false

    var body: some View {
        GeometryReader { geo in
            let wide = geo.size.width >= 1100
            HStack(spacing: 0) {
                StageList(showAddPhrase: $showAddPhrase)
                    .frame(width: wide ? 230 : 210)
                if wide {
                    VStack(spacing: 14) {
                        LessonCard()
                        CompareCard(importing: $importing, showSettings: $showSettings)
                        ControlDock()
                    }
                    .padding(.vertical, 18).padding(.horizontal, 16)
                    .frame(maxWidth: .infinity)
                    VStack(spacing: 14) {
                        VowelCard()
                        HistoryCard()
                    }
                    .padding(.vertical, 18).padding(.trailing, 18)
                    .frame(width: 320)
                } else {
                    ScrollView {
                        VStack(spacing: 14) {
                            LessonCard()
                            CompareCard(importing: $importing, showSettings: $showSettings)
                                .frame(height: 470)
                            ControlDock()
                            HStack(alignment: .top, spacing: 14) {
                                VowelCard()
                                HistoryCard().frame(height: 380)
                            }
                        }
                        .padding(16)
                    }
                    .frame(maxWidth: .infinity)
                }
            }
        }
        .background(Theme.bg)
        .foregroundStyle(Theme.ink)
        .fileImporter(isPresented: $importing, allowedContentTypes: [.audio]) { result in
            if case let .success(url) = result { app.loadModelFile(url) }
        }
        .sheet(isPresented: $showSettings) {
            VStack(alignment: .trailing) {
                SettingsView()
                Button("閉じる") { showSettings = false }.keyboardShortcut(.cancelAction).padding()
            }
            .environmentObject(app)
        }
        .sheet(isPresented: $showAddPhrase) {
            AddPhraseView(showSettings: $showSettings).environmentObject(app)
        }
    }
}

// MARK: - 左: ステージ一覧

private struct StageList: View {
    @EnvironmentObject var app: AppModel
    @Binding var showAddPhrase: Bool

    /// Mac ではタイトルバーを隠しているので、ウインドウボタンの分だけ下げる
    #if os(macOS)
    static let topInset: CGFloat = 40
    #else
    static let topInset: CGFloat = 16
    #endif

    var body: some View {
        let items = app.items
        let builtin = ScopeCore.Content.items.count
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                Image(systemName: "waveform.circle.fill")
                    .font(.system(size: 26))
                    .foregroundStyle(Theme.you)
                Text("発音スコープ").font(Theme.round(18, .heavy))
            }
            .padding(.horizontal, 8).padding(.bottom, 12)
            ScrollView {
                VStack(alignment: .leading, spacing: 6) {
                    header("ステージ")
                    ForEach(0..<builtin, id: \.self) { i in
                        row(i, items[i])
                    }
                    HStack {
                        header("マイフレーズ")
                        Spacer()
                        Button { showAddPhrase = true } label: {
                            Image(systemName: "plus").font(.system(size: 12, weight: .heavy))
                        }
                        .buttonStyle(SoftButtonStyle(color: Theme.ink))
                        .help("フレーズを追加（⌘N）")
                        .keyboardShortcut("n", modifiers: .command)
                    }
                    .padding(.top, 12)
                    if items.count == builtin {
                        Button { showAddPhrase = true } label: {
                            Text("好きなフレーズを入力するか、\nHaiku で自動生成できます")
                                .font(Theme.round(11)).foregroundStyle(Theme.muted)
                                .multilineTextAlignment(.leading)
                                .padding(10)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Theme.line, style: StrokeStyle(lineWidth: 1.5, dash: [4])))
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                    }
                    ForEach(builtin..<items.count, id: \.self) { i in
                        row(i, items[i])
                            .contextMenu {
                                Button("削除", role: .destructive) { app.deleteCustom(items[i]) }
                            }
                    }
                }
                .padding(.bottom, 12)
            }
        }
        .padding(.top, StageList.topInset).padding(.horizontal, 12)
        .frame(maxHeight: .infinity, alignment: .top)
        .background(Theme.side)
    }

    private func header(_ text: String) -> some View {
        Text(text).font(Theme.round(11, .bold)).foregroundStyle(Theme.muted).padding(.horizontal, 10)
    }

    private func row(_ i: Int, _ item: PracticeItem) -> some View {
        let on = i == app.itemIndex
        let count = app.state(of: item).attempts.count
        return Button { app.itemIndex = i } label: {
            HStack(spacing: 10) {
                Group {
                    if item.isCustom { Image(systemName: "text.bubble.fill").font(.system(size: 12)) } else { Text("\(i + 1)") }
                }
                    .font(Theme.round(13, .heavy))
                    .foregroundStyle(on ? .white : Theme.muted)
                    .frame(width: 28, height: 28)
                    .background(Circle().fill(on ? Theme.you : Color.white))
                VStack(alignment: .leading, spacing: 1) {
                    Text(item.words).font(Theme.round(14, .bold)).lineLimit(1)
                    if !item.focus.isEmpty {
                        Text(item.focus).font(Theme.round(11)).foregroundStyle(Theme.muted).lineLimit(1)
                    }
                }
                Spacer(minLength: 0)
                if count > 0 {
                    Text("\(count)")
                        .font(Theme.round(10, .heavy))
                        .foregroundStyle(Theme.you)
                        .padding(.horizontal, 6).padding(.vertical, 2)
                        .background(Theme.you.opacity(0.12), in: Capsule())
                        .help("録音 \(count) 回")
                }
            }
            .padding(.horizontal, 8).padding(.vertical, 7)
            .background(on ? Color.white : .clear, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .shadow(color: .black.opacity(on ? 0.07 : 0), radius: 6, y: 2)
            .contentShape(RoundedRectangle(cornerRadius: 14))
        }
        .buttonStyle(.plain)
    }
}

// MARK: - 中央: 練習カード

private struct LessonCard: View {
    @EnvironmentObject var app: AppModel

    var body: some View {
        let item = app.item
        Card {
            HStack(alignment: .center, spacing: 14) {
                step("chevron.left", key: .leftArrow) { app.previous() }
                VStack(alignment: .leading, spacing: 8) {
                    HStack(spacing: 8) {
                        if !item.focus.isEmpty {
                            Text(item.focus)
                                .font(Theme.round(12, .heavy))
                                .foregroundStyle(Theme.you)
                                .padding(.horizontal, 10).padding(.vertical, 4)
                                .background(Theme.you.opacity(0.12), in: Capsule())
                        }
                        Text(item.isCustom ? "マイフレーズ" : "ステージ \(app.itemIndex + 1) / \(ScopeCore.Content.items.count)")
                            .font(Theme.round(12, .medium)).foregroundStyle(Theme.muted)
                        Spacer()
                        if item.isCustom {
                            Button { app.deleteCustom(item) } label: { Label("削除", systemImage: "trash") }
                                .buttonStyle(SoftButtonStyle(color: Theme.muted))
                        }
                    }
                    let long = item.words.count > 22
                    if long {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(item.words).font(Theme.round(28, .heavy)).lineLimit(2).minimumScaleFactor(0.6)
                            if !item.ipa.isEmpty { Text(item.ipa).font(Theme.round(16, .medium)).foregroundStyle(Theme.muted).lineLimit(1) }
                        }
                    } else {
                        HStack(alignment: .firstTextBaseline, spacing: 14) {
                            Text(item.words).font(Theme.round(38, .heavy)).lineLimit(1).minimumScaleFactor(0.6)
                            Text(item.ipa).font(Theme.round(19, .medium)).foregroundStyle(Theme.muted).lineLimit(1)
                        }
                    }
                    if !item.tip.isEmpty {
                        HStack(alignment: .top, spacing: 8) {
                            Image(systemName: "lightbulb.fill").foregroundStyle(Theme.loop)
                            Text(item.tip).font(Theme.round(13)).fixedSize(horizontal: false, vertical: true)
                        }
                        .padding(.horizontal, 12).padding(.vertical, 9)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Theme.soft, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    }
                }
                step("chevron.right", key: .rightArrow) { app.next() }
            }
        }
    }

    private func step(_ icon: String, key: KeyEquivalent, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: icon).font(.system(size: 16, weight: .heavy)).frame(width: 36, height: 36)
        }
        .buttonStyle(GameButtonStyle(color: Color(hex: 0xB9BECA), round: true))
        .keyboardShortcut(key, modifiers: [])
        .help("前後のステージへ（← →）")
    }
}

// MARK: - 中央: お手本とあなたを並べて比べる

private struct CompareCard: View {
    @EnvironmentObject var app: AppModel
    @Binding var importing: Bool
    @Binding var showSettings: Bool

    var body: some View {
        let span = app.compareSpan
        Card(padding: 14) {
            HStack(spacing: 10) {
                Text("比較").font(Theme.round(15, .heavy))
                Spacer()
                if app.showFormants {
                    ForEach(0..<3, id: \.self) { j in
                        HStack(spacing: 4) {
                            Circle().fill([Theme.f1, Theme.f2, Theme.f3][j])
                                .overlay(Circle().stroke(Theme.line))
                                .frame(width: 9, height: 9)
                            Text("F\(j + 1)").font(Theme.round(11, .bold)).foregroundStyle(Theme.muted)
                        }
                    }
                }
                OptionsButton(importing: $importing, showSettings: $showSettings)
            }
            Lane(isModel: true, span: span)
            Lane(isModel: false, span: span)
            HStack(spacing: 10) {
                Text("音の高さ")
                    .font(Theme.round(11, .bold)).foregroundStyle(Theme.muted)
                    .frame(width: Lane.controlWidth)
                PitchCompareView(model: app.model, you: app.youTake, span: span)
            }
            .frame(height: 74)
        }
        .frame(maxHeight: .infinity)
    }
}

private struct Lane: View {
    @EnvironmentObject var app: AppModel
    /// 左の操作列の幅。音の高さの見出しもこれに揃えて、時間軸を縦に合わせる
    static let controlWidth: CGFloat = 100

    let isModel: Bool
    let span: Double

    var body: some View {
        let take = isModel ? app.model : app.youTake
        let color = isModel ? Theme.model : Theme.you
        HStack(spacing: 10) {
            VStack(spacing: 4) {
                HStack(spacing: 8) {
                    Button { isModel ? app.listenModel() : app.playShown() } label: {
                        Image(systemName: app.isPlaying(take) ? "speaker.wave.2.fill" : "play.fill")
                            .font(.system(size: 16, weight: .heavy))
                            .frame(width: 42, height: 42)
                    }
                    .buttonStyle(GameButtonStyle(color: color, round: true))
                    .disabled(!isModel && (app.shownAttempt == nil || app.isRecording))
                    .help(isModel ? "お手本を再生（M）" : "選択中の録音を再生（P）")
                    if !isModel {
                        let stoppable = app.isRecording && !app.looping
                        Button { app.recordOnce() } label: {
                            Image(systemName: stoppable ? "stop.fill" : "mic.fill")
                                .font(.system(size: 16, weight: .heavy))
                                .frame(width: 42, height: 42)
                        }
                        .buttonStyle(GameButtonStyle(color: Theme.rec, round: true))
                        .disabled(app.looping)
                        .help("録音（R）。発話が終わると自動で停止します")
                    }
                }
                Text(isModel ? "お手本" : "自分").font(Theme.round(12, .heavy)).foregroundStyle(color)
            }
            .frame(width: Lane.controlWidth)
            ZStack(alignment: .topLeading) {
                SpectrogramLane(take: take, span: span, empty: emptyText)
                if let meta {
                    Text(meta)
                        .font(Theme.round(11, .bold))
                        .foregroundStyle(.white)
                        .padding(.horizontal, 9).padding(.vertical, 4)
                        .background(color.opacity(0.85), in: Capsule())
                        .padding(8)
                }
            }
        }
        .frame(minHeight: 96, maxHeight: .infinity)
    }

    private var emptyText: String {
        if isModel { return app.isPreparingModel ? "お手本を準備中…" : "お手本がありません" }
        return "録音すると、ここに自分の声が表示されます"
    }

    private var meta: String? {
        if isModel {
            guard let m = app.model else { return nil }
            return "\(app.modelLabel) · " + String(format: "%.1f 秒", m.duration) + (app.slow ? " · 0.7 倍速" : "")
        }
        if app.isRecording { return app.phase == .recording ? "● 録音中" : "● 待機中" }
        guard let a = app.shownAttempt else { return nil }
        return "テイク \(a.number) · " + String(format: "%.1f 秒", a.take.duration)
    }
}

/// 表示の細かい設定やお手本の差し替えはここにまとめる
private struct OptionsButton: View {
    @EnvironmentObject var app: AppModel
    @Binding var importing: Bool
    @Binding var showSettings: Bool
    @State private var open = false

    var body: some View {
        Button { open.toggle() } label: {
            Label("表示とお手本", systemImage: "slider.horizontal.3")
        }
        .buttonStyle(SoftButtonStyle())
        .popover(isPresented: $open, arrowEdge: .top) {
            // iPad では画面の残りが狭いと全部入らないので、スクロールできるようにする
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Text("表示").font(Theme.round(13, .heavy))
                    row("スペクトログラム") {
                        Segmented(options: [(DisplayMode.wide, "フォルマント"), (.narrow, "倍音")], selection: $app.mode)
                    }
                    row("周波数軸") {
                        Segmented(options: [(FreqAxis.lin, "リニア"), (.log, "対数")], selection: $app.axis)
                    }
                    Toggle("フォルマント（F1〜F3）を表示", isOn: $app.showFormants)
                    Divider()
                    Text("お手本").font(Theme.round(13, .heavy))
                    Text(app.model == nil ? "未作成" : app.modelLabel).font(Theme.round(12)).foregroundStyle(Theme.muted)
                    HStack {
                        Button("再生成") { app.regenerateModel() }
                        Button("音声ファイルを読み込む…") { closeThen { importing = true } }
                    }
                    Divider()
                    Button("API キーの設定（ElevenLabs / Claude）…") { closeThen { showSettings = true } }
                }
                .font(Theme.round(12))
                .padding(18)
            }
            .frame(width: 320)
            .frame(idealHeight: 360, maxHeight: 520)
        }
    }

    /// メニューを閉じてから次の画面を出す。iPad ではメニューが閉じきる前に出したシートは表示されない
    private func closeThen(_ action: @escaping () -> Void) {
        open = false
        presentAfterDismiss(action)
    }

    private func row<C: View>(_ title: String, @ViewBuilder _ control: () -> C) -> some View {
        HStack {
            Text(title).font(Theme.round(12)).foregroundStyle(Theme.muted)
            Spacer()
            control()
        }
    }
}

// MARK: - 中央下: 操作

private struct ControlDock: View {
    @EnvironmentObject var app: AppModel

    var body: some View {
        Card(padding: 16) {
            VStack(spacing: 14) {
                StatusBubble()
                HStack(alignment: .top, spacing: 26) {
                    DockButton(icon: "speaker.wave.2.fill", title: "お手本", key: "m", color: Theme.model) { app.listenModel() }
                    Button { app.toggleLoop() } label: {
                        HStack(spacing: 12) {
                            Image(systemName: app.looping ? "stop.fill" : "repeat")
                                .font(.system(size: 22, weight: .heavy))
                            VStack(alignment: .leading, spacing: 1) {
                                Text(app.looping ? "ストップ" : "反復練習").font(Theme.round(19, .heavy))
                                Text("Space").font(Theme.round(11, .bold)).opacity(0.85)
                            }
                        }
                        .padding(.horizontal, 30)
                        .frame(height: 64)
                    }
                    .buttonStyle(GameButtonStyle(color: app.looping ? Theme.ink : Theme.loop))
                    .keyboardShortcut(.space, modifiers: [])
                    .help("お手本 → 発音（発話の終了で自動停止）→ 確認 を繰り返します")
                    DockButton(icon: app.isRecording && !app.looping ? "stop.fill" : "mic.fill",
                               title: app.isRecording && !app.looping ? "停止" : "録音",
                               key: "r", color: Theme.rec) { app.recordOnce() }
                        .disabled(app.looping)
                    DockButton(icon: "play.fill", title: "再生", key: "p", color: Theme.you) { app.playShown() }
                        .disabled(app.shownAttempt == nil || app.isRecording)
                }
                HStack(spacing: 22) {
                    Toggle(isOn: $app.slow) { Label("お手本を 0.7 倍速で再生", systemImage: "tortoise.fill") }
                    Toggle(isOn: $app.replayYou) { Label("録音後に自動再生", systemImage: "arrow.uturn.backward") }
                }
                .toggleStyle(.switch)
                .controlSize(.small)
                .font(Theme.round(12, .medium))
                .foregroundStyle(Theme.muted)
            }
            .frame(maxWidth: .infinity)
        }
    }
}

private struct DockButton: View {
    let icon: String
    let title: String
    let key: KeyEquivalent
    let color: Color
    let action: () -> Void

    var body: some View {
        VStack(spacing: 4) {
            Button(action: action) {
                Image(systemName: icon).font(.system(size: 20, weight: .heavy)).frame(width: 56, height: 56)
            }
            .buttonStyle(GameButtonStyle(color: color, round: true))
            .keyboardShortcut(key, modifiers: [])
            Text(title).font(Theme.round(12, .bold))
            Text(String(key.character).uppercased())
                .font(Theme.round(10, .heavy)).foregroundStyle(Theme.muted)
                .frame(width: 18, height: 16)
                .background(Theme.soft, in: RoundedRectangle(cornerRadius: 4))
                .overlay(RoundedRectangle(cornerRadius: 4).stroke(Theme.line))
        }
    }
}

/// 現在の状態と次の操作を表示する
private struct StatusBubble: View {
    @EnvironmentObject var app: AppModel

    var body: some View {
        let (icon, text, color) = content
        VStack(spacing: 10) {
            if app.looping { steps }
            HStack(spacing: 10) {
                Image(systemName: icon).font(.system(size: 17, weight: .heavy)).foregroundStyle(color)
                Text(text).font(Theme.round(15, .bold)).lineLimit(2)
                if app.isRecording { LevelMeter(level: app.level, active: app.phase == .recording) }
            }
            .padding(.horizontal, 18).frame(minHeight: 42)
            .background(color.opacity(0.12), in: Capsule())
        }
        .animation(.easeInOut(duration: 0.2), value: app.phase)
    }

    private var content: (String, String, Color) {
        switch app.phase {
        case .preparing: return ("hourglass", "お手本を準備中…", Theme.model)
        case .playingModel: return ("ear.fill", "お手本を再生中", Theme.model)
        case .listening: return ("mic.fill", "発音してください", Theme.rec)
        case .recording: return ("waveform", "録音中… 発話が終わると自動で停止します", Theme.rec)
        case .playingYou: return ("speaker.wave.2.fill", "自分の録音を再生中", Theme.you)
        case .idle:
            return app.messageIsError
                ? ("exclamationmark.triangle.fill", app.message, Theme.rec)
                : ("sparkles", app.message, Theme.loop)
        }
    }

    /// 反復練習の 3 ステップ
    private var steps: some View {
        let active: Int? = switch app.phase {
        case .preparing, .playingModel: 0
        case .listening, .recording: 1
        case .playingYou: 2
        case .idle: nil
        }
        let labels = [("1", "お手本", Theme.model), ("2", "発音", Theme.rec), ("3", "確認", Theme.you)]
        return HStack(spacing: 6) {
            ForEach(labels.indices, id: \.self) { i in
                let (n, label, color) = labels[i]
                let on = active == i
                HStack(spacing: 5) {
                    Text(n).font(Theme.round(11, .heavy))
                        .foregroundStyle(on ? color : .white)
                        .frame(width: 18, height: 18)
                        .background(Circle().fill(on ? .white : Theme.muted.opacity(0.5)))
                    Text(label).font(Theme.round(12, .heavy))
                }
                .foregroundStyle(on ? .white : Theme.muted)
                .padding(.horizontal, 10).padding(.vertical, 4)
                .background(on ? color : Theme.soft, in: Capsule())
                if i < 2 { Image(systemName: "chevron.right").font(.system(size: 10, weight: .heavy)).foregroundStyle(Theme.line) }
            }
        }
    }
}

private struct LevelMeter: View {
    let level: Float
    let active: Bool

    var body: some View {
        let v = CGFloat(min(1, (Double(level) / 0.2).squareRoot()))
        Capsule().fill(Theme.line)
            .frame(width: 90, height: 8)
            .overlay(alignment: .leading) {
                Capsule().fill(active ? Theme.rec : Theme.muted).frame(width: max(8, 90 * v))
            }
            .animation(.linear(duration: 0.05), value: level)
    }
}

// MARK: - 右: 母音マップと録音の履歴

private struct VowelCard: View {
    @EnvironmentObject var app: AppModel

    var body: some View {
        Card(padding: 14) {
            HStack {
                Text("母音マップ").font(Theme.round(15, .heavy))
                Spacer()
                Segmented(options: [(VoiceType.male, "声 低め"), (.female, "声 高め")], selection: $app.voiceType)
            }
            VowelMapView()
            HStack(spacing: 12) {
                legend(Theme.model, "お手本")
                legend(Theme.you, "自分")
                Text("丸＝米国英語の平均").foregroundStyle(Theme.muted)
            }
            .font(Theme.round(11, .medium))
        }
    }

    private func legend(_ color: Color, _ text: String) -> some View {
        HStack(spacing: 4) {
            Circle().fill(color).frame(width: 8, height: 8)
            Text(text)
        }
    }
}

private struct HistoryCard: View {
    @EnvironmentObject var app: AppModel

    var body: some View {
        Card(padding: 14) {
            HStack {
                Text("録音一覧").font(Theme.round(15, .heavy))
                Spacer()
                if !app.attempts.isEmpty {
                    Button("すべて削除") { app.clearAttempts() }.buttonStyle(SoftButtonStyle(color: Theme.muted))
                }
            }
            if app.attempts.isEmpty {
                VStack(spacing: 8) {
                    Image(systemName: "mic.badge.plus").font(.system(size: 26)).foregroundStyle(Theme.line)
                    Text("録音はここに保存されます。\nクリックで再生・比較できます。")
                        .multilineTextAlignment(.center)
                        .font(Theme.round(12)).foregroundStyle(Theme.muted)
                }
                .frame(maxWidth: .infinity).padding(.vertical, 18)
            } else {
                ScrollView {
                    VStack(spacing: 6) {
                        ForEach(app.attempts) { row($0) }
                    }
                }
            }
            Spacer(minLength: 0)
        }
    }

    private func row(_ a: Attempt) -> some View {
        let on = app.shownAttempt?.number == a.number
        return Button { app.play(a) } label: {
            HStack(spacing: 10) {
                Text("\(a.number)")
                    .font(Theme.round(12, .heavy))
                    .foregroundStyle(on ? .white : Theme.you)
                    .frame(width: 26, height: 26)
                    .background(Circle().fill(on ? Theme.you : Theme.you.opacity(0.12)))
                VStack(alignment: .leading, spacing: 1) {
                    Text("テイク \(a.number)").font(Theme.round(13, .bold))
                    Text(String(format: "%.1f 秒", a.take.duration) + (a.meanF0 > 0 ? " · \(Int(a.meanF0.rounded())) Hz" : ""))
                        .font(Theme.round(11)).foregroundStyle(Theme.muted)
                }
                Spacer(minLength: 0)
                MiniSpectrogram(take: a.take).frame(width: 84, height: 30)
                Image(systemName: app.isPlaying(a.take) ? "speaker.wave.2.fill" : "play.circle.fill")
                    .font(.system(size: 18)).foregroundStyle(Theme.you)
            }
            .padding(8)
            .background(on ? Theme.you.opacity(0.07) : Theme.soft, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(on ? Theme.you.opacity(0.5) : .clear, lineWidth: 1.5))
            .contentShape(RoundedRectangle(cornerRadius: 12))
        }
        .buttonStyle(.plain)
        .disabled(app.isRecording)
    }
}
