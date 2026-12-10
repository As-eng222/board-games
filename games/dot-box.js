// games/dot-box.js - ドット＆ボックス（昔からある紙と鉛筆の遊び）
//
// 点と点のあいだに、交代で線を1本ずつ引く。
// 四角の4つめの線を引いた人が、その四角をもらえて、もう1回引ける。
// 全部の線が引けたとき、四角をいちばん多く持っている人の勝ち。
//
// 進め方は table.js にまかせる（この端末で交代 / オンライン / CPU）。ここにはルールだけ書く。
// 線のしまい方:
//   h[r][c] … 横の線（r 行目の点から右へ）。r は 0〜R、c は 0〜C-1
//   v[r][c] … 縦の線（r 行目の点から下へ）。r は 0〜R-1、c は 0〜C
//   box[r][c] … 四角を取った人の席（まだなら -1）

(function () {
  const COLORS = ["#e8505b", "#3b82f6", "#22a55a", "#f2a516"];

  function grid(rows, cols, value) {
    return Array.from({ length: rows }, () => new Array(cols).fill(value));
  }

  function setup(names, first, opts) {
    const n = opts.size || 4;
    return {
      names: names,
      R: n,
      C: n,
      h: grid(n + 1, n, -1), // 線を引いた人の席（まだなら -1）
      v: grid(n, n + 1, -1),
      box: grid(n, n, -1),
      scores: names.map(() => 0),
      current: first,
      last: null, // さっき引いた線
      log: [],
      over: false,
    };
  }

  // 四角 (r, c) のまわりに、もう引いてある線の数
  function sides(s, r, c) {
    return (s.h[r][c] >= 0) + (s.h[r + 1][c] >= 0) + (s.v[r][c] >= 0) + (s.v[r][c + 1] >= 0);
  }

  // その線のとなりにある四角（1つか2つ）
  function boxesOf(s, d, r, c) {
    const list = [];
    if (d === "h") {
      if (r > 0) list.push([r - 1, c]);
      if (r < s.R) list.push([r, c]);
    } else {
      if (c > 0) list.push([r, c - 1]);
      if (c < s.C) list.push([r, c]);
    }
    return list;
  }

  function isFree(s, d, r, c) {
    const lines = d === "h" ? s.h : s.v;
    return lines[r] !== undefined && lines[r][c] === -1;
  }

  function allMoves(s) {
    const list = [];
    for (let r = 0; r <= s.R; r++) for (let c = 0; c < s.C; c++) if (s.h[r][c] < 0) list.push({ d: "h", r: r, c: c });
    for (let r = 0; r < s.R; r++) for (let c = 0; c <= s.C; c++) if (s.v[r][c] < 0) list.push({ d: "v", r: r, c: c });
    return list;
  }

  // 線を引く。取れた四角の数を返す
  function draw(s, d, r, c, seat) {
    (d === "h" ? s.h : s.v)[r][c] = seat;
    let got = 0;
    boxesOf(s, d, r, c).forEach(function (b) {
      if (sides(s, b[0], b[1]) === 4 && s.box[b[0]][b[1]] < 0) {
        s.box[b[0]][b[1]] = seat;
        got++;
      }
    });
    return got;
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    if (a.type !== "line" || (a.d !== "h" && a.d !== "v")) return "線を選んでね";
    if (!isFree(s, a.d, a.r, a.c)) return "そこはもう引いてあるよ";
    const got = draw(s, a.d, a.r, a.c, seat);
    s.last = { d: a.d, r: a.r, c: a.c };
    if (got) {
      s.scores[seat] += got;
      s.log.push(s.names[seat] + " が四角を " + got + " こ取った！もう1回");
    } else {
      s.current = (s.current + 1) % s.names.length;
    }
    if (allMoves(s).length === 0) s.over = true;
    return null;
  }

  function view(s) {
    return {
      names: s.names,
      R: s.R,
      C: s.C,
      h: s.h,
      v: s.v,
      box: s.box,
      scores: s.scores.slice(),
      current: s.current,
      last: s.last,
      log: s.log,
      over: s.over,
    };
  }

  // ---------- 画面 ----------

  function render(v, ctx) {
    const box = ctx.box;
    const myTurn = ctx.seat === v.current && !v.over;
    let text;
    if (v.over) {
      const best = Math.max.apply(null, v.scores);
      const win = v.names.filter((_, i) => v.scores[i] === best);
      text = win.length > 1 ? "引き分け！（" + win.join("・") + "）" : "🎉 " + win[0] + " の勝ち！";
    } else text = v.names[v.current] + " の番" + (myTurn ? "（線をタップ）" : "");
    box.appendChild(makeElement("p", "status", text));

    const score = makeElement("div", "db-scores");
    v.names.forEach(function (n, i) {
      const t = makeElement("span", "db-score" + (i === v.current && !v.over ? " tb-now" : ""));
      const dot = makeElement("span", "db-swatch");
      dot.style.background = COLORS[i];
      t.appendChild(dot);
      t.appendChild(document.createTextNode(" " + n + " " + v.scores[i]));
      score.appendChild(t);
    });
    box.appendChild(score);

    // 点・線・四角を、(2R+1)×(2C+1) のマス目に並べる
    const board = makeElement("div", "db-board");
    board.style.gridTemplateColumns = Array.from({ length: 2 * v.C + 1 }, (_, i) => (i % 2 ? "1fr" : "12px")).join(" ");
    board.style.gridTemplateRows = Array.from({ length: 2 * v.R + 1 }, (_, i) => (i % 2 ? "1fr" : "12px")).join(" ");
    for (let y = 0; y <= 2 * v.R; y++) {
      for (let x = 0; x <= 2 * v.C; x++) {
        const r = Math.floor(y / 2);
        const c = Math.floor(x / 2);
        if (y % 2 === 0 && x % 2 === 0) {
          board.appendChild(makeElement("span", "db-dot"));
        } else if (y % 2 === 0 || x % 2 === 0) {
          const d = y % 2 === 0 ? "h" : "v";
          const owner = (d === "h" ? v.h : v.v)[r][c];
          const line = makeElement("button", "db-line db-" + d + (owner >= 0 ? " db-on" : ""));
          if (owner >= 0) line.style.setProperty("--c", COLORS[owner]);
          if (v.last && v.last.d === d && v.last.r === r && v.last.c === c) line.classList.add("db-last");
          if (owner < 0 && myTurn) {
            line.classList.add("db-can");
            line.addEventListener("click", function () {
              ctx.act({ type: "line", d: d, r: r, c: c });
            });
          } else line.disabled = true;
          board.appendChild(line);
        } else {
          const owner = v.box[r][c];
          const cell = makeElement("span", "db-box" + (owner >= 0 ? " db-got" : ""), owner >= 0 ? v.names[owner].slice(0, 1) : "");
          if (owner >= 0) cell.style.setProperty("--c", COLORS[owner]);
          board.appendChild(cell);
        }
      }
    }
    box.appendChild(board);
    box.appendChild(Table.logBox(v.log, 2));
  }

  // ---------- CPU ----------

  // その線を引くと、相手に「3本そろった四角」をわたしてしまうか
  function givesAway(s, m) {
    return boxesOf(s, m.d, m.r, m.c).some((b) => sides(s, b[0], b[1]) === 2);
  }

  // 相手が続けて何こ取れるか（ためしに盤をまねして数える）
  function chainAfter(s, m) {
    const t = { R: s.R, C: s.C, h: s.h.map((x) => x.slice()), v: s.v.map((x) => x.slice()), box: s.box.map((x) => x.slice()) };
    draw(t, m.d, m.r, m.c, 9);
    let taken = 0;
    for (let loop = 0; loop < 100; loop++) {
      const take = allMoves(t).find((x) => boxesOf(t, x.d, x.r, x.c).some((b) => sides(t, b[0], b[1]) === 3));
      if (!take) break;
      taken += draw(t, take.d, take.r, take.c, 8);
    }
    return taken;
  }

  // level: easy はときどき見のがす・うっかり相手にわたす。normal と hard は同じ
  function cpuMove(s, seat, level) {
    const moves = allMoves(s);
    const pick = (list) => list[Math.floor(Math.random() * list.length)];
    if (level === "easy" && Math.random() < 0.4) return Object.assign({ type: "line" }, pick(moves));
    // 1. 取れる四角があれば取る
    const take = moves.filter((m) => boxesOf(s, m.d, m.r, m.c).some((b) => sides(s, b[0], b[1]) === 3));
    if (take.length) return Object.assign({ type: "line" }, pick(take));
    // 2. 相手にわたさない線
    const safe = moves.filter((m) => !givesAway(s, m));
    if (safe.length) return Object.assign({ type: "line" }, pick(safe));
    // 3. しかたないので、相手に取られる数がいちばん少ない線
    let best = null;
    let fewest = Infinity;
    moves.forEach(function (m) {
      const n = chainAfter(s, m);
      if (n < fewest) {
        fewest = n;
        best = m;
      }
    });
    return Object.assign({ type: "line" }, best);
  }

  const def = {
    name: "ドット＆ボックス",
    min: 2,
    max: 4,
    hidden: false,
    cpu: true,
    cpuLevels: true, // CPU の強さを選べる
    cpuDelay: 700,
    options: [
      {
        key: "size",
        label: "大きさ",
        choices: [
          { label: "4×4", value: 4 },
          { label: "3×3（すぐ終わる）", value: 3 },
          { label: "5×5", value: 5 },
        ],
      },
    ],
    rules:
      "<p>点と点のあいだに、交代で線を1本ずつ引く。</p><p>四角の4つめの線を引いた人が、その四角をもらえて、<b>もう1回</b>引ける。</p><p>全部の線を引き終わったとき、四角をいちばん多く持っている人の勝ち。3本目の線を引くと、次の人に取られてしまうので気をつけてね。</p>",
    setup: setup,
    apply: apply,
    view: view,
    actors: (s) => (s.over ? [] : [s.current]),
    isOver: (s) => s.over,
    render: render,
    cpuMove: cpuMove,
  };

  GAMES.push({
    id: "dot-box",
    name: "ドット＆ボックス",
    players: "2〜4",
    kind: ["盤"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    description: "点と点を線でつないで、四角を囲んだら自分のもの。紙と鉛筆の昔遊び。CP とも遊べる",
    howToPlay: "",
    online: true,
    start: function (area) {
      const token = {};
      area._dbToken = token;
      Table.start(area, def, function () {
        return area.dataset.game === "dot-box" && area._dbToken === token;
      });
    },
  });
})();
