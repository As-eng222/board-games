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
const roomBox = document.getElementById("room-box");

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
    // origin … 元になった遊びの名前（あるゲームだけ）
    if (game.origin) item.appendChild(makeElement("p", "origin", "元になった遊び：" + game.origin));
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
// options.sub … トランプのように、中でさらに遊びを選ぶゲームのとき、どれを開くか
function startGame(game, options) {
  gameTitle.textContent = game.name;
  gameTitle.title = game.origin ? "元になった遊び：" + game.origin : "";
  gameArea.innerHTML = "";
  gameArea.dataset.game = game.id; // 今どのゲームか（キー操作を使うゲームが確かめる用）

  menu.hidden = true;
  play.hidden = false;

  // 部屋の親機なら、子機のみんなにも同じゲームを開いてもらう
  if (Room.role === "host") Room.openGame(game.id, null);

  // 部屋の子機で、オンラインに対応していないゲームなら、待つだけ
  if (Room.role === "client" && !game.online) {
    gameArea.appendChild(makeElement("p", "status", "親機の人が「" + game.name + "」で遊びよるよ"));
    gameArea.appendChild(makeElement("p", "mode-note", "このゲームはスマホをつないで遊ぶゲームじゃないけぇ、親機の画面を見てね。次のゲームが始まったら自動で開くよ。"));
    return;
  }
  game.start(gameArea, options || {});
}

backButton.addEventListener("click", function () {
  gameArea.dataset.game = "";
  if (Room.role === "host") Room.openGame(null);
  showMenu();
});

// ---------- みんなの部屋（一覧画面で作る部屋） ----------

function savedName() {
  try {
    return localStorage.getItem("bg-name") || "";
  } catch (e) {
    return "";
  }
}

function showRoom() {
  roomBox.innerHTML = "";
  roomBox.appendChild(makeElement("h3", "room-title", "📱 みんなのスマホで遊ぶ部屋"));
  if (typeof Online === "undefined" || !Online.available()) {
    roomBox.appendChild(makeElement("p", "mode-note", "インターネットにつながっとるときだけ使えるよ"));
    return;
  }
  if (Room.role === "host") {
    roomBox.appendChild(makeElement("p", "room-code", Room.code || "…"));
    roomBox.appendChild(makeElement("p", "mode-note", "ほかのスマホで「部屋に入る」→ このコードを入れてね。ゲームを選ぶと、みんなのスマホにも同じゲームが開くよ。"));
    roomBox.appendChild(makeElement("p", "room-names", "いる人: " + Room.names.join("、")));
  } else if (Room.role === "client") {
    roomBox.appendChild(makeElement("p", "room-names", "部屋 " + Room.code + " に入っとるよ（" + Room.name + "）"));
    roomBox.appendChild(makeElement("p", "mode-note", "親機の人がゲームを選ぶと、自動で開くよ。"));
    if (Room.names.length) roomBox.appendChild(makeElement("p", "room-names", "いる人: " + Room.names.join("、")));
  } else {
    const row = makeElement("div", "room-form");
    const name = makeElement("input");
    name.placeholder = "なまえ";
    name.maxLength = 10;
    name.value = savedName();
    const code = makeElement("input");
    code.placeholder = "部屋コード";
    code.maxLength = 4;
    code.autocapitalize = "characters";
    const getName = function () {
      const n = name.value.trim();
      if (!n) {
        Room.error = "なまえを入れてね";
        showRoom();
        return null;
      }
      try {
        localStorage.setItem("bg-name", n);
      } catch (e) {
        /* 保存できなくてもよい */
      }
      return n;
    };
    const create = makeElement("button", "small-button", "部屋を作る（親機）");
    create.addEventListener("click", function () {
      const n = getName();
      if (n) Room.create(n);
    });
    const join = makeElement("button", "small-button", "部屋に入る");
    join.addEventListener("click", function () {
      const n = getName();
      if (!n) return;
      if (code.value.trim().length !== 4) {
        Room.error = "部屋コードは4文字だよ";
        showRoom();
        return;
      }
      Room.join(code.value, n);
    });
    row.appendChild(name);
    row.appendChild(create);
    row.appendChild(code);
    row.appendChild(join);
    roomBox.appendChild(row);
  }
  if (Room.error) roomBox.appendChild(makeElement("p", "tb-error", Room.error));
  if (Room.role) {
    const leave = makeElement("button", "small-button", Room.role === "host" ? "部屋をとじる" : "部屋を出る");
    leave.addEventListener("click", function () {
      Room.error = "";
      Room.leave();
    });
    roomBox.appendChild(leave);
  }
}

Room.onChange(showRoom);

// 子機: 親機がゲームを開いた・一覧にもどった
Room.onOpen(function (id, sub) {
  if (!id) {
    gameArea.dataset.game = "";
    showMenu();
    return;
  }
  const game = GAMES.find((g) => g.id === id);
  if (!game) return;
  // 同じゲームをもう開いとって、中の遊びを変えるだけなら、ゲームに任せる
  if (gameArea.dataset.game === id && game.openSub) {
    game.openSub(gameArea, sub);
    return;
  }
  startGame(game, { sub: sub });
});

showRoom();

// ページを開いたら、まず一覧を出す
showMenu();

// 右上の 🔊 ボタン（音を消す・つける）
const soundButton = makeElement("button", "sound-button", Sound.isMuted() ? "🔇" : "🔊");
soundButton.title = "音を消す・つける";
soundButton.addEventListener("click", function () {
  soundButton.textContent = Sound.toggle() ? "🔇" : "🔊";
});
document.querySelector("header").appendChild(soundButton);
