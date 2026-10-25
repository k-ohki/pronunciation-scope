import AppKit
import AVFoundation
import Combine
import ScopeCore

enum Slot { case you, model }

/// アプリ全体の状態と操作
@MainActor
final class AppModel: ObservableObject {
    // 表示設定
    @Published var itemIndex = 0
    @Published var mode: DisplayMode = .wide
    @Published var axis: FreqAxis = .lin
    @Published var voiceType: VoiceType = .female
    @Published var showFormants = true

    // 録音・お手本
    @Published private(set) var you: Take?
    @Published private(set) var model: Take?
    @Published var selected: Slot = .model
    @Published private(set) var live: Take?
    @Published private(set) var liveSlot: Slot?
    @Published private(set) var modelLabel = "合成デモ i→ɑ→u"
    @Published private(set) var isGenerating = false

    @Published private(set) var status = "例として合成音声（i→ɑ→u の母音変化）を表示中。録音ボタン（Space）で自分の声を記録できます。"
    @Published private(set) var statusIsError = false

    /// 録音・再生中に再描画を促すカウンタ
    @Published private(set) var tick = 0

    // ElevenLabs 設定 (キーはキーチェーン、他は UserDefaults)
    @Published var apiKey: String { didSet { Keychain.write(apiKey, for: "elevenlabs") } }
    @Published var voiceID: String { didSet { defaults.set(voiceID, forKey: "elevenlabs.voiceID") } }
    @Published var voiceName: String { didSet { defaults.set(voiceName, forKey: "elevenlabs.voiceName") } }
    @Published var modelID: String { didSet { defaults.set(modelID, forKey: "elevenlabs.modelID") } }
    @Published var voices: [ElevenLabsClient.Voice] = []

    private let defaults = UserDefaults.standard
    let rasters = RasterCache()
    private let recorder = Recorder()
    private let player = Player()
    private let speech = SystemSpeech()
    private var playing: (take: Take, start: Date)?
    private var timer: AnyCancellable?

    var item: PracticeItem { ScopeCore.Content.items[itemIndex] }
    var hasElevenLabs: Bool { !apiKey.isEmpty }

    init() {
        apiKey = Keychain.read("elevenlabs") ?? ProcessInfo.processInfo.environment["ELEVENLABS_API_KEY"] ?? ""
        voiceID = UserDefaults.standard.string(forKey: "elevenlabs.voiceID") ?? ElevenLabsClient.defaultVoiceID
        voiceName = UserDefaults.standard.string(forKey: "elevenlabs.voiceName") ?? "Rachel"
        modelID = UserDefaults.standard.string(forKey: "elevenlabs.modelID") ?? ElevenLabsClient.defaultModelID
        model = synthDemo()
        timer = Timer.publish(every: 1.0 / 30, on: .main, in: .common).autoconnect()
            .sink { [weak self] _ in self?.onTick() }
    }

    // MARK: - 表示用

    /// スコープに出す Take (録音中ならライブ側)
    var currentTake: Take? {
        if let live, liveSlot == selected { return live }
        return selected == .you ? you : model
    }

    func take(for slot: Slot) -> Take? {
        if let live, liveSlot == slot { return live }
        return slot == .you ? you : model
    }

    func playheadSec(for take: Take?) -> Double? {
        guard let take, let playing, playing.take === take else { return nil }
        return Date().timeIntervalSince(playing.start)
    }

    private func onTick() {
        guard live != nil || playing != nil else { return }
        if let live {
            if live.push(recorder.drain()) { stopRecording(); return }
            live.process(budget: 0.008)
        }
        tick &+= 1
    }

    func setStatus(_ text: String, error: Bool = false) {
        status = text
        statusIsError = error
    }

    // MARK: - 録音

    var isRecording: Bool { live != nil }

    func toggleRecording(_ slot: Slot) {
        if isRecording { stopRecording() } else { Task { await startRecording(slot) } }
    }

