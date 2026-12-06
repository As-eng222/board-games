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
