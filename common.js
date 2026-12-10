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

// ---------- 演出（勝ったときの紙ふぶき・音） ----------

// 小さな音を鳴らす部品。Web Audio（ブラウザで音を作るしくみ）でピッと鳴らすだけなので、音のファイルはいらない。
// 右上の 🔊 ボタンで消せる（設定は localStorage に覚える）。
const Sound = (function () {
  let ctx = null;
  let muted = false;
  try {
    muted = localStorage.getItem("bg-mute") === "1";
  } catch (e) {
    /* 覚えられなくてもよい */
  }

  // 音の高さ（Hz）と長さ（秒）のリスト
  const TUNES = {
    move: [[660, 0.06]],
    card: [[520, 0.04], [780, 0.04]],
    win: [[523, 0.12], [659, 0.12], [784, 0.12], [1047, 0.3]],
    lose: [[392, 0.15], [330, 0.15], [262, 0.3]],
    dice: [[320, 0.03], [460, 0.03], [280, 0.03], [400, 0.03], [520, 0.03], [360, 0.05]],
    hop: [[880, 0.035]],
    capture: [[700, 0.07], [520, 0.07], [260, 0.2]],
    goal: [[784, 0.08], [1047, 0.08], [1319, 0.15]],
  };

  function play(name) {
    if (muted || !TUNES[name]) return;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      let t = ctx.currentTime;
      for (const [freq, len] of TUNES[name]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.15, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + len);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + len);
        t += len * 0.9;
      }
    } catch (e) {
      /* 音が出せない端末でも遊べる */
    }
  }

  function toggle() {
    muted = !muted;
    try {
      localStorage.setItem("bg-mute", muted ? "1" : "0");
    } catch (e) {
      /* 覚えられなくてもよい */
    }
    return muted;
  }

  return {
    play: play,
    toggle: toggle,
    isMuted: function () {
      return muted;
    },
  };
})();

// 勝ったときに、画面いっぱいに紙ふぶきと大きな文字を出す。
// 2.5秒で消える。押してもすぐ消える。
// sad が true のとき（CP に負けたときなど）は、紙ふぶきなしで、ざんねんな音にする。
function celebrate(text, sad) {
  const old = document.querySelector(".celebrate");
  if (old) old.remove();
  const layer = makeElement("div", "celebrate");
  const colors = ["#e0524f", "#f2b705", "#3a9a5b", "#3c6fd1", "#9b59b6", "#ff8fb1"];
  for (let i = 0; i < (sad ? 0 : 60); i++) {
    const piece = makeElement("i", "confetti");
    piece.style.left = Math.random() * 100 + "%";
    piece.style.background = colors[i % colors.length];
    piece.style.animationDelay = Math.random() * 0.6 + "s";
    piece.style.animationDuration = 1.6 + Math.random() * 1.2 + "s";
    piece.style.setProperty("--spin", Math.floor(Math.random() * 720 - 360) + "deg");
    piece.style.setProperty("--drift", Math.floor(Math.random() * 160 - 80) + "px");
    layer.appendChild(piece);
  }
  layer.appendChild(makeElement("div", "celebrate-text", text));
  // 勝った人を記録する（今遊んでいるゲームの id で）
  const area = document.getElementById("game-area");
  if (area && area.dataset.game && typeof Wins !== "undefined") {
    // 「はなこ・たろう の勝ち」のように何人かいたら、1人ずつ数える
    const who = Wins.nameFromText(text);
    if (who) who.split("・").forEach((n) => Wins.add(area.dataset.game, n));
  }
  layer.addEventListener("click", function () {
    layer.remove();
  });
  document.body.appendChild(layer);
  Sound.play(sad ? "lose" : "win");
  setTimeout(function () {
    layer.classList.add("celebrate-out");
  }, 2200);
  setTimeout(function () {
    layer.remove();
  }, 2700);
}

