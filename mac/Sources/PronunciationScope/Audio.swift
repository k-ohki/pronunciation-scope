import AVFoundation
import ScopeCore

#if os(iOS)
/// iPad では再生と録音を同じセッションで扱い、音はスピーカーから出す
enum AudioSession {
    static func configure() {
        let s = AVAudioSession.sharedInstance()
        try? s.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetoothA2DP])
        try? s.setActive(true)
    }
}
#endif

/// マイク録音。AVAudioEngine のタップ (オーディオスレッド) でサンプルを受け取り、
/// UI スレッドの解析とは独立させることで音切れを防ぐ。
final class Recorder {
    enum RecorderError: LocalizedError {
        case permissionDenied, noInput

        var errorDescription: String? {
            switch self {
            case .permissionDenied: return Recorder.permissionHint
            case .noInput: return "マイク入力が見つかりません。"
            }
        }
    }

    #if os(macOS)
    static let permissionHint = "マイクの使用が許可されていません。システム設定 → プライバシーとセキュリティ → マイク で許可してください。"
    #else
    static let permissionHint = "マイクの使用が許可されていません。設定 → プライバシーとセキュリティ → マイク で許可してください。"
    #endif

    private let engine = AVAudioEngine()
    private let lock = NSLock()
    private var pending: [Float] = []
    private(set) var isRunning = false

    static func requestPermission() async -> Bool {
        switch AVCaptureDevice.authorizationStatus(for: .audio) {
        case .authorized: return true
        case .notDetermined: return await AVCaptureDevice.requestAccess(for: .audio)
        default: return false
        }
    }

    /// 録音を開始し、入力のサンプルレートを返す
    func start() throws -> Double {
        let input = engine.inputNode
        let format = input.outputFormat(forBus: 0)
        guard format.sampleRate > 0, format.channelCount > 0 else { throw RecorderError.noInput }
        lock.lock(); pending.removeAll(); lock.unlock()
        input.installTap(onBus: 0, bufferSize: 2048, format: format) { [weak self] buffer, _ in
            guard let self, let ch = buffer.floatChannelData else { return }
            let samples = UnsafeBufferPointer(start: ch[0], count: Int(buffer.frameLength))
            self.lock.lock()
            self.pending.append(contentsOf: samples)
            self.lock.unlock()
        }
        engine.prepare()
        do {
            try engine.start()
        } catch {
            input.removeTap(onBus: 0)
            throw error
        }
        isRunning = true
        return format.sampleRate
    }

    /// 前回以降に届いたサンプルを取り出す
    func drain() -> [Float] {
        lock.lock(); defer { lock.unlock() }
        let out = pending
        pending.removeAll(keepingCapacity: true)
        return out
    }

    func stop() {
        guard isRunning else { return }
        engine.inputNode.removeTap(onBus: 0)
        engine.stop()
        isRunning = false
    }
}

/// Take の再生 (rate < 1 で音の高さを変えずにゆっくり)
final class Player {
    private let engine = AVAudioEngine()
    private let node = AVAudioPlayerNode()
    private let timePitch = AVAudioUnitTimePitch()
    private var generation = 0

    init() {
        engine.attach(node)
        engine.attach(timePitch)
    }

    /// 再生を始める。終了時に onEnd がメインスレッドで呼ばれる
    func play(_ samples: ArraySlice<Float>, sampleRate: Double, rate: Float = 1, onEnd: @escaping () -> Void) throws {
        stop()
        guard let format = AVAudioFormat(standardFormatWithSampleRate: sampleRate, channels: 1),
              let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(samples.count)) else { return }
        buffer.frameLength = AVAudioFrameCount(samples.count)
        samples.withUnsafeBufferPointer { src in
            buffer.floatChannelData![0].update(from: src.baseAddress!, count: samples.count)
        }
        engine.connect(node, to: timePitch, format: format)
        engine.connect(timePitch, to: engine.mainMixerNode, format: format)
        timePitch.rate = rate
        try engine.start()
        generation += 1
        let gen = generation
        node.scheduleBuffer(buffer, completionCallbackType: .dataPlayedBack) { [weak self] _ in
            DispatchQueue.main.async {
                guard let self, self.generation == gen else { return }
                onEnd()
            }
        }
        node.play()
    }

    func stop() {
        generation += 1
        node.stop()
        engine.stop()
    }
}

/// macOS 標準の音声合成を、スピーカーを通さず直接サンプルとして取り出す
final class SystemSpeech: NSObject {

    static func voice() -> AVSpeechSynthesisVoice? {
        AVSpeechSynthesisVoice.speechVoices()
            .filter { $0.language == "en-US" }
            .max { $0.quality.rawValue < $1.quality.rawValue }
            ?? AVSpeechSynthesisVoice(language: "en-US")
    }

    private func utterance(_ text: String) -> AVSpeechUtterance {
        let u = AVSpeechUtterance(string: text)
        u.voice = Self.voice()
        u.rate = AVSpeechUtteranceDefaultSpeechRate * 0.85
        return u
    }

    /// 合成結果を (サンプル, サンプルレート) で返す。項目ごとに先読みするので、呼び出しごとに別の合成器を使う
    func render(_ text: String) async throws -> ([Float], Double) {
        let synth = AVSpeechSynthesizer()
        return try await withCheckedThrowingContinuation { cont in
            var samples: [Float] = []
            var rate = 0.0
            var finished = false
            var lastReceived = Date()
            let finish: () -> Void = {
                guard !finished else { return }
                finished = true
                if samples.isEmpty || rate == 0 {
                    cont.resume(throwing: NSError(domain: "SystemSpeech", code: 1, userInfo: [NSLocalizedDescriptionKey: "標準の合成音声を取得できませんでした。"]))
                } else {
                    cont.resume(returning: (samples, rate))
                }
            }
            synth.write(utterance(text)) { buffer in
                DispatchQueue.main.async {
                    guard !finished, let pcm = buffer as? AVAudioPCMBuffer else { return }
                    let n = Int(pcm.frameLength)
                    if n == 0 { finish(); return }
                    rate = pcm.format.sampleRate
                    lastReceived = Date()
                    if let f = pcm.floatChannelData {
                        samples.append(contentsOf: UnsafeBufferPointer(start: f[0], count: n))
                    } else if let i = pcm.int16ChannelData {
                        samples.append(contentsOf: UnsafeBufferPointer(start: i[0], count: n).map { Float($0) / 32768 })
                    }
                }
            }
            // 環境によっては終端バッファが来ないので、受信が途切れたら (最長 10 秒で) 打ち切る
            let started = Date()
            func watchdog() {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
                    guard !finished else { return }
                    _ = synth
                    let idle = !samples.isEmpty && Date().timeIntervalSince(lastReceived) > 0.8
                    if idle || Date().timeIntervalSince(started) > 10 { finish() } else { watchdog() }
                }
            }
            watchdog()
        }
    }
}
