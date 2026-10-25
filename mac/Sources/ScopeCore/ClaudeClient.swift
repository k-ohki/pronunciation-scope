import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// Claude Messages API の最小クライアント。練習フレーズを JSON スキーマ付きで生成する。
/// 何個作るかもモデルに任せ、その理由も返してもらう
public struct ClaudeClient: Sendable {
    public static let defaultModel = "claude-haiku-5-5"
    /// 1 回で受け取るフレーズの上限 (多すぎる指定への歯止め)
    public static let maxPhrases = 15

    public var apiKey: String
    public var model: String
    public var baseURL: URL

    public init(apiKey: String, model: String = defaultModel, baseURL: URL = URL(string: "https://api.anthropic.com")!) {
        self.apiKey = apiKey
        self.model = model
        self.baseURL = baseURL
    }

    public struct Phrase: Decodable, Equatable, Sendable {
        public let text: String
        public let ipa: String
        public let focus: String
        public let tip: String
        public let vowels: [String]

        public func practiceItem() -> PracticeItem {
            .custom(text, ipa: ipa, focus: focus, vowels: vowels, tip: tip)
        }
    }

    public struct Generated: Decodable, Equatable, Sendable {
        /// この個数にした理由
        public let countReason: String
        public let phrases: [Phrase]

        enum CodingKeys: String, CodingKey {
            case countReason = "count_reason", phrases
        }
    }

    public enum ClientError: LocalizedError, Equatable {
        case missingAPIKey
        case http(status: Int, message: String)
        case refusal
        case truncated
        case malformed

        public var errorDescription: String? {
            switch self {
            case .missingAPIKey: return "Claude の API キーが設定されていません。設定画面で入力してください。"
            case let .http(status, message):
                switch status {
                case 401, 403: return "Claude の API キーが正しくないか、使えません (\(status))。入力し直してください。"
                case 429: return "Claude の利用上限に達しました (429)。しばらく待ってから再度お試しください。"
                case 529: return "Claude が混み合っています (529)。しばらく待ってから再度お試しください。"
                default: return "Claude エラー (\(status)): \(message)"
                }
            case .refusal: return "このリクエストではフレーズを生成できませんでした。内容を変えてお試しください。"
            case .truncated: return "生成結果が途中で切れました。もう少し範囲を絞ってお試しください。"
            case .malformed: return "生成結果を読み取れませんでした。もう一度お試しください。"
            }
        }
    }

    static let system = """
    You write English pronunciation practice phrases for an adult Japanese speaker. The app records the learner \
    and shows their spectrogram, formants F1-F3, pitch contour and an F1/F2 vowel chart next to a text-to-speech model \
    of the same phrase, so phrases should make the targeted sound differences visible there.

    Decide how many phrases to write from the request: enough to cover it with useful variety, without padding. \
    Usually that is 3 to 10. If the request names a number, use it, up to \(maxPhrases). Explain the number you chose \
    in count_reason as one Japanese sentence.

    For each phrase:
    - text: the English phrase exactly as it should be spoken. Natural, and short enough for one breath (under about 4 seconds).
    - ipa: General American IPA between slashes.
    - focus: a short Japanese label for the pronunciation point, under 15 characters.
    - tip: one or two Japanese sentences on how to say it and what to look for in the spectrogram, formants, pitch or vowel chart.
    - vowels: the monophthongs from the allowed list in the stressed syllables that matter for this phrase. Empty if none matter.

    Write Japanese in a plain, neutral register for adults.
    """

    /// 出力の JSON スキーマ (vowels は母音マップにある記号だけ)
    static var schema: [String: Any] {
        let phrase: [String: Any] = [
            "type": "object",
            "additionalProperties": false,
            "required": ["text", "ipa", "focus", "tip", "vowels"],
            "properties": [
                "text": ["type": "string"],
                "ipa": ["type": "string"],
                "focus": ["type": "string"],
                "tip": ["type": "string"],
                "vowels": ["type": "array", "items": ["type": "string", "enum": Vowels.order]],
            ],
        ]
        return [
            "type": "object",
            "additionalProperties": false,
            "required": ["count_reason", "phrases"],
            "properties": [
                "count_reason": ["type": "string"],
                "phrases": ["type": "array", "items": phrase],
            ],
        ]
    }

    // MARK: - リクエスト

    public func phrasesRequest(request: String) throws -> URLRequest {
        guard !apiKey.isEmpty else { throw ClientError.missingAPIKey }
        var req = URLRequest(url: baseURL.appendingPathComponent("v1/messages"))
        req.httpMethod = "POST"
        req.timeoutInterval = 120
        req.setValue(apiKey, forHTTPHeaderField: "x-api-key")
        req.setValue("2023-06-01", forHTTPHeaderField: "anthropic-version")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let body: [String: Any] = [
            "model": model,
            "max_tokens": 16000,
            "system": Self.system,
            "messages": [["role": "user", "content": request]],
            "output_config": [
                "effort": "medium",
                "format": ["type": "json_schema", "schema": Self.schema],
            ],
        ]
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        return req
    }

    // MARK: - 呼び出し

    /// 依頼文 (例: 「空港で使う表現」「R と L の区別」) からフレーズを生成する
    public func generatePhrases(request: String, session: URLSession = .shared) async throws -> Generated {
        let (data, response) = try await session.data(for: phrasesRequest(request: request))
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else {
            throw ClientError.http(status: status, message: Self.errorMessage(from: data))
        }
        return try Self.parse(data)
    }

    /// Messages API のレスポンスから、スキーマに沿った JSON (text ブロック) を取り出す
    static func parse(_ data: Data) throws -> Generated {
        struct Block: Decodable { let type: String; let text: String? }
        struct Response: Decodable {
            let content: [Block]
            let stopReason: String?
            enum CodingKeys: String, CodingKey { case content, stopReason = "stop_reason" }
        }
        guard let r = try? JSONDecoder().decode(Response.self, from: data) else { throw ClientError.malformed }
        switch r.stopReason {
        case "refusal": throw ClientError.refusal
        case "max_tokens": throw ClientError.truncated
        default: break
        }
        guard let text = r.content.first(where: { $0.type == "text" })?.text,
              let g = try? JSONDecoder().decode(Generated.self, from: Data(text.utf8))
        else { throw ClientError.malformed }
        let phrases = g.phrases
            .filter { !$0.text.trimmingCharacters(in: .whitespaces).isEmpty }
            .prefix(maxPhrases)
        return Generated(countReason: g.countReason, phrases: Array(phrases))
    }

    /// エラーレスポンス ({"error": {"message": ...}}) から読みやすい文言を取り出す
    static func errorMessage(from data: Data) -> String {
        if let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let err = obj["error"] as? [String: Any], let msg = err["message"] as? String { return msg }
        return String(decoding: data.prefix(300), as: UTF8.self)
    }
}

