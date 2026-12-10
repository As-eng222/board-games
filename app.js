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
const stepBackButton = document.getElementById("step-back-button");
const gameRules = document.getElementById("game-rules");
const gameWins = document.getElementById("game-wins");

// 「ひとつ前にもどる」のための記録
// current … 今遊んでいるゲーム、currentOptions … 開いたときの options
// stepClicks … ゲームを開いてから、画面の中で何回ボタンを押したか（0 なら最初の画面のまま）
let current = null;
let currentOptions = {};
let stepClicks = 0;

// 一覧のしぼりこみ（分類・人数・ことば）。ブラウザに覚えておくので、もどってきても同じまま
const KINDS = ["すべて", "盤", "サイコロ", "カード", "パズル", "わいわい"];
const PEOPLE = [
  { label: "何人でも", n: 0 },
  { label: "1人", n: 1 },
  { label: "2人", n: 2 },
  { label: "3人", n: 3 },
  { label: "4人", n: 4 },
  { label: "5人以上", n: 5 },
];
const listFilter = loadFilter();

function loadFilter() {
  try {
    const f = JSON.parse(localStorage.getItem("bg-list-filter") || "{}");
    return { kind: f.kind || "すべて", people: f.people || 0, text: "" };
  } catch (e) {
    return { kind: "すべて", people: 0, text: "" };
  }
}

function saveFilter() {
  try {
    localStorage.setItem("bg-list-filter", JSON.stringify({ kind: listFilter.kind, people: listFilter.people }));
  } catch (e) {
    // 保存できないブラウザでも、遊ぶのはこまらない
  }
}

// "2〜4" → { min: 2, max: 4 }、"3〜" → { min: 3, max: 99 }、2 → { min: 2, max: 2 }
// Python なら re.match(r"(\d+)(〜(\d*))?", text) と同じ考え方
function playerRange(players) {
  const m = String(players).match(/(\d+)(〜(\d*))?/);
  if (!m) return { min: 1, max: 99 };
  const min = Number(m[1]);
  const max = m[2] ? (m[3] ? Number(m[3]) : 99) : min;
  return { min: min, max: max };
}

// このゲームが、今のしぼりこみに合うか
function matchesFilter(game) {
  if (listFilter.kind !== "すべて" && (game.kind || []).indexOf(listFilter.kind) < 0) return false;
  if (listFilter.people) {
    const r = playerRange(game.players);
    const n = listFilter.people;
    // 「5人以上」は、5人以上で遊べるゲーム
    if (n === 5 ? r.max < 5 : n < r.min || n > r.max) return false;
  }
  const t = listFilter.text.trim();
  if (t) {
    const words = [game.name, game.origin || "", game.description].join(" ");
    if (words.indexOf(t) < 0) return false;
  }
  return true;
}

// 分類・人数・さがすの欄を作る（一覧の上に1回だけ）
function buildFilterBar() {
  let bar = document.getElementById("list-filter");
  if (bar) return bar;
  bar = makeElement("div", "list-filter");
  bar.id = "list-filter";
  gameList.before(bar);
  return bar;
}

function drawFilterBar() {
  const bar = buildFilterBar();
  bar.innerHTML = "";
  const kinds = makeElement("div", "filter-row filter-kinds");
  KINDS.forEach(function (k) {
    const b = makeElement("button", "filter-tab" + (listFilter.kind === k ? " current" : ""), k);
    b.addEventListener("click", function () {
      listFilter.kind = k;
      saveFilter();
      showMenu();
    });
    kinds.appendChild(b);
  });
  bar.appendChild(kinds);

  const people = makeElement("div", "filter-row filter-people");
  people.appendChild(makeElement("span", "filter-label", "👥 人数"));
  PEOPLE.forEach(function (p) {
    const b = makeElement("button", "filter-chip" + (listFilter.people === p.n ? " current" : ""), p.label);
    b.addEventListener("click", function () {
      listFilter.people = p.n;
      saveFilter();
      showMenu();
    });
    people.appendChild(b);
  });
  bar.appendChild(people);

  const search = makeElement("input", "filter-search");
  search.type = "search";
  search.placeholder = "🔍 ゲームの名前でさがす";
  search.value = listFilter.text;
  // 1文字打つごとに一覧だけ作り直す（欄は作り直さないので、打っている途中の文字は消えない）
  search.addEventListener("input", function () {
    listFilter.text = search.value;
    drawCards();
  });
  bar.appendChild(search);
}

// 一覧を作る。
// Python なら: for game in GAMES: ...
function showMenu() {
  drawFilterBar();
  drawCards();
  menu.hidden = false;
  play.hidden = true;
}

function drawCards() {
  gameList.innerHTML = "";

  if (GAMES.length === 0) {
    gameList.appendChild(makeElement("li", "", "まだゲームが登録されていません"));
  }

  const shown = GAMES.filter(matchesFilter);
  if (GAMES.length && shown.length === 0) {
    gameList.appendChild(makeElement("li", "filter-empty", "合うゲームがないよ。分類や人数を変えてみてね"));
  }

  for (const game of shown) {
    const item = makeElement("li", "game-card");
    item.appendChild(makeElement("h3", "", game.name));
    // origin … 元になった遊びの名前（あるゲームだけ）
    if (game.origin) item.appendChild(makeElement("p", "origin", "元になった遊び：" + game.origin));
    item.appendChild(makeElement("p", "", game.description));
    item.appendChild(makeElement("p", "players", String(game.players).replace("人", "") + "人で遊ぶ"));
    // 勝った回数（common.js の Wins）。1回でも勝ちがあれば出す
    const wins = Wins.summary(game.id);
    if (wins) item.appendChild(makeElement("p", "card-wins", "🏆 " + wins));

    const button = makeElement("button", "big-button", "あそぶ");
    // ボタンが押されたら startGame(game) を呼ぶ。
    // Python の Streamlit なら if st.button("あそぶ"): start_game(game) に近い。
    button.addEventListener("click", function () {
      startGame(game);
    });
    item.appendChild(button);

    gameList.appendChild(item);
  }
}