    func startRecording(_ slot: Slot) async {
        guard live == nil else { return }
        stopPlayback()
        guard await Recorder.requestPermission() else {
            setStatus(Recorder.RecorderError.permissionDenied.localizedDescription, error: true)
            return
        }
        do {
            let sr = try recorder.start()
            live = Take(sampleRate: sr)
            liveSlot = slot
            selected = slot
            setStatus(slot == .you ? "録音中… 発音したらもう一度押して停止（最長 8 秒）" : "お手本を録音中…")
        } catch {
            setStatus("録音を開始できませんでした: \(error.localizedDescription)", error: true)
        }
    }

    func stopRecording() {
        guard let raw = live, let slot = liveSlot else { return }
        recorder.stop()
        raw.push(recorder.drain())
        live = nil
        liveSlot = nil
        raw.finish()
        guard raw.maxRms >= 0.004 else {
            setStatus("音がほとんど入っていません。マイクに近づいてもう一度。", error: true)
            return
        }
        let t = trimAndAnalyze(raw)
        assign(t, to: slot, label: "録音")
        let voiced = t.frames.filter { $0.f0 > 0 }
        let mean = voiced.isEmpty ? 0 : voiced.map(\.f0).reduce(0, +) / Double(voiced.count)
        setStatus(String(format: "録音完了 %.2f 秒", t.duration) + (mean > 0 ? " · 平均の声の高さ \(Int(mean.rounded())) Hz" : ""))
    }

    private func assign(_ t: Take, to slot: Slot, label: String) {
        if slot == .you { you = t } else { model = t; modelLabel = label }
        selected = slot
    }

    func moveYouToModel() {
        guard let you else { return }
        model = you
        modelLabel = "自分の録音"
        self.you = nil
        selected = .model
    }

    // MARK: - 再生

    func play(_ slot: Slot) {
        selected = slot
        guard let t = slot == .you ? you : model else { return }
        do {
            try player.play(t.samples, sampleRate: t.sampleRate) { [weak self] in
                self?.playing = nil
                self?.tick &+= 1
            }
            playing = (t, Date())
        } catch {
            setStatus("再生できませんでした: \(error.localizedDescription)", error: true)
        }
    }

    func stopPlayback() {
        player.stop()
        playing = nil
    }

    // MARK: - お手本の生成

    /// お手本を聞く: ElevenLabs があれば生成して再生、なければ標準音声で読み上げる
    func listenToExample() {
        if hasElevenLabs { generateModel(play: true) } else { speech.speak(item.say) }
    }

    /// ElevenLabs (なければ macOS 標準音声) でお手本を作る。マイクは通さない
    func generateModel(play: Bool = false) {
        guard !isGenerating else { return }
        isGenerating = true
        let text = item.say
        let useElevenLabs = hasElevenLabs
        setStatus(useElevenLabs ? "ElevenLabs で「\(text)」を生成中…" : "標準の合成音声でお手本を作成中…")
        Task {
            defer { isGenerating = false }
            do {
                let result: ([Float], Double, String)
                if useElevenLabs {
                    result = try await elevenLabsSamples(text)
                } else {
                    result = try await systemSamples(text)
                }
                let (samples, sr, label) = result
                let t = analyzeTrimmed(samples, sampleRate: sr)
                assign(t, to: .model, label: label)
                setStatus(String(format: "お手本を作成しました（%@ · %.2f 秒）", label, t.duration))
                if play { self.play(.model) }
            } catch {
                setStatus(error.localizedDescription, error: true)
            }
        }
    }

    private func elevenLabsSamples(_ text: String) async throws -> ([Float], Double, String) {
        let client = ElevenLabsClient(apiKey: apiKey, voiceID: voiceID, modelID: modelID)
        let cache = TTSCache.standard
        let key = cache.key(text: text, voiceID: voiceID, modelID: modelID)
        let label = "ElevenLabs · \(voiceName)"
        if let cached = cache.load(key) { return (cached, ElevenLabsClient.sampleRate, label) }
        let pcm = try await client.synthesize(text: text)
        cache.store(pcm, for: key)
        return (pcm, ElevenLabsClient.sampleRate, label)
    }

