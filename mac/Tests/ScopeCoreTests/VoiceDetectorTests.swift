import XCTest
@testable import ScopeCore

final class VoiceDetectorTests: XCTestCase {
    private let sr = 16000.0

    /// 33 ms ごとのチャンク (アプリのタイマーと同じ粒度)
    private func chunks(_ x: [Float]) -> [[Float]] {
        stride(from: 0, to: x.count, by: 528).map { Array(x[$0..<min(x.count, $0 + 528)]) }
    }

    private func noise(_ sec: Double, amp: Float = 0.002) -> [Float] {
        var seed: UInt32 = 1
        return (0..<Int(sec * sr)).map { _ in
            seed = seed &* 1664525 &+ 1013904223
            return (Float(seed) / Float(UInt32.max) - 0.5) * 2 * amp
        }
    }

    private func tone(_ sec: Double) -> [Float] {
        (0..<Int(sec * sr)).map { Float(0.2 * sin(2 * Double.pi * 180 * Double($0) / sr)) }
    }

    func testStartsOnVoiceAndEndsAfterSilence() {
        var d = VoiceDetector(sampleRate: sr)
        var events: [VoiceDetector.Event] = []
        for c in chunks(noise(0.5) + tone(0.6) + noise(1.5)) {
            let e = d.feed(c)
            if e != .none { events.append(e) }
            if e == .ended { break }
        }
        XCTAssertEqual(events, [.started, .ended])
        XCTAssertTrue(d.heardVoice)
    }

    func testTimesOutWithoutVoice() {
        var d = VoiceDetector(sampleRate: sr)
        d.waitLimit = 1
        let events = chunks(noise(1.5)).map { d.feed($0) }
        XCTAssertTrue(events.contains(.timeout))
        XCTAssertFalse(d.heardVoice)
    }

    func testShortPauseBetweenWordsDoesNotEnd() {
        var d = VoiceDetector(sampleRate: sr)
        let events = chunks(tone(0.4) + noise(0.4) + tone(0.4)).map { d.feed($0) }
        XCTAssertFalse(events.contains(.ended))
    }
}
