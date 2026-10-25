import Foundation

/// スペクトログラムの色付けと周波数軸の変換
public enum Heatmap {
    public static let fMinLog = 80.0

    /// 黒 → 紫 → 赤 → 橙 → 淡黄 の 256 段階 (RGB)
    public static let lut: [(UInt8, UInt8, UInt8)] = {
        let stops: [(Double, Double, Double, Double)] = [(0, 0, 0, 4), (0.2, 40, 11, 84), (0.4, 120, 28, 109),
                                                         (0.6, 205, 66, 70), (0.8, 248, 149, 64), (1, 252, 255, 164)]
        return (0..<256).map { i in
            let e = Double(i) / 255
            var k = 0
            while k < stops.count - 2 && e > stops[k + 1].0 { k += 1 }
            let a = stops[k], b = stops[k + 1], u = (e - a.0) / (b.0 - a.0)
            func mix(_ p: Double, _ q: Double) -> UInt8 { UInt8((p + (q - p) * u).rounded()) }
            return (mix(a.1, b.1), mix(a.2, b.2), mix(a.3, b.3))
        }
    }()

    /// 周波数 → 0..1 (下が 0)
    public static func fraction(_ f: Double, axis: FreqAxis) -> Double {
        switch axis {
        case .lin: return f / DSP.fMax
        case .log: return log(max(f, fMinLog) / fMinLog) / log(DSP.fMax / fMinLog)
        }
    }

    /// 画像の各ピクセル行が参照するスペクトル行 (小数)
    public static func rowPositions(axis: FreqAxis, height: Int) -> [Float] {
        (0..<height).map { y in
            let fr = 1 - (Double(y) + 0.5) / Double(height)
            let f = axis == .lin ? fr * DSP.fMax : fMinLog * pow(DSP.fMax / fMinLog, fr)
            return Float(min(Double(DSP.rows) - 1.001, f / DSP.rowHz))
        }
    }
}

/// Take のスペクトログラムを RGBA ピクセル列に (差分更新で) 描く
public final class SpectrogramRaster {
    public let width: Int
    public let height: Int
    public let mode: DisplayMode
    public let axis: FreqAxis
    public private(set) var pixels: [UInt8]
    /// 描画済みの列数
    public private(set) var drawn = 0
    /// 内容が変わるたびに増える (画像キャッシュの無効化用)
    public private(set) var version = 0
    private var ref: Float?
    private let rows: [Float]

    public init(take: Take, mode: DisplayMode, axis: FreqAxis, height: Int = DSP.imageHeight) {
        width = max(1, take.isDone ? take.frames.count : take.capacity)
        self.height = height
        self.mode = mode
        self.axis = axis
        pixels = [UInt8](repeating: 0, count: width * height * 4)
        rows = Heatmap.rowPositions(axis: axis, height: height)
    }

    public func update(from t: Take) {
        let r = mode == .wide ? t.refW : t.refN
        if let old = ref, abs(r - old) > 2 { drawn = 0 }
        if drawn == 0 { ref = r }
        let total = min(t.frames.count, width)
        guard total > drawn, let ref else { return }
        let lo = ref - DSP.dynamicRange
        let lut = Heatmap.lut
        for c in drawn..<total {
            let f = t.frames[c]
            let col = mode == .wide ? f.w : f.n
            for y in 0..<height {
                let p = rows[y], i = Int(p), u = p - Float(i)
                let v = col[i] * (1 - u) + col[i + 1] * u
                let q = min(1, max(0, (v - lo) / DSP.dynamicRange))
                let (cr, cg, cb) = lut[Int(q * 255)]
                let o = (y * width + c) * 4
                pixels[o] = cr; pixels[o + 1] = cg; pixels[o + 2] = cb; pixels[o + 3] = 255
            }
        }
        drawn = total
        version += 1
    }
}
