import XCTest
@testable import ScopeCore

final class ClaudeClientTests: XCTestCase {
    func testPhrasesRequest() throws {
        let req = try ClaudeClient(apiKey: "KEY").phrasesRequest(request: "R と L")
        XCTAssertEqual(req.httpMethod, "POST")
        XCTAssertEqual(req.url?.absoluteString, "https://api.anthropic.com/v1/messages")
        XCTAssertEqual(req.value(forHTTPHeaderField: "x-api-key"), "KEY")
        XCTAssertEqual(req.value(forHTTPHeaderField: "anthropic-version"), "2023-06-01")
        let body = try JSONSerialization.jsonObject(with: req.httpBody!) as! [String: Any]
        XCTAssertEqual(body["model"] as? String, "claude-haiku-5-5")
        let messages = body["messages"] as! [[String: Any]]
        XCTAssertEqual(messages.first?["content"] as? String, "R と L")
        let config = body["output_config"] as! [String: Any]
        let format = config["format"] as! [String: Any]
        XCTAssertEqual(format["type"] as? String, "json_schema")
        let schema = format["schema"] as! [String: Any]
        XCTAssertEqual(schema["required"] as? [String], ["count_reason", "phrases"])
    }

    func testMissingKey() {
        XCTAssertThrowsError(try ClaudeClient(apiKey: "").phrasesRequest(request: "x")) {
            XCTAssertEqual($0 as? ClaudeClient.ClientError, .missingAPIKey)
        }
    }

    private func response(_ text: String, stop: String = "end_turn") -> Data {
        let obj: [String: Any] = [
            "content": [["type": "thinking", "thinking": ""], ["type": "text", "text": text]],
            "stop_reason": stop,
        ]
        return try! JSONSerialization.data(withJSONObject: obj)
    }

    func testParse() throws {
        let json = #"{"count_reason":"2 個で十分です。","phrases":[{"text":"right light","ipa":"/raɪt laɪt/","focus":"R と L","tip":"F3 を見る。","vowels":[]},{"text":"  ","ipa":"","focus":"","tip":"","vowels":[]}]}"#
        let g = try ClaudeClient.parse(response(json))
        XCTAssertEqual(g.countReason, "2 個で十分です。")
        XCTAssertEqual(g.phrases.map(\.text), ["right light"])
        let item = g.phrases[0].practiceItem()
        XCTAssertTrue(item.isCustom)
        XCTAssertEqual(item.say, "right light")
        XCTAssertEqual(item.focus, "R と L")
    }

    func testParseRefusalAndTruncation() {
        XCTAssertThrowsError(try ClaudeClient.parse(response("", stop: "refusal"))) {
            XCTAssertEqual($0 as? ClaudeClient.ClientError, .refusal)
        }
        XCTAssertThrowsError(try ClaudeClient.parse(response("{", stop: "max_tokens"))) {
            XCTAssertEqual($0 as? ClaudeClient.ClientError, .truncated)
        }
        XCTAssertThrowsError(try ClaudeClient.parse(response("not json"))) {
            XCTAssertEqual($0 as? ClaudeClient.ClientError, .malformed)
        }
    }

    func testCustomItemKeepsOnlyKnownVowels() {
        let item = PracticeItem.custom("sea", vowels: ["i", "x"])
        XCTAssertEqual(item.vowels, ["i"])
        XCTAssertNotEqual(item.id, PracticeItem.custom("sea").id)
    }

    func testErrorMessage() {
        let data = Data(#"{"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}"#.utf8)
        XCTAssertEqual(ClaudeClient.errorMessage(from: data), "Overloaded")
    }
}
