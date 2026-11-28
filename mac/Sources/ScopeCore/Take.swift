import Foundation

/// 1 フレーム (8 ms) 分の解析結果
public struct Frame {
    /// 広帯域スペクトル (6 ms 窓, dB)
    public var w: [Float]
    /// 狭帯域スペクトル (40 ms 窓, dB)
    public var n: [Float]
    public var rms: Float
    /// 基本周波数 (Hz)。無声は 0
    public var f0: Double
    /// [F1, F2, F3] (Hz)。検出できなければ nil。F3 は 0 のことがある
    public var formants: [Double]?
}

/// 1 回の録音（または音声ファイル・合成音声）。
/// サンプルを push しながらフレーム単位でスペクトル・ピッチ・フォルマントを解析する。
public final class Take {
    public let sampleRate: Double
    public private(set) var x: [Float]
    public private(set) var len = 0

    private let d: Int
    private let srd: Double
    private var xd: [Float]
    private var lend = 0
    private let K = 15
    private let h: [Float]

    public let hop: Int
    /// 最大フレーム数
    public let capacity: Int

    private let N: Int
    private let fft: FFT
    private let Ln: Int, Lw: Int
    private let wn: [Float], ww: [Float]
    private var re: [Double], im: [Double]
    private let Wp: Int, minLag: Int, maxLag: Int
    private let Lf: Int
    private let wf: [Float]

    public private(set) var frames: [Frame] = []
    public private(set) var refW: Float = -200
    public private(set) var refN: Float = -200
    public private(set) var maxRms: Float = 0
    public private(set) var isDone = false

    public init(sampleRate sr: Double, maxSec: Double = DSP.maxSec) {
        sampleRate = sr
        x = [Float](repeating: 0, count: Int((sr * maxSec).rounded(.up)))
        d = max(1, Int((sr / 11025).rounded()))
        srd = sr / Double(d)
        xd = [Float](repeating: 0, count: Int((Double(x.count) / Double(d)).rounded(.up)) + 1)
        let fc = 0.42 / Double(d)
        var h = [Float](repeating: 0, count: 2 * K + 1)
        for k in -K...K {
            let s = k == 0 ? 2 * fc : sin(2 * Double.pi * fc * Double(k)) / (Double.pi * Double(k))
            h[k + K] = Float(s * (0.54 + 0.46 * cos(Double.pi * Double(k) / Double(K))))
        }
        self.h = h
        hop = Int((sr * DSP.hopSec).rounded())
        capacity = Int((Double(x.count) / Double(hop)).rounded(.up))
        N = 1 << Int(log2(sr * 0.04).rounded(.up))
        fft = FFT.get(N)
        Ln = Int((sr * 0.04).rounded()); Lw = Int((sr * 0.006).rounded())
        wn = hann(Ln); ww = hann(Lw)
        re = [Double](repeating: 0, count: N); im = [Double](repeating: 0, count: N)
        Wp = Int((srd * 0.035).rounded())
        minLag = Int((srd / 450).rounded(.down)); maxLag = Int((srd / 70).rounded(.up))
        Lf = Int((srd * 0.025).rounded())
        wf = hamming(Lf)
    }

    public var duration: Double { Double(len) / sampleRate }
    public var samples: ArraySlice<Float> { x[0..<len] }

    /// サンプルを追加する。バッファが満杯になったら true
    @discardableResult
    public func push(_ chunk: [Float]) -> Bool {
        let n = min(chunk.count, x.count - len)
        if n > 0 {
            x.replaceSubrange(len..<(len + n), with: chunk[0..<n])
            len += n
        }
        while lend * d + K < len && lend < xd.count {
            xd[lend] = decimated(at: lend * d)
            lend += 1
        }
        return n < chunk.count
    }

    private func decimated(at c: Int) -> Float {
        var s: Float = 0
        for k in -K...K {
            let i = c + k
            if i >= 0 && i < len { s += h[k + K] * x[i] }
        }
        return s
    }

    /// 解析できるところまでフレームを進める。budget (秒) で 1 回あたりの処理時間を制限できる
    public func process(final: Bool = false, budget: TimeInterval = .infinity) {
        let need = max(Ln >> 1, (maxLag + Wp) * d)
        let deadline = ProcessInfo.processInfo.systemUptime + budget
        while frames.count < capacity && ProcessInfo.processInfo.systemUptime < deadline {
            let c = frames.count * hop
            if final ? c >= len : c + need > len { break }
            frames.append(frame(at: c))
        }
    }

