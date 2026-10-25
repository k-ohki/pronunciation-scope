import Foundation

/// フォルマント合成による i → ɑ → u のデモ音声
public func synthDemo() -> Take {
    let sr = 24000.0, dur = 1.7
    let n = Int((sr * dur).rounded())
    var out = [Float](repeating: 0, count: n)
    let P: [[Double]] = [[0, 437, 2700, 3100], [0.35, 437, 2700, 3100], [0.65, 900, 1500, 2800],
                         [0.95, 900, 1500, 2800], [1.3, 460, 1100, 2600], [1.7, 460, 1100, 2600]]
    func at(_ t: Double) -> [Double] {
        for i in 1..<P.count where t <= P[i][0] {
            let A = P[i - 1], B = P[i], u = (t - A[0]) / (B[0] - A[0]), s = u * u * (3 - 2 * u)
            return (1...3).map { A[$0] + (B[$0] - A[$0]) * s }
        }
        return Array(P[P.count - 1][1...])
    }
    let BW = [90.0, 110, 160, 250]
    var st = [[Double]](repeating: [0, 0], count: 4)
    var ph = 0.0, g1 = 0.0, g2 = 0.0
    var seed = 7
    for i in 0..<n {
        let t = Double(i) / sr, f0 = 215 - 45 * t / dur
        ph += f0 / sr
        var src = 0.0
        if ph >= 1 { ph -= 1; src = 1 }
        seed = (seed * 16807) % 2147483647
        src += (Double(seed) / 2147483647 - 0.5) * 0.01
        g1 += 0.12 * (src - g1); g2 += 0.12 * (g1 - g2)
        var v = g2
        let F = at(t) + [3700]
        for k in 0..<4 {
            let r = exp(-Double.pi * BW[k] / sr), B = 2 * r * cos(2 * Double.pi * F[k] / sr), C = -r * r, A = 1 - B - C
            let y = A * v + B * st[k][0] + C * st[k][1]
            st[k][1] = st[k][0]; st[k][0] = y; v = y
        }
        out[i] = Float(v * min(1, t / 0.06) * min(1, (dur - t) / 0.14))
    }
    let m = out.reduce(Float(0)) { max($0, abs($1)) }
    if m > 0 { for i in 0..<n { out[i] *= 0.5 / m } }
    return analyze(out, sampleRate: sr)
}