// 同じゲームで何回も描き直しても、お祝いは1回だけにする。
// token には、そのゲームの state（状態のオブジェクト）を渡す。一度お祝いした state は覚えておく。
const cheeredTokens = new WeakSet(); // WeakSet = 「見たことのあるオブジェクト」を覚える入れ物（Python の set に近い）
function cheerOnce(token, text, sad) {
  if (!token || cheeredTokens.has(token)) return;
  cheeredTokens.add(token);
  setTimeout(function () {
    celebrate(text, sad);
  }, 0);
}

// ---------- 「新しく変わったか」を見る小さな部品 ----------
// 描き直しは何回も起きるので、「さっきと同じ番号ならもう動かさない」を覚えておく。
// isNewKey("ludo-die", 5) は、前に "ludo-die" で 5 を見ていなければ true（Python の dict に前の値を入れておくのと同じ）。
const seenKeys = {};
function isNewKey(id, key) {
  if (seenKeys[id] === key) return false;
  seenKeys[id] = key;
  return true;
}

// ---------- ころがる3Dサイコロ ----------
// CSS の 3D（transform の rotateX / rotateY）で、6つの面を立方体に組み立てる。
// Dice3D.make(4, { roll: true }) で「4 の目で止まる、ころがるサイコロ」の部品を返す。
// value が 0 のときは、ななめに見た「まだふっていない」サイコロになる。
// 面の場所: 前=1 うしろ=6 右=2 左=5 上=3 下=4（向かい合う面をたすと 7）
const Dice3D = (function () {
  const PIPS = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  const SIDES = [[1, "front"], [6, "back"], [2, "right"], [5, "left"], [3, "top"], [4, "bottom"]];
  // その目を前に向けるための回しかた [X の角度, Y の角度]
  const SHOW = { 0: [-30, 38], 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };

  function spin() {
    // 360 の倍数だけ回すと、最後は同じ向きで止まる
    return (Math.random() < 0.5 ? -1 : 1) * 360 * (1 + Math.floor(Math.random() * 2));
  }

  // opts: roll（ころがす）, delay（秒。何こかずらしてころがす）, size（"40px" など）, color（面の色）, pip（目の色）
  function make(value, opts) {
    opts = opts || {};
    const wrap = makeElement("span", "d3" + (opts.roll ? " d3-roll" : "") + (value ? "" : " d3-idle"));
    if (opts.size) wrap.style.setProperty("--ds", opts.size);
    if (opts.color) wrap.style.setProperty("--dc", opts.color);
    if (opts.pip) wrap.style.setProperty("--dp", opts.pip);
    if (opts.delay) wrap.style.setProperty("--dd", opts.delay + "s");
    const show = SHOW[value] || SHOW[0];
    wrap.style.setProperty("--fx", show[0] + "deg");
    wrap.style.setProperty("--fy", show[1] + "deg");
    if (opts.roll) {
      wrap.style.setProperty("--sx", spin() + "deg");
      wrap.style.setProperty("--sy", spin() + "deg");
      wrap.style.setProperty("--sz", Math.floor(Math.random() * 360 - 180) + "deg");
      wrap.style.setProperty("--tx", Math.floor(Math.random() * 80 - 40) + "px");
    }
    const tilt = makeElement("span", "d3-tilt");
    const cube = makeElement("span", "d3-cube");
    SIDES.forEach(function (side) {
      // 出た目の面は明るく、ほかの面は少し暗くして、どの目が出たか分かりやすくする
      const face = makeElement("span", "d3-face d3-" + side[1] + (value && side[0] === value ? " d3-res" : ""));
      for (let i = 0; i < 9; i++) {
        face.appendChild(makeElement("i", PIPS[side[0]].indexOf(i) >= 0 ? (side[0] === 1 ? "d3-pip d3-one" : "d3-pip") : ""));
      }
      cube.appendChild(face);
    });
    tilt.appendChild(cube);
    wrap.appendChild(tilt);
    if (value) wrap.setAttribute("aria-label", "サイコロ " + value);
    return wrap;
  }

  // 何こかのサイコロを横にならべる。key が前と変わったときだけころがして、音も鳴らす。
  // id はゲームごとの名前（"backgammon" など）。key は「何回目にふったか」の番号。
  function row(values, id, key, opts) {
    opts = opts || {};
    const fresh = isNewKey(id, key) && !!key;
    const box = makeElement("span", "d3-row");
    values.forEach(function (v, i) {
      box.appendChild(make(v, Object.assign({}, opts, { roll: fresh && !!v, delay: i * 0.08 })));
    });
    if (fresh) Sound.play("dice");
    return box;
  }

  return { make: make, row: row };
})();