    @discardableResult
    public func finish() -> Take {
        let total = Int((Double(len) / Double(d)).rounded(.up))
        while lend < total && lend < xd.count {
            xd[lend] = decimated(at: lend * d)
            lend += 1
        }
        process(final: true)
        isDone = true
        cleanup()
        return self
    }

    private func spectrum(at c: Int, length L: Int, window win: [Float]) -> ([Float], Float) {
        for k in 0..<N { re[k] = 0; im[k] = 0 }
        let st = c - (L >> 1)
        for k in 0..<L {
            let i = st + k
            re[k] = (i > 0 && i < len) ? (Double(x[i]) - 0.95 * Double(x[i - 1])) * Double(win[k]) : 0
        }
        fft.transform(&re, &im)
        var out = [Float](repeating: 0, count: DSP.rows)
        let bin = sampleRate / Double(N)
        var mx: Float = -200
        for r in 0..<DSP.rows {
            let b0 = Int((Double(r) * DSP.rowHz / bin).rounded(.down))
            let b1 = max(b0, Int((Double(r + 1) * DSP.rowHz / bin).rounded(.down)))
            var p = 0.0
            var b = b0
            while b <= b1 && b < N / 2 {
                let q = re[b] * re[b] + im[b] * im[b]
                if q > p { p = q }
                b += 1
            }
            let v = Float(10 * log10(p + 1e-14))
            out[r] = v
            if v > mx { mx = v }
        }
        return (out, mx)
    }

    private func xdAt(_ i: Int) -> Double { (i >= 0 && i < lend) ? Double(xd[i]) : 0 }

    /// 正規化自己相関によるピッチ推定。無声なら 0
    private func pitch(at cd: Int) -> Double {
        let st = cd - (Wp >> 1)
        var e0 = 0.0
        for k in 0..<Wp { let v = xdAt(st + k); e0 += v * v }
        if e0 < 1e-7 { return 0 }
        var nc = [Double](repeating: 0, count: maxLag + 2)
        var best = 0.0
        for l in minLag...(maxLag + 1) {
            var num = 0.0, el = 0.0
            for k in 0..<Wp {
                let a = xdAt(st + k), b = xdAt(st + k + l)
                num += a * b; el += b * b
            }
            nc[l] = el > 0 ? num / (e0 * el).squareRoot() : 0
            if l <= maxLag && nc[l] > best { best = nc[l] }
        }
        if best < 0.6 { return 0 }
        for l in (minLag + 1)...maxLag where nc[l] >= 0.86 * best && nc[l] >= nc[l - 1] && nc[l] >= nc[l + 1] {
            let a = nc[l - 1], b = nc[l], c2 = nc[l + 1], den = a - 2 * b + c2
            let off = den < 0 ? 0.5 * (a - c2) / den : 0
            return srd / (Double(l) + off)
        }
        return 0
    }

    /// LPC (次数 12) の包絡線ピークから F1〜F3 を取る
    private func formants(at cd: Int) -> [Double]? {
        let L = Lf, st = cd - (L >> 1), p = 12
        var s = [Double](repeating: 0, count: L)
        for k in 0..<L { s[k] = (xdAt(st + k) - 0.97 * xdAt(st + k - 1)) * Double(wf[k]) }
        var r = [Double](repeating: 0, count: p + 1)
        for i in 0...p {
            var a = 0.0
            var k = 0
            while k + i < L { a += s[k] * s[k + i]; k += 1 }
            r[i] = a
        }
        if r[0] <= 1e-12 { return nil }
        r[0] *= 1.0001
        var a = [Double](repeating: 0, count: p + 1)
        a[0] = 1
        var e = r[0]
        for i in 1...p {
            var acc = r[i]
            for j in 1..<i { acc += a[j] * r[i - j] }
            let k = -acc / e, t = a
            for j in 1..<i { a[j] = t[j] + k * t[i - j] }
            a[i] = k
            e *= (1 - k * k)
            if e <= 0 { return nil }
        }
        let top = min(5000, srd / 2 - 150)
        var env: [Double] = [], fs: [Double] = []
        var f = 100.0
        while f <= top {
            let w = 2 * Double.pi * f / srd
            var re = 0.0, im = 0.0
            for k in 0...p { re += a[k] * cos(w * Double(k)); im -= a[k] * sin(w * Double(k)) }
            env.append(-10 * log10(re * re + im * im + 1e-20))
            fs.append(f)
            f += 15
        }
        var peaks: [Double] = []
        if env.count >= 3 {
            for i in 1..<(env.count - 1) where env[i] > env[i - 1] && env[i] >= env[i + 1] {
                let y0 = env[i - 1], y1 = env[i], y2 = env[i + 1], den = y0 - 2 * y1 + y2
                let off = den < 0 ? 0.5 * (y0 - y2) / den : 0
                peaks.append(fs[i] + off * 15)
            }
        }
        guard let f1 = peaks.first(where: { $0 >= 200 && $0 <= 1150 }) else { return nil }
        guard let f2 = peaks.first(where: { $0 > f1 + 150 && $0 >= 550 && $0 <= 3300 }) else { return nil }
        let f3 = peaks.first(where: { $0 > f2 + 200 && $0 >= 1300 && $0 <= 4300 }) ?? 0
        return [f1, f2, f3]
    }

