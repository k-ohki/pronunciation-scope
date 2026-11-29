import ScopeCore
import SwiftUI

/// ElevenLabs と Claude の設定 (⌘, または「表示とお手本」から)
struct SettingsView: View {
    @EnvironmentObject var app: AppModel
    @State private var keyDraft = ""
    @State private var claudeDraft = ""
    @State private var loading = false

    var body: some View {
        Form {
            Section {
                SecureField("API キー", text: $keyDraft)
                    .onSubmit(saveKey)
                HStack {
                    Button("保存", action: saveKey).disabled(keyDraft == app.apiKey)
                    Button("削除") { keyDraft = ""; saveKey() }.disabled(app.apiKey.isEmpty)
                    Spacer()
                    Text(app.hasElevenLabs ? "設定済み（キーチェーンに保存）" : "未設定 — 端末標準の音声を使います")
                        .font(.caption).foregroundStyle(.secondary)
                }
            } header: {
                Text("ElevenLabs")
            } footer: {
                Link("API キーの取得 (elevenlabs.io)", destination: URL(string: "https://elevenlabs.io/app/settings/api-keys")!)
                    .font(.caption)
            }

            Section {
                SecureField("API キー", text: $claudeDraft)
                    .onSubmit(saveClaudeKey)
                HStack {
                    Button("保存", action: saveClaudeKey).disabled(claudeDraft == app.anthropicKey)
                    Button("削除") { claudeDraft = ""; saveClaudeKey() }.disabled(app.anthropicKey.isEmpty)
                    Spacer()
                    Text(app.hasAnthropic ? "設定済み（キーチェーンに保存）" : "未設定 — フレーズの自動生成は使えません")
                        .font(.caption).foregroundStyle(.secondary)
                }
            } header: {
                Text("Claude（フレーズの自動生成・\(ClaudeClient.defaultModel)）")
            } footer: {
                Link("API キーの取得 (console.anthropic.com)", destination: URL(string: "https://console.anthropic.com/settings/keys")!)
                    .font(.caption)
            }

            Section("音声") {
                HStack {
                    Picker("声", selection: $app.voiceID) {
                        if !app.voices.contains(where: { $0.voiceID == app.voiceID }) {
                            Text(app.voiceName).tag(app.voiceID)
                        }
                        ForEach(app.voices) { v in
                            Text(label(v)).tag(v.voiceID)
                        }
                    }
                    .onChange(of: app.voiceID) { id in
                        if let v = app.voices.first(where: { $0.voiceID == id }) { app.voiceName = v.name }
                    }
                    Button(loading ? "取得中…" : "声の一覧を取得") {
                        loading = true
                        Task { await app.loadVoices(); loading = false }
                    }
                    .disabled(!app.hasElevenLabs || loading)
                }
                TextField("モデル ID", text: $app.modelID)
                Text("生成した音声は ~/Library/Application Support/PronunciationScope に保存され、同じ文・声・モデルでは再利用されます（OS に自動で消されません）。")
                    .font(.caption).foregroundStyle(.secondary)
            }
        }
        .formStyle(.grouped)
        #if os(iOS)
        // iPad のフォームでは、1 行に並べたボタンが行のタップで全部反応してしまう
        // (「保存」を押すと「削除」も走ってキーが消える)。borderless にすると個別に押せる
        .buttonStyle(.borderless)
        #endif
        .frame(width: 520)
        .padding(.vertical, 8)
        .onAppear { keyDraft = app.apiKey; claudeDraft = app.anthropicKey }
    }

    private func saveKey() {
        app.apiKey = keyDraft.trimmingCharacters(in: .whitespacesAndNewlines)
        keyDraft = app.apiKey
    }

    private func saveClaudeKey() {
        app.anthropicKey = claudeDraft.trimmingCharacters(in: .whitespacesAndNewlines)
        claudeDraft = app.anthropicKey
    }

    private func label(_ v: ElevenLabsClient.Voice) -> String {
        let extra = [v.labels?["accent"], v.labels?["gender"]].compactMap { $0 }.joined(separator: ", ")
        return extra.isEmpty ? v.name : "\(v.name)（\(extra)）"
    }
}
