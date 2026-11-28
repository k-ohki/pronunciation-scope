import SwiftUI

/// 明るい地に、押せるものがひと目でわかる色をのせたゲーム機風の配色
enum Theme {
    static let bg = Color(hex: 0xECEEF3)
    static let side = Color(hex: 0xE2E5EC)
    static let card = Color.white
    static let soft = Color(hex: 0xF3F4F8)
    static let line = Color(hex: 0xDFE2EA)
    static let ink = Color(hex: 0x23262E)
    static let muted = Color(hex: 0x878C9B)
    /// お手本 (青) とあなた (赤)
    static let model = Color(hex: 0x00A6E6)
    static let you = Color(hex: 0xFF4D63)
    static let loop = Color(hex: 0xFFAE00)
    static let rec = Color(hex: 0xF0384C)
    // スペクトログラム (暗い画面) の上で使う色
    static let scope = Color(hex: 0x15171D)
    static let scopeText = Color(hex: 0x9AA0AE)
    static let f1 = Color.white
    static let f2 = Color(hex: 0xFFE14D)
    static let f3 = Color(hex: 0x7CF07C)

    static let mono = Font.system(size: 10, design: .monospaced)
    static func round(_ size: CGFloat, _ weight: Font.Weight = .regular) -> Font {
        .system(size: size, weight: weight, design: .rounded)
    }
}

extension Color {
    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 0xff) / 255, green: Double((hex >> 8) & 0xff) / 255, blue: Double(hex & 0xff) / 255)
    }
}

/// 白い角丸のカード
struct Card<Content: View>: View {
    var padding: CGFloat = 16
    @ViewBuilder var content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 12) { content }
            .padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.card, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            .shadow(color: .black.opacity(0.06), radius: 10, y: 3)
    }
}

/// セグメント切り替え
struct Segmented<T: Hashable>: View {
    let options: [(T, String)]
    @Binding var selection: T

    var body: some View {
        HStack(spacing: 2) {
            ForEach(options.indices, id: \.self) { i in
                let (value, label) = options[i]
                let on = selection == value
                Button { selection = value } label: {
                    Text(label)
                        .font(Theme.round(12, on ? .bold : .medium))
                        .padding(.horizontal, 10).padding(.vertical, 5)
                        .foregroundStyle(on ? Theme.ink : Theme.muted)
                        .background(on ? Color.white : .clear, in: Capsule())
                        .shadow(color: .black.opacity(on ? 0.08 : 0), radius: 2, y: 1)
                        .contentShape(Capsule())
                }
                .buttonStyle(.plain)
            }
        }
        .padding(3)
        .background(Theme.soft, in: Capsule())
        .overlay(Capsule().stroke(Theme.line))
    }
}

/// 押し込むと沈む、ゲーム機のボタン風。round なら丸、そうでなければカプセル型
struct GameButtonStyle: ButtonStyle {
    var color: Color
    var round = false

    func makeBody(configuration: Configuration) -> some View {
        if round {
            Pressable(shape: Circle(), color: color, pressed: configuration.isPressed) { configuration.label }
        } else {
            Pressable(shape: Capsule(), color: color, pressed: configuration.isPressed) { configuration.label }
        }
    }
}

private struct Pressable<S: Shape, Label: View>: View {
    let shape: S
    let color: Color
    let pressed: Bool
    @ViewBuilder var label: Label
    @Environment(\.isEnabled) private var enabled

    var body: some View {
        let depth: CGFloat = 4
        let face = enabled ? color : Color(hex: 0xC5C9D3)
        label
            .foregroundStyle(.white)
            .background(shape.fill(face))
            .background(shape.fill(face).overlay(shape.fill(.black.opacity(0.22))).offset(y: pressed ? 0 : depth))
            .offset(y: pressed ? depth : 0)
            .padding(.bottom, depth)
            .contentShape(shape)
            .animation(.spring(response: 0.16, dampingFraction: 0.6), value: pressed)
    }
}

/// 小さな白いボタン (補助的な操作)
struct SoftButtonStyle: ButtonStyle {
    var color: Color = Theme.ink

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(Theme.round(12, .bold))
            .foregroundStyle(color)
            .padding(.horizontal, 12).padding(.vertical, 6)
            .background(Theme.soft, in: Capsule())
            .overlay(Capsule().stroke(Theme.line))
            .scaleEffect(configuration.isPressed ? 0.94 : 1)
            .animation(.spring(response: 0.16), value: configuration.isPressed)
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

/// ポップオーバーやシートを閉じた直後に、別のシートやファイル選択を出す。
/// iPad では閉じるアニメーションの途中に出したものが無視されるので、少し待つ
func presentAfterDismiss(_ action: @escaping () -> Void) {
    #if os(macOS)
    DispatchQueue.main.async(execute: action)
    #else
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.45, execute: action)
    #endif
}
