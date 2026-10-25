import AppKit
import AVFoundation
import Combine
import ScopeCore

/// 練習の進み具合
enum Phase: Equatable {
    case idle
    /// お手本を生成中
    case preparing
    case playingModel
    /// マイクを開いて声を待っている
    case listening
    /// 声を検出して録音中
    case recording
    case playingYou
}

/// 自分の録音 1 回分
struct Attempt: Identifiable {
    let number: Int
    let take: Take
    /// 平均の声の高さ (Hz、取れなければ 0)
    let meanF0: Double
    var id: Int { number }
}

/// 練習項目ごとの状態 (お手本と録音の履歴)
struct ItemState {
    var model: Take?
    var modelLabel = ""
    var modelFromFile = false
    /// 新しい順
    var attempts: [Attempt] = []
    var selected: Int?
    var counter = 0
}

/// アプリ全体の状態と操作
@MainActor
final class AppModel: ObservableObject {
    static let maxAttempts = 8
    static let slowRate: Float = 0.7

    // 表示設定
    @Published var itemIndex = 0 { didSet { if itemIndex != oldValue { itemChanged() } } }
    @Published var mode: DisplayMode = .wide
    @Published var axis: FreqAxis = .lin
    @Published var voiceType: VoiceType = .female
    @Published var showFormants = true

    // 練習の設定
    @Published var slow = false
    @Published var replayYou: Bool { didSet { defaults.set(replayYou, forKey: "replayYou") } }

    @Published private(set) var states = [ItemState](repeating: ItemState(), count: ScopeCore.Content.items.count)
    @Published private(set) var generating: Set<Int> = []
    @Published private(set) var phase: Phase = .idle
    @Published private(set) var looping = false
    @Published private(set) var live: Take?
    /// 録音中の入力レベル (表示用)
    @Published private(set) var level: Float = 0
    @Published private(set) var message = AppModel.hint
    @Published private(set) var messageIsError = false

    /// 録音・再生中に再描画を促すカウンタ
    @Published private(set) var tick = 0

    // ElevenLabs 設定 (キーはキーチェーン、他は UserDefaults)
    @Published var apiKey: String { didSet { Keychain.write(apiKey, for: "elevenlabs"); invalidateModels() } }
    @Published var voiceID: String { didSet { defaults.set(voiceID, forKey: "elevenlabs.voiceID"); invalidateModels() } }
    @Published var voiceName: String { didSet { defaults.set(voiceName, forKey: "elevenlabs.voiceName") } }
    @Published var modelID: String { didSet { defaults.set(modelID, forKey: "elevenlabs.modelID"); invalidateModels() } }
    @Published var voices: [ElevenLabsClient.Voice] = []

    private static let hint = "Space で「くりかえし練習」。お手本 → あなたの番 → 聞き返し を自動でくり返します。"
    private static let praise = ["いいね！", "その調子！", "ナイス！", "グッド！", "もう一回いってみよう！"]

    private let defaults = UserDefaults.standard
    let rasters = RasterCache()
    private let recorder = Recorder()
    private let player = Player()
    private let speech = SystemSpeech()
    private var detector = VoiceDetector(sampleRate: 48000)
    private var recordingItem = 0
    private var playing: (take: Take, start: Date, rate: Double)?
    private var playWaiter: CheckedContinuation<Void, Never>?
    private var recordWaiter: CheckedContinuation<Attempt?, Never>?
    private var playID = 0
    private var loopID = 0
    private var task: Task<Void, Never>?
    private var modelTasks: [Int: Task<Take?, Never>] = [:]
    private var timer: AnyCancellable?

    var item: PracticeItem { ScopeCore.Content.items[itemIndex] }
    var hasElevenLabs: Bool { !apiKey.isEmpty }

