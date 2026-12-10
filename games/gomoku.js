// games/gomoku.js - 五目並べ（昔からある遊び）
//
// 黒と白で交代に石を置いて、たて・よこ・ななめに5つ並べたら勝ち。
// ここでは「5つ以上ならOK」のいちばんかんたんなルール（禁じ手なし）。
//
// 進め方は table.js にまかせる（この端末で交代 / オンライン / CPU）。ここにはルールだけ書く。

(function () {
  const DIRS = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  const STONES = ["⚫", "⚪"];

  function setup(names, first, opts) {
    const n = opts.size || 13;
    return {
      names: names, // 先に打つ人が黒
      N: n,
      board: new Array(n * n).fill(-1),
      current: first,
      black: first,
      last: -1,
      line: null, // 勝った5つ
      moves: 0,
      log: [],
      over: false,
      winner: -1,
    };
  }

  function at(s, r, c) {
    if (r < 0 || c < 0 || r >= s.N || c >= s.N) return -2; // 盤の外
    return s.board[r * s.N + c];
  }

  // i に置いた石から、ある向きにいくつ同じ石が続くか（両方向）
  function run(s, i, dr, dc, who) {
    const r = Math.floor(i / s.N);
    const c = i % s.N;
    const cells = [i];
    let open = 0;
    for (const sign of [1, -1]) {
      let k = 1;
      while (at(s, r + sign * dr * k, c + sign * dc * k) === who) {
        cells.push((r + sign * dr * k) * s.N + c + sign * dc * k);
        k++;
      }
      if (at(s, r + sign * dr * k, c + sign * dc * k) === -1) open++;
    }
    return { count: cells.length, open: open, cells: cells };
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    if (a.type !== "put" || !(a.i >= 0 && a.i < s.board.length)) return "マスを選んでね";
    if (s.board[a.i] !== -1) return "そこにはもう石があるよ";
    s.board[a.i] = seat;
    s.last = a.i;
    s.moves++;
    for (const [dr, dc] of DIRS) {
      const x = run(s, a.i, dr, dc, seat);
      if (x.count >= 5) {
        s.over = true;
        s.winner = seat;
        s.line = x.cells;
        s.log.push(s.names[seat] + " が5つ並べた！");
        return null;
      }
    }
    if (s.moves === s.board.length) {
      s.over = true;
      s.log.push("盤がいっぱいで引き分け");
      return null;
    }
    s.current = 1 - seat;
    return null;
  }

  function view(s) {
    return {
      names: s.names,
      N: s.N,
      board: s.board,
      current: s.current,
      black: s.black,
      last: s.last,
      line: s.line,
      log: s.log,
      over: s.over,
      winner: s.winner,
    };
  }

  // ---------- 画面 ----------

  function stoneOf(v, seat) {
    return seat === v.black ? 0 : 1;
  }

  function render(v, ctx) {
    const box = ctx.box;
    const myTurn = ctx.seat === v.current && !v.over;
    let text;
    if (v.over) text = v.winner >= 0 ? "🎉 " + v.names[v.winner] + " の勝ち！" : "引き分け！";
    else text = STONES[stoneOf(v, v.current)] + " " + v.names[v.current] + " の番";
    box.appendChild(makeElement("p", "status", text));
    box.appendChild(makeElement("p", "tb-label", "⚫ " + v.names[v.black] + "　⚪ " + v.names[1 - v.black]));

    const d = v.N >= 13 ? 3 : 2;
    const mid = (v.N - 1) / 2;
    const stars = [
      [d, d],
      [d, v.N - 1 - d],
      [v.N - 1 - d, d],
      [v.N - 1 - d, v.N - 1 - d],
      [mid, mid],
    ].map((p) => p[0] * v.N + p[1]);
    const board = makeElement("div", "gm-board");
    board.style.gridTemplateColumns = "repeat(" + v.N + ", 1fr)";
    v.board.forEach(function (who, i) {
      const cell = makeElement("button", "gm-cell");
      if (who >= 0) cell.appendChild(makeElement("span", "gm-stone gm-" + (stoneOf(v, who) ? "white" : "black")));
      if (i === v.last) cell.classList.add("gm-last");
      if (v.line && v.line.indexOf(i) >= 0) cell.classList.add("gm-win");
      if (stars.indexOf(i) >= 0) cell.classList.add("gm-star"); // 目印の点
      if (who < 0 && myTurn) {
        cell.addEventListener("click", function () {
          ctx.act({ type: "put", i: i });
        });
      } else cell.disabled = true;
      board.appendChild(cell);
    });
    box.appendChild(board);
    box.appendChild(Table.logBox(v.log, 2));
  }

  // ---------- CPU ----------

  // 並びの点数（つながった数と、両はしが空いているか）
  function shapeScore(count, open) {
    if (count >= 5) return 100000;
    if (open === 0) return 0;
    if (count === 4) return open === 2 ? 20000 : 3000;
    if (count === 3) return open === 2 ? 2500 : 150;
    if (count === 2) return open === 2 ? 120 : 15;
    return open === 2 ? 4 : 1;
  }

  function cellScore(s, i, who) {
    let total = 0;
    s.board[i] = who;
    for (const [dr, dc] of DIRS) {
      const x = run(s, i, dr, dc, who);
      total += shapeScore(x.count, x.open);
    }
    s.board[i] = -1;
    return total;
  }

  // level: easy は「でたらめさ」を大きく、hard はほぼなくす
  function cpuMove(s, seat, level) {
    const N = s.N;
    const noise = level === "hard" ? 0.5 : 3;
    // やさしい: 3回に1回くらいは、石の近くのてきとうな所に置く
    const careless = level === "easy" && Math.random() < 0.35;
    const guard = level === "easy" ? 0.5 : level === "hard" ? 1.05 : 1; // 相手の並びをどれだけ止めにいくか
    if (s.moves === 0) return { type: "put", i: Math.floor(N / 2) * N + Math.floor(N / 2) };
    let best = -1;
    let bestScore = -Infinity;
    for (let i = 0; i < s.board.length; i++) {
      if (s.board[i] !== -1) continue;
      // 石の近く（2マス以内）だけ考える
      const r = Math.floor(i / N);
      const c = i % N;
      let near = false;
      for (let dr = -2; dr <= 2 && !near; dr++) for (let dc = -2; dc <= 2 && !near; dc++) if (at(s, r + dr, c + dc) >= 0) near = true;
      if (!near) continue;
      const attack = cellScore(s, i, seat);
      const defend = cellScore(s, i, 1 - seat);
      const score = careless ? Math.random() : attack * 1.1 + defend * guard + Math.random() * noise;
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    return { type: "put", i: best };
  }

  const def = {
    name: "五目並べ",
    min: 2,
    max: 2,
    hidden: false,
    cpu: true,
    cpuLevels: true, // CPU の強さを選べる
    cpuDelay: 600,
    options: [
      {
        key: "size",
        label: "盤の大きさ",
        choices: [
          { label: "13×13", value: 13 },
          { label: "9×9（すぐ終わる）", value: 9 },
          { label: "15×15", value: 15 },
        ],
      },
    ],
    rules: "<p>先に打つ人が黒⚫、あとの人が白⚪。交代でマスに石を置く。</p><p>たて・よこ・ななめのどれかに、自分の石を<b>5つ</b>並べたら勝ち（6つ以上でもOK）。相手の4つや「両はしが空いた3つ」は早めに止めよう。</p>",
    setup: setup,
    apply: apply,
    view: view,
    actors: (s) => (s.over ? [] : [s.current]),
    isOver: (s) => s.over,
    render: render,
    cpuMove: cpuMove,
  };

  GAMES.push({
    id: "gomoku",
    name: "五目並べ",
    players: "2",
    kind: ["盤"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    description: "たて・よこ・ななめに5つ並べたら勝ち。昔からある石ならべ。CP とも遊べる",
    howToPlay: "",
    online: true,
    start: function (area) {
      const token = {};
      area._gmToken = token;
      Table.start(area, def, function () {
        return area.dataset.game === "gomoku" && area._gmToken === token;
      });
    },
  });
})();