    private func systemSamples(_ text: String) async throws -> ([Float], Double, String) {
        let (samples, sr) = try await speech.render(text)
        return (samples, sr, "標準音声")
    }

    func loadVoices() async {
        do {
            voices = try await ElevenLabsClient(apiKey: apiKey).voices()
                .sorted { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }
        } catch {
            setStatus(error.localizedDescription, error: true)
        }
    }

    // MARK: - ファイル

    func loadFile(_ url: URL, into slot: Slot) {
        let access = url.startAccessingSecurityScopedResource()
        defer { if access { url.stopAccessingSecurityScopedResource() } }
        do {
            let file = try AVAudioFile(forReading: url)
            let fmt = file.processingFormat
            let total = AVAudioFrameCount(file.length)
            let n = min(total, AVAudioFrameCount(fmt.sampleRate * DSP.maxSec))
            guard n > 0, let buf = AVAudioPCMBuffer(pcmFormat: fmt, frameCapacity: n) else { throw CocoaError(.fileReadCorruptFile) }
            try file.read(into: buf, frameCount: n)
            let channels = Int(fmt.channelCount), count = Int(buf.frameLength)
            var mono = [Float](repeating: 0, count: count)
            if let data = buf.floatChannelData {
                for c in 0..<channels {
                    for i in 0..<count { mono[i] += data[c][i] / Float(channels) }
                }
            }
            let t = analyzeTrimmed(mono, sampleRate: fmt.sampleRate)
            assign(t, to: slot, label: url.lastPathComponent)
            setStatus(String(format: "%@ を読み込みました（%.2f 秒%@）", url.lastPathComponent, t.duration, total > n ? "・先頭 8 秒のみ" : ""))
        } catch {
            setStatus("このファイルは読み込めませんでした。WAV / MP3 / M4A などの音声ファイルを選んでください。", error: true)
        }
    }
}

/// Take ごとのスペクトログラム画像のキャッシュ
@MainActor
final class RasterCache {
    private var entries: [ObjectIdentifier: (raster: SpectrogramRaster, image: CGImage?, version: Int, take: Take)] = [:]

    func image(for take: Take, mode: DisplayMode, axis: FreqAxis) -> CGImage? {
        let id = ObjectIdentifier(take)
        var e = entries[id]
        if e == nil || e!.raster.mode != mode || e!.raster.axis != axis || e!.take !== take {
            e = (SpectrogramRaster(take: take, mode: mode, axis: axis), nil, -1, take)
        }
        guard var entry = e else { return nil }
        entry.raster.update(from: take)
        if entry.version != entry.raster.version || entry.image == nil {
            entry.image = Self.makeImage(entry.raster)
            entry.version = entry.raster.version
        }
        entries[id] = entry
        if entries.count > 8 { entries = entries.filter { $0.key == id } }
        return entry.image
    }

    private static func makeImage(_ r: SpectrogramRaster) -> CGImage? {
        guard r.drawn > 0 else { return nil }
        let data = r.pixels.withUnsafeBufferPointer { Data(buffer: $0) }
        guard let provider = CGDataProvider(data: data as CFData),
              let full = CGImage(width: r.width, height: r.height, bitsPerComponent: 8, bitsPerPixel: 32,
                                 bytesPerRow: r.width * 4, space: CGColorSpaceCreateDeviceRGB(),
                                 bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.noneSkipLast.rawValue),
                                 provider: provider, decode: nil, shouldInterpolate: true, intent: .defaultIntent)
        else { return nil }
        return full.cropping(to: CGRect(x: 0, y: 0, width: r.drawn, height: r.height))
    }
}
