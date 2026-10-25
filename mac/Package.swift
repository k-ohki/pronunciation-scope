// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "PronunciationScope",
    platforms: [.macOS(.v13), .iOS(.v16)],
    products: [
        .executable(name: "PronunciationScope", targets: ["PronunciationScope"]),
        .library(name: "ScopeCore", targets: ["ScopeCore"]),
    ],
    targets: [
        // 信号処理・コンテンツ・ElevenLabs クライアント (Foundation のみに依存)
        .target(name: "ScopeCore"),
        // SwiftUI + AVFoundation の macOS アプリ本体
        .executableTarget(name: "PronunciationScope", dependencies: ["ScopeCore"]),
        .testTarget(name: "ScopeCoreTests", dependencies: ["ScopeCore"]),
    ]
)
