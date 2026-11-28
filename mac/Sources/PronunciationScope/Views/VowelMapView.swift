import ScopeCore
import SwiftUI

/// 母音マップ (F1 × F2)。点＝発音中のフォルマント、丸＝米国英語話者の平均値
struct VowelMapView: View {
    @EnvironmentObject var app: AppModel

    var body: some View {
        let you = app.youTake, model = app.model, live = app.live
        let ref = Vowels.reference[app.voiceType] ?? [:]
        let highlight = app.item.vowels
        let _ = app.tick

        Canvas { ctx, size in
            let m = (l: CGFloat(36), r: CGFloat(8), t: CGFloat(20), b: CGFloat(24))
            let pw = size.width - m.l - m.r, ph = size.height - m.t - m.b
            let f2a = 3000.0, f2b = 700.0, f1a = 250.0, f1b = 1050.0
            func X(_ f2: Double) -> CGFloat { m.l + CGFloat((f2a - f2) / (f2a - f2b)) * pw }
            func Y(_ f1: Double) -> CGFloat { m.t + CGFloat((f1 - f1a) / (f1b - f1a)) * ph }
            let plot = CGRect(x: m.l, y: m.t, width: pw, height: ph)

            ctx.fill(Path(roundedRect: plot, cornerRadius: 10), with: .color(Theme.soft))
            for f in [2500.0, 2000, 1500, 1000] {
                ctx.fillRect(CGRect(x: X(f), y: m.t, width: 1, height: ph), Theme.line)
                ctx.text("\(Int(f))", at: CGPoint(x: X(f), y: m.t + ph + 4), anchor: .top)
            }
            for f in [400.0, 600, 800, 1000] {
                ctx.fillRect(CGRect(x: m.l, y: Y(f), width: pw, height: 1), Theme.line)
                ctx.text("\(Int(f))", at: CGPoint(x: m.l - 5, y: Y(f)), anchor: .trailing)
            }
            ctx.text("← 舌が前　F2　舌が奥 →", at: CGPoint(x: m.l + pw / 2, y: m.t - 5), anchor: .bottom, font: Theme.round(10, .medium))
            var rot = ctx
            rot.translateBy(x: 10, y: m.t + ph / 2)
            rot.rotate(by: .degrees(-90))
            rot.text("F1　口が開く →", at: .zero, anchor: .center, font: Theme.round(10, .medium))

            var clipped = ctx
            clipped.clip(to: Path(plot))
            func trail(_ t: Take?, _ color: Color) {
                guard let t else { return }
                for f in t.frames {
                    guard let F = f.formants else { continue }
                    var c = clipped
                    c.opacity = Double(min(1, 0.25 + f.rms / max(t.maxRms, 1e-6))) * 0.8
                    c.fill(Path(ellipseIn: CGRect(x: X(F[1]) - 2.6, y: Y(F[0]) - 2.6, width: 5.2, height: 5.2)), with: .color(color))
                }
            }
            trail(model, Theme.model)
            trail(you, Theme.you)
            if let live, let F = live.frames.suffix(8).last(where: { $0.formants != nil })?.formants {
                clipped.stroke(Path(ellipseIn: CGRect(x: X(F[1]) - 9, y: Y(F[0]) - 9, width: 18, height: 18)), with: .color(Theme.you), lineWidth: 3)
            }
            for k in Vowels.order {
                guard let v = ref[k] else { continue }
                let p = CGPoint(x: X(v.f2), y: Y(v.f1)), on = highlight.contains(k), r: CGFloat = on ? 16 : 12
                let circle = Path(ellipseIn: CGRect(x: p.x - r, y: p.y - r, width: 2 * r, height: 2 * r))
                if on { ctx.fill(circle, with: .color(.white)) }
                ctx.stroke(circle, with: .color(on ? Theme.ink : Theme.muted.opacity(0.45)), lineWidth: on ? 2.5 : 1)
                ctx.text(k, at: p, anchor: .center, font: Theme.round(on ? 16 : 13, on ? .heavy : .medium), color: on ? Theme.ink : Theme.muted)
                if on {
                    ctx.text(Vowels.keyword[k] ?? "", at: CGPoint(x: p.x, y: p.y + 24), anchor: .center, font: Theme.round(10, .bold), color: Theme.ink)
                }
            }
        }
        .aspectRatio(1 / 0.95, contentMode: .fit)
    }
}
