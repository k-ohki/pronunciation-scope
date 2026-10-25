export interface PracticeItem {
  words: string;
  /** 合成音声に読ませる文 */
  say: string;
  ipa: string;
  focus: string;
  /** 母音マップでハイライトする母音 (VOWELS のキー) */
  vowels: string[];
  tip: string;
}

export const ITEMS: PracticeItem[] = [
  {words:"beat · bit", say:"beat. bit.", ipa:"/biːt/ · /bɪt/", focus:"母音 iː と ɪ", vowels:["i","ɪ"],
   tip:"beat は舌を高く前へ。F1 が低く F2 が高く、母音マップの左上に点が集まります。bit は力を抜いて少し中央寄り・短く。"},
  {words:"cat · cut", say:"cat. cut.", ipa:"/kæt/ · /kʌt/", focus:"母音 æ と ʌ", vowels:["æ","ʌ"],
   tip:"cat は口を横に大きく開けて「エ」と「ア」の間。F2 が高めに出ます。cut は短くあいまいな「ア」で、点がマップの中央に来ます。"},
  {words:"pool · pull", say:"pool. pull.", ipa:"/puːl/ · /pʊl/", focus:"母音 uː と ʊ", vowels:["u","ʊ"],
   tip:"pool は唇を丸めて突き出し、F2 がぐっと下がります（マップの右上）。pull は力を抜いた短い「ウ」で、少し下・左寄り。"},
  {words:"bird · bud", say:"bird. bud.", ipa:"/bɝːd/ · /bʌd/", focus:"R 母音 ɝ", vowels:["ɝ","ʌ"],
   tip:"bird では舌を奥で丸め、F3（緑）が 1700 Hz 前後まで大きく下がります。「バード」のように F3 が高いままだと R に聞こえません。"},
  {words:"right · light", say:"right. light.", ipa:"/raɪt/ · /laɪt/", focus:"R と L", vowels:[],
   tip:"R は語頭で F3（緑）が 2000 Hz 以下まで沈み、そこから上がります。L は F3 が高いまま、F2 も低めで安定。語頭の最初の 0.1 秒に注目。"},
  {words:"think · sink", say:"think. sink.", ipa:"/θɪŋk/ · /sɪŋk/", focus:"θ と s", vowels:["ɪ"],
   tip:"s は 4 kHz 以上に濃く強いノイズの帯。th は全体に薄く広がる弱いノイズで、ほとんど見えないくらいが正解です。"},
  {words:"sea · she", say:"sea. she.", ipa:"/siː/ · /ʃiː/", focus:"s と ʃ", vowels:["i"],
   tip:"s のノイズは 4〜8 kHz の高い位置。sh は唇を丸めるので、2.5 kHz 付近から下に広がります。"},
  {words:"very · berry", say:"very. berry.", ipa:"/ˈvɛri/ · /ˈbɛri/", focus:"v と b", vowels:["ɛ"],
   tip:"v は唇と歯の摩擦が続くので、語頭に薄いノイズと低い声の帯が見えます。b は短い無音のあと縦線（破裂）が入り、すぐ母音に。"},
  {words:"Really? · Really.", say:"Really? Really.", ipa:"上昇 ↗ · 下降 ↘", focus:"イントネーション", vowels:[],
   tip:"疑問の Really? は語尾で音が上がり、平叙の Really. は下がります。下段の「音の高さ」の線の向きを比べましょう。"},
];
