// games/hasami-shogi.js - はさみ将棋（昔からある遊び）
//
// 将棋の盤（9×9）と、1人9枚のコマだけで遊ぶ。
//   ・コマは、たて・よこにまっすぐ何マスでも動ける（飛車と同じ。ほかのコマはとびこえられない）
//   ・相手のコマを、たてかよこに自分のコマで「はさんだら」取れる（何枚ならんでいても、まとめてはさめる）
//   ・すみ（四すみ）にいる相手のコマは、となりの2マスをふさいだら取れる
//   ・自分から相手のあいだに入ったときは、取られない
//   ・先に決めた枚数を取った人の勝ち
//
// 進め方は table.js にまかせる（この端末で交代 / オンライン / CPU）。ここにはルールだけ書く。
// 盤のマス番号: i = 行 * 9 + 列。行 0 が上（あとの人の陣地）、行 8 が下（先の人の陣地）。

(function () {
  const N = 9;
  const LABEL = ["歩", "と"]; // 先の人は「歩」、あとの人は「と」
  const MAX_TURNS = 300; // これだけ手が進んでも決まらなかったら、取った数で決める

  function setup(names, first, opts) {
    const board = new Array(N * N).fill(-1);
    // 先に動かす人（first）が下の段、もう1人が上の段
    for (let c = 0; c < N; c++) {
      board[(N - 1) * N + c] = first;
      board[c] = 1 - first;
    }
    return {
      names: names,
      board: board,
      bottom: first, // 下の段にいる人
      current: first,
      goal: opts.goal || 5, // 何枚取ったら勝ちか（9 なら全部）
      taken: [0, 0], // 取った数
      last: null, // { from, to, caps, id }
      moveId: 0,
      turns: 0,
      log: [],
      over: false,
      winner: -1,
    };
  }

  // ---------- ルール ----------

  function rc(i) {
    return [Math.floor(i / N), i % N];
  }
  function idx(r, c) {
    return r < 0 || c < 0 || r >= N || c >= N ? -1 : r * N + c;
  }
  const DIRS = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ];

  // i のコマが動ける先（たて・よこ、ぶつかるまで）
  function movesFrom(board, i) {
    const [r, c] = rc(i);
    const list = [];
    for (const [dr, dc] of DIRS) {
      let k = 1;
      let j;
      while ((j = idx(r + dr * k, c + dc * k)) >= 0 && board[j] === -1) {
        list.push(j);
        k++;
      }
    }
    return list;
  }

  function allMoves(board, who) {
    const list = [];
    board.forEach(function (p, i) {
      if (p !== who) return;
      movesFrom(board, i).forEach((to) => list.push({ from: i, to: to }));
    });
    return list;
  }

  // to に動いた who のコマで取れる相手のコマ（盤は動いたあと）
  function captures(board, to, who) {
    const foe = 1 - who;
    const [r, c] = rc(to);
    const caps = [];
    // まっすぐはさむ
    for (const [dr, dc] of DIRS) {
      const line = [];
      let k = 1;
      let j;
      while ((j = idx(r + dr * k, c + dc * k)) >= 0 && board[j] === foe) {
        line.push(j);
        k++;
      }
      if (line.length && j >= 0 && board[j] === who) caps.push.apply(caps, line);
    }
    // すみのコマ: となりの2マスをふさいだら取れる
    const corners = [
      [0, 0],
      [0, N - 1],
      [N - 1, 0],
      [N - 1, N - 1],
    ];
    for (const [cr, cc] of corners) {
      const ci = idx(cr, cc);
      if (board[ci] !== foe || caps.indexOf(ci) >= 0) continue;
      const a = idx(cr, cc === 0 ? 1 : N - 2);
      const b = idx(cr === 0 ? 1 : N - 2, cc);
      if ((to === a || to === b) && board[a] === who && board[b] === who) caps.push(ci);
    }
    return caps;
  }

  // 動かして、取れるものを取る（board を書きかえて、取ったマスを返す）
  function doMove(board, from, to) {
    const who = board[from];
    board[to] = who;
    board[from] = -1;
    const caps = captures(board, to, who);
    caps.forEach((j) => (board[j] = -1));
    return caps;
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    if (a.type !== "move") return "その操作はできんよ";
    if (s.board[a.from] !== seat) return "自分のコマを選んでね";
    if (movesFrom(s.board, a.from).indexOf(a.to) < 0) return "そこへは動けんよ（たて・よこにまっすぐ、ほかのコマはとびこえられん）";
    const caps = doMove(s.board, a.from, a.to);
    s.taken[seat] += caps.length;
    s.moveId++;
    s.turns++;
    s.last = { from: a.from, to: a.to, caps: caps, id: s.moveId, who: seat };
    if (caps.length) s.log.push(s.names[seat] + " が " + caps.length + " 枚はさんで取った！（取った数 " + s.taken[seat] + "）");
    const left = s.board.filter((p) => p === 1 - seat).length;
    if (s.taken[seat] >= s.goal || left === 0) {
      s.over = true;
      s.winner = seat;
      s.log.push("🎉 " + s.names[seat] + " の勝ち！");
      return null;
    }
    s.current = 1 - seat;
    if (allMoves(s.board, s.current).length === 0) {
      s.over = true;
      s.winner = seat;
      s.log.push(s.names[s.current] + " は動けるコマがないので、" + s.names[seat] + " の勝ち");
      return null;
    }
    if (s.turns >= MAX_TURNS) {
      s.over = true;
      s.winner = s.taken[0] === s.taken[1] ? -1 : s.taken[0] > s.taken[1] ? 0 : 1;
      s.log.push(MAX_TURNS + " 手で決まらんかったので、取った数で決めたよ");
    }
    return null;
  }

  function view(s) {
    return {
      names: s.names,
      board: s.board.slice(),
      bottom: s.bottom,
      current: s.current,
      goal: s.goal,
      taken: s.taken.slice(),
      last: s.last,
      log: s.log,
      over: s.over,
      winner: s.winner,
    };
  }

  // ---------- 画面 ----------

  function render(v, ctx) {
    const box = ctx.box;
    const ui = ctx.ui;
    const myTurn = ctx.seat === v.current && !v.over;
    // オンラインで上の段の人は、盤を上下さかさまにして、自分が下に来るようにする
    const flip = ctx.seat >= 0 && !ctx.local && ctx.seat !== v.bottom;
    const labelOf = (who) => LABEL[who === v.bottom ? 0 : 1];
    if (ui.sel !== undefined && ui.sel !== null && v.board[ui.sel] !== v.current) ui.sel = null;

    let text;
    if (v.over) text = v.winner >= 0 ? "🎉 " + v.names[v.winner] + " の勝ち！" : "引き分け！";
    else if (myTurn) text = labelOf(v.current) + " " + v.names[v.current] + " の番：" + (ui.sel === null || ui.sel === undefined ? "動かすコマを選んでね" : "動かす先を選んでね");
    else text = labelOf(v.current) + " " + v.names[v.current] + " の番";
    box.appendChild(makeElement("p", "status", text));

    const scores = makeElement("div", "tb-scores");
    v.names.forEach(function (n, i) {
      scores.appendChild(makeElement("span", "tb-score" + (i === v.current && !v.over ? " tb-now" : ""), labelOf(i) + " " + n + "　取った数 " + v.taken[i] + " / " + v.goal));
    });
    box.appendChild(scores);

    const targets = myTurn && ui.sel !== null && ui.sel !== undefined ? movesFrom(v.board, ui.sel) : [];
    const board = makeElement("div", "sg-board hs-board");
    const cells = [];
    const pieces = [];
    for (let k = 0; k < N * N; k++) {
      const i = flip ? N * N - 1 - k : k;
      const p = v.board[i];
      const cell = makeElement("button", "sg-cell");
      cells[i] = cell;
      if (p >= 0) {
        const span = makeElement("span", "sg-piece", labelOf(p));
        if ((p !== v.bottom) !== flip) span.classList.add("sg-upside");
        cell.appendChild(span);
        pieces[i] = span;
      }
      if (ui.sel === i) cell.classList.add("sg-sel");
      if (targets.indexOf(i) >= 0) cell.classList.add("sg-to");
      if (v.last && v.last.to === i) cell.classList.add("sg-last");
      const mine = myTurn && p === v.current;
      if (mine || targets.indexOf(i) >= 0) {
        cell.addEventListener("click", function () {
          if (mine) {
            ui.sel = ui.sel === i ? null : i;
            ctx.box.innerHTML = "";
            render(v, ctx);
          } else {
            const from = ui.sel;
            ui.sel = null;
            ctx.act({ type: "move", from: from, to: i });
          }
        });
      } else cell.disabled = true;
      board.appendChild(cell);
    }
    box.appendChild(board);

    // さっきの手: コマをすっと動かして、取られたコマを消して見せる（同じ手で描き直したときは動かさない）
    if (v.last && isNewKey("hasami-move", v.last.id)) {
      slideFrom(pieces[v.last.to], cells[v.last.from]);
      Sound.play("move");
      v.last.caps.forEach(function (j) {
        const up = (1 - v.last.who !== v.bottom) !== flip;
        fadeOutIn(cells[j], "sg-piece" + (up ? " sg-upside" : ""), labelOf(1 - v.last.who), 250);
      });
      if (v.last.caps.length) setTimeout(() => Sound.play("capture"), 250);
    }
    box.appendChild(Table.logBox(v.log, 2));
  }

  // ---------- CPU ----------

  // 動かしたあとの盤で、相手がいちばん多く取れる数
  function bestCapture(board, who) {
    let best = 0;
    for (const m of allMoves(board, who)) {
      const b = board.slice();
      const n = doMove(b, m.from, m.to).length;
      if (n > best) best = n;
    }
    return best;
  }

  // level: easy は相手に取られるのをあまり気にしない、hard はよく気にする
  function cpuMove(s, seat, level) {
    const care = level === "easy" ? 2 : level === "hard" ? 11 : 9;
    const noise = level === "easy" ? 8 : level === "hard" ? 0.5 : 2;
    // やさしい: 3回に1回くらいは、てきとうに動かす
    if (level === "easy" && Math.random() < 0.35) {
      const all = allMoves(s.board, seat);
      const m = all[Math.floor(Math.random() * all.length)];
      return { type: "move", from: m.from, to: m.to };
    }
    let best = null;
    let bestScore = -Infinity;
    const forward = seat === s.bottom ? -1 : 1; // 相手の陣地の向き
    for (const m of allMoves(s.board, seat)) {
      const b = s.board.slice();
      const got = doMove(b, m.from, m.to).length;
      const lose = bestCapture(b, 1 - seat);
      const [r0] = rc(m.from);
      const [r1] = rc(m.to);
      let score = got * 10 - lose * care + Math.random() * noise;
      score += (r1 - r0) * forward * 0.15; // 少しずつ前へ
      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    }
    return { type: "move", from: best.from, to: best.to };
  }

  const def = {
    name: "はさみ将棋",
    min: 2,
    max: 2,
    hidden: false,
    cpu: true,
    cpuLevels: true, // CPU の強さを選べる
    cpuDelay: 800,
    options: [
      {
        key: "goal",
        label: "勝ち",
        choices: [
          { label: "5枚取ったら勝ち", value: 5 },
          { label: "3枚取ったら勝ち（すぐ終わる）", value: 3 },
          { label: "全部取ったら勝ち", value: 9 },
        ],
      },
    ],
    rules:
      "<p>1人9枚のコマを、盤のいちばん手前の段にならべて始める。先の人が「歩」、あとの人が「と」。</p>" +
      "<ul><li>自分の番には、コマを1つ、たてかよこに<b>まっすぐ何マスでも</b>動かす（飛車と同じ）。ほかのコマはとびこえられない</li>" +
      "<li>相手のコマを、たてかよこに自分のコマで<b>はさんだら取れる</b>。ならんだ何枚でもまとめてはさめる</li>" +
      "<li>すみにいる相手のコマは、となりの2マスをふさいだら取れる</li>" +
      "<li>自分から相手のコマのあいだに入ったときは、取られない</li>" +
      "<li>先に決めた枚数を取った人の勝ち（始める前に選べる）</li></ul>",
    setup: setup,
    apply: apply,
    view: view,
    actors: (s) => (s.over ? [] : [s.current]),
    isOver: (s) => s.over,
    render: render,
    cpuMove: cpuMove,
  };

  GAMES.push({
    id: "hasami-shogi",
    name: "はさみ将棋",
    players: "2",
    kind: ["盤"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    description: "将棋の盤と歩だけで遊ぶ。たて・よこにまっすぐ動いて、相手のコマをはさんで取る。CP とも遊べる",
    howToPlay: "",
    online: true,
    start: function (area) {
      const token = {};
      area._hsToken = token;
      Table.start(area, def, function () {
        return area.dataset.game === "hasami-shogi" && area._hsToken === token;
      });
    },
  });
})();
