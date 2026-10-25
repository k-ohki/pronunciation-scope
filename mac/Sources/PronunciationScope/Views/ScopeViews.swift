import ScopeCore
import SwiftUI

/// スペクトログラム・ピッチ共通の余白
private enum Margin {
    static let l: CGFloat = 40, r: CGFloat = 12, t: CGFloat = 8, b: CGFloat = 20
}

private func timeSpan(_ t: Take?) -> Double {
    max(2.5, t.map { Double($0.frames.count) * DSP.hopSec } ?? 2.5)
}

/// スペクトログラム + フォルマントの点
struct SpectrogramView: View {
    @EnvironmentObject var app: AppModel

    var body: some View {
        let t = app.currentTake
        let image = t.flatMap { app.rasters.image(for: $0, mode: app.mode, axis: app.axis) }
        let axis = app.axis, showF = app.showFormants, sel = app.selected
        let recording = t != nil && app.live === t
        let playhead = app.playheadSec(for: t)
        let _ = app.tick

        Canvas { ctx, size in
            let w = size.width, h = size.height
            let pw = w - Margin.l - Margin.r, ph = h - Margin.t - Margin.b
            let span = timeSpan(t)
            func tx(_ s: Double) -> CGFloat { Margin.l + CGFloat(s / span) * pw }
            func fy(_ f: Double) -> CGFloat { Margin.t + CGFloat(1 - Heatmap.fraction(f, axis: axis)) * ph }

            ctx.fillRect(CGRect(origin: .zero, size: size), Theme.scope)
            if let t, !t.frames.isEmpty {
                let n = t.frames.count
                if let image {
                    ctx.draw(Image(decorative: image, scale: 1), in: CGRect(x: Margin.l, y: Margin.t, width: pw * CGFloat(Double(n) * DSP.hopSec / span), height: ph))
                }
                if showF {
                    let colors = [Theme.f1, Theme.f2, Theme.f3]
                    for j in 0..<3 {
                        var dots = Path()
                        for i in 0..<n {
                            guard let F = t.frames[i].formants, F[j] > 0 else { continue }
                            dots.addRect(CGRect(x: tx(Double(i) * DSP.hopSec) - 1.2, y: fy(F[j]) - 1.2, width: 2.4, height: 2.4))
                        }
                        ctx.fill(dots, with: .color(colors[j]))
                    }
                }
            } else {
                ctx.text(sel == .you ? "録音ボタンを押して発音してください" : "お手本がありません",
                         at: CGPoint(x: Margin.l + pw / 2, y: Margin.t + ph / 2), anchor: .center, font: .system(size: 13))
            }
            // 目盛り
            let ticks: [Double] = axis == .lin ? [1000, 2000, 3000, 4000, 5000, 6000, 7000] : [100, 200, 500, 1000, 2000, 4000]
            for f in ticks {
                let y = fy(f)
                ctx.fillRect(CGRect(x: Margin.l, y: y, width: pw, height: 1), .white.opacity(0.07))
                ctx.text(f >= 1000 ? "\(Int(f / 1000))k" : "\(Int(f))", at: CGPoint(x: Margin.l - 6, y: y), anchor: .trailing)
            }
            var rot = ctx
            rot.translateBy(x: 11, y: Margin.t + ph / 2)
            rot.rotate(by: .degrees(-90))
            rot.text("Hz", at: .zero, anchor: .center)
            let step = span > 5 ? 1.0 : 0.5
            var s = 0.0
            while s <= span + 1e-6 {
                let x = min(w - 14, max(Margin.l + 10, tx(s)))
                ctx.text(String(format: step < 1 ? "%.1fs" : "%.0fs", s), at: CGPoint(x: x, y: Margin.t + ph + 4), anchor: .top)
                s += step
            }
            ctx.text((sel == .you ? "あなた" : "お手本") + (recording ? "  ● 録音中" : ""),
                     at: CGPoint(x: Margin.l + 8, y: Margin.t + 6), anchor: .topLeading,
                     font: .system(size: 12, weight: .semibold), color: Theme.color(for: sel))
            if let playhead {
                ctx.fillRect(CGRect(x: tx(playhead) - 0.75, y: Margin.t, width: 1.5, height: ph), .white.opacity(0.85))
            }
        }
    }
}

/// 音の高さ (f0) の軌跡
struct PitchView: View {
    @EnvironmentObject var app: AppModel

    var body: some View {
        let t = app.currentTake
        let color = Theme.color(for: app.selected)
        let playhead = app.playheadSec(for: t)
        let _ = app.tick

        Canvas { ctx, size in
            let w = size.width, h = size.height
            let pw = w - Margin.l - Margin.r, top: CGFloat = 6, ph = h - 14
            let span = timeSpan(t)
            func tx(_ s: Double) -> CGFloat { Margin.l + CGFloat(s / span) * pw }
            let lo = 70.0, hi = 450.0
            func py(_ f: Double) -> CGFloat { top + CGFloat(1 - log(f / lo) / log(hi / lo)) * ph }

            ctx.fillRect(CGRect(origin: .zero, size: size), Color(hex: 0x07090e))
            for f in [100.0, 200, 300] {
                ctx.fillRect(CGRect(x: Margin.l, y: py(f), width: pw, height: 1), .white.opacity(0.07))
                ctx.text("\(Int(f))", at: CGPoint(x: Margin.l - 6, y: py(f)), anchor: .trailing)
            }
            ctx.text("音の高さ（Hz）", at: CGPoint(x: Margin.l + 8, y: top), anchor: .topLeading, font: .system(size: 11))
            guard let t else { return }
            var path = Path()
            var on = false
            for (i, f) in t.frames.enumerated() {
                guard f.f0 > 0 else { on = false; continue }
                let p = CGPoint(x: tx(Double(i) * DSP.hopSec), y: py(min(hi, max(lo, f.f0))))
                if on { path.addLine(to: p) } else { path.move(to: p) }
                on = true
            }
            ctx.stroke(path, with: .color(color), style: StrokeStyle(lineWidth: 2, lineJoin: .round))
            if let playhead {
                ctx.fillRect(CGRect(x: tx(playhead) - 0.75, y: top, width: 1.5, height: ph), .white.opacity(0.85))
            }
        }
    }
}

/// 「あなた」「お手本」の小さなスペクトログラム
struct MiniSpectrogram: View {
    @EnvironmentObject var app: AppModel
    let slot: Slot

    var body: some View {
        let t = app.take(for: slot)
        let image = t.flatMap { app.rasters.image(for: $0, mode: app.mode, axis: app.axis) }
        let playhead = app.playheadSec(for: t)
        let empty = slot == .you ? "未録音" : "お手本なし"
        let _ = app.tick

        Canvas { ctx, size in
            ctx.fillRect(CGRect(origin: .zero, size: size), Theme.scope)
            guard let t, !t.frames.isEmpty else {
                ctx.text(empty, at: CGPoint(x: size.width / 2, y: size.height / 2), anchor: .center, font: .system(size: 12))
                return
            }
            let dur = Double(t.frames.count) * DSP.hopSec, span = max(dur, 1)
            if let image {
                ctx.draw(Image(decorative: image, scale: 1), in: CGRect(x: 0, y: 0, width: size.width * CGFloat(dur / span), height: size.height))
            }
            if let playhead {
                ctx.fillRect(CGRect(x: CGFloat(playhead / span) * size.width - 0.75, y: 0, width: 1.5, height: size.height), .white)
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 6))
    }
}
