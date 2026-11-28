import XCTest
@testable import ScopeCore

final class DSPTests: XCTestCase {
    func testFFTPeakBin() {
        let n = 256, k = 16
        var re = (0..<n).map { sin(2 * Double.pi * Double(k * $0) / Double(n)) }
        var im = [Double](repeating: 0, count: n)
        FFT.get(n).transform(&re, &im)
        let mags = (0..<n / 2).map { hypot(re[$0], im[$0]) }
        XCTAssertEqual(mags.firstIndex(of: mags.max()!), k)
    }

    func testPitchOfPureTone() {
        let sr = 16000.0
        let x = (0..<16000).map { Float(0.5 * sin(2 * Double.pi * 200 * Double($0) / sr)) }
        let t = analyze(x, sampleRate: sr)
        let f0s = t.frames.map(\.f0).filter { $0 > 0 }
        XCTAssertGreaterThan(f0s.count, 50)
        let mean = f0s.reduce(0, +) / Double(f0s.count)
        XCTAssertEqual(mean, 200, accuracy: 10)
    }

    func testTrimSilence() {
        let sr = 16000.0
        var x = [Float](repeating: 0, count: 32000)
        for i in 12800..<19200 { x[i] = Float(0.5 * sin(2 * Double.pi * 180 * Double(i) / sr)) }
        let trimmed = trimAndAnalyze(analyze(x, sampleRate: sr))
        XCTAssertLessThan(trimmed.duration, 0.8)
        XCTAssertGreaterThan(trimmed.duration, 0.4)
    }

    func testIncrementalPushMatchesBatch() {
        let sr = 16000.0
        let x = (0..<8000).map { Float(0.4 * sin(2 * Double.pi * 150 * Double($0) / sr)) }
        let live = Take(sampleRate: sr)
        for s in stride(from: 0, to: x.count, by: 512) {
            live.push(Array(x[s..<min(s + 512, x.count)]))
            live.process(budget: 0.001)
        }
        live.finish()
        let batch = analyze(x, sampleRate: sr)
        XCTAssertEqual(live.frames.count, batch.frames.count)
    }

    func testSynthDemoVowels() throws {
        let t = synthDemo()
        func at(_ s: Double) -> Frame { t.frames[Int((s / DSP.hopSec).rounded())] }
        XCTAssertGreaterThan(at(0.2).f0, 180)
        XCTAssertLessThan(at(1.4).f0, at(0.2).f0)
        let i = try XCTUnwrap(at(0.2).formants), a = try XCTUnwrap(at(0.8).formants)
        XCTAssertLessThan(i[0], a[0])      // i は F1 が低い
        XCTAssertGreaterThan(i[1], a[1])   // i は F2 が高い
    }

    func testRasterDrawsAllColumns() {
        let t = synthDemo()
        let r = SpectrogramRaster(take: t, mode: .wide, axis: .log)
        r.update(from: t)
        XCTAssertEqual(r.drawn, t.frames.count)
        XCTAssertEqual(r.pixels.count, r.width * r.height * 4)
        XCTAssertEqual(r.pixels[3], 255)
    }
}
