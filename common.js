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
