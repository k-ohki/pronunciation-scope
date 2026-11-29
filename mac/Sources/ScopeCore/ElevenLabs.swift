import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// ElevenLabs Text-to-Speech API の最小クライアント。
/// 出力は `pcm_24000` (16bit LE モノラル) を指定し、デコード不要で Take に流し込めるようにする。
public struct ElevenLabsClient: Sendable {
    public static let sampleRate = 24000.0
    public static let defaultModelID = "eleven_multilingual_v2"
    /// プリセット音声 "Rachel" (米国英語)
    public static let defaultVoiceID = "21m00Tcm4TlvDq8ikWAM"

    public var apiKey: String
    public var voiceID: String
    public var modelID: String
    public var baseURL: URL

    public init(apiKey: String, voiceID: String = defaultVoiceID, modelID: String = defaultModelID,
                baseURL: URL = URL(string: "https://api.elevenlabs.io")!) {
        self.apiKey = apiKey
        self.voiceID = voiceID
        self.modelID = modelID
        self.baseURL = baseURL
    }

    public struct Voice: Decodable, Identifiable, Hashable, Sendable {
        public let voiceID: String
        public let name: String
        public let labels: [String: String]?
        public var id: String { voiceID }

        enum CodingKeys: String, CodingKey {
            case voiceID = "voice_id", name, labels
        }
    }

    public enum ClientError: LocalizedError, Equatable {
        case missingAPIKey
        case http(status: Int, message: String)
        case emptyAudio

        public var errorDescription: String? {
            switch self {
            case .missingAPIKey: return "ElevenLabs の API キーが設定されていません。"
            case let .http(status, message):
                switch status {
                case 401: return "API キーが正しくありません (401)。"
                case 429: return "利用上限に達しました (429)。しばらく待つか、プランを確認してください。"
                default: return "ElevenLabs エラー (\(status)): \(message)"
                }
            case .emptyAudio: return "音声データが空でした。"
            }
        }
    }

    // MARK: - リクエスト

    public func speechRequest(text: String) throws -> URLRequest {
        guard !apiKey.isEmpty else { throw ClientError.missingAPIKey }
        var comps = URLComponents(url: baseURL.appendingPathComponent("v1/text-to-speech/\(voiceID)"), resolvingAgainstBaseURL: false)!
        comps.queryItems = [URLQueryItem(name: "output_format", value: "pcm_24000")]
        var req = URLRequest(url: comps.url!)
        req.httpMethod = "POST"
        req.setValue(apiKey, forHTTPHeaderField: "xi-api-key")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("audio/pcm", forHTTPHeaderField: "Accept")
        req.httpBody = try JSONSerialization.data(withJSONObject: ["text": text, "model_id": modelID])
        return req
    }

    public func voicesRequest() throws -> URLRequest {
        guard !apiKey.isEmpty else { throw ClientError.missingAPIKey }
        var req = URLRequest(url: baseURL.appendingPathComponent("v1/voices"))
        req.setValue(apiKey, forHTTPHeaderField: "xi-api-key")
        return req
    }

    // MARK: - 呼び出し

    /// テキストを合成し、24 kHz のモノラル PCM (Float) を返す
    public func synthesize(text: String, session: URLSession = .shared) async throws -> [Float] {
        let data = try await send(speechRequest(text: text), session: session)
        let pcm = Self.decodePCM16(data)
        if pcm.isEmpty { throw ClientError.emptyAudio }
        return pcm
    }

    public func voices(session: URLSession = .shared) async throws -> [Voice] {
        struct Response: Decodable { let voices: [Voice] }
        let data = try await send(voicesRequest(), session: session)
        return try JSONDecoder().decode(Response.self, from: data).voices
    }

    private func send(_ req: URLRequest, session: URLSession) async throws -> Data {
        let (data, response) = try await session.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else {
            throw ClientError.http(status: status, message: Self.errorMessage(from: data))
        }
        return data
    }

    // MARK: - ユーティリティ

    /// 16bit リトルエンディアン PCM → Float (-1...1)
    public static func decodePCM16(_ data: Data) -> [Float] {
        let count = data.count / 2
        var out = [Float](repeating: 0, count: count)
        data.withUnsafeBytes { raw in
            for i in 0..<count {
                let lo = UInt16(raw[2 * i]), hi = UInt16(raw[2 * i + 1])
                out[i] = Float(Int16(bitPattern: lo | hi << 8)) / 32768
            }
        }
        return out
    }

    /// エラーレスポンス ({"detail": {"message": ...}} など) から読みやすい文言を取り出す
    static func errorMessage(from data: Data) -> String {
        if let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
            if let detail = obj["detail"] as? [String: Any], let msg = detail["message"] as? String { return msg }
            if let detail = obj["detail"] as? String { return detail }
        }
        return String(decoding: data.prefix(300), as: UTF8.self)
    }
}

/// 生成した音声のディスクキャッシュ (同じ文・声・モデルなら API を呼ばない)
public struct TTSCache: Sendable {
    public let directory: URL

    public init(directory: URL) {
        self.directory = directory
    }

    /// ~/Library/Application Support/PronunciationScope/tts
    /// (Caches は空き容量が減ると OS に消され、作り直しで ElevenLabs のクレジットを使うので置かない)
    public static var standard: TTSCache {
        let fm = FileManager.default
        let support = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? URL(fileURLWithPath: NSTemporaryDirectory())
        let cache = TTSCache(directory: support.appendingPathComponent("PronunciationScope/tts", isDirectory: true))
        if let caches = fm.urls(for: .cachesDirectory, in: .userDomainMask).first {
            cache.migrate(from: caches.appendingPathComponent("PronunciationScope/tts", isDirectory: true))
        }
        return cache
    }

    /// 以前の保存場所 (Caches) に残っている音声を移す。移し終えたら古いフォルダを消す
    public func migrate(from old: URL) {
        let fm = FileManager.default
        guard old.standardizedFileURL != directory.standardizedFileURL,
              let files = try? fm.contentsOfDirectory(at: old, includingPropertiesForKeys: nil), !files.isEmpty
        else { return }
        try? fm.createDirectory(at: directory, withIntermediateDirectories: true)
        for f in files where f.pathExtension == "f32" {
            let dest = directory.appendingPathComponent(f.lastPathComponent)
            if fm.fileExists(atPath: dest.path) { try? fm.removeItem(at: f) } else { try? fm.moveItem(at: f, to: dest) }
        }
        if (try? fm.contentsOfDirectory(atPath: old.path))?.isEmpty ?? false { try? fm.removeItem(at: old) }
    }

    public func key(text: String, voiceID: String, modelID: String) -> String {
        // FNV-1a 64bit (依存なしで安定したファイル名にする)
        var h: UInt64 = 0xcbf29ce484222325
        for b in "\(voiceID)|\(modelID)|\(text)".utf8 { h = (h ^ UInt64(b)) &* 0x100000001b3 }
        return String(format: "%016llx", h)
    }

    private func url(for key: String) -> URL { directory.appendingPathComponent(key + ".f32") }

    public func load(_ key: String) -> [Float]? {
        guard let data = try? Data(contentsOf: url(for: key)), !data.isEmpty else { return nil }
        return data.withUnsafeBytes { Array($0.bindMemory(to: Float.self)) }
    }

    public func store(_ samples: [Float], for key: String) {
        try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let data = samples.withUnsafeBufferPointer { Data(buffer: $0) }
        try? data.write(to: url(for: key), options: .atomic)
    }
}
