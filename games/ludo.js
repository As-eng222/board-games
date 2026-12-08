// games/ludo.js - ルドー（インドの昔遊びから広まった、世界中で遊ばれているすごろく）
//
// 1人4つのコマを、スタートからぐるっと1周させて、まん中のゴールに全部入れたら勝ち。
//   ・コマを外に出すには 6 が必要
//   ・6 が出たらもう1回ふれる（3回続けて 6 なら、そこで交代）
//   ・相手のコマがいるマスにぴったり止まったら、そのコマをスタートに帰せる（★のマスと出発マスは安全）
//   ・ゴールにはぴったりの目で入る
//
// 進め方は table.js にまかせる（この端末で交代 / オンライン / CPU）。ここにはルールだけ書く。
// コマの位置: -1 = 家、0〜50 = 自分の出発マスから数えたコース、51〜55 = ゴールへの道、56 = ゴール

(function () {
  const COLORS = ["#e8505b", "#22a55a", "#f2b705", "#3b82f6"];
  const GOAL = 56;
  const FACES = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];

  // 15×15 の盤の上の、ぐるっと1周するコース（52マス）
  const TRACK = (function () {
    const t = [];
    for (let c = 1; c <= 5; c++) t.push([6, c]);
    for (let r = 5; r >= 0; r--) t.push([r, 6]);
    t.push([0, 7], [0, 8]);
    for (let r = 1; r <= 5; r++) t.push([r, 8]);
    for (let c = 9; c <= 14; c++) t.push([6, c]);
    t.push([7, 14], [8, 14]);
    for (let c = 13; c >= 9; c--) t.push([8, c]);
    for (let r = 9; r <= 14; r++) t.push([r, 8]);
    t.push([14, 7], [14, 6]);
    for (let r = 13; r >= 9; r--) t.push([r, 6]);
    for (let c = 5; c >= 0; c--) t.push([8, c]);
    t.push([7, 0], [6, 0]);
    return t;
  })();
  // ゴールへの道（色ごと）
  const HOME = [
    [1, 2, 3, 4, 5].map((c) => [7, c]),
    [1, 2, 3, 4, 5].map((r) => [r, 7]),
    [13, 12, 11, 10, 9].map((c) => [7, c]),
    [13, 12, 11, 10, 9].map((r) => [r, 7]),
  ];
  // 家（コマの待っている場所）
  const BASE = [
    [[1.5, 1.5], [1.5, 3.5], [3.5, 1.5], [3.5, 3.5]],
    [[1.5, 10.5], [1.5, 12.5], [3.5, 10.5], [3.5, 12.5]],
    [[10.5, 10.5], [10.5, 12.5], [12.5, 10.5], [12.5, 12.5]],
    [[10.5, 1.5], [10.5, 3.5], [12.5, 1.5], [12.5, 3.5]],
  ];
  const SAFE = [0, 8, 13, 21, 26, 34, 39, 47];

  function slotsFor(n) {
    return n === 2 ? [0, 2] : [0, 1, 2, 3].slice(0, n);
  }

  function setup(names, first) {
    return {
      names: names,
      slot: slotsFor(names.length), // 席 → 色（盤のどの角か）
      tokens: names.map(() => [-1, -1, -1, -1]),
      current: first,
      die: 0,
      rolled: false,
      sixes: 0,
      last: null,
      log: [],
      over: false,
      winner: -1,
    };
  }

  // コース上の位置（盤の 52 マスのどれか）。コースにいなければ -1
  function trackIndex(s, seat, pos) {
    if (pos < 0 || pos > 50) return -1;
    return (pos + 13 * s.slot[seat]) % 52;
  }

  function legal(s, seat, die) {
    const list = [];
    s.tokens[seat].forEach(function (pos, t) {
      if (pos === GOAL) return;
      if (pos < 0) {
        if (die === 6) list.push(t);
        return;
      }
      if (pos + die <= GOAL) list.push(t);
    });
    return list;
  }

  function nextPlayer(s) {
    s.current = (s.current + 1) % s.names.length;
    s.sixes = 0;
    s.rolled = false;
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    if (a.type === "roll") {
      if (s.rolled) return "どのコマを動かすかえらんでね";
      s.die = 1 + Math.floor(Math.random() * 6);
      s.rollId = (s.rollId || 0) + 1;
      s.rolled = true;
      if (s.die === 6) s.sixes++;
      if (s.sixes >= 3) {
        s.log.push(s.names[seat] + " は 6 が3回続いたので交代");
        nextPlayer(s);
        return null;
      }
      if (legal(s, seat, s.die).length === 0) {
        s.log.push(s.names[seat] + " は " + s.die + "。動かせるコマがない");
        if (s.die === 6) s.rolled = false; // 6 ならもう1回
        else nextPlayer(s);
      }
      return null;
    }
    if (a.type === "move") {
      if (!s.rolled) return "先にサイコロをふってね";
      if (legal(s, seat, s.die).indexOf(a.t) < 0) return "そのコマは動かせんよ";
      const toks = s.tokens[seat];
      const from = toks[a.t];
      const to = from < 0 ? 0 : from + s.die;
      toks[a.t] = to;
      s.last = { seat: seat, t: a.t };
      let msg = s.names[seat] + (from < 0 ? " がコマを出した" : " が " + s.die + " すすんだ");
      // 相手のコマをつかまえる
      const at = trackIndex(s, seat, to);
      if (at >= 0 && SAFE.indexOf(at) < 0) {
        s.tokens.forEach(function (list, other) {
          if (other === seat) return;
          list.forEach(function (p, k) {
            if (trackIndex(s, other, p) === at) {
              list[k] = -1;
              msg += "。" + s.names[other] + " のコマをつかまえた！";
            }
          });
        });
      }
      if (to === GOAL) msg += "。ゴール！";
      s.log.push(msg);
      if (toks.every((p) => p === GOAL)) {
        s.over = true;
        s.winner = seat;
        return null;
      }
      if (s.die === 6) s.rolled = false; // もう1回
      else nextPlayer(s);
      return null;
    }
    return "その操作はできんよ";
  }

  function view(s) {
    return {
      names: s.names,
      slot: s.slot.slice(),
      tokens: s.tokens.map((x) => x.slice()),
      current: s.current,
      die: s.die,
      rollId: s.rollId || 0,
      rolled: s.rolled,
      movable: s.rolled && !s.over ? legal(s, s.current, s.die) : [],
      last: s.last,
      log: s.log,
      over: s.over,
      winner: s.winner,
    };
  }

  // ---------- 画面 ----------

  // コマの盤の上の場所 [行, 列]
  function cellOf(v, seat, t) {
    const pos = v.tokens[seat][t];
    const slot = v.slot[seat];
    if (pos < 0) return BASE[slot][t];
    if (pos === GOAL) return [7, 7];
    if (pos > 50) return HOME[slot][pos - 51];
    return TRACK[(pos + 13 * slot) % 52];
  }

  function render(v, ctx) {
    const box = ctx.box;
    const myTurn = ctx.seat === v.current && !v.over;
    const cur = v.current;
    let text;
    if (v.over) text = "🎉 " + v.names[v.winner] + " の勝ち！";
    else if (!v.rolled) text = v.names[cur] + " の番：サイコロをふってね";
    else text = v.names[cur] + "：" + v.die + " が出た！動かすコマをえらんでね";
    box.appendChild(makeElement("p", "status", text));

    // 人とゴールの数
    const people = makeElement("div", "ld-people");
    v.names.forEach(function (n, i) {
      const p = makeElement("span", "ld-person" + (i === cur && !v.over ? " tb-now" : ""));
      const dot = makeElement("span", "ld-dot");
      dot.style.background = COLORS[v.slot[i]];
      p.appendChild(dot);
      p.appendChild(document.createTextNode(" " + n + " ゴール" + v.tokens[i].filter((x) => x === GOAL).length + "/4"));
      people.appendChild(p);
    });
    box.appendChild(people);

    // 盤
    const board = makeElement("div", "ld-board");
    const used = {};
    v.slot.forEach((sl) => (used[sl] = true));
    for (let r = 0; r < 15; r++) {
      for (let c = 0; c < 15; c++) {
        let cls = "ld-cell";
        let color = null;
        const quad = r < 6 && c < 6 ? 0 : r < 6 && c > 8 ? 1 : r > 8 && c > 8 ? 2 : r > 8 && c < 6 ? 3 : -1;
        const ti = TRACK.findIndex((p) => p[0] === r && p[1] === c);
        const hi = HOME.findIndex((h) => h.some((p) => p[0] === r && p[1] === c));
        if (quad >= 0) {
          cls += " ld-base";
          color = COLORS[quad];
        } else if (ti >= 0) {
          cls += " ld-track";
          if (ti % 13 === 0) {
            cls += " ld-start";
            color = COLORS[ti / 13];
          } else if (SAFE.indexOf(ti) >= 0) cls += " ld-star";
        } else if (hi >= 0) {
          cls += " ld-home";
          color = COLORS[hi];
        } else if (r >= 6 && r <= 8 && c >= 6 && c <= 8) cls += " ld-center";
        const cell = makeElement("div", cls);
        if (color) cell.style.setProperty("--c", color);
        if (quad >= 0 && !used[quad]) cell.classList.add("ld-off");
        board.appendChild(cell);
      }
    }
    board.appendChild(makeElement("div", "ld-goal", "🏁"));
    // コマ（同じマスに何こかあれば少しずらす）
    const stack = {};
    v.tokens.forEach(function (list, seat) {
      list.forEach(function (pos, t) {
        const at = cellOf(v, seat, t);
        const key = at[0] + "," + at[1];
        const k = (stack[key] = (stack[key] || 0) + 1) - 1;
        const can = myTurn && seat === cur && v.movable.indexOf(t) >= 0;
        const tok = makeElement(can ? "button" : "span", "ld-token" + (can ? " ld-can" : "") + (v.last && v.last.seat === seat && v.last.t === t ? " ld-last" : ""));
        tok.style.background = COLORS[v.slot[seat]];
        tok.style.left = ((at[1] + 0.5) / 15) * 100 + k * 1.5 + "%";
        tok.style.top = ((at[0] + 0.5) / 15) * 100 - k * 1.5 + "%";
        if (can) {
          tok.addEventListener("click", function () {
            ctx.act({ type: "move", t: t });
          });
        }
        board.appendChild(tok);
      });
    });
    box.appendChild(board);

    // サイコロ
    const row = makeElement("div", "ld-dice-row");
    const die = makeElement("span", "ld-die" + (v.rolled ? " ld-rolled" : ""), v.die ? FACES[v.die] : "🎲");
    row.appendChild(die);
    if (myTurn && !v.rolled) {
      const b = makeElement("button", "big-button", "🎲 サイコロをふる");
      b.addEventListener("click", function () {
        ctx.act({ type: "roll" });
      });
      row.appendChild(b);
    } else if (myTurn && v.movable.length) {
      row.appendChild(makeElement("span", "mode-note", "光っとるコマをタップ"));
    }
    box.appendChild(row);
    box.appendChild(Table.logBox(v.log, 3));
  }

  // ---------- CPU ----------

  function cpuMove(s, seat) {
    if (!s.rolled) return { type: "roll" };
    const options = legal(s, seat, s.die);
    let best = options[0];
    let bestScore = -Infinity;
    options.forEach(function (t) {
      const from = s.tokens[seat][t];
      const to = from < 0 ? 0 : from + s.die;
      let score = Math.random();
      if (to === GOAL) score += 60;
      if (from < 0) score += 40;
      const at = trackIndex(s, seat, to);
      if (at >= 0 && SAFE.indexOf(at) < 0) {
        s.tokens.forEach(function (list, other) {
          if (other !== seat && list.some((p) => trackIndex(s, other, p) === at)) score += 80;
        });
      }
      if (at >= 0 && SAFE.indexOf(at) >= 0) score += 10;
      if (to > 50) score += 15; // ゴールへの道は安全
      score += to * 0.3;
      if (score > bestScore) {
        bestScore = score;
        best = t;
      }
    });
    return { type: "move", t: best };
  }

  const def = {
    name: "ルドー",
    min: 2,
    max: 4,
    hidden: false,
    cpu: true,
    cpuDelay: 800,
    rules:
      "<p>1人4つのコマを、自分の色の出発マスからぐるっと1周させて、自分の色の道を通ってまん中のゴールに全部入れたら勝ち。</p>" +
      "<ul><li>家からコマを出すには <b>6</b> が必要</li><li><b>6</b> が出たらもう1回ふれる（3回続けたら交代）</li>" +
      "<li>相手のコマがいるマスにぴったり止まったら、そのコマを家に帰せる（★と出発マスは安全）</li><li>ゴールにはぴったりの目で入る</li></ul>",
    setup: setup,
    apply: apply,
    view: view,
    actors: (s) => (s.over ? [] : [s.current]),
    isOver: (s) => s.over,
    render: render,
    cpuMove: cpuMove,
  };

  GAMES.push({
    id: "ludo",
    name: "ルドー",
    players: "2〜4",
    description: "6を出してコマを出発！相手をつかまえて家に帰しながら、4つ全部をゴールへ。世界中のすごろく。CP とも遊べる",
    howToPlay: "",
    online: true,
    start: function (area) {
      const token = {};
      area._ldToken = token;
      Table.start(area, def, function () {
        return area.dataset.game === "ludo" && area._ldToken === token;
      });
    },
  });
})();