    init() {
        apiKey = Keychain.read("elevenlabs") ?? ProcessInfo.processInfo.environment["ELEVENLABS_API_KEY"] ?? ""
        voiceID = UserDefaults.standard.string(forKey: "elevenlabs.voiceID") ?? ElevenLabsClient.defaultVoiceID
        voiceName = UserDefaults.standard.string(forKey: "elevenlabs.voiceName") ?? "Rachel"
        modelID = UserDefaults.standard.string(forKey: "elevenlabs.modelID") ?? ElevenLabsClient.defaultModelID
        replayYou = UserDefaults.standard.object(forKey: "replayYou") as? Bool ?? true
        timer = Timer.publish(every: 1.0 / 30, on: .main, in: .common).autoconnect()
            .sink { [weak self] _ in self?.onTick() }
        Task { await prepareModel(0) }
    }

    // MARK: - 表示用

    var current: ItemState { states[itemIndex] }
    var model: Take? { current.model }
    var modelLabel: String { current.modelLabel }
    var attempts: [Attempt] { current.attempts }
    var isPreparingModel: Bool { generating.contains(itemIndex) }
    var isRecording: Bool { live != nil }

    /// 「あなた」欄に出している録音
    var shownAttempt: Attempt? {
        current.attempts.first { $0.number == current.selected } ?? current.attempts.first
    }

    /// 「あなた」欄に出す Take (録音中ならライブ側)
    var youTake: Take? { live ?? shownAttempt?.take }

    /// お手本とあなたで揃える時間軸の長さ (秒)
    var compareSpan: Double {
        let spans = [model, youTake].compactMap { $0 }.map { Double($0.frames.count) * DSP.hopSec }
        var s = max(1.5, spans.max() ?? 0)
        if live != nil { s = max(s, 3) }
        return s
    }

    func isPlaying(_ take: Take?) -> Bool {
        guard let take, let playing else { return false }
        return playing.take === take
    }

    func playheadSec(for take: Take?) -> Double? {
        guard let take, let playing, playing.take === take else { return nil }
        return Date().timeIntervalSince(playing.start) * playing.rate
    }

    private func onTick() {
        guard live != nil || playing != nil else { return }
        if let live {
            let chunk = recorder.drain()
            let full = live.push(chunk)
            level = max(VoiceDetector.rms(chunk), level * 0.8)
            switch detector.feed(chunk) {
            case .started: phase = .recording
            case .ended: finishRecording(); return
            case .timeout: finishRecording(discard: true); return
            case .none: break
            }
            if full { finishRecording(); return }
            live.process(budget: 0.008)
        }
        tick &+= 1
    }

    func setMessage(_ text: String, error: Bool = false) {
        message = text
        messageIsError = error
    }

    // MARK: - 練習項目

    func previous() { itemIndex = (itemIndex + states.count - 1) % states.count }
    func next() { itemIndex = (itemIndex + 1) % states.count }

    private func itemChanged() {
        stopAll()
        setMessage(Self.hint)
        let i = itemIndex
        Task { await prepareModel(i) }
    }

    func select(_ a: Attempt) {
        states[itemIndex].selected = a.number
    }

    func clearAttempts() {
        stopAll()
        states[itemIndex].attempts = []
        states[itemIndex].selected = nil
    }

    // MARK: - 操作

    /// くりかえし練習の開始・停止
    func toggleLoop() {
        if looping {
            stopAll()
            setMessage("おつかれさま！ 右の「あなたの録音」から聞き比べできます。")
        } else {
            startLoop()
        }
    }

    /// お手本を 1 回聞く
    func listenModel() {
        stopAll()
        let i = itemIndex
        task = Task {
            if states[i].model == nil { phase = .preparing }
            guard let m = await prepareModel(i), !Task.isCancelled else { return }
            await playAndWait(m, as: .playingModel, rate: modelRate)
        }
    }

    /// 1 回だけ録音する。言い終わると自動で止まる (録音中に押すとすぐ止める)
    func recordOnce() {
        if isRecording { finishRecording(); return }
        stopAll()
        task = Task {
            cue(.ready)
            guard let a = await recordAndWait(), replayYou, !Task.isCancelled else { return }
            cue(.done)
            try? await Task.sleep(nanoseconds: 300_000_000)
            if Task.isCancelled { return }
            await playAndWait(a.take, as: .playingYou)
        }
    }

