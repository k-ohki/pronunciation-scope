import Foundation

/// 解析・表示の共通定数 (Web 版 src/dsp/constants.ts と同じ値)
public enum DSP {
    public static let fMax = 8000.0
    public static let rowHz = 20.0
    /// スペクトル 1 列あたりの行数
    public static let rows = Int(fMax / rowHz)
    /// ダイナミックレンジ (dB)
    public static let dynamicRange: Float = 62
    public static let maxSec = 8.0
    public static let hopSec = 0.008
    /// スペクトログラム画像の高さ (px)
    public static let imageHeight = 320
}

public enum DisplayMode: String, CaseIterable, Sendable {
    /// 広帯域 (フォルマントが見える)
    case wide
    /// 狭帯域 (倍音が見える)
    case narrow
}

public enum FreqAxis: String, CaseIterable, Sendable {
    case lin, log
}

/// 基数 2 の in-place FFT
public final class FFT {
    public let n: Int
    private let rev: [Int]
    private let cs: [Double]
    private let sn: [Double]

    private static var cache: [Int: FFT] = [:]
    private static let lock = NSLock()

    public static func get(_ n: Int) -> FFT {
        lock.lock(); defer { lock.unlock() }
        if let f = cache[n] { return f }
        let f = FFT(n: n)
        cache[n] = f
        return f
    }

    init(n: Int) {
        precondition(n > 0 && n & (n - 1) == 0, "N は 2 のべき乗")
        self.n = n
        let bits = n.trailingZeroBitCount
        var rev = [Int](repeating: 0, count: n)
        for i in 0..<n {
            var r = 0, x = i
            for _ in 0..<bits { r = (r << 1) | (x & 1); x >>= 1 }
            rev[i] = r
        }
        self.rev = rev
        cs = (0..<n / 2).map { cos(2 * Double.pi * Double($0) / Double(n)) }
        sn = (0..<n / 2).map { -sin(2 * Double.pi * Double($0) / Double(n)) }
    }

    public func transform(_ re: inout [Double], _ im: inout [Double]) {
        let n = self.n
        re.withUnsafeMutableBufferPointer { re in
            im.withUnsafeMutableBufferPointer { im in
                for i in 0..<n {
                    let j = rev[i]
                    if i < j { re.swapAt(i, j); im.swapAt(i, j) }
                }
                var size = 2
                while size <= n {
                    let half = size >> 1, step = n / size
                    var i = 0
                    while i < n {
                        for j in 0..<half {
                            let k = j * step, a = i + j, b = a + half
                            let tr = re[b] * cs[k] - im[b] * sn[k], ti = re[b] * sn[k] + im[b] * cs[k]
                            re[b] = re[a] - tr; im[b] = im[a] - ti
                            re[a] += tr; im[a] += ti
                        }
                        i += size
                    }
                    size <<= 1
                }
            }
        }
    }
}

public func hann(_ l: Int) -> [Float] { (0..<l).map { Float(0.5 - 0.5 * cos(2 * Double.pi * Double($0) / Double(l - 1))) } }
public func hamming(_ l: Int) -> [Float] { (0..<l).map { Float(0.54 - 0.46 * cos(2 * Double.pi * Double($0) / Double(l - 1))) } }
