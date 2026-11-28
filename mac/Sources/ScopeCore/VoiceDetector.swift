import Foundation

/// 録音中の声の始まりと終わりを音量から見つける。ボタンを押さずに録音を止めるために使う
public struct VoiceDetector {
    public enum Event: Equatable { case none, started, ended, timeout }

    public let sampleRate: Double
    /// 声が出たあと、これだけ静かになったら言い終わったとみなす (秒)
    public var endSilence = 0.9
    /// 声が出ないまま、これだけ経ったら諦める (秒)
    public var waitLimit = 6.0
    public private(set) var heardVoice = false
    private var elapsed = 0.0
    private var silence = 0.0
    /// 周囲の雑音の大きさ (声が出るまでの音量の移動平均)
    private var floor: Float = 0.003

    public init(sampleRate: Double) {
        self.sampleRate = sampleRate
    }

    /// 新しく届いたサンプルを渡し、状態が変わったらそれを返す
    public mutating func feed(_ x: [Float]) -> Event {
        guard !x.isEmpty else { return .none }
        let dt = Double(x.count) / sampleRate
        elapsed += dt
        let r = Self.rms(x)
        if !heardVoice {
            if r > max(0.012, floor * 4) {
                heardVoice = true
                silence = 0
                return .started
            }
            floor = max(0.001, floor * 0.9 + r * 0.1)
            return elapsed > waitLimit ? .timeout : .none
        }
        if r < max(0.008, floor * 2.5) { silence += dt } else { silence = 0 }
        return silence >= endSilence ? .ended : .none
    }

    public static func rms(_ x: [Float]) -> Float {
        guard !x.isEmpty else { return 0 }
        var e: Float = 0
        for v in x { e += v * v }
        return (e / Float(x.count)).squareRoot()
    }
}