    func play(_ a: Attempt) {
        stopAll()
        select(a)
        task = Task { await playAndWait(a.take, as: .playingYou) }
    }

    func playShown() {
        if let a = shownAttempt { play(a) }
    }

    /// 再生・録音・くりかえしをすべて止める
    func stopAll() {
        task?.cancel()
        task = nil
        looping = false
        if isRecording { finishRecording(discard: !detector.heardVoice, quiet: true) }
        stopPlayback()
        if phase == .preparing { phase = .idle }
    }

    private var modelRate: Float { slow ? Self.slowRate : 1 }

    // MARK: - くりかえし練習

    private func startLoop() {
        stopAll()
        looping = true
        loopID &+= 1
        let id = loopID
        task = Task { [weak self] in
            await self?.runLoop()
            if self?.loopID == id { self?.looping = false }
        }
    }

    /// お手本 → 録音 (自動停止) → 自分の声の再生 をくり返す
    private func runLoop() async {
        var misses = 0
        while !Task.isCancelled {
            let i = itemIndex
            if states[i].model == nil { phase = .preparing }
            guard let m = await prepareModel(i), !Task.isCancelled else { break }
            await playAndWait(m, as: .playingModel, rate: modelRate)
            if Task.isCancelled { break }
            cue(.ready)
            try? await Task.sleep(nanoseconds: 250_000_000)
            if Task.isCancelled { break }
            guard let a = await recordAndWait() else {
                if Task.isCancelled { break }
                misses += 1
                if misses >= 2 {
                    setMessage("声が聞こえなかったので、ひと休みしました。Space でまた始められます。", error: true)
                    break
                }
                continue
            }
            misses = 0
            if Task.isCancelled { break }
            cue(.done)
            if replayYou {
                try? await Task.sleep(nanoseconds: 300_000_000)
                if Task.isCancelled { break }
                await playAndWait(a.take, as: .playingYou)
            }
            try? await Task.sleep(nanoseconds: 700_000_000)
        }
        if phase == .preparing { phase = .idle }
    }

    private enum Cue: String { case ready = "Tink", done = "Pop" }

    private func cue(_ c: Cue) {
        NSSound(named: NSSound.Name(c.rawValue))?.play()
    }

    // MARK: - 録音

    /// マイクを開き、声が出て言い終わるまで待つ。録れた録音を返す
    private func recordAndWait() async -> Attempt? {
        guard !isRecording else { return nil }
        guard await Recorder.requestPermission() else {
            setMessage(Recorder.RecorderError.permissionDenied.localizedDescription, error: true)
            return nil
        }
        if Task.isCancelled { return nil }
        let sr: Double
        do {
            sr = try recorder.start()
        } catch {
            setMessage("録音を開始できませんでした: \(error.localizedDescription)", error: true)
            return nil
        }
        live = Take(sampleRate: sr)
        detector = VoiceDetector(sampleRate: sr)
        recordingItem = itemIndex
        phase = .listening
        return await withCheckedContinuation { recordWaiter = $0 }
    }

    /// 録音を止めて履歴に加える。discard なら捨てる
    private func finishRecording(discard: Bool = false, quiet: Bool = false) {
        guard let raw = live else { return }
        recorder.stop()
        raw.push(recorder.drain())
        live = nil
        level = 0
        if phase == .listening || phase == .recording { phase = .idle }
        raw.finish()
        var attempt: Attempt?
        if discard || raw.maxRms < 0.004 {
            if !quiet { setMessage("声が聞こえませんでした。マイクに近づいてもう一度どうぞ。", error: true) }
        } else {
            let t = trimAndAnalyze(raw)
            let voiced = t.frames.map(\.f0).filter { $0 > 0 }
            let mean = voiced.isEmpty ? 0 : voiced.reduce(0, +) / Double(voiced.count)
            var s = states[recordingItem]
            s.counter += 1
            let a = Attempt(number: s.counter, take: t, meanF0: mean)
            s.attempts.insert(a, at: 0)
            if s.attempts.count > Self.maxAttempts { s.attempts.removeLast() }
            s.selected = a.number
            states[recordingItem] = s
            attempt = a
            setMessage("\(Self.praise.randomElement()!) テイク \(a.number)" + String(format: " · %.2f 秒", t.duration)
                + (mean > 0 ? " · 声の高さ \(Int(mean.rounded())) Hz" : ""))
        }
        let w = recordWaiter
        recordWaiter = nil
        w?.resume(returning: attempt)
    }

