#if os(macOS)
import AppKit
#endif
import SwiftUI

@main
struct PronunciationScopeApp: App {
    @StateObject private var model = AppModel()

    init() {
        #if os(macOS)
        // `swift run` で起動したときも通常のアプリとして前面に出す
        NSApplication.shared.setActivationPolicy(.regular)
        #endif
    }

    var body: some Scene {
        #if os(macOS)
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
        #else
        WindowGroup {
            ContentView()
                .environmentObject(model)
                .preferredColorScheme(.light)
        }
        #endif
    }
}
