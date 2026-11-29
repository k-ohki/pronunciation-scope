/**
 * 日本語話者がつまずきやすい英語の音の対。
 * pairs は [音A の語, 音B の語] の最小対（1音だけ違う語の組）。
 */
export interface SoundGuide {
  /** 表示名 例: "R" */
  label: string;
  ipa: string;
  /** 口・舌の動かし方（手順） */
  how: string[];
}

export interface Sentence {
  text: string;
}

export interface Contrast {
  id: string;
  title: string;
  sounds: [SoundGuide, SoundGuide];
  /** 日本語話者が起こしやすい置き換え */
  trap: string;
  pairs: [string, string][];
  sentences: Sentence[];
}

export const CONTRASTS: Contrast[] = [
  {
    id: "r-l",
    title: "R と L",
    sounds: [
      { label: "R", ipa: "/r/", how: [
        "舌先はどこにも触れさせない。",
        "舌先を少し後ろへ引き、舌の両脇を奥歯に軽くつける。",
        "唇を少し丸めてから声を出す。語頭は小さな「ゥ」から入る感覚（right ≒ ゥライト）。",
      ] },
      { label: "L", ipa: "/l/", how: [
        "舌先を上の前歯の裏の歯ぐきに、はっきり押し当てる。",
        "押し当てたまま声を出し、そこから舌を離して母音へ。",
        "語末の L（feel, call）は舌先をつけたまま終える。「ウ」「オ」に近く聞こえてよい。",
      ] },
    ],
    trap: "日本語のラ行は舌先で歯ぐきを一瞬はじく音で、R とも L とも違います。ラ行で代用すると、相手には R か L か判断できません。",
    pairs: [
      ["right", "light"], ["read", "lead"], ["rock", "lock"], ["road", "load"],
      ["wrong", "long"], ["grass", "glass"], ["fry", "fly"], ["pray", "play"],
      ["crowd", "cloud"], ["correct", "collect"], ["arrive", "alive"], ["berry", "belly"],
      ["rain", "lane"], ["raw", "law"], ["royal", "loyal"], ["crime", "climb"],
    ],
    sentences: [
      { text: "Turn right at the light." },
      { text: "I really like the red lamp." },
      { text: "Please collect the correct glass." },
      { text: "The rain fell on the long road." },
    ],
  },
  {
    id: "th-s",
    title: "TH と S",
    sounds: [
      { label: "TH", ipa: "/θ/", how: [
        "舌先を上の前歯の先に軽く当てる（歯の間から少し見えてよい）。",
        "舌と歯のすき間から、声を出さずに息だけを流す。",
        "強く噛まない。息がやわらかく漏れる程度で正解。",
      ] },
      { label: "S", ipa: "/s/", how: [
        "舌先は歯に触れさせず、上の歯ぐきに近づける。",
        "唇を少し横に引き、細く鋭い「スー」を出す。",
      ] },
    ],
    trap: "TH を「サ行」で代用しがちです。think が sink（沈む）、thank が sank に聞こえます。",
    pairs: [
      ["think", "sink"], ["thick", "sick"], ["thing", "sing"], ["thank", "sank"],
      ["mouth", "mouse"], ["path", "pass"], ["faith", "face"], ["theme", "seem"],
      ["thumb", "sum"], ["worth", "worse"], ["myth", "miss"], ["truth", "truce"],
    ],
    sentences: [
      { text: "I think three is enough." },
      { text: "Thank you for the thick book." },
      { text: "The path through the woods is south." },
    ],
  },
  {
    id: "dh-d",
    title: "TH（濁る）と D",
    sounds: [
      { label: "TH", ipa: "/ð/", how: [
        "舌先を上の前歯の先に軽く当てる（θ と同じ位置）。",
        "そのまま声を出し、舌と歯の間を振動させる。",
        "the, this, that など頻出語に多い音。素早く当てて離すだけでよい。",
      ] },
      { label: "D", ipa: "/d/", how: [
        "舌先を上の歯ぐきにつけて息を止める。",
        "声を出しながら一気に離す（破裂させる）。",
      ] },
    ],
    trap: "TH を「ダ行」「ザ行」で代用しがちです。they が day、though が dough に聞こえます。",
    pairs: [
      ["they", "day"], ["then", "den"], ["though", "dough"], ["there", "dare"],
      ["breathe", "breed"], ["worthy", "wordy"], ["lather", "ladder"], ["those", "doze"],
    ],
    sentences: [
      { text: "They did it the other day." },
      { text: "This is the one they wanted." },
      { text: "Breathe in, then breathe out." },
    ],
  },
  {
    id: "v-b",
    title: "V と B",
    sounds: [
      { label: "V", ipa: "/v/", how: [
        "上の前歯を下唇の内側に軽く乗せる。",
        "声を出しながら、歯と唇のすき間に息をこすり続ける。",
        "唇を閉じないこと。「ヴー」と伸ばせれば正解。",
      ] },
      { label: "B", ipa: "/b/", how: [
        "両方の唇をしっかり閉じる。",
        "声を出しながら唇をぱっと開いて破裂させる。伸ばせない音。",
      ] },
    ],
    trap: "V を「バ行」で代用しがちです。very が berry（ベリー）、vote が boat に聞こえます。",
    pairs: [
      ["very", "berry"], ["vote", "boat"], ["vest", "best"], ["van", "ban"],
      ["vet", "bet"], ["curve", "curb"], ["vowel", "bowel"], ["marvel", "marble"],
      ["vent", "bent"], ["gloves", "globes"],
    ],
    sentences: [
      { text: "I have a very big van." },
      { text: "Vote for the best one." },
      { text: "We visited the village by bus." },
    ],
  },
  {
    id: "f-h",
    title: "F と H",
    sounds: [
      { label: "F", ipa: "/f/", how: [
        "上の前歯を下唇の内側に軽く乗せる（V と同じ形）。",
        "声は出さず、歯と唇のすき間から息だけを出す。",
      ] },
      { label: "H", ipa: "/h/", how: [
        "口の形は次の母音のまま。唇も歯も使わない。",
        "喉の奥から息を「ハッ」と出す。",
      ] },
    ],
    trap: "日本語の「フ」は両唇で出す音で、英語の F とも H とも違います。food が hood、fall が hall に聞こえやすくなります。",
    pairs: [
      ["food", "hood"], ["fall", "hall"], ["fill", "hill"], ["feet", "heat"],
      ["fair", "hair"], ["fold", "hold"], ["fit", "hit"], ["fear", "hear"],
      ["fat", "hat"], ["fire", "hire"],
    ],
    sentences: [
      { text: "Fill the cup with hot coffee." },
      { text: "I found my hat in the hall." },
      { text: "Hold the folder in your left hand." },
    ],
  },
  {
    id: "ii-i",
    title: "長い イー と 短い イ",
    sounds: [
      { label: "イー", ipa: "/iː/", how: [
        "唇を横に強く引き、舌を高く前に持ち上げる。",
        "緊張した、はっきりした「イー」。少し長めに。",
      ] },
      { label: "イ", ipa: "/ɪ/", how: [
        "口と舌の力を抜く。",
        "日本語の「イ」と「エ」の中間の、ゆるく短い音。",
      ] },
    ],
    trap: "長さだけで区別しようとしがちですが、本当の違いは音色です。ɪ を日本語の「イ」で言うと iː に聞こえます（sit → seat）。",
    pairs: [
      ["beat", "bit"], ["sheep", "ship"], ["leave", "live"], ["seat", "sit"],
      ["feel", "fill"], ["heat", "hit"], ["peach", "pitch"], ["eat", "it"],
      ["sleep", "slip"], ["green", "grin"], ["reach", "rich"], ["cheap", "chip"],
    ],
    sentences: [
      { text: "Please sit in this seat." },
      { text: "The ship carried a lot of sheep." },
      { text: "I feel I will live here." },
    ],
  },
  {
    id: "ae-uh",
    title: "æ と ʌ（2つの ア）",
    sounds: [
      { label: "æ", ipa: "/æ/", how: [
        "「エ」の口の形で「ア」と言う。",
        "口を縦にも横にも大きく開け、少し長め・平たく。",
      ] },
      { label: "ʌ", ipa: "/ʌ/", how: [
        "口はあまり開けず、力を抜く。",
        "短く、喉の奥から軽く「アッ」。驚いたときの「あっ」に近い。",
      ] },
    ],
    trap: "どちらも日本語の「ア」で言いがちです。cat と cut、bag と bug が同じに聞こえます。",
    pairs: [
      ["cat", "cut"], ["hat", "hut"], ["bag", "bug"], ["cap", "cup"],
      ["ran", "run"], ["match", "much"], ["bat", "but"], ["fan", "fun"],
      ["lack", "luck"], ["track", "truck"], ["began", "begun"],
    ],
    sentences: [
      { text: "The cat ran under the truck." },
      { text: "Thanks so much for the cup." },
      { text: "That bag has a bug in it." },
    ],
  },
  {
    id: "er-ar",
    title: "er と ar",
    sounds: [
      { label: "er", ipa: "/ɜːr/", how: [
        "口はあまり開けない。",
        "R の舌（舌先を浮かせて奥へ引く）のまま、こもった音を伸ばす。",
        "「アー」ではなく「ウ」と「ア」の間に近い。",
      ] },
      { label: "ar", ipa: "/ɑːr/", how: [
        "口を縦に大きく開け、喉の奥で「アー」。",
        "最後に舌を引いて R を軽く添える。",
      ] },
    ],
    trap: "どちらも「アー」で言いがちです。hurt と heart、bird と bard（カタカナではどちらも「ハート」「バード」）が区別されません。",
    pairs: [
      ["heard", "hard"], ["firm", "farm"], ["hurt", "heart"], ["burn", "barn"],
      ["fur", "far"], ["stir", "star"], ["curve", "carve"], ["bird", "bard"],
    ],
    sentences: [
      { text: "I heard it was hard work." },
      { text: "The first star is far away." },
      { text: "Her heart was hurt." },
    ],
  },
  {
    id: "uu-u",
    title: "長い ウー と 短い ウ",
    sounds: [
      { label: "ウー", ipa: "/uː/", how: [
        "唇を小さく丸めて前に突き出す。",
        "舌の奥を高く上げ、長めに「ウー」。",
      ] },
      { label: "ウ", ipa: "/ʊ/", how: [
        "唇の力を抜き、軽く丸める程度。",
        "短く、「ウ」と「オ」の間のゆるい音。",
      ] },
    ],
    trap: "どちらも日本語の「ウ」で言いがちです。日本語の「ウ」は唇を丸めないので、pool も pull もあいまいになります。",
    pairs: [
      ["pool", "pull"], ["fool", "full"], ["Luke", "look"], ["suit", "soot"],
      ["stewed", "stood"],
    ],
    sentences: [
      { text: "Pull the boat out of the pool." },
      { text: "Look, Luke took my book." },
      { text: "The room was full of food." },
    ],
  },
  {
    id: "s-sh",
    title: "S と SH",
    sounds: [
      { label: "S", ipa: "/s/", how: [
        "唇を少し横に引き、舌先を上の歯ぐきに近づける。",
        "細く鋭い「スー」。",
      ] },
      { label: "SH", ipa: "/ʃ/", how: [
        "唇を丸めて前に突き出す。",
        "舌を S より少し後ろに引き、広くこもった「シュー」。",
      ] },
    ],
    trap: "日本語の「シ」は SH に近い音です。sea が she、sit が別の単語（shit）に聞こえることがあるので要注意。",
    pairs: [
      ["sea", "she"], ["sip", "ship"], ["sell", "shell"], ["seat", "sheet"],
      ["sort", "short"], ["save", "shave"], ["sue", "shoe"], ["mass", "mash"],
      ["sign", "shine"], ["sock", "shock"],
    ],
    sentences: [
      { text: "She sells seashells by the sea." },
      { text: "Please sit on the seat." },
      { text: "Sign the sheet, please." },
    ],
  },
];

/** 音声認識が同音異義語で返しうる表記。正解として扱う */
export const HOMOPHONES: Record<string, string[]> = {
  right: ["write", "rite", "wright"], read: ["reed"], road: ["rode", "rowed"],
  load: ["lode"], rain: ["reign", "rein"], lane: ["lain"], berry: ["bury"],
  sum: ["some"], seem: ["seam"], there: ["their", "they're"], dough: ["doe"],
  fair: ["fare"], hair: ["hare"], feet: ["feat"], hear: ["here"], hire: ["higher"],
  beat: ["beet"], but: ["butt"], heard: ["herd"], fur: ["fir"], heart: ["hart"],
  bard: ["barred"], wood: ["would"], sea: ["see", "c"], sue: ["sioux"],
  sign: ["sine"], hole: ["whole"], fold: ["foaled"], hall: ["haul"], sole: ["soul"],
  pray: ["prey"], miss: ["mis"], luke: ["luc"], lead: ["lede"], rock: ["roc"],
};

export function findContrast(id: string): Contrast | undefined {
  return CONTRASTS.find(c => c.id === id);
}
