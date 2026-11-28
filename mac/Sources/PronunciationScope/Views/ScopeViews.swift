import ScopeCore
import SwiftUI

/// スペクトログラムと音の高さで揃える左右の余白 (時間軸を縦に揃えるため)
enum Margin {
    static let l: CGFloat = 34, r: CGFloat = 8
}

/// 1 本分のスペクトログラム + フォルマントの点。時間軸の長さ span は「お手本」「あなた」で共通
struct SpectrogramLane: View {
    @EnvironmentObject var app: AppModel
    let take: Take?
    let span: Double
    let empty: String

    var body: some View {
        let image = take.flatMap { app.rasters.image(for: $0, mode: app.mode, axis: app.axis) }
        let axis = app.axis, showF = app.showFormants
        let playhead = app.playheadSec(for: take)
        let _ = app.tick

        Canvas { ctx, size in
            let t: CGFloat = 6, b: CGFloat = 6
            let pw = size.width - Margin.l - Margin.r, ph = size.height - t - b
            func tx(_ s: Double) -> CGFloat { Margin.l + CGFloat(s / span) * pw }
            func fy(_ f: Double) -> CGFloat { t + CGFloat(1 - Heatmap.fraction(f, axis: axis)) * ph }

            ctx.fillRect(CGRect(origin: .zero, size: size), Theme.scope)
            if let take, !take.frames.isEmpty {
                let n = take.frames.count
                if let image {
                    ctx.draw(Image(decorative: image, scale: 1),
                             in: CGRect(x: Margin.l, y: t, width: pw * CGFloat(Double(n) * DSP.hopSec / span), height: ph))
                }
                if showF {
                    let colors = [Theme.f1, Theme.f2, Theme.f3]
                    for j in 0..<3 {
                        var dots = Path()
                        for i in 0..<n {
                            guard let F = take.frames[i].formants, F[j] > 0 else { continue }
                            dots.addRect(CGRect(x: tx(Double(i) * DSP.hopSec) - 1.2, y: fy(F[j]) - 1.2, width: 2.4, height: 2.4))
                        }
                        ctx.fill(dots, with: .color(colors[j]))
                    }
                }
            } else {
                ctx.text(empty, at: CGPoint(x: Margin.l + pw / 2, y: t + ph / 2), anchor: .center,
                         font: Theme.round(13, .medium), color: Theme.scopeText)
            }
            let ticks: [Double] = axis == .lin ? [2000, 4000, 6000] : [200, 500, 1000, 2000, 4000]
            for f in ticks {
                let y = fy(f)
                ctx.fillRect(CGRect(x: Margin.l, y: y, width: pw, height: 1), .white.opacity(0.07))
                ctx.text(f >= 1000 ? "\(Int(f / 1000))k" : "\(Int(f))", at: CGPoint(x: Margin.l - 5, y: y), anchor: .trailing,
                         color: Theme.scopeText)
            }
            if let playhead {
                ctx.fillRect(CGRect(x: tx(playhead) - 1, y: t, width: 2, height: ph), .white.opacity(0.9))
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}

/// 音の高さ (f0) の軌跡。お手本 (青) とあなた (赤) を重ねて比べる
struct PitchCompareView: View {
    @EnvironmentObject var app: AppModel
    let model: Take?
    let you: Take?
    let span: Double

    var body: some View {
        let modelHead = app.playheadSec(for: model), youHead = app.playheadSec(for: you)
        let _ = app.tick

        Canvas { ctx, size in
            let top: CGFloat = 6, ph = size.height - top - 18
            let pw = size.width - Margin.l - Margin.r
            func tx(_ s: Double) -> CGFloat { Margin.l + CGFloat(s / span) * pw }
            let lo = 70.0, hi = 450.0
            func py(_ f: Double) -> CGFloat { top + CGFloat(1 - log(f / lo) / log(hi / lo)) * ph }

            ctx.fill(Path(roundedRect: CGRect(origin: .zero, size: size), cornerRadius: 12), with: .color(Theme.soft))
            for f in [100.0, 200, 300] {
                ctx.fillRect(CGRect(x: Margin.l, y: py(f), width: pw, height: 1), Theme.line)
                ctx.text("\(Int(f))", at: CGPoint(x: Margin.l - 5, y: py(f)), anchor: .trailing)
            }
            let step = span > 5 ? 1.0 : 0.5
            var s = 0.0
            while s <= span + 1e-6 {
                let x = min(size.width - 14, max(Margin.l + 8, tx(s)))
                ctx.text(String(format: step < 1 ? "%.1fs" : "%.0fs", s), at: CGPoint(x: x, y: top + ph + 4), anchor: .top)
                s += step
            }
            func line(_ t: Take?, _ color: Color, head: Double?) {
                guard let t else { return }
                var path = Path()
                var on = false
                for (i, f) in t.frames.enumerated() {
                    guard f.f0 > 0 else { on = false; continue }
                    let p = CGPoint(x: tx(Double(i) * DSP.hopSec), y: py(min(hi, max(lo, f.f0))))
                    if on { path.addLine(to: p) } else { path.move(to: p) }
                    on = true
                }
                ctx.stroke(path, with: .color(color), style: StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round))
                if let head {
                    ctx.fillRect(CGRect(x: tx(head) - 1, y: top, width: 2, height: ph), color.opacity(0.8))
                }
            }
            line(model, Theme.model, head: modelHead)
            line(you, Theme.you, head: youHead)
        }
    }
}

/// 履歴に並べる小さなスペクトログラム
struct MiniSpectrogram: View {
    @EnvironmentObject var app: AppModel
    let take: Take

    var body: some View {
        let image = app.rasters.image(for: take, mode: app.mode, axis: app.axis)
        let playhead = app.playheadSec(for: take)
        let _ = app.tick

        Canvas { ctx, size in
            ctx.fillRect(CGRect(origin: .zero, size: size), Theme.scope)
            let dur = Double(take.frames.count) * DSP.hopSec, span = max(dur, 1)
            if let image {
                ctx.draw(Image(decorative: image, scale: 1), in: CGRect(x: 0, y: 0, width: size.width * CGFloat(dur / span), height: size.height))
            }
            if let playhead {
                ctx.fillRect(CGRect(x: CGFloat(playhead / span) * size.width - 0.75, y: 0, width: 1.5, height: size.height), .white)
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 6, style: .continuous))
    }
}