    private func frame(at c: Int) -> Frame {
        let (w, wmx) = spectrum(at: c, length: Lw, window: ww)
        let (n, nmx) = spectrum(at: c, length: Ln, window: wn)
        if wmx > refW { refW = wmx }
        if nmx > refN { refN = nmx }
        var e = 0.0, cnt = 0
        let st = c - (Ln >> 1)
        for k in 0..<Ln {
            let i = st + k
            if i >= 0 && i < len { e += Double(x[i]) * Double(x[i]); cnt += 1 }
        }
        let rms = Float((e / Double(max(1, cnt))).squareRoot())
        if rms > maxRms { maxRms = rms }
        let cd = Int((Double(c) / Double(d)).rounded())
        var f0 = rms > 0.002 ? pitch(at: cd) : 0
        if f0 != 0 && rms < maxRms * 0.05 { f0 = 0 }
        let F = f0 != 0 ? formants(at: cd) : nil
        return Frame(w: w, n: n, rms: rms, f0: f0, formants: F)
    }

    /// 小さい音のフレームを捨て、f0 / フォルマントに 3 点メディアンをかける
    private func cleanup() {
        let th = maxRms * 0.06
        for i in frames.indices where frames[i].rms < th {
            frames[i].f0 = 0
            frames[i].formants = nil
        }
        func med(_ a: Double, _ b: Double, _ c: Double) -> Double { max(min(a, b), min(max(a, b), c)) }
        guard frames.count >= 3 else { return }
        let f0 = frames.map(\.f0)
        for i in 1..<(frames.count - 1) where f0[i] != 0 && f0[i - 1] != 0 && f0[i + 1] != 0 {
            frames[i].f0 = med(f0[i - 1], f0[i], f0[i + 1])
        }
        for j in 0..<3 {
            let v = frames.map { $0.formants?[j] ?? 0 }
            for i in 1..<(frames.count - 1) where v[i] != 0 && v[i - 1] != 0 && v[i + 1] != 0 {
                frames[i].formants?[j] = med(v[i - 1], v[i], v[i + 1])
            }
        }
    }
}

/// 完結したサンプル列を解析して Take にする
public func analyze(_ x: [Float], sampleRate sr: Double) -> Take {
    let t = Take(sampleRate: sr, maxSec: min(DSP.maxSec, Double(x.count) / sr + 0.05))
    t.push(x)
    return t.finish()
}

/// 録音の前後の無音を削って解析し直す
public func trimAndAnalyze(_ raw: Take) -> Take {
    let x = Array(raw.samples), sr = raw.sampleRate, fr = raw.frames
    let th = raw.maxRms * 0.08
    guard let a = fr.firstIndex(where: { $0.rms > th }) else { return analyze(x, sampleRate: sr) }
    var b = fr.count - 1
    while b > 0 && fr[b].rms <= th { b -= 1 }
    let pad = Int((0.12 * sr).rounded())
    let s0 = max(0, a * raw.hop - pad), s1 = min(x.count, b * raw.hop + pad)
    guard s1 > s0 else { return analyze(x, sampleRate: sr) }
    return analyze(Array(x[s0..<s1]), sampleRate: sr)
}

/// 無音でなければ前後を削る (ファイル・合成音声用)
public func analyzeTrimmed(_ x: [Float], sampleRate sr: Double) -> Take {
    let raw = analyze(x, sampleRate: sr)
    return raw.maxRms > 0.002 ? trimAndAnalyze(raw) : raw
}
