import ScopeCore
import SwiftUI

/// 母音マップ (F1 × F2)。点＝発音中のフォルマント、丸＝米国英語話者の平均値
struct VowelMapView: View {
    @EnvironmentObject var app: AppModel

    var body: some View {
        let you = app.take(for: .you), model = app.take(for: .model), live = app.live
        let ref = Vowels.reference[app.voiceType] ?? [:]
        let highlight = app.item.vowels
        let _ = app.tick

        Canvas { ctx, size in
            let m = (l: CGFloat(40), r: CGFloat(12), t: CGFloat(24), b: CGFloat(30))
            let pw = size.width - m.l - m.r, ph = size.height - m.t - m.b
            let f2a = 3000.0, f2b = 700.0, f1a = 250.0, f1b = 1050.0
            func X(_ f2: Double) -> CGFloat { m.l + CGFloat((f2a - f2) / (f2a - f2b)) * pw }
            func Y(_ f1: Double) -> CGFloat { m.t + CGFloat((f1 - f1a) / (f1b - f1a)) * ph }
            let plot = CGRect(x: m.l, y: m.t, width: pw, height: ph)

            ctx.fillRect(CGRect(origin: .zero, size: size), Theme.panel)
            ctx.stroke(Path(plot), with: .color(Theme.line), lineWidth: 1)
            for f in [2500.0, 2000, 1500, 1000] {
                ctx.fillRect(CGRect(x: X(f), y: m.t, width: 1, height: ph), .white.opacity(0.05))
                ctx.text("\(Int(f))", at: CGPoint(x: X(f), y: m.t + ph + 4), anchor: .top)
            }
            for f in [400.0, 600, 800, 1000] {
                ctx.fillRect(CGRect(x: m.l, y: Y(f), width: pw, height: 1), .white.opacity(0.05))
                ctx.text("\(Int(f))", at: CGPoint(x: m.l - 5, y: Y(f)), anchor: .trailing)
            }
            ctx.text("← 舌が前   F2 (Hz)   舌が奥 →", at: CGPoint(x: m.l, y: m.t - 6), anchor: .bottomLeading, font: .system(size: 11))
            var rot = ctx
            rot.translateBy(x: 12, y: m.t + ph / 2)
            rot.rotate(by: .degrees(-90))
            rot.text("F1 (Hz)  口が開く →", at: .zero, anchor: .center, font: .system(size: 11))

            var clipped = ctx
            clipped.clip(to: Path(plot))
            func trail(_ t: Take?, _ color: Color) {
                guard let t else { return }
                for f in t.frames {
                    guard let F = f.formants else { continue }
                    var c = clipped
                    c.opacity = Double(min(1, 0.25 + f.rms / max(t.maxRms, 1e-6))) * 0.75
                    c.fill(Path(ellipseIn: CGRect(x: X(F[1]) - 2.4, y: Y(F[0]) - 2.4, width: 4.8, height: 4.8)), with: .color(color))
                }
            }
            trail(model, Theme.model)
            trail(you, Theme.you)
            if let live, let F = live.frames.suffix(8).last(where: { $0.formants != nil })?.formants {
                clipped.stroke(Path(ellipseIn: CGRect(x: X(F[1]) - 8, y: Y(F[0]) - 8, width: 16, height: 16)), with: .color(.white), lineWidth: 2)
            }
            for k in Vowels.order {
                guard let v = ref[k] else { continue }
                let p = CGPoint(x: X(v.f2), y: Y(v.f1)), on = highlight.contains(k), r: CGFloat = on ? 17 : 13
                ctx.stroke(Path(ellipseIn: CGRect(x: p.x - r, y: p.y - r, width: 2 * r, height: 2 * r)),
                           with: .color(on ? Theme.fg : .white.opacity(0.28)), lineWidth: on ? 2 : 1)
                ctx.text(k, at: p, anchor: .center, font: Theme.word(on ? 17 : 15, bold: on), color: on ? Theme.fg : Theme.fg.opacity(0.6))
                ctx.text(Vowels.keyword[k] ?? "", at: CGPoint(x: p.x, y: p.y + (on ? 25 : 21)), anchor: .center,
                         font: Theme.word(10), color: on ? Theme.fg : Theme.muted)
            }
        }
        .aspectRatio(1 / 1.05, contentMode: .fit)
    }
}
