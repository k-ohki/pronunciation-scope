import Foundation

public struct PracticeItem: Identifiable, Codable, Hashable, Sendable {
    public let id: String
    public let words: String
    /// 合成音声に読ませる文
    public let say: String
    /// 空なら表示しない
    public let ipa: String
    public let focus: String
    /// 母音マップでハイライトする母音 (Vowels.reference のキー)
    public let vowels: [String]
    /// 空なら表示しない
    public let tip: String
    /// 利用者が追加したフレーズ (削除できる)
    public let isCustom: Bool

    public init(id: String? = nil, words: String, say: String? = nil, ipa: String = "", focus: String = "",
                vowels: [String] = [], tip: String = "", isCustom: Bool = false) {
        self.id = id ?? words
        self.words = words
        self.say = say ?? words
        self.ipa = ipa
        self.focus = focus
        self.vowels = vowels
        self.tip = tip
        self.isCustom = isCustom
    }

    /// 利用者のフレーズ。同じ文でも別の項目として扱えるよう ID は毎回振る
    public static func custom(_ text: String, ipa: String = "", focus: String = "", vowels: [String] = [], tip: String = "") -> PracticeItem {
        PracticeItem(id: UUID().uuidString, words: text, say: text, ipa: ipa, focus: focus,
                     vowels: vowels.filter { Vowels.reference[.female]?[$0] != nil }, tip: tip, isCustom: true)
    }
}

public enum Content {
    public static let items: [PracticeItem] = [
        .init(words: "beat · bit", say: "beat. bit.", ipa: "/biːt/ · /bɪt/", focus: "母音 iː と ɪ", vowels: ["i", "ɪ"],
              tip: "beat は舌を高く前へ。F1 が低く F2 が高く、母音マップの左上に点が集まります。bit は力を抜いて少し中央寄り・短く。"),
        .init(words: "cat · cut", say: "cat. cut.", ipa: "/kæt/ · /kʌt/", focus: "母音 æ と ʌ", vowels: ["æ", "ʌ"],
              tip: "cat は口を横に大きく開けて「エ」と「ア」の間。F2 が高めに出ます。cut は短くあいまいな「ア」で、点がマップの中央に来ます。"),
        .init(words: "pool · pull", say: "pool. pull.", ipa: "/puːl/ · /pʊl/", focus: "母音 uː と ʊ", vowels: ["u", "ʊ"],
              tip: "pool は唇を丸めて突き出し、F2 がぐっと下がります（マップの右上）。pull は力を抜いた短い「ウ」で、少し下・左寄り。"),
        .init(words: "bird · bud", say: "bird. bud.", ipa: "/bɝːd/ · /bʌd/", focus: "R 母音 ɝ", vowels: ["ɝ", "ʌ"],
              tip: "bird では舌を奥で丸め、F3（緑）が 1700 Hz 前後まで大きく下がります。「バード」のように F3 が高いままだと R に聞こえません。"),
        .init(words: "right · light", say: "right. light.", ipa: "/raɪt/ · /laɪt/", focus: "R と L", vowels: [],
              tip: "R は語頭で F3（緑）が 2000 Hz 以下まで沈み、そこから上がります。L は F3 が高いまま、F2 も低めで安定。語頭の最初の 0.1 秒に注目。"),
        .init(words: "think · sink", say: "think. sink.", ipa: "/θɪŋk/ · /sɪŋk/", focus: "θ と s", vowels: ["ɪ"],
              tip: "s は 4 kHz 以上に濃く強いノイズの帯。th は全体に薄く広がる弱いノイズで、ほとんど見えないくらいが正解です。"),
        .init(words: "sea · she", say: "sea. she.", ipa: "/siː/ · /ʃiː/", focus: "s と ʃ", vowels: ["i"],
              tip: "s のノイズは 4〜8 kHz の高い位置。sh は唇を丸めるので、2.5 kHz 付近から下に広がります。"),
        .init(words: "very · berry", say: "very. berry.", ipa: "/ˈvɛri/ · /ˈbɛri/", focus: "v と b", vowels: ["ɛ"],
              tip: "v は唇と歯の摩擦が続くので、語頭に薄いノイズと低い声の帯が見えます。b は短い無音のあと縦線（破裂）が入り、すぐ母音に。"),
        .init(words: "Really? · Really.", say: "Really? Really.", ipa: "上昇 ↗ · 下降 ↘", focus: "イントネーション", vowels: [],
              tip: "疑問の Really? は語尾で音が上がり、平叙の Really. は下がります。下段の「音の高さ」の線の向きを比べましょう。"),
    ]
}

public enum VoiceType: String, CaseIterable, Sendable {
    case male = "m", female = "f"
}

public enum Vowels {
    /// 表示順
    public static let order = ["i", "ɪ", "e", "ɛ", "æ", "ʌ", "ɑ", "ɔ", "o", "ʊ", "u", "ɝ"]

    /// Hillenbrand et al. (1995) の平均値 [F1, F2] (Hz)
    public static let reference: [VoiceType: [String: (f1: Double, f2: Double)]] = [
        .male: ["i": (342, 2322), "ɪ": (427, 2034), "e": (476, 2089), "ɛ": (580, 1799), "æ": (588, 1952), "ʌ": (623, 1200),
                "ɑ": (768, 1333), "ɔ": (652, 997), "o": (497, 910), "ʊ": (469, 1122), "u": (378, 997), "ɝ": (474, 1379)],
        .female: ["i": (437, 2761), "ɪ": (483, 2365), "e": (536, 2530), "ɛ": (731, 2058), "æ": (669, 2349), "ʌ": (753, 1426),
                  "ɑ": (936, 1551), "ɔ": (781, 1136), "o": (555, 1035), "ʊ": (519, 1225), "u": (459, 1105), "ɝ": (523, 1588)],
    ]

    /// 母音記号ごとの例単語
    public static let keyword: [String: String] = [
        "i": "beat", "ɪ": "bit", "e": "bait", "ɛ": "bet", "æ": "bat", "ʌ": "but",
        "ɑ": "hot", "ɔ": "bought", "o": "boat", "ʊ": "book", "u": "boot", "ɝ": "bird",
    ]
}
