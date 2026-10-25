import SwiftUI

/// Web 版と同じ配色 (計器コンソール風のダークテーマ)
enum Theme {
    static let bg = Color(hex: 0x0b0d12)
    static let panel = Color(hex: 0x12161e)
    static let panel2 = Color(hex: 0x181d27)
    static let line = Color(hex: 0x252c39)
    static let fg = Color(hex: 0xe7e9ef)
    static let muted = Color(hex: 0x8a93a6)
    static let you = Color(hex: 0xffb547)
    static let model = Color(hex: 0x5ee7ff)
    static let rec = Color(hex: 0xff5a5f)
    static let f1 = Color.white
    static let f2 = Color(hex: 0x5ee7ff)
    static let f3 = Color(hex: 0xa8f06a)
    static let scope = Color(hex: 0x05060a)
    static let tip = Color(hex: 0xc9cedb)

    static let mono = Font.system(size: 11, design: .monospaced)
    static func word(_ size: CGFloat, bold: Bool = false) -> Font {
        .system(size: size, weight: bold ? .bold : .regular, design: .serif)
    }

    static func color(for slot: Slot) -> Color { slot == .you ? you : model }
}

extension Color {
    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 0xff) / 255, green: Double((hex >> 8) & 0xff) / 255, blue: Double(hex & 0xff) / 255)
    }
}

/// パネル風の背景
struct Card<Content: View>: View {
    @ViewBuilder var content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 10) { content }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.panel, in: RoundedRectangle(cornerRadius: 10))
            .overlay(RoundedRectangle(cornerRadius: 10).stroke(Theme.line))
    }
}

/// セグメント切り替え
struct Segmented<T: Hashable>: View {
    let options: [(T, String)]
    @Binding var selection: T

    var body: some View {
        HStack(spacing: 0) {
            ForEach(options.indices, id: \.self) { i in
                let (value, label) = options[i]
                Button { selection = value } label: {
                    Text(label)
                        .font(.system(size: 12))
                        .padding(.horizontal, 10).padding(.vertical, 5)
                        .foregroundStyle(selection == value ? Theme.fg : Theme.muted)
                        .background(selection == value ? Color(hex: 0x2a3242) : Theme.panel2)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 8))
        .overlay(RoundedRectangle(cornerRadius: 8).stroke(Theme.line))
    }
}

struct PanelButtonStyle: ButtonStyle {
    var prominent: Color?

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: prominent == nil ? 13 : 15, weight: prominent == nil ? .regular : .bold))
            .padding(.horizontal, prominent == nil ? 14 : 20).padding(.vertical, prominent == nil ? 8 : 10)
            .foregroundStyle(prominent == nil ? Theme.fg : .white)
            .background(prominent ?? Theme.panel2, in: RoundedRectangle(cornerRadius: 8))
            .overlay(RoundedRectangle(cornerRadius: 8).stroke(prominent ?? Theme.line))
            .opacity(configuration.isPressed ? 0.75 : 1)
    }
}

extension GraphicsContext {
    /// テキストを描く小さなヘルパ
    func text(_ s: String, at p: CGPoint, anchor: UnitPoint, font: Font = Theme.mono, color: Color = Theme.muted) {
        draw(Text(s).font(font).foregroundColor(color), at: p, anchor: anchor)
    }

    func fillRect(_ r: CGRect, _ color: Color) {
        fill(Path(r), with: .color(color))
    }
}
