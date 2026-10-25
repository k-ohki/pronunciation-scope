import ScopeCore
import SwiftUI

/// ElevenLabs の設定 (⌘, またはギアボタン)
struct SettingsView: View {
    @EnvironmentObject var app: AppModel
    @State private var keyDraft = ""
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
                    Text(app.hasElevenLabs ? "設定済み（キーチェーンに保存）" : "未設定 — macOS 標準の音声を使います")
                        .font(.caption).foregroundStyle(.secondary)
                }
            } header: {
                Text("ElevenLabs")
            } footer: {
                Link("API キーの取得 (elevenlabs.io)", destination: URL(string: "https://elevenlabs.io/app/settings/api-keys")!)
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
                Text("生成した音声は ~/Library/Caches/PronunciationScope に保存され、同じ文・声・モデルでは再利用されます。")
                    .font(.caption).foregroundStyle(.secondary)
            }
        }
        .formStyle(.grouped)
        .frame(width: 520)
        .padding(.vertical, 8)
        .onAppear { keyDraft = app.apiKey }
    }

    private func saveKey() {
        app.apiKey = keyDraft.trimmingCharacters(in: .whitespacesAndNewlines)
        keyDraft = app.apiKey
    }

    private func label(_ v: ElevenLabsClient.Voice) -> String {
        let extra = [v.labels?["accent"], v.labels?["gender"]].compactMap { $0 }.joined(separator: ", ")
        return extra.isEmpty ? v.name : "\(v.name)（\(extra)）"
    }
}
