import AppKit
import SwiftUI

@main
struct PronunciationScopeApp: App {
    @StateObject private var model = AppModel()

    init() {
        // `swift run` で起動したときも通常のアプリとして前面に出す
        NSApplication.shared.setActivationPolicy(.regular)
    }

    var body: some Scene {
        WindowGroup("発音スコープ") {
            ContentView()
                .environmentObject(model)
                .frame(minWidth: 1180, minHeight: 800)
                .preferredColorScheme(.light)
        }
        .windowStyle(.hiddenTitleBar)

        Settings {
            SettingsView()
                .environmentObject(model)
                .preferredColorScheme(.light)
        }
    }
}
