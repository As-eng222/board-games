// common.js - どのゲームでも使う部品
//
// GAMES はゲームの入れ物（配列）。
// Python なら GAMES = [] と同じ。
// それぞれのゲームのファイルが GAMES.push({...}) で自分を登録する。
//
// 登録するときの形（どのゲームもこの形にそろえる）:
//   {
//     id: "kabuse-sanmoku",      // 半角英数字の名前（ファイル名と同じにする）
//     name: "かぶせ三目",         // 一覧に出す名前
//     players: 2,                // 何人で遊ぶか
//     description: "ひとこと説明",
//     howToPlay: "遊び方の文章（HTML を書いてよい）",
//     start: function (area) { ... }  // area（遊ぶ場所の <div>）に盤を作る
//   }
const GAMES = [];

// HTML の部品を作る小さな関数。
// makeElement("button", "piece", "大") は <button class="piece">大</button> を作る。
// Python で言うと、引数3つを受け取って部品を返す def と同じ。
function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) {
    element.className = className;
  }
  if (text !== undefined) {
    element.textContent = text;
  }
  return element;
}

// 「だれから始める？」の画面を出す部品。
// labels = ["赤", "青"] のような名前のリスト。選んだら onPick(番号) を呼ぶ。
// 「ランダム」を選ぶと、番号をくじ引きで決める。
// Python で言うと、ボタンを並べて、押されたら関数を呼ぶ def と同じ。
function askFirstPlayer(area, labels, onPick) {
  area.innerHTML = "";
  area.appendChild(makeElement("p", "status", "だれから始める？"));
  const box = makeElement("div", "mode-select");
  labels.forEach(function (label, index) {
    const button = makeElement("button", "big-button", label + "から");
    button.addEventListener("click", function () {
      onPick(index);
    });
    box.appendChild(button);
  });
  const random = makeElement("button", "small-button", "🎲 ランダムで決める");
  random.addEventListener("click", function () {
    onPick(Math.floor(Math.random() * labels.length));
  });
  box.appendChild(random);
  area.appendChild(box);
}
