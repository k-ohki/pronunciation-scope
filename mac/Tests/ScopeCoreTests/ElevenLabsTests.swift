import XCTest
@testable import ScopeCore

final class ElevenLabsTests: XCTestCase {
    func testSpeechRequest() throws {
        let c = ElevenLabsClient(apiKey: "KEY", voiceID: "VOICE")
        let req = try c.speechRequest(text: "beat. bit.")
        XCTAssertEqual(req.httpMethod, "POST")
        XCTAssertEqual(req.url?.absoluteString, "https://api.elevenlabs.io/v1/text-to-speech/VOICE?output_format=pcm_24000")
        XCTAssertEqual(req.value(forHTTPHeaderField: "xi-api-key"), "KEY")
        let body = try JSONSerialization.jsonObject(with: req.httpBody!) as! [String: String]
        XCTAssertEqual(body["text"], "beat. bit.")
        XCTAssertEqual(body["model_id"], ElevenLabsClient.defaultModelID)
    }

    func testMissingKey() {
        XCTAssertThrowsError(try ElevenLabsClient(apiKey: "").speechRequest(text: "x")) {
            XCTAssertEqual($0 as? ElevenLabsClient.ClientError, .missingAPIKey)
        }
    }

    func testDecodePCM16() {
        let data = Data([0x00, 0x00, 0xFF, 0x7F, 0x00, 0x80, 0xFF, 0xFF])
        let pcm = ElevenLabsClient.decodePCM16(data)
        XCTAssertEqual(pcm.count, 4)
        XCTAssertEqual(pcm[0], 0)
        XCTAssertEqual(pcm[1], 32767 / 32768, accuracy: 1e-6)
        XCTAssertEqual(pcm[2], -1)
        XCTAssertEqual(pcm[3], -1 / 32768, accuracy: 1e-6)
    }

    func testErrorMessage() {
        let data = Data(#"{"detail":{"status":"quota_exceeded","message":"quota"}}"#.utf8)
        XCTAssertEqual(ElevenLabsClient.errorMessage(from: data), "quota")
    }

    func testVoiceDecoding() throws {
        let json = Data(#"{"voice_id":"abc","name":"Rachel","labels":{"accent":"american"}}"#.utf8)
        let v = try JSONDecoder().decode(ElevenLabsClient.Voice.self, from: json)
        XCTAssertEqual(v.voiceID, "abc")
        XCTAssertEqual(v.labels?["accent"], "american")
    }

    func testCacheRoundTrip() {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: dir) }
        let cache = TTSCache(directory: dir)
        let k = cache.key(text: "a", voiceID: "v", modelID: "m")
        XCTAssertNotEqual(k, cache.key(text: "b", voiceID: "v", modelID: "m"))
        XCTAssertNil(cache.load(k))
        cache.store([0.25, -0.5, 1], for: k)
        XCTAssertEqual(cache.load(k), [0.25, -0.5, 1])
    }

    func testMigrateFromOldCacheDirectory() {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: root) }
        let old = TTSCache(directory: root.appendingPathComponent("old"))
        let new = TTSCache(directory: root.appendingPathComponent("new"))
        let k = old.key(text: "a", voiceID: "v", modelID: "m")
        old.store([0.5, -0.25], for: k)
        new.migrate(from: old.directory)
        XCTAssertEqual(new.load(k), [0.5, -0.25])
        XCTAssertNil(old.load(k))
        XCTAssertFalse(FileManager.default.fileExists(atPath: old.directory.path))
    }
}
