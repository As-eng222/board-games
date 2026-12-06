// app.js - ゲームの一覧画面と、ゲームの切り替え
//
// このファイルは GAMES に何が入っているかだけを見る。
// 「かぶせ三目」のことは何も知らない。だからゲームを足しても、ここは書きかえなくてよい。

const menu = document.getElementById("menu");
const gameList = document.getElementById("game-list");
const play = document.getElementById("play");
const gameTitle = document.getElementById("game-title");
const gameArea = document.getElementById("game-area");
const backButton = document.getElementById("back-button");

// 一覧を作る。
// Python なら: for game in GAMES: ...
function showMenu() {
  gameList.innerHTML = "";

  if (GAMES.length === 0) {
    gameList.appendChild(makeElement("li", "", "まだゲームが登録されていません"));
  }

  for (const game of GAMES) {
    const item = makeElement("li", "game-card");
    item.appendChild(makeElement("h3", "", game.name));
    item.appendChild(makeElement("p", "", game.description));
    item.appendChild(makeElement("p", "players", game.players + "人で遊ぶ"));

    const button = makeElement("button", "big-button", "あそぶ");
    // ボタンが押されたら startGame(game) を呼ぶ。
    // Python の Streamlit なら if st.button("あそぶ"): start_game(game) に近い。
    button.addEventListener("click", function () {
      startGame(game);
    });
    item.appendChild(button);

    gameList.appendChild(item);
  }

  menu.hidden = false;
  play.hidden = true;
}

// ゲームを始める。遊ぶ場所を空にして、そのゲームの start を呼ぶ。
function startGame(game) {
  gameTitle.textContent = game.name;
  gameArea.innerHTML = "";
  gameArea.dataset.game = game.id; // 今どのゲームか（キー操作を使うゲームが確かめる用）
  game.start(gameArea);

  menu.hidden = true;
  play.hidden = false;
}

backButton.addEventListener("click", function () {
  gameArea.dataset.game = "";
  showMenu();
});

// ページを開いたら、まず一覧を出す
showMenu();