// 遊んでいるゲームの「これまでの勝ち」を、タイトルの下に出す
function showWins() {
  gameWins.innerHTML = "";
  if (!current) return;
  // 色で呼ぶゲームは、色ごとに名前をつけられる（勝った回数も名前で数える）
  if (current.sides) gameWins.appendChild(sideNamesBox(current));
  const list = Wins.list(current.id);
  if (!list.length) return;
  const text = list.map((x) => (x.name === "クリア" ? "クリア " + x.wins + "回" : x.name + " " + x.wins + "勝")).join("・");
  gameWins.appendChild(makeElement("span", "", "🏆 これまで: " + text));
  const clear = makeElement("button", "link-button", "記録を消す");
  clear.addEventListener("click", function () {
    askConfirm("「" + current.name + "」の勝った回数の記録を消す？\n消したらもとにもどせんよ", function () {
      Wins.clear(current.id);
    }, "消す");
  });
  gameWins.appendChild(clear);
}
// 「👤 名前」: 色ごとに名前を入れる小さな欄（開いたときだけ出る）
function sideNamesBox(game) {
  const box = makeElement("details", "side-names");
  const filled = game.sides.map((side) => PlayerNames.get(game.id, side)).filter(Boolean);
  box.appendChild(makeElement("summary", "", "👤 " + (filled.length ? filled.join("・") : "名前をつける")));
  const inner = makeElement("div", "side-names-inner");
  game.sides.forEach(function (side) {
    const label = makeElement("label", "side-name");
    label.appendChild(makeElement("span", "", side));
    const input = makeElement("input");
    input.value = PlayerNames.get(game.id, side);
    input.placeholder = "なまえ";
    input.maxLength = 10;
    input.addEventListener("change", function () {
      PlayerNames.set(game.id, side, input.value);
      // まだ最初の画面なら、作り直して名前をすぐ出す。遊んでいる途中なら、次の手から出る
      if (stepClicks === 0) startGame(current, currentOptions);
      else showWins();
    });
    label.appendChild(input);
    inner.appendChild(label);
  });
  inner.appendChild(makeElement("p", "mode-note", "名前を入れると「はなこ（黒）の勝ち！」と出て、勝った回数も名前で数えるよ"));
  box.appendChild(inner);
  return box;
}

Wins.watch(function (gameId) {
  if (current && current.id === gameId) showWins();
});

// ゲームを始める。遊ぶ場所を空にして、そのゲームの start を呼ぶ。
// options.sub … トランプのように、中でさらに遊びを選ぶゲームのとき、どれを開くか
function startGame(game, options) {
  current = game;
  currentOptions = options || {};
  stepClicks = 0;
  // 子機は親機についていくだけなので、「ひとつ前」は出さない
  stepBackButton.hidden = Room.role === "client";
  showRules(game);
  showWins();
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

// 遊び方（howToPlay が書いてあるゲームだけ）。タイトルの下に、開け閉めできる箱で出す
function showRules(game) {
  gameRules.innerHTML = "";
  if (!game.howToPlay) return;
  const box = makeElement("details", "how-to-play");
  box.appendChild(makeElement("summary", "", "遊び方"));
  const body = makeElement("div");
  body.innerHTML = game.howToPlay;
  box.appendChild(body);
  gameRules.appendChild(box);
}

// 画面の中のボタンが押されたら数える（遊び方の箱を開け閉めしたのは数えない）
gameArea.addEventListener(
  "click",
  function (event) {
    if (event.target.closest("button") && !event.target.closest("details")) stepClicks++;
  },
  true // true = 中のボタンより先にここが呼ばれる（捕まえる順番の指定）
);

// トランプのように、中でさらに遊びを選ぶゲームが「ここが最初の画面だよ」と知らせる
function markFirstScreen(options) {
  currentOptions = options || {};
  stepClicks = 0;
}

// ひとつ前にもどる
//   ・ゲームの中で何か選んだあと → そのゲームの最初の画面（人数やモードを選ぶ画面）にもどる
//   ・最初の画面のまま → トランプの中の遊びならトランプの一覧へ、それ以外はゲームの一覧へ
stepBackButton.addEventListener("click", function () {
  if (!current) return;
  if (stepClicks > 0) startGame(current, currentOptions);
  else if (currentOptions.sub) startGame(current, {});
  else backButton.click();
});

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

// ---------- ホーム画面に置けるアプリ（PWA） ----------
// sw.js を登録すると、電波がないところでも開けるようになる。
// file:// で直接開いたときは使えないので、http / https のときだけ登録する。
if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) {
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("sw.js").catch(function (e) {
      console.warn("サービスワーカーを登録できんかった", e);
    });
  });
}