    // MARK: - 再生

    /// 再生して、終わる (または止められる) まで待つ
    private func playAndWait(_ t: Take, as p: Phase, rate: Float = 1) async {
        stopPlayback()
        playID &+= 1
        let id = playID
        await withCheckedContinuation { (cont: CheckedContinuation<Void, Never>) in
            do {
                try player.play(t.samples, sampleRate: t.sampleRate, rate: rate) { [weak self] in self?.endPlayback() }
                playing = (t, Date(), Double(rate))
                phase = p
                playWaiter = cont
            } catch {
                setMessage("再生できませんでした: \(error.localizedDescription)", error: true)
                cont.resume()
            }
        }
        if playID == id && phase == p { phase = .idle }
    }

    private func endPlayback() {
        playing = nil
        tick &+= 1
        let w = playWaiter
        playWaiter = nil
        w?.resume()
    }

    private func stopPlayback() {
        player.stop()
        if playing != nil || playWaiter != nil { endPlayback() }
    }

    // MARK: - お手本の生成

    /// その項目のお手本を用意する (ElevenLabs、なければ macOS 標準音声)。マイクは通さない
    @discardableResult
    func prepareModel(_ index: Int) async -> Take? {
        if let m = states[index].model { return m }
        if let pending = modelTasks[index] { return await pending.value }
        let text = ScopeCore.Content.items[index].say
        let useElevenLabs = hasElevenLabs
        let job = Task<Take?, Never> { [weak self] in
            guard let self else { return nil }
            do {
                let (samples, sr, label) = useElevenLabs ? try await self.elevenLabsSamples(text) : try await self.systemSamples(text)
                let t = analyzeTrimmed(samples, sampleRate: sr)
                self.states[index].model = t
                self.states[index].modelLabel = label
                self.states[index].modelFromFile = false
                return t
            } catch {
                self.setMessage(error.localizedDescription, error: true)
                return nil
            }
        }
        modelTasks[index] = job
        generating.insert(index)
        let t = await job.value
        modelTasks[index] = nil
        generating.remove(index)
        return t
    }

    /// 今の項目のお手本を作り直す
    func regenerateModel() {
        stopAll()
        let i = itemIndex
        states[i].model = nil
        Task { await prepareModel(i) }
    }

    /// 声やキーが変わったら、合成したお手本を捨てる (ファイルのお手本は残す)
    private func invalidateModels() {
        for i in states.indices where !states[i].modelFromFile { states[i].model = nil }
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
            setMessage(error.localizedDescription, error: true)
        }
    }

    // MARK: - ファイル

    /// 音声ファイルを今の項目のお手本にする
    func loadModelFile(_ url: URL) {
        stopAll()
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
            states[itemIndex].model = t
            states[itemIndex].modelLabel = url.lastPathComponent
            states[itemIndex].modelFromFile = true
            setMessage(String(format: "%@ をお手本にしました（%.2f 秒%@）", url.lastPathComponent, t.duration, total > n ? "・先頭 8 秒のみ" : ""))
        } catch {
            setMessage("このファイルは読み込めませんでした。WAV / MP3 / M4A などの音声ファイルを選んでください。", error: true)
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
        if entries.count > 24 { entries = entries.filter { $0.key == id } }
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