// ---------- 確認のポップアップ ----------
// askConfirm("最初からやり直す？", function () { ... }) で、画面のまん中に「OK」「キャンセル」の箱を出す。
// OK を押したときだけ onOk を呼ぶ。キャンセルや、箱の外を押したら何もしない。
// ブラウザの confirm() とちがって、アプリの見た目にそろえられる。
// ただし confirm() のように「答えが出るまで待つ」ことはできないので、OK のあとの仕事は関数で渡す（コールバック）。
function askConfirm(message, onOk, okLabel) {
  const old = document.querySelector(".ask-layer");
  if (old) old.remove();
  const layer = makeElement("div", "ask-layer");
  const box = makeElement("div", "ask-box");
  box.appendChild(makeElement("p", "ask-text", message));
  const row = makeElement("div", "ask-buttons");
  const cancel = makeElement("button", "small-button", "キャンセル");
  const ok = makeElement("button", "big-button", okLabel || "OK");
  cancel.addEventListener("click", close);
  ok.addEventListener("click", function () {
    close();
    onOk();
  });
  row.appendChild(cancel);
  row.appendChild(ok);
  box.appendChild(row);
  layer.appendChild(box);
  // 箱の外（うす暗いところ）を押してもキャンセル
  layer.addEventListener("click", function (event) {
    if (event.target === layer) close();
  });
  document.body.appendChild(layer);
  ok.focus();
  function close() {
    layer.remove();
  }
}

// ---------- コマがすっと動く・消える（盤のゲームで使う） ----------
// slideFrom(コマ, 前のマス): コマを「前のマスにいた所」から今の場所まで、すっと動かして見せる。
// 先に新しい場所に描いておいて、見た目だけ前の場所から動かす（FLIP というやりかた）。
function slideFrom(piece, fromEl, ms) {
  if (!piece || !fromEl || !piece.animate) return;
  const a = fromEl.getBoundingClientRect();
  const b = piece.getBoundingClientRect();
  const dx = a.left + a.width / 2 - (b.left + b.width / 2);
  const dy = a.top + a.height / 2 - (b.top + b.height / 2);
  const base = getComputedStyle(piece).transform;
  const keep = base && base !== "none" ? " " + base : "";
  piece.animate(
    [
      { transform: "translate(" + dx + "px, " + dy + "px) scale(1.15)" + keep },
      { transform: "translate(" + dx * 0.5 + "px, " + (dy * 0.5 - 8) + "px) scale(1.2)" + keep, offset: 0.5 },
      { transform: "none" + keep },
    ],
    { duration: ms || 300, easing: "ease-in-out" }
  );
}

// fadeOutIn(マス, クラス名, 文字): 取られたコマを、マスの上でしゅっと消して見せる（少しおくらせて出せる）
function fadeOutIn(cell, className, text, delayMs) {
  if (!cell) return;
  const ghost = makeElement("span", "ghost-out " + className, text);
  ghost.style.animationDelay = (delayMs || 0) + "ms";
  cell.appendChild(ghost);
  setTimeout(function () {
    ghost.remove();
  }, (delayMs || 0) + 700);
}

