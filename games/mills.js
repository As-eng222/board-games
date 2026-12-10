// games/mills.js - ナイン・メンズ・モリス（ヨーロッパで昔から遊ばれている「3つ並べ」）
//
// 1人9こずつのコマを、交代で盤の点に置いていく。線の上に自分のコマが3つ並んだら（ミル）、
// 相手のコマを1つ取れる。9こ置き終わったら、コマを線にそってとなりの点へ動かす。
// 自分のコマが3つになったら、どこへでも飛べる。
// 相手のコマを2つまで減らすか、相手を動けなくしたら勝ち。
//
// 進め方は table.js にまかせる（この端末で交代 / オンライン / CPU）。ここにはルールだけ書く。

(function () {
  // 24の点の場所（7×7 のます目の上）
  const POS = [
    [0, 0], [0, 3], [0, 6],
    [1, 1], [1, 3], [1, 5],
    [2, 2], [2, 3], [2, 4],
    [3, 0], [3, 1], [3, 2], [3, 4], [3, 5], [3, 6],
    [4, 2], [4, 3], [4, 4],
    [5, 1], [5, 3], [5, 5],
    [6, 0], [6, 3], [6, 6],
  ];
  const LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8], [9, 10, 11], [12, 13, 14], [15, 16, 17], [18, 19, 20], [21, 22, 23],
    [0, 9, 21], [3, 10, 18], [6, 11, 15], [1, 4, 7], [16, 19, 22], [8, 12, 17], [5, 13, 20], [2, 14, 23],
  ];
  const ADJ = POS.map(() => []);
  LINES.forEach(function (l) {
    for (let k = 0; k < 2; k++) {
      ADJ[l[k]].push(l[k + 1]);
      ADJ[l[k + 1]].push(l[k]);
    }
  });
  const START = 9;
  const DRAW_LIMIT = 60; // コマが取られないまま、これだけ動いたら引き分け

  function setup(names, first) {
    return {
      names: names,
      board: new Array(24).fill(-1),
      hand: [START, START], // まだ置いていないコマ
      current: first,
      first: first,
      removing: false, // ミルができて、相手のコマを取るところ
      quiet: 0,
      last: [],
      log: [],
      over: false,
      winner: -1,
    };
  }

  function count(s, p) {
    return s.board.filter((x) => x === p).length;
  }

  function inMill(board, i) {
    const p = board[i];
    return p >= 0 && LINES.some((l) => l.indexOf(i) >= 0 && l.every((k) => board[k] === p));
  }

  function canFly(s, p) {
    return s.hand[p] === 0 && count(s, p) === 3;
  }

  // 置く・動かす手（取るところは別）
  function moves(s, p) {
    const list = [];
    if (s.hand[p] > 0) {
      for (let i = 0; i < 24; i++) if (s.board[i] < 0) list.push({ type: "place", to: i });
      return list;
    }
    const fly = canFly(s, p);
    for (let i = 0; i < 24; i++) {
      if (s.board[i] !== p) continue;
      const targets = fly ? POS.map((_, k) => k).filter((k) => s.board[k] < 0) : ADJ[i].filter((k) => s.board[k] < 0);
      targets.forEach((k) => list.push({ type: "move", from: i, to: k }));
    }
    return list;
  }

  function removable(s, p) {
    const theirs = [];
    for (let i = 0; i < 24; i++) if (s.board[i] === 1 - p) theirs.push(i);
    const free = theirs.filter((i) => !inMill(s.board, i));
    return free.length ? free : theirs;
  }

  // 次の人の番にする（勝ち負けも調べる）
  function endTurn(s) {
    const p = s.current;
    const q = 1 - p;
    s.current = q;
    if (count(s, q) + s.hand[q] < 3) {
      s.over = true;
      s.winner = p;
      s.log.push(s.names[q] + " のコマが2つになった");
    } else if (moves(s, q).length === 0) {
      s.over = true;
      s.winner = p;
      s.log.push(s.names[q] + " は動けるコマがない");
    } else if (s.quiet >= DRAW_LIMIT) {
      s.over = true;
      s.log.push("長いあいだコマが取られんかったので引き分け");
    }
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    if (s.removing) {
      if (a.type !== "remove") return "ミル！相手のコマを1つ取ってね";
      if (removable(s, seat).indexOf(a.at) < 0) return "そのコマは取れんよ（ミルの中のコマは、ほかに取れるのがないときだけ）";
      s.board[a.at] = -1;
      s.removing = false;
      s.quiet = 0;
      s.last = [a.at];
      s.log.push(s.names[seat] + " が相手のコマを取った！");
      endTurn(s);
      return null;
    }
    const ok = moves(s, seat).find((m) => m.type === a.type && m.to === a.to && (a.type === "place" || m.from === a.from));
    if (!ok) return s.hand[seat] > 0 ? "空いとる点に置いてね" : canFly(s, seat) ? "空いとる点に飛んでね" : "線でつながったとなりの空いた点へ動かしてね";
    if (a.type === "place") {
      s.hand[seat]--;
      s.board[a.to] = seat;
      s.last = [a.to];
    } else {
      s.board[a.from] = -1;
      s.board[a.to] = seat;
      s.last = [a.from, a.to];
      s.quiet++;
    }
    if (inMill(s.board, a.to)) {
      s.removing = true;
      s.log.push(s.names[seat] + " がミルをつくった！");
      return null;
    }
    endTurn(s);
    return null;
  }

  function view(s) {
    return {
      names: s.names,
      board: s.board.slice(),
      hand: s.hand.slice(),
      current: s.current,
      first: s.first,
      removing: s.removing,
      removable: s.removing ? removable(s, s.current) : [],
      movable: !s.removing && !s.over ? moves(s, s.current) : [],
      fly: [canFly(s, 0), canFly(s, 1)],
      last: s.last,
      log: s.log,
      over: s.over,
      winner: s.winner,
    };
  }

  // ---------- 画面 ----------

  function colorOf(v, p) {
    return p === v.first ? "mm-black" : "mm-white";
  }

  function render(v, ctx) {
    const box = ctx.box;
    const ui = ctx.ui;
    const myTurn = ctx.seat === v.current && !v.over;
    if (ui.key !== v.log.length + "-" + v.current + "-" + v.removing) {
      ui.key = v.log.length + "-" + v.current + "-" + v.removing;
      ui.from = -1;
    }
    function redraw() {
      ctx.box.innerHTML = "";
      render(v, ctx);
    }
    const p = v.current;
    let text;
    if (v.over) text = v.winner >= 0 ? "🎉 " + v.names[v.winner] + " の勝ち！" : "引き分け！";
    else if (v.removing) text = "ミル！" + v.names[p] + " は相手のコマを1つ取ってね";
    else if (v.hand[p] > 0) text = v.names[p] + " の番：コマを置いてね";
    else if (v.fly[p]) text = v.names[p] + " の番：コマが3つなので、どこへでも飛べる！";
    else text = v.names[p] + " の番：コマを動かしてね";
    box.appendChild(makeElement("p", "status", text));

    // 手持ちのコマ
    const hands = makeElement("div", "mm-hands");
    [0, 1].forEach(function (k) {
      const h = makeElement("div", "mm-hand" + (k === p && !v.over ? " tb-now" : ""));
      h.appendChild(makeElement("span", "mm-hand-name", v.names[k]));
      const stones = makeElement("span", "mm-hand-stones");
      for (let i = 0; i < v.hand[k]; i++) stones.appendChild(makeElement("span", "mm-mini " + colorOf(v, k)));
      h.appendChild(stones);
      h.appendChild(makeElement("span", "mm-hand-count", "盤 " + v.board.filter((x) => x === k).length));
      hands.appendChild(h);
    });
    box.appendChild(hands);

    // 盤
    const board = makeElement("div", "mm-board");
    const svg = '<svg viewBox="-0.5 -0.5 7 7" class="mm-lines">' +
      LINES.map(function (l) {
        const a = POS[l[0]];
        const b = POS[l[2]];
        return '<line x1="' + a[1] + '" y1="' + a[0] + '" x2="' + b[1] + '" y2="' + b[0] + '" />';
      }).join("") + "</svg>";
    board.innerHTML = svg;
    const targets = v.movable.filter((m) => (m.type === "place" ? true : m.from === ui.from)).map((m) => m.to);
    const sources = v.movable.filter((m) => m.type === "move").map((m) => m.from);
    POS.forEach(function (pos, i) {
      const who = v.board[i];
      const pt = makeElement("button", "mm-point");
      pt.style.left = ((pos[1] + 0.5) / 7) * 100 + "%";
      pt.style.top = ((pos[0] + 0.5) / 7) * 100 + "%";
      if (who >= 0) pt.appendChild(makeElement("span", "mm-stone " + colorOf(v, who) + (inMill(v.board, i) ? " mm-mill" : "")));
      if (v.last.indexOf(i) >= 0) pt.classList.add("mm-last");
      let action = null;
      if (myTurn) {
        if (v.removing && v.removable.indexOf(i) >= 0) {
          pt.classList.add("mm-take");
          action = () => ctx.act({ type: "remove", at: i });
        } else if (!v.removing && who < 0 && targets.indexOf(i) >= 0 && (v.hand[p] > 0 || ui.from >= 0)) {
          pt.classList.add("mm-can");
          action = () => ctx.act(v.hand[p] > 0 ? { type: "place", to: i } : { type: "move", from: ui.from, to: i });
        } else if (!v.removing && v.hand[p] === 0 && sources.indexOf(i) >= 0) {
          pt.classList.add(ui.from === i ? "mm-sel" : "mm-pick");
          action = function () {
            ui.from = ui.from === i ? -1 : i;
            redraw();
          };
        }
      }
      if (action) pt.addEventListener("click", action);
      else pt.disabled = true;
      board.appendChild(pt);
    });
    box.appendChild(board);
    box.appendChild(Table.logBox(v.log, 2));
  }

  // ---------- CPU ----------

  function copy(s) {
    return { names: s.names, board: s.board.slice(), hand: s.hand.slice(), current: s.current, removing: false, quiet: s.quiet, last: [], log: [], over: false, winner: -1 };
  }

  // 1手（置く/動かす と、ミルなら取る まで）を全部ならべる
  function fullMoves(s, p) {
    const list = [];
    moves(s, p).forEach(function (m) {
      const t = copy(s);
      t.current = p;
      apply(t, m, p);
      if (t.removing) {
        removable(t, p).forEach((r) => list.push([m, { type: "remove", at: r }]));
      } else list.push([m]);
    });
    return list;
  }

  function play(s, seq) {
    const t = copy(s);
    t.current = s.current;
    seq.forEach((a) => apply(t, a, s.current));
    return t;
  }

  function evaluate(s, me) {
    if (s.over) return s.winner === me ? 10000 : s.winner < 0 ? 0 : -10000;
    const mine = count(s, me) + s.hand[me];
    const theirs = count(s, 1 - me) + s.hand[1 - me];
    let score = (mine - theirs) * 100;
    // あと1つでミルになる並び
    LINES.forEach(function (l) {
      const a = l.filter((k) => s.board[k] === me).length;
      const b = l.filter((k) => s.board[k] === 1 - me).length;
      const e = l.filter((k) => s.board[k] < 0).length;
      if (a === 2 && e === 1) score += 12;
      if (b === 2 && e === 1) score -= 12;
    });
    if (s.hand[me] === 0 && s.hand[1 - me] === 0) score += (moves(s, me).length - moves(s, 1 - me).length) * 2;
    return score;
  }

  function search(s, depth, alpha, beta, me) {
    if (depth === 0 || s.over) return evaluate(s, me);
    const p = s.current;
    const list = fullMoves(s, p);
    let best = p === me ? -Infinity : Infinity;
    for (const seq of list) {
      const t = play(s, seq);
      const val = search(t, depth - 1, alpha, beta, me);
      if (p === me) {
        best = Math.max(best, val);
        alpha = Math.max(alpha, best);
      } else {
        best = Math.min(best, val);
        beta = Math.min(beta, best);
      }
      if (alpha >= beta) break;
    }
    return best;
  }

  // level: easy は1手先だけ＋でたらめ多め、hard は1手深く読む
  function cpuMove(s, seat, level) {
    const noise = level === "easy" ? 12 : level === "hard" ? 1 : 3;
    if (s.removing) {
      // 取るコマ: 取ったあといちばんよくなるもの
      let best = null;
      let bestVal = -Infinity;
      removable(s, seat).forEach(function (r) {
        const t = copy(s);
        t.removing = true;
        t.current = seat;
        apply(t, { type: "remove", at: r }, seat);
        const val = search(t, 2, -Infinity, Infinity, seat) + Math.random();
        if (val > bestVal) {
          bestVal = val;
          best = r;
        }
      });
      return { type: "remove", at: best };
    }
    let best = null;
    let bestVal = -Infinity;
    let depth = s.hand[0] + s.hand[1] > 10 || canFly(s, 0) || canFly(s, 1) ? 2 : 3;
    if (level === "easy") depth = 1;
    if (level === "hard") depth += 1;
    fullMoves(s, seat).forEach(function (seq) {
      const t = play(s, seq);
      const val = search(t, depth - 1, -Infinity, Infinity, seat) + Math.random() * noise;
      if (val > bestVal) {
        bestVal = val;
        best = seq[0];
      }
    });
    return best;
  }

  const def = {
    name: "ナイン・メンズ・モリス",
    min: 2,
    max: 2,
    hidden: false,
    cpu: true,
    cpuLevels: true, // CPU の強さを選べる
    cpuDelay: 800,
    rules:
      "<p>1人9こずつのコマを、交代で盤の点（●）に1つずつ置く。</p><p>線の上に自分のコマが<b>3つ並んだら（ミル）</b>、相手のコマを1つ取れる。ミルの中のコマは、ほかに取れるのがないときだけ取れる。</p><p>9こ全部置いたら、コマを<b>線にそってとなりの空いた点</b>へ動かす（コマをタップ → 行き先をタップ）。動かしてミルができても1つ取れる。コマが3つになった人は、どこへでも飛べる。</p><p>相手のコマを<b>2つ</b>まで減らすか、相手が動けなくなったら勝ち。</p>",
    setup: setup,
    apply: apply,
    view: view,
    actors: (s) => (s.over ? [] : [s.current]),
    isOver: (s) => s.over,
    render: render,
    cpuMove: cpuMove,
  };

  GAMES.push({
    id: "mills",
    name: "ナイン・メンズ・モリス",
    players: "2",
    kind: ["盤"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    description: "3つ並べたら相手のコマを取れる！置いて、動かして、最後は飛ぶ。ヨーロッパの昔遊び。CP とも遊べる",
    howToPlay: "",
    online: true,
    start: function (area) {
      const token = {};
      area._mmToken = token;
      Table.start(area, def, function () {
        return area.dataset.game === "mills" && area._mmToken === token;
      });
    },
  });
})();
