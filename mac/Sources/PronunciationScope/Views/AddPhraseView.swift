import SwiftUI

/// マイフレーズの追加: 自分で入力するか、Haiku にまとめて作ってもらう
struct AddPhraseView: View {
    @EnvironmentObject var app: AppModel
    @Environment(\.dismiss) private var dismiss
    @Binding var showSettings: Bool
    @State private var phrase = ""
    @State private var request = ""
    @State private var result: (count: Int, reason: String)?

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            Text("フレーズを追加").font(Theme.round(20, .heavy))

            VStack(alignment: .leading, spacing: 8) {
                Label("フレーズを入力", systemImage: "keyboard").font(Theme.round(14, .heavy))
                HStack(spacing: 10) {
                    TextField("例: Could you say that again?", text: $phrase)
                        .textFieldStyle(.roundedBorder)
                        .onSubmit(addPhrase)
                    Button(action: addPhrase) {
                        Text("追加").font(Theme.round(14, .heavy)).padding(.horizontal, 18).frame(height: 32)
                    }
                    .buttonStyle(GameButtonStyle(color: Theme.you))
                    .disabled(phrase.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }

            Divider()

            VStack(alignment: .leading, spacing: 8) {
                Label("Haiku で自動生成", systemImage: "sparkles").font(Theme.round(14, .heavy))
                Text("練習したい場面や音を書いてください。何個作るかは Haiku が決めます（個数を指定することもできます）。")
                    .font(Theme.round(12)).foregroundStyle(Theme.muted)
                    .fixedSize(horizontal: false, vertical: true)
                TextField("例: 空港のチェックインで使う表現 / R と L の区別 / th を含む短い文", text: $request, axis: .vertical)
                    .textFieldStyle(.roundedBorder)
                    .lineLimit(2...4)
                HStack(spacing: 10) {
                    if !app.hasAnthropic {
                        Image(systemName: "key.fill").foregroundStyle(Theme.muted)
                        Text("Claude の API キーが未設定です").font(Theme.round(12)).foregroundStyle(Theme.muted)
                    }
                    Button { openSettings() } label: {
                        Label(app.hasAnthropic ? "API キーを変更" : "API キーを設定", systemImage: "key")
                    }
                    .buttonStyle(SoftButtonStyle())
                    Spacer()
                    if app.isGeneratingPhrases { ProgressView().controlSize(.small) }
                    Button(action: generate) {
                        Text(app.isGeneratingPhrases ? "生成中…" : "生成")
                            .font(Theme.round(14, .heavy)).padding(.horizontal, 18).frame(height: 32)
                    }
                    .buttonStyle(GameButtonStyle(color: Theme.model))
                    .disabled(!app.hasAnthropic || app.isGeneratingPhrases
                              || request.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
                if let result {
                    VStack(alignment: .leading, spacing: 4) {
                        Label("\(result.count) 個のフレーズを追加しました", systemImage: "checkmark.circle.fill")
                            .font(Theme.round(13, .bold)).foregroundStyle(Theme.ink)
                        Text(result.reason).font(Theme.round(12)).foregroundStyle(Theme.muted)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .padding(12)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Theme.soft, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                } else if let failure = app.phraseError, !app.isGeneratingPhrases {
                    VStack(alignment: .leading, spacing: 8) {
                        Label(failure.message, systemImage: "exclamationmark.triangle.fill")
                            .font(Theme.round(12)).foregroundStyle(Theme.rec)
                            .fixedSize(horizontal: false, vertical: true)
                        if failure.isKeyProblem {
                            Button { openSettings() } label: {
                                Label("API キーを入力し直す", systemImage: "key.fill")
                                    .font(Theme.round(13, .heavy)).padding(.horizontal, 16).frame(height: 30)
                            }
                            .buttonStyle(GameButtonStyle(color: Theme.rec))
                        }
                    }
                    .padding(12)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Theme.rec.opacity(0.08), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                }
            }

            HStack {
                Spacer()
                Button("閉じる") { dismiss() }.keyboardShortcut(.cancelAction)
            }
        }
        .padding(24)
        .frame(width: 540)
        .foregroundStyle(Theme.ink)
    }

    private func addPhrase() {
        guard !phrase.trimmingCharacters(in: .whitespaces).isEmpty else { return }
        app.addPhrase(phrase)
        dismiss()
    }

    /// この画面を閉じてから設定を開く (iPad ではシートを重ねて出せない)
    private func openSettings() {
        dismiss()
        presentAfterDismiss { showSettings = true }
    }

    private func generate() {
        result = nil
        Task { result = await app.generatePhrases(request: request) }
    }
}