// ---------- 勝った回数の記録 ----------
// ブラウザの localStorage（ブラウザの中の小さな保存場所。閉じても消えない）に、
// { ゲームのid: { 名前: 勝った回数 } } の形で覚えておく。Python なら dict を JSON にして保存するのと同じ。
// celebrate（紙ふぶき）が出るときの「〇〇 の勝ち！」の文字から、勝った人の名前を取り出して数える。
const Wins = (function () {
  const KEY = "bg-wins";
  function load() {
    try {
      return JSON.parse(localStorage.getItem(KEY) || "{}");
    } catch (e) {
      return {};
    }
  }
  function save(all) {
    try {
      localStorage.setItem(KEY, JSON.stringify(all));
    } catch (e) {
      // 保存できないブラウザでも、遊ぶのはこまらない
    }
  }
  function add(gameId, name) {
    if (!gameId || !name) return;
    const all = load();
    all[gameId] = all[gameId] || {};
    all[gameId][name] = (all[gameId][name] || 0) + 1;
    save(all);
    if (typeof onChange === "function") onChange(gameId);
  }
  // 「🎉 はなこ の勝ち！」→「はなこ」。「クリア」は1人用のゲーム
  function nameFromText(text) {
    if (/クリア/.test(text)) return "クリア";
    const m = String(text).match(/([^\s🎉！!：:「」（）()、。]+?)\s*(?:（[^）]*）)?\s*(?:さん)?\s*(?:が|の)(?:勝ち|優勝)/);
    return m ? m[1] : null;
  }
  function list(gameId) {
    const one = load()[gameId] || {};
    return Object.keys(one)
      .map((n) => ({ name: n, wins: one[n] }))
      .sort((a, b) => b.wins - a.wins);
  }
  // 一覧のカードに出す短い文:「はなこ 3勝・CPくま 2勝」（多い順に3人まで）
  function summary(gameId) {
    const l = list(gameId);
    if (!l.length) return "";
    return l
      .slice(0, 3)
      .map((x) => (x.name === "クリア" ? "クリア " + x.wins + "回" : x.name + " " + x.wins + "勝"))
      .join("・") + (l.length > 3 ? " ほか" : "");
  }
  function clear(gameId) {
    const all = load();
    delete all[gameId];
    save(all);
    if (typeof onChange === "function") onChange(gameId);
  }
  let onChange = null;
  return {
    add: add,
    nameFromText: nameFromText,
    list: list,
    summary: summary,
    clear: clear,
    // app.js が「記録が変わったら表示を作り直す」関数をここに入れる
    watch: function (fn) {
      onChange = fn;
    },
  };
})();

// ---------- 色で呼ぶゲームの「名前」 ----------
// かぶせ三目・リバーシ・将棋などは「黒」「赤」みたいに色で呼ぶ。そこに名前をつけておくと、
// 「はなこ（黒）の勝ち！」と出て、勝った回数も名前で数えられる。ゲームごとにブラウザに覚えておく。
const PlayerNames = (function () {
  const KEY = "bg-side-names";
  function load() {
    try {
      return JSON.parse(localStorage.getItem(KEY) || "{}");
    } catch (e) {
      return {};
    }
  }
  function get(gameId, side) {
    return ((load()[gameId] || {})[side] || "").trim();
  }
  function set(gameId, side, name) {
    const all = load();
    all[gameId] = all[gameId] || {};
    all[gameId][side] = name.trim().slice(0, 10);
    try {
      localStorage.setItem(KEY, JSON.stringify(all));
    } catch (e) {
      // 保存できなくても遊べる
    }
  }
  // 画面に出す呼び名。role: "cpu"（CP の色）/ "you"（CP と遊ぶときの人の色）/ なし（2人で遊ぶ）
  function label(gameId, side, role) {
    if (role === "cpu") return "CP（" + side + "）";
    const name = get(gameId, side);
    if (name) return name + "（" + side + "）";
    return role === "you" ? side + "（あなた）" : side;
  }
  return { get: get, set: set, label: label };
})();
